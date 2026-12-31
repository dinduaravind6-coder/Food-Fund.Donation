import { useEffect, useRef, useState } from 'react';
import {
  linkWithPhoneNumber,
  RecaptchaVerifier,
  type ConfirmationResult,
  type User,
} from 'firebase/auth';
import { CheckCircle2, ExternalLink, ShieldCheck, Smartphone } from 'lucide-react';
import firebaseConfig from '../../firebase-applet-config.json';
import { auth } from '../lib/firebase';
import { CountryCodeSelect } from './CountryCodeSelect';
import {
  COUNTRY_DIAL_OPTIONS,
  handlePhoneKeyDown,
  sanitizeDigits,
  toE164Phone,
  validatePhoneForCountry,
} from '../lib/phone';

interface PhoneOtpVerifierProps {
  firebaseUser: User;
  initialCountryCode?: string;
  initialLocalNumber?: string;
  onVerified: (verifiedE164Phone: string, formattedPhone: string) => Promise<void>;
  onSignOut?: () => void;
}

const FIREBASE_AUTH_PROVIDERS_URL = `https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/providers`;

function extractErrorCode(err: unknown): string {
  return typeof err === 'object' && err && 'code' in err
    ? String((err as { code?: unknown }).code)
    : '';
}

function mapFirebasePhoneError(err: unknown): string {
  const code = extractErrorCode(err);
  switch (code) {
    case 'auth/operation-not-allowed':
      return 'SMS OTP is currently disabled in Firebase Authentication for this project. Enable the Phone sign-in provider in Firebase Console (and add test phone numbers or enable billing for live SMS).';
    case 'auth/billing-not-enabled':
      return 'Live SMS delivery requires the Firebase Blaze plan. For testing, add test phone numbers inside Firebase Console → Authentication → Sign-in method → Phone.';
    case 'auth/invalid-phone-number':
      return 'Please enter a valid mobile number with the correct country code.';
    case 'auth/too-many-requests':
      return 'Too many SMS attempts for this number or device. Please wait a few minutes before trying again.';
    case 'auth/captcha-check-failed':
    case 'auth/invalid-app-credential':
      return 'Security verification failed. Please wait a moment and click Send SMS OTP again.';
    case 'auth/unauthorized-domain':
      return 'This app domain is not authorized for Firebase Phone Auth. Add it under Firebase Console → Authentication → Settings → Authorized domains.';
    case 'auth/requires-recent-login':
      return 'For your security, please sign out and sign in with Google again before linking your mobile number.';
    case 'auth/credential-already-in-use':
    case 'auth/phone-number-already-exists':
      return 'This mobile number is already verified and linked to another Food-Fund Donation account.';
    case 'auth/provider-already-linked':
      return 'A verified mobile number is already linked to your account.';
    case 'auth/invalid-verification-code':
      return 'Incorrect 6-digit SMS OTP code. Please check the message and try again.';
    case 'auth/code-expired':
    case 'auth/session-expired':
      return 'This SMS OTP code has expired. Please request a new OTP.';
    case 'auth/quota-exceeded':
      return 'Daily SMS quota exceeded. Please try again later or check your Firebase quota.';
    case 'auth/network-request-failed':
      return 'Network connection error while contacting the SMS service. Please check your connection and try again.';
    default:
      return err instanceof Error && err.message
        ? err.message
        : 'Unable to complete SMS OTP verification. Please try again.';
  }
}

export function PhoneOtpVerifier({
  firebaseUser,
  initialCountryCode = 'IN',
  initialLocalNumber = '',
  onVerified,
  onSignOut,
}: PhoneOtpVerifierProps) {
  const [countryCode, setCountryCode] = useState(initialCountryCode);
  const [localNumber, setLocalNumber] = useState(initialLocalNumber);
  const [otpInput, setOtpInput] = useState('');
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [sentTo, setSentTo] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [errorCode, setErrorCode] = useState('');
  const [recaptchaReady, setRecaptchaReady] = useState(false);

  const didSeedRef = useRef(Boolean(initialLocalNumber));
  const recaptchaHostRef = useRef<HTMLDivElement | null>(null);
  const recaptchaVerifierRef = useRef<RecaptchaVerifier | null>(null);
  const confirmationRef = useRef<ConfirmationResult | null>(null);

  const activeCountry =
    COUNTRY_DIAL_OPTIONS.find((c) => c.code === countryCode) || COUNTRY_DIAL_OPTIONS[0];

  const phoneCheck = localNumber.trim()
    ? validatePhoneForCountry(countryCode, localNumber)
    : null;

  // Populate from profile/registration form only once so clearing the input works cleanly.
  useEffect(() => {
    if (didSeedRef.current) return;
    if (initialLocalNumber) {
      setCountryCode(initialCountryCode);
      setLocalNumber(initialLocalNumber);
      didSeedRef.current = true;
    }
  }, [initialCountryCode, initialLocalNumber]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  const cleanupRecaptcha = () => {
    if (recaptchaVerifierRef.current) {
      try {
        recaptchaVerifierRef.current.clear();
      } catch {
        // Ignore teardown errors from partially initialized widgets
      }
      recaptchaVerifierRef.current = null;
    }
    if (recaptchaHostRef.current) {
      recaptchaHostRef.current.innerHTML = '';
    }
  };

  useEffect(() => {
    return () => {
      cleanupRecaptcha();
    };
  }, []);

  const resetPendingOtpForPhoneChange = () => {
    if (sentTo || confirmationRef.current) {
      confirmationRef.current = null;
      setSentTo('');
      setOtpInput('');
      setStatusMsg('');
    }
    setErrorMsg('');
    setErrorCode('');
  };

  const createFreshRecaptcha = async (): Promise<RecaptchaVerifier> => {
    cleanupRecaptcha();
    const host = recaptchaHostRef.current;
    if (!host) {
      throw new Error('Verification widget is not ready yet. Please try again.');
    }
    const mountNode = document.createElement('div');
    host.appendChild(mountNode);

    const verifier = new RecaptchaVerifier(auth, mountNode, {
      size: 'invisible',
      callback: () => {
        setRecaptchaReady(true);
      },
      'expired-callback': () => {
        setRecaptchaReady(false);
      },
    });
    recaptchaVerifierRef.current = verifier;
    await verifier.render();
    return verifier;
  };

  const handleAlreadyLinkedRecovery = async (user: User): Promise<boolean> => {
    try {
      await user.reload();
      await user.getIdToken(true);
      const linkedNumber = auth.currentUser?.phoneNumber || user.phoneNumber;
      if (linkedNumber) {
        await onVerified(linkedNumber, linkedNumber);
        return true;
      }
    } catch {
      // Fall through to standard error display
    }
    return false;
  };

  const handleSendOtp = async () => {
    setErrorMsg('');
    setErrorCode('');
    setStatusMsg('');

    const check = validatePhoneForCountry(countryCode, localNumber);
    if (!check.valid) {
      setErrorMsg(check.error || 'Please enter a valid mobile number for your country.');
      return;
    }

    const activeUser = auth.currentUser || firebaseUser;
    if (!activeUser) {
      setErrorMsg('Please sign in with Google first.');
      return;
    }

    if (activeUser.phoneNumber) {
      setSending(true);
      const recovered = await handleAlreadyLinkedRecovery(activeUser);
      setSending(false);
      if (recovered) return;
    }

    const e164 = toE164Phone(countryCode, localNumber);
    setSending(true);
    try {
      const verifier = await createFreshRecaptcha();
      const confirmation = await linkWithPhoneNumber(activeUser, e164, verifier);
      confirmationRef.current = confirmation;
      setSentTo(check.formatted);
      setOtpInput('');
      setCooldown(30);
      setStatusMsg(
        `6-digit SMS OTP sent to ${check.formatted}. Enter the code received on your phone to continue.`
      );
    } catch (err) {
      const code = extractErrorCode(err);
      cleanupRecaptcha();
      setRecaptchaReady(false);

      if (code === 'auth/provider-already-linked') {
        const recovered = await handleAlreadyLinkedRecovery(activeUser);
        if (recovered) return;
      }

      setErrorCode(code);
      setErrorMsg(mapFirebasePhoneError(err));
    } finally {
      setSending(false);
    }
  };

  const handleVerifyOtp = async () => {
    setErrorMsg('');
    setErrorCode('');
    setStatusMsg('');

    const digits = sanitizeDigits(otpInput).slice(0, 6);
    if (digits.length !== 6) {
      setErrorMsg('Please enter the 6-digit SMS OTP code received on your phone.');
      return;
    }
    if (!confirmationRef.current) {
      setErrorMsg('Please request a new SMS OTP first.');
      return;
    }

    setVerifying(true);
    try {
      const cred = await confirmationRef.current.confirm(digits);
      await cred.user.reload();
      await cred.user.getIdToken(true);
      const verifiedE164 = cred.user.phoneNumber || toE164Phone(countryCode, localNumber);
      const formatted = validatePhoneForCountry(countryCode, localNumber).formatted || verifiedE164;
      confirmationRef.current = null;
      await onVerified(verifiedE164, formatted);
      setStatusMsg('Mobile number verified successfully!');
    } catch (err) {
      const code = extractErrorCode(err);
      setErrorCode(code);
      setErrorMsg(mapFirebasePhoneError(err));
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div className="w-full max-w-2xl mx-auto bg-white border border-[#B9D0EC] rounded-2xl p-6 sm:p-10 flex flex-col gap-6">
      <div className="border-b border-[#B9D0EC] pb-5">
        <p className="text-xs font-semibold text-[#0B2545] uppercase tracking-wider flex items-center gap-1.5">
          <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
          Step 2 of 2 · Mobile Verification
        </p>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0B2545] mt-1.5">
          Verify Your Mobile Number
        </h1>
        <p className="text-sm text-[#4A6587] mt-1.5 leading-relaxed">
          Before accessing Food-Fund Donation, verify your mobile number via SMS OTP. This verified number is displayed to receivers when they claim your food donations and on fund requests.
        </p>
      </div>

      <div className="flex flex-col gap-1.5">
        <span className="text-xs font-semibold text-[#0B2545]">Mobile Number *</span>
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <CountryCodeSelect
            value={countryCode}
            onChange={(code) => {
              setCountryCode(code);
              resetPendingOtpForPhoneChange();
            }}
            ariaLabel="Mobile country code"
            accent="green"
            className="sm:col-span-5"
          />
          <input
            type="tel"
            inputMode="numeric"
            pattern="[0-9]*"
            autoComplete="tel-national"
            aria-label="Mobile number for SMS OTP"
            required
            maxLength={activeCountry.maxDigits}
            placeholder={activeCountry.example}
            value={localNumber}
            onKeyDown={handlePhoneKeyDown}
            onChange={(e) => {
              setLocalNumber(sanitizeDigits(e.target.value).slice(0, activeCountry.maxDigits));
              resetPendingOtpForPhoneChange();
            }}
            className="sm:col-span-7 rounded-lg border border-[#B9D0EC] bg-white px-3.5 py-2.5 text-sm text-[#0B2545] tabular-nums focus:outline-none focus:border-[#0F62FE]"
          />
        </div>
        <p
          className={`text-xs ${
            phoneCheck
              ? phoneCheck.valid
                ? 'text-[#0B2545]'
                : 'text-[#F42E79]'
              : 'text-[#4A6587]'
          }`}
        >
          {phoneCheck
            ? phoneCheck.valid
              ? `Ready to send SMS OTP to ${phoneCheck.formatted}`
              : phoneCheck.error
            : `${activeCountry.name} (${activeCountry.dialCode}): ${
                activeCountry.minDigits === activeCountry.maxDigits
                  ? `${activeCountry.minDigits} digits`
                  : `${activeCountry.minDigits}–${activeCountry.maxDigits} digits`
              }, digits only (e.g. ${activeCountry.example})`}
        </p>
      </div>

      {/* Fresh mount point for invisible Firebase reCAPTCHA verifier */}
      <div ref={recaptchaHostRef} className="min-h-[1px]" />
      {recaptchaReady && (
        <span className="text-xs font-medium text-[#0B2545] flex items-center gap-1">
          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
          Security check verified
        </span>
      )}

      <button
        type="button"
        disabled={sending || cooldown > 0 || !phoneCheck?.valid}
        onClick={() => void handleSendOtp()}
        className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-[#0F62FE] text-white text-sm font-semibold hover:bg-[#0A4EC4] transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
      >
        <Smartphone className="w-4 h-4 shrink-0" aria-hidden="true" />
        {sending
          ? 'Sending SMS OTP...'
          : cooldown > 0
          ? `Resend SMS OTP (${cooldown}s)`
          : sentTo
          ? 'Resend SMS OTP'
          : 'Send SMS OTP'}
      </button>

      {sentTo && (
        <div className="rounded-xl border border-[#0F62FE]/40 bg-[#F0F7FF]/50 p-4 flex flex-col gap-3">
          <p className="text-xs font-semibold text-[#0B2545]">
            Enter the 6-digit SMS OTP sent to {sentTo}
          </p>
          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={6}
              autoComplete="one-time-code"
              value={otpInput}
              onKeyDown={handlePhoneKeyDown}
              onChange={(e) => {
                setOtpInput(sanitizeDigits(e.target.value).slice(0, 6));
                if (errorMsg) {
                  setErrorMsg('');
                  setErrorCode('');
                }
              }}
              placeholder="Enter 6-digit OTP"
              aria-label="SMS OTP code"
              className="flex-1 rounded-lg border border-[#8FC0FA] bg-white px-3.5 py-2.5 text-sm text-[#0B2545] tracking-widest tabular-nums focus:outline-none focus:border-[#0F62FE]"
            />
            <button
              type="button"
              disabled={verifying || otpInput.length !== 6}
              onClick={() => void handleVerifyOtp()}
              className="px-5 py-2.5 rounded-lg bg-[#0F62FE] text-white text-sm font-semibold hover:bg-[#0A4EC4] whitespace-nowrap cursor-pointer disabled:opacity-50"
            >
              {verifying ? 'Verifying...' : 'Verify & Continue'}
            </button>
          </div>
        </div>
      )}

      {statusMsg && !errorMsg && (
        <p className="text-xs font-medium text-[#0B2545]">{statusMsg}</p>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="text-xs rounded-lg px-3.5 py-3 border bg-[#F0F7FF] border-[#FBCFE8] text-[#F42E79] leading-relaxed flex flex-col gap-2"
        >
          <p>{errorMsg}</p>
          {(errorCode === 'auth/operation-not-allowed' ||
            errorCode === 'auth/billing-not-enabled') && (
            <a
              href={FIREBASE_AUTH_PROVIDERS_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 font-semibold underline text-[#F42E79] w-fit"
            >
              Open Firebase Console → Sign-in method
              <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            </a>
          )}
          {errorCode === 'auth/requires-recent-login' && onSignOut && (
            <button
              type="button"
              onClick={onSignOut}
              className="font-semibold underline text-[#F42E79] w-fit cursor-pointer"
            >
              Sign out and sign in with Google again
            </button>
          )}
        </div>
      )}

      {onSignOut && (
        <div className="pt-2 border-t border-[#B9D0EC] flex items-center justify-between text-xs text-[#4A6587]">
          <span>Signed in as {firebaseUser.email || 'Google Member'}</span>
          <button
            type="button"
            onClick={onSignOut}
            className="font-semibold text-[#0B2545] hover:text-[#D11D64] cursor-pointer"
          >
            Sign Out
          </button>
        </div>
      )}
    </div>
  );
}
