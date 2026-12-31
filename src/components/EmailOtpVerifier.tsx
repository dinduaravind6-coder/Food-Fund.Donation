import { useEffect, useState } from 'react';
import { CheckCircle2, Mail } from 'lucide-react';
import { auth } from '../lib/firebase';
import {
  REQUIRED_EMAIL_SUFFIX,
  handlePhoneKeyDown,
  sanitizeDigits,
  validateRestrictedEmail,
} from '../lib/phone';
import type { User } from 'firebase/auth';

export interface EmailVerificationState {
  email: string;
  method: 'otp';
}

interface EmailOtpVerifierProps {
  email: string;
  onEmailChange: (value: string) => void;
  purpose: 'food_donation' | 'fund_request';
  accent: 'green' | 'amber';
  firebaseUser: User | null;
  ensureSignedIn: () => Promise<User | null>;
  verification: EmailVerificationState | null;
  onVerificationChange: (next: EmailVerificationState | null) => void;
  label?: string;
}

export function EmailOtpVerifier({
  email,
  onEmailChange,
  purpose,
  accent,
  firebaseUser,
  ensureSignedIn,
  verification,
  onVerificationChange,
  label = 'Email Address * (OTP verification required)',
}: EmailOtpVerifierProps) {
  const [otpInput, setOtpInput] = useState('');
  const [otpSentTo, setOtpSentTo] = useState('');
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [otpConfigured, setOtpConfigured] = useState<boolean | null>(null);

  const normalizedEmail = email.trim().toLowerCase();
  const emailCheck = email.trim() ? validateRestrictedEmail(email) : null;
  const isVerifiedForCurrent = Boolean(
    verification &&
      verification.method === 'otp' &&
      verification.email.toLowerCase() === normalizedEmail &&
      normalizedEmail.length > 0
  );

  useEffect(() => {
    let active = true;
    fetch('/api/otp/status')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { emailProviderConfigured?: boolean } | null) => {
        if (!active || !data) return;
        setOtpConfigured(Boolean(data.emailProviderConfigured));
      })
      .catch(() => {
        if (active) setOtpConfigured(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  const borderFocusClass =
    accent === 'green' ? 'focus:border-[#0F62FE]' : 'focus:border-[#F42E79]';
  const primaryBtnClass =
    accent === 'green'
      ? 'bg-[#0F62FE] hover:bg-[#0A4EC4] text-white'
      : 'bg-[#F42E79] hover:bg-[#D11D64] text-white';

  const handleInputEmailChange = (val: string) => {
    onEmailChange(val);
    setErrorMsg('');
    setStatusMsg('');
    const nextNorm = val.trim().toLowerCase();
    if (verification && verification.email.toLowerCase() !== nextNorm) {
      onVerificationChange(null);
    }
    if (otpSentTo && otpSentTo !== nextNorm) {
      setOtpSentTo('');
      setOtpInput('');
    }
  };

  const handleSendOtp = async () => {
    setErrorMsg('');
    setStatusMsg('');

    const check = validateRestrictedEmail(email);
    if (!check.valid) {
      setErrorMsg(check.error || `Email Address must end with ${REQUIRED_EMAIL_SUFFIX}.`);
      return;
    }

    setSending(true);
    try {
      const activeUser = firebaseUser || auth.currentUser || (await ensureSignedIn());
      if (!activeUser) {
        setErrorMsg('Please sign in with Google first to send a verification OTP.');
        return;
      }
      const idToken = await activeUser.getIdToken();
      const resp = await fetch('/api/otp/send', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ email: normalizedEmail, purpose }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        error?: string;
        needsConfig?: boolean;
        maskedEmail?: string;
        cooldownSeconds?: number;
        retryAfterSeconds?: number;
      };
      if (!resp.ok) {
        if (data.needsConfig) {
          setOtpConfigured(false);
        }
        if (typeof data.retryAfterSeconds === 'number') {
          setCooldown(data.retryAfterSeconds);
        }
        setErrorMsg(data.error || 'Unable to send verification OTP. Please try again.');
        return;
      }
      setOtpConfigured(true);
      setOtpSentTo(normalizedEmail);
      setOtpInput('');
      setCooldown(data.cooldownSeconds || 30);
      setStatusMsg(
        `6-digit OTP sent to ${data.maskedEmail || normalizedEmail}. Enter the code received in your email inbox (expires in 10 minutes).`
      );
    } catch {
      setErrorMsg('Unable to reach the verification service. Please try again.');
    } finally {
      setSending(false);
    }
  };

  const handleVerifyOtp = async () => {
    setErrorMsg('');
    setStatusMsg('');
    const digits = sanitizeDigits(otpInput).slice(0, 6);
    if (digits.length !== 6) {
      setErrorMsg('Please enter the complete 6-digit OTP code received in your email.');
      return;
    }

    setVerifying(true);
    try {
      const activeUser = firebaseUser || auth.currentUser || (await ensureSignedIn());
      if (!activeUser) {
        setErrorMsg('Please sign in with Google to complete OTP verification.');
        return;
      }
      const idToken = await activeUser.getIdToken();
      const resp = await fetch('/api/otp/verify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ email: normalizedEmail, otp: digits, purpose }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        verified?: boolean;
        verifiedEmail?: string;
        error?: string;
      };
      if (!resp.ok || !data.verified || !data.verifiedEmail) {
        setErrorMsg(data.error || 'Incorrect OTP code. Please try again.');
        return;
      }
      onVerificationChange({ email: data.verifiedEmail, method: 'otp' });
      setOtpSentTo('');
      setOtpInput('');
      setCooldown(0);
      setStatusMsg('Email verified successfully with OTP.');
    } catch {
      setErrorMsg('Unable to verify OTP right now. Please try again.');
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-[#0B2545]">{label}</span>
        {isVerifiedForCurrent && (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#0B2545]">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            OTP Verified
          </span>
        )}
      </div>

      <div className="flex flex-col sm:flex-row gap-2">
        <input
          type="email"
          required
          value={email}
          onChange={(e) => handleInputEmailChange(e.target.value)}
          placeholder="yourname@gmail.com"
          className={`flex-1 rounded-lg border border-[#B9D0EC] bg-white px-3.5 py-2.5 text-sm text-[#0B2545] focus:outline-none ${borderFocusClass}`}
        />
        <button
          type="button"
          disabled={sending || cooldown > 0 || !emailCheck?.valid || isVerifiedForCurrent}
          onClick={() => void handleSendOtp()}
          className={`inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 ${primaryBtnClass}`}
        >
          <Mail className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          {isVerifiedForCurrent
            ? 'Verified'
            : sending
            ? 'Sending...'
            : cooldown > 0
            ? `Resend (${cooldown}s)`
            : otpSentTo === normalizedEmail
            ? 'Resend OTP'
            : 'Send OTP'}
        </button>
      </div>

      {!isVerifiedForCurrent && (
        <span
          className={`text-xs ${
            emailCheck
              ? emailCheck.valid
                ? 'text-[#0B2545]'
                : 'text-[#F42E79]'
              : 'text-[#4A6587]'
          }`}
        >
          {emailCheck
            ? emailCheck.valid
              ? 'Click Send OTP and enter the 6-digit code received in this email inbox.'
              : emailCheck.error
            : `Enter a valid ${REQUIRED_EMAIL_SUFFIX} address and verify it using the OTP sent to its inbox.`}
        </span>
      )}

      {!isVerifiedForCurrent && otpConfigured === false && (
        <div className="rounded-lg border border-[#F42E79]/60 bg-[#F0F7FF] px-3 py-2 text-xs text-[#0B2545]">
          OTP email sending is not yet enabled on the server. Add{' '}
          <span className="font-semibold">RESEND_API_KEY</span> or Gmail{' '}
          <span className="font-semibold">SMTP_USER</span> &amp;{' '}
          <span className="font-semibold">SMTP_PASS</span> (App Password) in{' '}
          <span className="font-semibold">Settings → Secrets</span> so real OTP emails can be delivered.
        </div>
      )}

      {otpSentTo === normalizedEmail && !isVerifiedForCurrent && (
        <div className="rounded-lg border border-[#B9D0EC] bg-[#F0F7FF] p-3 flex flex-col sm:flex-row sm:items-center gap-2.5">
          <input
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            maxLength={6}
            value={otpInput}
            onKeyDown={handlePhoneKeyDown}
            onChange={(e) => {
              setOtpInput(sanitizeDigits(e.target.value).slice(0, 6));
              if (errorMsg) setErrorMsg('');
            }}
            placeholder="Enter 6-digit OTP"
            aria-label="Email verification OTP"
            className={`flex-1 rounded-lg border border-[#8FC0FA] bg-white px-3.5 py-2 text-sm text-[#0B2545] tracking-widest tabular-nums focus:outline-none ${borderFocusClass}`}
          />
          <button
            type="button"
            disabled={verifying || otpInput.length !== 6}
            onClick={() => void handleVerifyOtp()}
            className={`px-4 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 ${primaryBtnClass}`}
          >
            {verifying ? 'Verifying...' : 'Verify OTP'}
          </button>
        </div>
      )}

      {statusMsg && !errorMsg && (
        <p className="text-xs font-medium text-[#0B2545]">{statusMsg}</p>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="text-xs rounded-lg px-3 py-2 border bg-[#F0F7FF] border-[#FBCFE8] text-[#F42E79]"
        >
          <p className="font-medium">{errorMsg}</p>
        </div>
      )}
    </div>
  );
}
