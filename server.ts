import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';
import express, { type Request, type Response } from 'express';
import nodemailer from 'nodemailer';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';
const OTP_SIGNING_SECRET =
  process.env.OTP_SIGNING_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

const OTP_TTL_MS = 10 * 60 * 1000;
const SEND_COOLDOWN_MS = 30 * 1000;
const RATE_WINDOW_MS = 15 * 60 * 1000;
const MAX_SENDS_PER_USER_WINDOW = 5;
const MAX_SENDS_PER_IP_WINDOW = 20;
const MAX_VERIFY_ATTEMPTS = 5;
const REQUIRED_EMAIL_SUFFIX = '@gmail.com';

type OtpPurpose = 'food_donation' | 'fund_request';

interface VerifiedCaller {
  uid: string;
  email: string;
  emailVerified: boolean;
}

interface OtpEntry {
  uid: string;
  email: string;
  purpose: OtpPurpose;
  salt: string;
  hash: string;
  expiresAt: number;
  attempts: number;
  createdAt: number;
}

interface RateBucket {
  timestamps: number[];
}

const otpStore = new Map<string, OtpEntry>();
const userSendHistory = new Map<string, RateBucket>();
const ipSendHistory = new Map<string, RateBucket>();
const screenshotScanHistory = new Map<string, RateBucket>();
const MAX_SCREENSHOT_SCANS_PER_WINDOW = 15;

let geminiClient: GoogleGenAI | null = null;
function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  if (!geminiClient) {
    geminiClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return geminiClient;
}

const DATA_URL_IMAGE_RE = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/;

function normalizeUtrKey(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 64);
}

function normalizeUpi(raw: string): string {
  return raw.trim().toLowerCase().replace(/\s+/g, '');
}

// Load Firebase public Web API key from firebase-applet-config.json for server-side ID token lookup
function loadFirebaseApiKey(): string {
  try {
    const configPath = path.resolve(__dirname, 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8')) as { apiKey?: string };
      if (typeof parsed.apiKey === 'string' && parsed.apiKey.trim()) {
        return parsed.apiKey.trim();
      }
    }
  } catch {
    // Fall back to env var if config file is unavailable
  }
  return process.env.FIREBASE_WEB_API_KEY?.trim() || '';
}

const FIREBASE_API_KEY = loadFirebaseApiKey();

function getEmailProvider(): 'resend' | 'smtp' | null {
  if (process.env.RESEND_API_KEY?.trim()) return 'resend';
  if (process.env.SMTP_USER?.trim() && process.env.SMTP_PASS?.trim()) return 'smtp';
  return null;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function normalizeEmail(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().toLowerCase();
}

function isValidTargetEmail(email: string): boolean {
  if (!email || email.length < 11 || email.length > 200) return false;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return false;
  return email.endsWith(REQUIRED_EMAIL_SUFFIX);
}

function isValidPurpose(raw: unknown): raw is OtpPurpose {
  return raw === 'food_donation' || raw === 'fund_request';
}

function otpKey(uid: string, email: string, purpose: OtpPurpose): string {
  return `${purpose}:${uid}:${email}`;
}

function hashOtp(salt: string, otp: string, uid: string, email: string, purpose: OtpPurpose): string {
  return crypto
    .createHmac('sha256', OTP_SIGNING_SECRET)
    .update(`${salt}|${purpose}|${uid}|${email}|${otp}`)
    .digest('hex');
}

function signVerificationProof(uid: string, email: string, purpose: OtpPurpose, verifiedAt: number): string {
  const payload = Buffer.from(
    JSON.stringify({ uid, email, purpose, method: 'otp', verifiedAt }),
    'utf8'
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', OTP_SIGNING_SECRET)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!local || !domain) return email;
  if (local.length <= 2) return `${local[0] || '*'}*@${domain}`;
  return `${local.slice(0, 2)}${'*'.repeat(Math.min(5, Math.max(2, local.length - 2)))}@${domain}`;
}

function pruneHistory(map: Map<string, RateBucket>, key: string, now: number): number[] {
  const existing = map.get(key);
  if (!existing) return [];
  const fresh = existing.timestamps.filter((t) => now - t < RATE_WINDOW_MS);
  if (fresh.length === 0) {
    map.delete(key);
  } else {
    existing.timestamps = fresh;
  }
  return fresh;
}

function recordSend(map: Map<string, RateBucket>, key: string, now: number): void {
  const fresh = pruneHistory(map, key, now);
  fresh.push(now);
  map.set(key, { timestamps: fresh });
}

function cleanupExpiredOtps(now: number): void {
  for (const [key, entry] of otpStore.entries()) {
    if (entry.expiresAt <= now) {
      otpStore.delete(key);
    }
  }
}

const TOKEN_CACHE_TTL_MS = 5 * 60 * 1000;
const TOKEN_CACHE_MAX_SIZE = 500;
const tokenVerifyCache = new Map<string, { caller: VerifiedCaller; expiresAt: number }>();

function getCachedCaller(tokenHash: string, now: number): VerifiedCaller | null {
  const entry = tokenVerifyCache.get(tokenHash);
  if (!entry) return null;
  if (entry.expiresAt <= now) {
    tokenVerifyCache.delete(tokenHash);
    return null;
  }
  return entry.caller;
}

function setCachedCaller(tokenHash: string, caller: VerifiedCaller, now: number): void {
  if (tokenVerifyCache.size >= TOKEN_CACHE_MAX_SIZE) {
    for (const [k, v] of tokenVerifyCache.entries()) {
      if (v.expiresAt <= now) tokenVerifyCache.delete(k);
    }
    if (tokenVerifyCache.size >= TOKEN_CACHE_MAX_SIZE) {
      const oldestKey = tokenVerifyCache.keys().next().value;
      if (oldestKey) tokenVerifyCache.delete(oldestKey);
    }
  }
  tokenVerifyCache.set(tokenHash, { caller, expiresAt: now + TOKEN_CACHE_TTL_MS });
}

async function verifyFirebaseBearerToken(req: Request): Promise<VerifiedCaller | null> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const idToken = authHeader.slice('Bearer '.length).trim();
  if (!idToken || idToken.length > 4096 || !FIREBASE_API_KEY) return null;

  const now = Date.now();
  const tokenHash = crypto.createHash('sha256').update(idToken).digest('hex');
  const cached = getCachedCaller(tokenHash, now);
  if (cached) return cached;

  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(FIREBASE_API_KEY)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!resp.ok) return null;
    const data = (await resp.json()) as {
      users?: Array<{ localId?: string; email?: string; emailVerified?: boolean }>;
    };
    const user = data.users?.[0];
    if (!user?.localId) return null;
    const caller: VerifiedCaller = {
      uid: user.localId,
      email: typeof user.email === 'string' ? user.email.trim().toLowerCase() : '',
      emailVerified: Boolean(user.emailVerified),
    };
    setCachedCaller(tokenHash, caller, now);
    return caller;
  } catch {
    return null;
  }
}

async function sendOtpEmail(toEmail: string, otp: string, purpose: OtpPurpose): Promise<void> {
  const provider = getEmailProvider();
  const contextLabel = purpose === 'food_donation' ? 'Food Donation' : 'Medical Fund Request';
  const subject = `Food-Fund Donation Verification Code: ${otp}`;
  const textBody = [
    `Your Food-Fund Donation email verification code for ${contextLabel} is: ${otp}`,
    '',
    'This code expires in 10 minutes. Do not share it with anyone.',
    'If you did not request this code, you can safely ignore this email.',
  ].join('\n');

  const safeLabel = escapeHtml(contextLabel);
  const safeOtp = escapeHtml(otp);
  const htmlBody = `
    <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px; border: 1px solid #D6E4F5; border-radius: 12px; background: #FFFFFF; color: #0B2545;">
      <h2 style="margin: 0 0 8px; font-size: 20px; color: #0B2545;">Food-Fund Donation Email Verification</h2>
      <p style="margin: 0 0 16px; font-size: 14px; color: #28466E;">
        Use the 6-digit code below to verify your email address for your <strong>${safeLabel}</strong>.
      </p>
      <div style="margin: 20px 0; padding: 16px; text-align: center; background: #ECF4FF; border: 1px solid #0F62FE; border-radius: 8px; font-size: 28px; font-weight: bold; letter-spacing: 6px; color: #0B357A;">
        ${safeOtp}
      </div>
      <p style="margin: 0; font-size: 12px; color: #4A6587;">
        This code expires in 10 minutes. Never share this code with anyone. If you did not request it, please ignore this email.
      </p>
    </div>
  `.trim();

  if (provider === 'resend') {
    const apiKey = process.env.RESEND_API_KEY!.trim();
    const fromEmail =
      process.env.RESEND_FROM_EMAIL?.trim() || 'Food-Fund Donation <onboarding@resend.dev>';
    const resp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [toEmail],
        subject,
        text: textBody,
        html: htmlBody,
      }),
    });
    if (!resp.ok) {
      const errText = await resp.text().catch(() => '');
      throw new Error(`Email provider rejected send (${resp.status}): ${errText.slice(0, 180)}`);
    }
    return;
  }

  if (provider === 'smtp') {
    const host = process.env.SMTP_HOST?.trim() || 'smtp.gmail.com';
    const port = Number(process.env.SMTP_PORT) || 465;
    const user = process.env.SMTP_USER!.trim();
    const pass = process.env.SMTP_PASS!.replace(/\s+/g, '');
    const from = process.env.SMTP_FROM_EMAIL?.trim() || `Food-Fund Donation <${user}>`;
    const transporter = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      requireTLS: port === 587,
      auth: { user, pass },
    });
    await transporter.sendMail({
      from,
      to: toEmail,
      subject,
      text: textBody,
      html: htmlBody,
    });
    return;
  }

  throw new Error('NO_EMAIL_PROVIDER');
}

async function startServer(): Promise<void> {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '64kb' }));

  // Check whether server-side email OTP delivery is configured (no secrets exposed)
  app.get('/api/otp/status', (_req: Request, res: Response) => {
    const provider = getEmailProvider();
    res.json({
      emailProviderConfigured: Boolean(provider),
      provider,
    });
  });

  // Generate and email a real 6-digit OTP to a user-provided @gmail.com address
  app.post('/api/otp/send', async (req: Request, res: Response) => {
    const caller = await verifyFirebaseBearerToken(req);
    if (!caller) {
      res.status(401).json({ error: 'Please sign in with Google before requesting an email OTP.' });
      return;
    }

    const email = normalizeEmail(req.body?.email);
    const purpose = req.body?.purpose;
    if (!isValidTargetEmail(email)) {
      res.status(400).json({ error: `Please enter a valid email address ending with ${REQUIRED_EMAIL_SUFFIX}.` });
      return;
    }
    if (!isValidPurpose(purpose)) {
      res.status(400).json({ error: 'Invalid verification context.' });
      return;
    }

    const provider = getEmailProvider();
    if (!provider) {
      res.status(503).json({
        error:
          'Email OTP delivery is not configured on the server yet. Add RESEND_API_KEY (and optional RESEND_FROM_EMAIL) or SMTP_USER and SMTP_PASS (Gmail App Password) in Settings → Secrets.',
        needsConfig: true,
      });
      return;
    }

    const now = Date.now();
    cleanupExpiredOtps(now);

    const key = otpKey(caller.uid, email, purpose);
    const existing = otpStore.get(key);
    if (existing && now - existing.createdAt < SEND_COOLDOWN_MS) {
      const waitSeconds = Math.ceil((SEND_COOLDOWN_MS - (now - existing.createdAt)) / 1000);
      res.status(429).json({
        error: `Please wait ${waitSeconds}s before requesting another OTP.`,
        retryAfterSeconds: waitSeconds,
      });
      return;
    }

    const userHistory = pruneHistory(userSendHistory, `${caller.uid}:${email}`, now);
    if (userHistory.length >= MAX_SENDS_PER_USER_WINDOW) {
      res.status(429).json({
        error: 'Too many OTP requests for this email. Please try again in 15 minutes.',
      });
      return;
    }

    const clientIp = req.ip || 'unknown';
    const ipHistory = pruneHistory(ipSendHistory, clientIp, now);
    if (ipHistory.length >= MAX_SENDS_PER_IP_WINDOW) {
      res.status(429).json({
        error: 'Too many OTP requests from this network. Please try again later.',
      });
      return;
    }

    const otp = crypto.randomInt(100000, 1000000).toString();
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = hashOtp(salt, otp, caller.uid, email, purpose);

    try {
      await sendOtpEmail(email, otp, purpose);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to send OTP email.';
      console.error('OTP email delivery failed:', message);
      res.status(502).json({
        error: 'Unable to send the verification email right now. Please check your email provider credentials and try again.',
      });
      return;
    }

    otpStore.set(key, {
      uid: caller.uid,
      email,
      purpose,
      salt,
      hash,
      expiresAt: now + OTP_TTL_MS,
      attempts: 0,
      createdAt: now,
    });
    recordSend(userSendHistory, `${caller.uid}:${email}`, now);
    recordSend(ipSendHistory, clientIp, now);

    res.json({
      ok: true,
      maskedEmail: maskEmail(email),
      expiresInSeconds: Math.floor(OTP_TTL_MS / 1000),
      cooldownSeconds: Math.floor(SEND_COOLDOWN_MS / 1000),
    });
  });

  // Verify a 6-digit OTP using constant-time HMAC comparison
  app.post('/api/otp/verify', async (req: Request, res: Response) => {
    const caller = await verifyFirebaseBearerToken(req);
    if (!caller) {
      res.status(401).json({ error: 'Please sign in with Google before verifying your email.' });
      return;
    }

    const email = normalizeEmail(req.body?.email);
    const purpose = req.body?.purpose;
    const otp = typeof req.body?.otp === 'string' ? req.body.otp.trim() : '';

    if (!isValidTargetEmail(email) || !isValidPurpose(purpose)) {
      res.status(400).json({ error: 'Invalid email address or verification request.' });
      return;
    }
    if (!/^\d{6}$/.test(otp)) {
      res.status(400).json({ error: 'Please enter the 6-digit numeric OTP code.' });
      return;
    }

    const now = Date.now();
    cleanupExpiredOtps(now);

    const key = otpKey(caller.uid, email, purpose);
    const entry = otpStore.get(key);
    if (!entry) {
      res.status(400).json({
        error: 'No active OTP found for this email. Please click Send OTP to get a new code.',
      });
      return;
    }
    if (entry.expiresAt <= now) {
      otpStore.delete(key);
      res.status(400).json({
        error: 'This OTP has expired. Please request a new verification code.',
      });
      return;
    }
    if (entry.attempts >= MAX_VERIFY_ATTEMPTS) {
      otpStore.delete(key);
      res.status(429).json({
        error: 'Too many incorrect attempts. Please request a new OTP.',
      });
      return;
    }

    const expectedBuf = Buffer.from(entry.hash, 'hex');
    const actualBuf = Buffer.from(hashOtp(entry.salt, otp, caller.uid, email, purpose), 'hex');
    const matches =
      expectedBuf.length === actualBuf.length && crypto.timingSafeEqual(expectedBuf, actualBuf);

    if (!matches) {
      entry.attempts += 1;
      const remaining = Math.max(0, MAX_VERIFY_ATTEMPTS - entry.attempts);
      if (remaining === 0) {
        otpStore.delete(key);
        res.status(400).json({
          error: 'Too many incorrect attempts. Please request a new OTP.',
        });
        return;
      }
      res.status(400).json({
        error: `Incorrect OTP code. ${remaining} ${remaining === 1 ? 'attempt' : 'attempts'} remaining.`,
      });
      return;
    }

    otpStore.delete(key);
    const verifiedAt = now;
    const proof = signVerificationProof(caller.uid, email, purpose, verifiedAt);
    res.json({
      verified: true,
      verifiedEmail: email,
      verificationMethod: 'otp',
      verifiedAt,
      proof,
    });
  });

  // Verify an uploaded UPI payment screenshot via Gemini Interactions API
  app.post(
    '/api/payments/verify-screenshot',
    express.json({ limit: '1500kb' }),
    async (req: Request, res: Response) => {
      const caller = await verifyFirebaseBearerToken(req);
      if (!caller) {
        res.status(401).json({ error: 'Please sign in with Google before scanning a payment screenshot.' });
        return;
      }

      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error: 'Automatic screenshot verification is not configured on the server yet. Please configure GEMINI_API_KEY in Settings → Secrets.',
          needsConfig: true,
        });
        return;
      }

      const now = Date.now();
      const scanHist = pruneHistory(screenshotScanHistory, caller.uid, now);
      if (scanHist.length >= MAX_SCREENSHOT_SCANS_PER_WINDOW) {
        res.status(429).json({
          error: 'Too many screenshot verification requests. Please wait a few minutes and try again.',
        });
        return;
      }

      const rawDataUrl = typeof req.body?.imageDataUrl === 'string' ? req.body.imageDataUrl.trim() : '';
      if (!rawDataUrl || rawDataUrl.length > 1_200_000) {
        res.status(400).json({ error: 'Please upload a valid payment screenshot image (JPG, PNG, or WebP).' });
        return;
      }
      const match = DATA_URL_IMAGE_RE.exec(rawDataUrl);
      if (!match) {
        res.status(400).json({ error: 'Unsupported image format. Please upload a JPG, PNG, or WebP screenshot.' });
        return;
      }
      const mimeType = match[1] === 'image/jpg' ? 'image/jpeg' : match[1];
      const base64Data = match[2];

      const expectedUpiId =
        typeof req.body?.expectedUpiId === 'string' ? req.body.expectedUpiId.trim().slice(0, 120) : '';
      const expectedRecipientName =
        typeof req.body?.expectedRecipientName === 'string'
          ? req.body.expectedRecipientName.trim().slice(0, 120)
          : '';
      const expectedCurrencyRaw =
        typeof req.body?.expectedCurrency === 'string'
          ? req.body.expectedCurrency.trim().toUpperCase().replace(/[^A-Z]/g, '').slice(0, 6)
          : '';
      const expectedCurrency = expectedCurrencyRaw.length === 3 ? expectedCurrencyRaw : 'INR';
      const expectedCurrencySymbol =
        typeof req.body?.expectedCurrencySymbol === 'string' && req.body.expectedCurrencySymbol.trim()
          ? req.body.expectedCurrencySymbol.trim().slice(0, 8)
          : expectedCurrency === 'INR'
          ? '₹'
          : expectedCurrency;

      const matchesExpectedCurrency = (rawCur: string): boolean => {
        if (!rawCur) return true;
        const clean = rawCur.trim().toUpperCase();
        if (clean === expectedCurrency) return true;
        if (clean === expectedCurrencySymbol.toUpperCase()) return true;
        if (expectedCurrency === 'INR' && (clean === 'RS' || clean === '₹' || clean === 'RUPEE' || clean === 'RUPEES')) {
          return true;
        }
        if (expectedCurrency === 'USD' && (clean === '$' || clean === 'US$' || clean === 'DOLLAR' || clean === 'DOLLARS')) {
          return true;
        }
        if (expectedCurrency === 'GBP' && (clean === '£' || clean === 'POUND' || clean === 'POUNDS')) {
          return true;
        }
        if (expectedCurrency === 'EUR' && (clean === '€' || clean === 'EURO' || clean === 'EUROS')) {
          return true;
        }
        if (expectedCurrency === 'CAD' && (clean === 'CA$' || clean === 'C$' || clean === '$')) {
          return true;
        }
        if (expectedCurrency === 'AUD' && (clean === 'A$' || clean === 'AU$' || clean === '$')) {
          return true;
        }
        return false;
      };

      recordSend(screenshotScanHistory, caller.uid, now);

      try {
        const interaction = await ai.interactions.create({
          model: 'gemini-3.5-flash-lite',
          store: false,
          generation_config: { thinking_level: 'minimal' },
          system_instruction: `Read ONLY visible receipt pixels; never guess. Small amounts (${expectedCurrencySymbol}1, ${expectedCurrencySymbol}10, ${expectedCurrencySymbol}20, ${expectedCurrencySymbol}50) are valid. Report exact numeric amount paid in ${expectedCurrency} (no symbols/commas) and UTR/Ref/Txn ID without spaces. If blank, edited, or not a completed payment confirmation, set isPaymentScreenshot=false and paymentStatus="unclear". Keep summary under 12 words.`,
          input: [
            {
              type: 'image',
              mime_type: mimeType,
              data: base64Data,
            },
            {
              type: 'text',
              text: [
                'Extract payment fields.',
                expectedUpiId ? `Expected UPI (compare only): ${expectedUpiId}` : '',
                expectedRecipientName ? `Expected name: ${expectedRecipientName}` : '',
              ]
                .filter(Boolean)
                .join(' '),
            },
          ],
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                isPaymentScreenshot: { type: 'boolean' },
                paymentStatus: {
                  type: 'string',
                  enum: ['success', 'pending', 'failed', 'unclear'],
                },
                amount: { type: ['number', 'null'] },
                currency: { type: 'string' },
                utrRef: { type: ['string', 'null'] },
                recipientUpiId: { type: ['string', 'null'] },
                recipientName: { type: ['string', 'null'] },
                paymentApp: { type: ['string', 'null'] },
                timestampText: { type: ['string', 'null'] },
                summary: { type: 'string' },
              },
              required: [
                'isPaymentScreenshot',
                'paymentStatus',
                'amount',
                'currency',
                'utrRef',
                'recipientUpiId',
                'recipientName',
                'paymentApp',
                'timestampText',
                'summary',
              ],
            },
          },
        });

        const rawJson = (interaction.output_text || '').trim();
        if (!rawJson) {
          res.status(502).json({
            error: 'Could not read details from this screenshot. Please upload a clearer payment confirmation image.',
          });
          return;
        }

        const parsed = JSON.parse(rawJson) as {
          isPaymentScreenshot?: boolean;
          paymentStatus?: string;
          amount?: number | null;
          currency?: string;
          utrRef?: string | null;
          recipientUpiId?: string | null;
          recipientName?: string | null;
          paymentApp?: string | null;
          timestampText?: string | null;
          summary?: string;
        };

        const isPaymentScreenshot = Boolean(parsed.isPaymentScreenshot);
        const paymentStatus: 'success' | 'pending' | 'failed' | 'unclear' =
          parsed.paymentStatus === 'success' ||
          parsed.paymentStatus === 'pending' ||
          parsed.paymentStatus === 'failed'
            ? parsed.paymentStatus
            : 'unclear';
        const extractedAmount =
          typeof parsed.amount === 'number' && Number.isFinite(parsed.amount) && parsed.amount > 0
            ? Math.round(parsed.amount)
            : null;
        const rawUtr = typeof parsed.utrRef === 'string' ? parsed.utrRef.trim() : '';
        const normalizedUtr = normalizeUtrKey(rawUtr);
        const recipientUpi =
          typeof parsed.recipientUpiId === 'string' ? parsed.recipientUpiId.trim().slice(0, 120) : '';
        const recipientName =
          typeof parsed.recipientName === 'string' ? parsed.recipientName.trim().slice(0, 120) : '';
        const paymentApp =
          typeof parsed.paymentApp === 'string' ? parsed.paymentApp.trim().slice(0, 60) : '';
        const timestampText =
          typeof parsed.timestampText === 'string' ? parsed.timestampText.trim().slice(0, 80) : '';
        const currency =
          typeof parsed.currency === 'string'
            ? parsed.currency.trim().toUpperCase().slice(0, 12)
            : expectedCurrency;
        const summary =
          typeof parsed.summary === 'string' && parsed.summary.trim()
            ? parsed.summary.trim().slice(0, 360)
            : 'Screenshot scanned.';

        const issues: string[] = [];
        if (!isPaymentScreenshot) {
          issues.push('This image does not look like a UPI payment confirmation screenshot.');
        }
        if (paymentStatus !== 'success') {
          issues.push(
            paymentStatus === 'pending'
              ? 'Payment status is still Pending on the screenshot.'
              : paymentStatus === 'failed'
              ? 'Payment status shows Failed on the screenshot.'
              : 'Could not confirm a completed/paid status on the screenshot.'
          );
        }
        if (!extractedAmount || extractedAmount < 1) {
          issues.push(
            `Could not read a valid paid amount (minimum ${expectedCurrencySymbol}1) from the screenshot.`
          );
        }
        if (currency && !matchesExpectedCurrency(currency)) {
          issues.push(`Detected currency (${currency}) does not match ${expectedCurrency}.`);
        }
        if (normalizedUtr.length < 8) {
          issues.push('Could not read a valid UTR / transaction reference number (at least 8 characters).');
        }

        let upiCheck: 'match' | 'mismatch' | 'not_visible' = 'not_visible';
        if (expectedUpiId && recipientUpi) {
          if (normalizeUpi(recipientUpi) === normalizeUpi(expectedUpiId)) {
            upiCheck = 'match';
          } else {
            upiCheck = 'mismatch';
            issues.push(
              `Recipient UPI ID (${recipientUpi}) does not match this case's verified UPI ID (${expectedUpiId}).`
            );
          }
        }

        const amountMatches = null;

        const verified =
          isPaymentScreenshot &&
          paymentStatus === 'success' &&
          extractedAmount !== null &&
          extractedAmount >= 1 &&
          normalizedUtr.length >= 8 &&
          upiCheck !== 'mismatch' &&
          matchesExpectedCurrency(currency);

        res.json({
          verified,
          isPaymentScreenshot,
          paymentStatus,
          extractedAmount,
          currency: currency || expectedCurrency,
          utrRef: rawUtr.slice(0, 64),
          normalizedUtr,
          recipientUpiId: recipientUpi,
          recipientName,
          paymentApp,
          timestampText,
          upiCheck,
          amountMatches,
          issues,
          summary,
          scannedAt: now,
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Unable to analyze screenshot.';
        console.error('Payment screenshot verification failed:', message);
        res.status(502).json({
          error: 'Could not verify the screenshot right now. Please try uploading a clearer screenshot again.',
        });
      }
    }
  );

  if (IS_PROD) {
    const distDir = path.resolve(__dirname, 'dist');
    const indexHtmlPath = path.join(distDir, 'index.html');
    app.use(
      express.static(distDir, {
        maxAge: '1y',
        immutable: true,
        setHeaders(res, filePath) {
          if (filePath.endsWith('.html')) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      })
    );
    app.get('*', (req: Request, res: Response) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'API route not found.' });
        return;
      }
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(indexHtmlPath);
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  // Pre-initialize Gemini client so first screenshot scan avoids cold SDK setup
  getGeminiClient();

  app.listen(PORT, '0.0.0.0', () => {
    const provider = getEmailProvider();
    console.log(
      `Food-Fund Donation server listening on http://localhost:${PORT} (email OTP: ${provider || 'not configured'})`
    );
  });
}

void startServer();
