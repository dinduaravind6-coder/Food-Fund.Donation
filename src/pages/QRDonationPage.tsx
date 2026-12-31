import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  ExternalLink,
  ImagePlus,
  Loader2,
  Lock,
  RefreshCw,
  ShieldCheck,
  Trash2,
  X,
  ZoomIn,
} from 'lucide-react';
import { useFoodShare } from '../context/FoodShareContext';
import {
  formatMedicalDeadlineDate,
  formatMedicalDeadlineShort,
  getMedicalDeadlineDays,
  getMedicalDeadlineMs,
  getMedicalFundSectionLabel,
  isMedicalNearDeadline,
  isMedicalRequestExpired,
} from '../lib/format';
import { readFileAsCompressedDataUrl } from '../lib/image';
import { verifyPaymentScreenshot, warmAuthToken } from '../lib/paymentVerify';
import { MedicalDocumentsViewer } from '../components/MedicalDocumentsViewer';
import { QrCodeSvg } from '../components/QrCodeSvg';
import { NotificationBell } from '../components/NotificationBell';
import type {
  MedicalSharedDoc,
  RoutePath,
  ScreenshotVerificationResult,
} from '../types';

interface QRDonationPageProps {
  caseId?: string;
  onNavigate: (route: RoutePath, param?: string) => void;
}

export function QRDonationPage({ caseId, onNavigate }: QRDonationPageProps) {
  const {
    profile,
    medicalRequests,
    approvedMedicalRequests,
    submitContribution,
    loadMedicalSharedDocs,
    nowMs,
    currency,
    formatAmount,
  } = useFoodShare();

  const expiredTarget = useMemo(() => {
    if (!caseId) return null;
    const found = medicalRequests.find((c) => c.id === caseId || c.caseCode === caseId);
    if (found && isMedicalRequestExpired(found, nowMs)) return found;
    return null;
  }, [medicalRequests, caseId, nowMs]);

  const cancelledTarget = useMemo(() => {
    if (!caseId) return null;
    const found = medicalRequests.find((c) => c.id === caseId || c.caseCode === caseId);
    if (found && found.status === 'cancelled') return found;
    return null;
  }, [medicalRequests, caseId]);

  const medCase = useMemo(() => {
    if (expiredTarget || cancelledTarget) return null;
    if (caseId) {
      return approvedMedicalRequests.find((c) => c.id === caseId || c.caseCode === caseId) || null;
    }
    return approvedMedicalRequests[0] || null;
  }, [approvedMedicalRequests, caseId, expiredTarget, cancelledTarget]);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const uploadSeqRef = useRef(0);
  const [screenshotName, setScreenshotName] = useState('');
  const [screenshotDataUrl, setScreenshotDataUrl] = useState('');
  const [donorPhone, setDonorPhone] = useState('');
  const [scanStage, setScanStage] = useState<'idle' | 'compressing' | 'scanning' | 'reducing'>('idle');
  const [scanError, setScanError] = useState('');
  const [verification, setVerification] = useState<ScreenshotVerificationResult | null>(null);
  const [copied, setCopied] = useState(false);
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [thankYouModalOpen, setThankYouModalOpen] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const scanning = scanStage !== 'idle';

  useEffect(() => {
    const saved = (profile?.verifiedPhone || profile?.phone || '').trim();
    if (saved) {
      setDonorPhone((prev) => prev || saved);
    }
  }, [profile?.verifiedPhone, profile?.phone]);
  const [recorded, setRecorded] = useState<{
    amount: number;
    appliedAmount: number;
    ref: string;
    autoVerified: boolean;
    newRemaining: number;
    caseFunded: boolean;
  } | null>(null);
  const [sharedDocs, setSharedDocs] = useState<MedicalSharedDoc[]>([]);
  const [docsLoading, setDocsLoading] = useState(false);

  useEffect(() => {
    if (!medCase) {
      setSharedDocs([]);
      return;
    }
    warmAuthToken();
    let cancelled = false;
    setDocsLoading(true);
    void loadMedicalSharedDocs(medCase)
      .then((docs) => {
        if (!cancelled) setSharedDocs(docs);
      })
      .finally(() => {
        if (!cancelled) setDocsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [medCase?.id, loadMedicalSharedDocs]);

  useEffect(() => {
    if (!qrModalOpen && !thankYouModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setQrModalOpen(false);
        setThankYouModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [qrModalOpen, thankYouModalOpen]);

  if (expiredTarget) {
    const windowDays = getMedicalDeadlineDays(expiredTarget.requestedAmount);
    const deadlineMs = getMedicalDeadlineMs(expiredTarget);
    return (
      <div className="min-h-screen bg-[#F0F7FF] text-[#0B2545] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-[#D6E4F5] rounded-2xl p-8 text-center flex flex-col gap-4">
          <p className="text-xs font-semibold text-[#F42E79] tabular-nums">
            Request Closed · {expiredTarget.caseCode}
          </p>
          <h1 className="text-xl font-bold text-[#0B2545]">This fund request has expired</h1>
          <p className="text-sm text-[#28466E] leading-relaxed">
            Fund requests of this tier stay open for {windowDays} days from submission
            {deadlineMs ? ` (closed on ${formatMedicalDeadlineDate(deadlineMs)})` : ''}. Donations are disabled for expired requests.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('fund-dashboard')}
            className="ff-btn px-4 py-2.5 rounded-lg bg-[#F42E79] text-white text-sm font-semibold hover:bg-[#D11D64] cursor-pointer"
          >
            Browse Active Fund Requests
          </button>
        </div>
      </div>
    );
  }

  if (cancelledTarget) {
    return (
      <div className="min-h-screen bg-[#F0F7FF] text-[#0B2545] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-[#D6E4F5] rounded-2xl p-8 text-center flex flex-col gap-4">
          <p className="text-xs font-semibold text-[#F42E79] tabular-nums">
            Request Cancelled · {cancelledTarget.caseCode}
          </p>
          <h1 className="text-xl font-bold text-[#0B2545]">This fund request was cancelled</h1>
          <p className="text-sm text-[#28466E] leading-relaxed">
            The requester has cancelled this fund request. Donations and payment screenshot submissions are disabled.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('fund-dashboard')}
            className="ff-btn px-4 py-2.5 rounded-lg bg-[#F42E79] text-white text-sm font-semibold hover:bg-[#D11D64] cursor-pointer"
          >
            Browse Active Fund Requests
          </button>
        </div>
      </div>
    );
  }

  if (!medCase) {
    return (
      <div className="min-h-screen bg-[#F0F7FF] text-[#0B2545] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-[#D6E4F5] rounded-2xl p-8 text-center flex flex-col gap-4">
          <h1 className="text-xl font-bold text-[#0B2545]">
            {caseId ? 'Fund request not available in your country' : 'No active verified case selected'}
          </h1>
          <p className="text-sm text-[#28466E]">
            {caseId
              ? 'This request either does not exist or belongs to a different country profile. You can only view and donate to requests within your own country.'
              : 'Return to the Fund Donation page to select an active verified request.'}
          </p>
          <button
            type="button"
            onClick={() => onNavigate('fund-dashboard')}
            className="ff-btn px-4 py-2.5 rounded-lg bg-[#F42E79] text-white text-sm font-semibold hover:bg-[#D11D64] cursor-pointer"
          >
            Browse Verified Cases
          </button>
        </div>
      </div>
    );
  }

  const remaining = Math.max(0, medCase.requestedAmount - medCase.raisedAmount);
  const isFullyFunded = medCase.status === 'funded' || remaining === 0;
  const upiUri = `upi://pay?pa=${medCase.upiId}&pn=${encodeURIComponent(medCase.patientName)}&cu=${currency.code}`;
  const uploadedQrDoc = sharedDocs.find((d) => d.docType === 'qr' && d.mimeType.startsWith('image/'));

  const handleCopyUpi = async () => {
    try {
      await navigator.clipboard.writeText(medCase.upiId);
    } catch {
      // Clipboard fallback ignored cleanly in restricted iframes
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const runScreenshotScanAndAutoReduce = async (
    dataUrl: string,
    fileName: string,
    seq: number,
    autoReduce: boolean
  ) => {
    setScanStage('scanning');
    setScanError('');
    setErrorMsg('');
    try {
      const result = await verifyPaymentScreenshot({
        imageDataUrl: dataUrl,
        expectedUpiId: medCase.upiId,
        expectedRecipientName: medCase.patientName,
        expectedCurrency: currency.code,
        expectedCurrencySymbol: currency.symbol.trim(),
      });
      if (seq !== uploadSeqRef.current) return;

      setVerification(result);

      const eligibleForInstantReduction = Boolean(
        autoReduce &&
          result.verified &&
          result.paymentStatus === 'success' &&
          result.extractedAmount &&
          result.extractedAmount >= 1 &&
          result.normalizedUtr.length >= 8 &&
          result.upiCheck !== 'mismatch' &&
          !isFullyFunded &&
          remaining > 0
      );

      if (eligibleForInstantReduction) {
        setScanStage('reducing');
        try {
          const res = await submitContribution(
            medCase,
            result.extractedAmount!,
            result.utrRef || result.normalizedUtr,
            fileName,
            {
              screenshotDataUrl: dataUrl,
              verification: result,
              donorPhone: donorPhone.trim(),
            }
          );
          if (seq !== uploadSeqRef.current) return;
          setRecorded({
            amount: result.extractedAmount!,
            appliedAmount: res.appliedAmount,
            ref: result.utrRef || result.normalizedUtr,
            autoVerified: res.autoVerified,
            newRemaining: res.newRemainingAmount,
            caseFunded: res.caseFunded,
          });
          if (res.autoVerified) {
            setQrModalOpen(false);
            setThankYouModalOpen(true);
          } else {
            window.scrollTo({ top: 0 });
          }
          setScreenshotName('');
          setScreenshotDataUrl('');
          setVerification(null);
          setScanError('');
          setErrorMsg('');
        } catch (submitErr) {
          if (seq !== uploadSeqRef.current) return;
          setScanError(
            submitErr instanceof Error
              ? submitErr.message
              : 'Screenshot was verified, but the automatic reduction could not be completed. Please try again.'
          );
        }
      }
    } catch (err) {
      if (seq !== uploadSeqRef.current) return;
      setVerification(null);
      setScanError(
        err instanceof Error
          ? err.message
          : 'Could not verify the payment screenshot automatically. Please upload a clearer image and try again.'
      );
    } finally {
      if (seq === uploadSeqRef.current) {
        setScanStage('idle');
      }
    }
  };

  const handleScreenshotChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const seq = ++uploadSeqRef.current;
    setScanError('');
    setErrorMsg('');
    setVerification(null);
    setScanStage('compressing');
    try {
      const compressed = await readFileAsCompressedDataUrl(file, {
        maxDim: 820,
        quality: 0.56,
        maxDataUrlLength: 140000,
      });
      if (seq !== uploadSeqRef.current) return;
      setScreenshotName(compressed.fileName);
      setScreenshotDataUrl(compressed.dataUrl);
      await runScreenshotScanAndAutoReduce(compressed.dataUrl, compressed.fileName, seq, true);
    } catch (err) {
      if (seq !== uploadSeqRef.current) return;
      setScreenshotName('');
      setScreenshotDataUrl('');
      setScanStage('idle');
      setScanError(
        err instanceof Error ? err.message : 'Could not read the selected screenshot image.'
      );
    }
  };

  const handleRemoveScreenshot = () => {
    uploadSeqRef.current += 1;
    setScreenshotName('');
    setScreenshotDataUrl('');
    setVerification(null);
    setScanError('');
    setScanStage('idle');
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (isFullyFunded) {
      setErrorMsg('This medical fund request has already reached its required amount.');
      return;
    }

    if (
      !screenshotDataUrl ||
      !verification?.verified ||
      verification.paymentStatus !== 'success' ||
      !verification.extractedAmount ||
      verification.extractedAmount < 1 ||
      verification.normalizedUtr.length < 8 ||
      verification.upiCheck === 'mismatch'
    ) {
      setErrorMsg(
        'Please upload a clear, completed payment screenshot. The donated amount is read only from the screenshot to prevent fake entries.'
      );
      return;
    }

    const verifiedAmount = Math.round(verification.extractedAmount);
    const verifiedUtr = verification.utrRef || verification.normalizedUtr;

    setSubmitting(true);
    try {
      const res = await submitContribution(medCase, verifiedAmount, verifiedUtr, screenshotName, {
        screenshotDataUrl,
        verification,
        donorPhone: donorPhone.trim(),
      });
      setRecorded({
        amount: verifiedAmount,
        appliedAmount: res.appliedAmount,
        ref: verifiedUtr,
        autoVerified: res.autoVerified,
        newRemaining: res.newRemainingAmount,
        caseFunded: res.caseFunded,
      });
      if (res.autoVerified) {
        setQrModalOpen(false);
        setThankYouModalOpen(true);
      } else {
        window.scrollTo({ top: 0 });
      }
      setScreenshotName('');
      setScreenshotDataUrl('');
      setVerification(null);
      setScanError('');
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Could not log contribution. Please sign in and try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const willAutoReduce = Boolean(
    screenshotDataUrl &&
      verification?.verified &&
      verification.paymentStatus === 'success' &&
      verification.extractedAmount &&
      verification.extractedAmount >= 1 &&
      verification.normalizedUtr.length >= 8 &&
      verification.upiCheck !== 'mismatch' &&
      remaining > 0
  );
  const previewDeduction = willAutoReduce
    ? Math.min(verification!.extractedAmount!, remaining)
    : 0;
  const previewRemainingAfter = willAutoReduce
    ? Math.max(0, remaining - previewDeduction)
    : remaining;

  return (
    <div className="min-h-screen flex flex-col bg-[#F0F7FF] text-[#0B2545]">
      <header className="sticky top-0 z-30 bg-[#F0F7FF]/95 backdrop-blur-sm border-b border-[#D6E4F5]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => onNavigate('fund-dashboard')}
            className="ff-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D6E4F5] bg-white text-[#0B2545] text-xs font-semibold hover:bg-[#ECF4FF] cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            Back
          </button>
          <div className="flex items-center gap-3 shrink-0">
            <p className="hidden sm:inline-flex items-center gap-1.5 text-xs font-semibold text-[#0B2545]">
              <ShieldCheck className="w-4 h-4 text-[#F42E79]" aria-hidden="true" />
              Verified Case · {medCase.caseCode}
            </p>
            <NotificationBell onNavigate={onNavigate} />
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-10">
        {recorded && (
          <div
            className={`mb-6 rounded-xl p-5 flex items-start gap-3 border ${
              recorded.autoVerified
                ? 'bg-[#F0F7FF] border-[#0F62FE]'
                : 'bg-[#F0F7FF] border-[#F42E79]'
            }`}
          >
            {recorded.autoVerified ? (
              <CheckCircle2 className="w-5 h-5 text-[#0B2545] shrink-0 mt-0.5" aria-hidden="true" />
            ) : (
              <Clock className="w-5 h-5 text-[#0B2545] shrink-0 mt-0.5" aria-hidden="true" />
            )}
            <div>
              <h2
                className={`text-sm font-bold ${
                  recorded.autoVerified ? 'text-[#0B2545]' : 'text-[#0B2545]'
                }`}
              >
                {recorded.autoVerified
                  ? recorded.caseFunded
                    ? 'Payment Verified — Goal Fully Funded!'
                    : 'Payment Verified & Remaining Amount Reduced Automatically'
                  : 'Contribution Reference Recorded'}
              </h2>
              <p
                className={`text-sm mt-1 ${
                  recorded.autoVerified ? 'text-[#0B2545]/90' : 'text-[#0B2545]/90'
                }`}
              >
                {recorded.autoVerified ? (
                  <>
                    Your screenshot payment of{' '}
                    <strong className="tabular-nums">{formatAmount(recorded.amount)}</strong> (UTR:{' '}
                    <strong className="tabular-nums">{recorded.ref}</strong>) was verified
                    automatically by the system.{' '}
                    <strong className="tabular-nums">{formatAmount(recorded.appliedAmount)}</strong>{' '}
                    has been deducted from the required amount. Updated remaining balance:{' '}
                    <strong className="tabular-nums">{formatAmount(recorded.newRemaining)}</strong>.
                  </>
                ) : (
                  <>
                    Your payment reference of{' '}
                    <strong className="tabular-nums">{formatAmount(recorded.amount)}</strong> (Ref:{' '}
                    <strong className="tabular-nums">{recorded.ref}</strong>) has been logged. To
                    deduct from the remaining amount automatically right away, upload a clear paid
                    UPI screenshot showing the amount and UTR number.
                  </>
                )}
              </p>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Column: Case Summary & QR Code */}
          <section className="ff-reveal lg:col-span-5 bg-white border border-[#D6E4F5] rounded-2xl p-6 flex flex-col gap-5">
            <div className="border-b border-[#B9D0EC] pb-4">
              <p className="text-xs font-semibold text-[#F42E79]">
                Verified Case ID: {medCase.caseCode} ·{' '}
                {getMedicalFundSectionLabel(medCase.requestedAmount)}
              </p>
              <h1 className="text-2xl font-bold text-[#0B2545] mt-1">{medCase.patientName}</h1>
              <p className="text-sm text-[#4A6587] mt-1">
                {medCase.condition} · {medCase.hospitalName}
              </p>
              {medCase.verifiedEmail && (
                <p className="text-xs text-[#0B2545] mt-2 break-all">
                  <span className="font-semibold text-[#0B2545]">
                    Verified Requester Email (
                    {medCase.emailVerificationMethod === 'otp' ? 'OTP Verified' : 'Verified'}):
                  </span>{' '}
                  {medCase.verifiedEmail}
                </p>
              )}
              {medCase.phoneVerified && medCase.verifiedPhone && (
                <p className="text-xs text-[#0B2545] mt-1 tabular-nums">
                  <span className="font-semibold text-[#0B2545]">
                    Verified Mobile (OTP Verified):
                  </span>{' '}
                  {medCase.verifiedPhone}
                </p>
              )}
              {(() => {
                const deadlineMs = getMedicalDeadlineMs(medCase);
                const deadlineShort = formatMedicalDeadlineShort(medCase, nowMs);
                if (!deadlineShort) return null;
                const near = isMedicalNearDeadline(medCase, nowMs);
                return (
                  <p
                    className={`inline-flex items-center gap-1.5 text-xs mt-2 tabular-nums ${
                      near ? 'font-semibold text-[#F42E79]' : 'text-[#28466E]'
                    }`}
                  >
                    <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>
                      {deadlineShort}
                      {deadlineMs ? ` · closes ${formatMedicalDeadlineDate(deadlineMs)}` : ''}
                    </span>
                  </p>
                );
              })()}
            </div>

            <div className="grid grid-cols-3 gap-2.5 bg-[#F0F7FF] rounded-lg p-4">
              <div>
                <p className="text-[11px] text-[#4A6587]">Required</p>
                <p className="text-sm font-bold text-[#0B2545] tabular-nums mt-0.5">
                  {formatAmount(medCase.requestedAmount)}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-[#4A6587]">Received</p>
                <p className="text-sm font-bold text-[#0B2545] tabular-nums mt-0.5">
                  {formatAmount(medCase.raisedAmount)}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-[#4A6587]">Remaining</p>
                <p className="text-sm font-bold text-[#F42E79] tabular-nums mt-0.5">
                  {formatAmount(remaining)}
                </p>
              </div>
            </div>

            {/* Approved Payment QR Code */}
            <div className="bg-[#F0F7FF] border border-[#FBCFE8] rounded-2xl p-6 flex flex-col items-center text-center gap-4">
              <p className="text-xs font-semibold text-[#0B2545]">Scan Approved UPI QR Code</p>
              <button
                type="button"
                onClick={() => setQrModalOpen(true)}
                aria-label="Open larger UPI QR code to scan"
                className="group relative bg-white p-3.5 rounded-xl border border-[#B9D0EC] hover:border-[#F42E79] transition-colors cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#F42E79]/40"
              >
                {uploadedQrDoc ? (
                  <img
                    src={uploadedQrDoc.dataUrl}
                    alt={`Uploaded UPI Payment QR Code for ${medCase.patientName}`}
                    className="w-[188px] h-[188px] object-contain"
                  />
                ) : (
                  <QrCodeSvg
                    value={upiUri}
                    size={188}
                    ariaLabel={`Verified UPI Payment QR Code for ${medCase.patientName}`}
                  />
                )}
                <span className="mt-2 inline-flex items-center justify-center gap-1.5 text-[11px] font-semibold text-[#F42E79] group-hover:text-[#0B2545]">
                  <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
                  Tap to enlarge &amp; scan
                </span>
              </button>
              <div className="w-full flex items-center gap-2">
                <a
                  href={upiUri}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#F42E79] text-white text-xs font-semibold hover:bg-[#D11D64] transition-colors whitespace-nowrap"
                >
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  Open UPI App
                </a>
                <button
                  type="button"
                  onClick={() => setQrModalOpen(true)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-[#B9D0EC] bg-white text-[#0B2545] text-xs font-semibold hover:bg-[#ECF4FF] transition-colors whitespace-nowrap cursor-pointer"
                >
                  <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
                  View Larger
                </button>
              </div>
              <div className="w-full bg-white rounded-lg border border-[#B9D0EC] px-3 py-2 flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[#0B2545] tabular-nums truncate">
                  {medCase.upiId}
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopyUpi()}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#F42E79] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Copy UPI
                    </>
                  )}
                </button>
              </div>
              <p className="text-xs text-[#0B2545]/90 leading-relaxed">
                Direct Transfer Notice: Funds are transferred directly to the verified recipient&apos;s
                account. Food-Fund Donation does not hold donor funds.
              </p>
            </div>

            <div className="pt-3 border-t border-[#B9D0EC]">
              <MedicalDocumentsViewer
                docs={sharedDocs}
                loading={docsLoading}
                includeQr={false}
                title="Submitted Medical Documents (Review Before Donating)"
              />
            </div>
          </section>

          {/* Right Column: Instructions & Auto-Verifying Screenshot Form */}
          <section className="ff-reveal-1 lg:col-span-7 bg-white border border-[#D6E4F5] rounded-2xl p-6 lg:p-8 flex flex-col gap-6">
            <div>
              <h2 className="text-2xl font-bold text-[#0B2545]">Complete Your Contribution</h2>
              <p className="text-sm text-[#4A6587] mt-1 leading-relaxed">
                Pay using any UPI app (GPay, PhonePe, Paytm, BHIM), then upload your payment
                confirmation screenshot. To prevent fake entries, the amount cannot be typed
                manually—the system reads the paid amount and UTR directly from your screenshot and
                reduces the remaining goal automatically.
              </p>
            </div>

            <ol className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <li className="bg-[#F0F7FF] rounded-lg p-3.5">
                <p className="text-xs font-semibold text-[#0B2545]">01. Pay via UPI</p>
                <p className="text-xs text-[#0B2545] mt-1">Scan the QR and verify recipient name.</p>
              </li>
              <li className="bg-[#F0F7FF] rounded-lg p-3.5">
                <p className="text-xs font-semibold text-[#0B2545]">02. Upload Screenshot</p>
                <p className="text-xs text-[#0B2545] mt-1">Amount, UTR &amp; status are read right away.</p>
              </li>
              <li className="bg-[#F0F7FF] rounded-lg p-3.5">
                <p className="text-xs font-semibold text-[#0B2545]">03. Instant Reduction</p>
                <p className="text-xs text-[#0B2545] mt-1">Goal reduces automatically—no extra click.</p>
              </li>
            </ol>

            {isFullyFunded ? (
              <div className="rounded-xl border border-[#0F62FE] bg-[#F0F7FF] p-6 text-center flex flex-col gap-2">
                <CheckCircle2 className="w-7 h-7 text-[#0B2545] mx-auto" aria-hidden="true" />
                <h3 className="text-base font-bold text-[#0B2545]">
                  This medical fund request is fully funded
                </h3>
                <p className="text-sm text-[#28466E]">
                  The required amount of {formatAmount(medCase.requestedAmount)} has been reached.
                  Thank you to every donor who contributed.
                </p>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
                {/* Optional Donor Mobile Number */}
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="donor-phone" className="text-xs font-semibold text-[#0B2545]">
                    Your Mobile Number <span className="font-normal text-[#4A6587]">(Optional)</span>
                  </label>
                  <input
                    id="donor-phone"
                    type="tel"
                    inputMode="tel"
                    maxLength={30}
                    placeholder="e.g. +91 98765 43210"
                    value={donorPhone}
                    onChange={(e) => setDonorPhone(e.target.value)}
                    className="w-full rounded-lg border border-[#B9D0EC] bg-white px-3.5 py-2 text-sm text-[#0B2545]"
                  />
                  <p className="text-[11px] text-[#4A6587]">
                    Shared privately only with this fund requester and admin alongside your name, email, donated amount, and UTR.
                  </p>
                </div>

                {/* Payment Screenshot Upload & Auto-Verification */}
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#0B2545]">
                      Upload Payment Screenshot (Auto-Reduces Immediately on Upload)
                    </span>
                    {screenshotDataUrl && !scanning && (
                      <button
                        type="button"
                        onClick={() => {
                          const seq = ++uploadSeqRef.current;
                          void runScreenshotScanAndAutoReduce(
                            screenshotDataUrl,
                            screenshotName,
                            seq,
                            true
                          );
                        }}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#0B2545] hover:underline cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                        Re-scan &amp; Reduce
                      </button>
                    )}
                  </div>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={(e) => void handleScreenshotChange(e)}
                    className="sr-only"
                  />

                  {!screenshotDataUrl ? (
                    <button
                      type="button"
                      disabled={scanStage === 'compressing'}
                      onClick={() => fileInputRef.current?.click()}
                      className="w-full rounded-xl border border-dashed border-[#F42E79]/60 bg-[#F0F7FF]/60 hover:bg-[#ECF4FF] px-4 py-6 flex flex-col items-center justify-center gap-2 text-center transition-colors cursor-pointer disabled:opacity-75"
                    >
                      {scanStage === 'compressing' ? (
                        <Loader2 className="w-6 h-6 text-[#0B2545] animate-spin" aria-hidden="true" />
                      ) : (
                        <ImagePlus className="w-6 h-6 text-[#F42E79]" aria-hidden="true" />
                      )}
                      <span className="text-sm font-semibold text-[#0B2545]">
                        {scanStage === 'compressing'
                          ? 'Preparing Payment Screenshot...'
                          : 'Select Payment Confirmation Screenshot'}
                      </span>
                      <span className="text-xs text-[#4A6587]">
                        JPG, PNG, or WebP from GPay, PhonePe, Paytm, or BHIM
                      </span>
                    </button>
                  ) : (
                    <div className="rounded-xl border border-[#B9D0EC] bg-[#F0F7FF] p-4 flex flex-col sm:flex-row gap-4 items-start">
                      <img
                        src={screenshotDataUrl}
                        alt="Uploaded payment screenshot preview"
                        className="w-28 h-36 object-cover rounded-lg border border-[#B9D0EC] bg-white shrink-0"
                      />
                      <div className="flex-1 min-w-0 flex flex-col gap-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-[#0B2545] truncate">
                              {screenshotName}
                            </p>
                            {scanning && (
                              <div className="mt-1.5 flex flex-col gap-1.5">
                                <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0B2545]">
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                                  {scanStage === 'compressing'
                                    ? 'Preparing screenshot...'
                                    : scanStage === 'scanning'
                                    ? 'Reading amount, UTR & status...'
                                    : verification?.extractedAmount
                                    ? `Verified ${formatAmount(verification.extractedAmount)} — updating balance...`
                                    : 'Verified! Reducing remaining amount now...'}
                                </p>
                                <div className="flex items-center gap-1.5">
                                  <span
                                    className={`h-1.5 flex-1 rounded-full ${
                                      scanStage === 'compressing' ||
                                      scanStage === 'scanning' ||
                                      scanStage === 'reducing'
                                        ? 'bg-[#0F62FE]'
                                        : 'bg-[#F0F7FF]'
                                    }`}
                                  />
                                  <span
                                    className={`h-1.5 flex-1 rounded-full ${
                                      scanStage === 'scanning' || scanStage === 'reducing'
                                        ? 'bg-[#0F62FE]'
                                        : 'bg-[#F0F7FF]'
                                    }`}
                                  />
                                  <span
                                    className={`h-1.5 flex-1 rounded-full ${
                                      scanStage === 'reducing' ? 'bg-[#0F62FE]' : 'bg-[#F0F7FF]'
                                    }`}
                                  />
                                </div>
                              </div>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={handleRemoveScreenshot}
                            aria-label="Remove screenshot"
                            className="inline-flex items-center gap-1 text-xs font-medium text-[#F42E79] hover:underline shrink-0 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            Remove
                          </button>
                        </div>

                        {scanError && (
                          <div className="rounded-lg border border-[#F42E79] bg-[#F0F7FF] p-3 text-xs text-[#0B2545]">
                            {scanError}
                          </div>
                        )}

                        {verification && !scanning && (
                          <div
                            className={`rounded-lg border p-3 text-xs flex flex-col gap-1.5 ${
                              willAutoReduce
                                ? 'border-[#0F62FE]/40 bg-[#F0F7FF] text-[#0B2545]'
                                : 'border-[#F42E79] bg-[#F0F7FF] text-[#0B2545]'
                            }`}
                          >
                            <p className="font-bold flex items-center gap-1.5">
                              {willAutoReduce ? (
                                <>
                                  <CheckCircle2 className="w-4 h-4 text-[#0B2545] shrink-0" />
                                  Screenshot Verified — Ready to Deduct Automatically
                                </>
                              ) : (
                                <>
                                  <AlertTriangle className="w-4 h-4 text-[#F42E79] shrink-0" />
                                  Could Not Auto-Verify — Please Upload a Clearer Screenshot
                                </>
                              )}
                            </p>
                            <p className="leading-relaxed">{verification.summary}</p>
                            <dl className="grid grid-cols-2 gap-x-3 gap-y-1 pt-1 border-t border-current/15 tabular-nums">
                              <div>
                                <dt className="opacity-75">Status</dt>
                                <dd className="font-semibold capitalize">
                                  {verification.paymentStatus}
                                </dd>
                              </div>
                              <div>
                                <dt className="opacity-75">Detected Amount</dt>
                                <dd className="font-semibold">
                                  {verification.extractedAmount
                                    ? formatAmount(verification.extractedAmount)
                                    : 'Not found'}
                                </dd>
                              </div>
                              <div>
                                <dt className="opacity-75">UTR / Reference</dt>
                                <dd className="font-semibold break-all">
                                  {verification.utrRef || 'Not found'}
                                </dd>
                              </div>
                              <div>
                                <dt className="opacity-75">Recipient UPI</dt>
                                <dd className="font-semibold break-all">
                                  {verification.recipientUpiId || 'Not visible'}
                                  {verification.upiCheck === 'match'
                                    ? ' (Matched)'
                                    : verification.upiCheck === 'mismatch'
                                    ? ' (Mismatch)'
                                    : ''}
                                </dd>
                              </div>
                            </dl>
                            {willAutoReduce && (
                              <p className="pt-1 border-t border-[#B9D0EC] font-semibold">
                                Deduction preview: {formatAmount(previewDeduction)} will be reduced
                                from {formatAmount(remaining)} → New remaining:{' '}
                                {formatAmount(previewRemainingAfter)}
                                {previewRemainingAfter === 0 ? ' (Fully Funded)' : ''}
                              </p>
                            )}
                            {!willAutoReduce && verification.issues.length > 0 && (
                              <ul className="list-disc pl-4 pt-1 space-y-0.5">
                                {verification.issues.map((issue, idx) => (
                                  <li key={idx}>{issue}</li>
                                ))}
                              </ul>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                <div className="rounded-xl border border-[#B9D0EC] bg-[#F0F7FF] p-4 flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#0B2545]">
                      Verified Amount &amp; UTR (Read From Screenshot Only)
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#4A6587]">
                      <Lock className="w-3 h-3" aria-hidden="true" />
                      Manual entry disabled
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm tabular-nums">
                    <div className="rounded-lg border border-[#B9D0EC] bg-white px-3.5 py-2.5">
                      <p className="text-[11px] text-[#4A6587]">
                        Contribution Amount ({currency.symbol.trim()})
                      </p>
                      <p className="font-semibold text-[#0B2545] mt-0.5">
                        {willAutoReduce && verification?.extractedAmount
                          ? formatAmount(verification.extractedAmount)
                          : 'Detected automatically from screenshot'}
                      </p>
                    </div>
                    <div className="rounded-lg border border-[#B9D0EC] bg-white px-3.5 py-2.5">
                      <p className="text-[11px] text-[#4A6587]">
                        Transaction Reference / UTR
                      </p>
                      <p className="font-semibold text-[#0B2545] mt-0.5 break-all">
                        {willAutoReduce && verification?.utrRef
                          ? verification.utrRef
                          : 'Detected automatically from screenshot'}
                      </p>
                    </div>
                  </div>
                  <p className="text-[11px] text-[#4A6587]">
                    To prevent fraud, only the exact completed amount shown on your payment
                    screenshot is deducted from the required fund.
                  </p>
                </div>

                {errorMsg && (
                  <p role="alert" className="text-xs font-medium text-[#F42E79]">
                    {errorMsg}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting || scanning || !willAutoReduce}
                  className={`ff-btn mt-2 w-full px-6 py-3 rounded-lg text-white text-sm font-semibold cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                    willAutoReduce
                      ? 'bg-[#0F62FE] hover:bg-[#0A4EC4]'
                      : 'bg-[#F42E79]/45'
                  }`}
                >
                  {scanning
                    ? scanStage === 'compressing'
                      ? 'Preparing Screenshot...'
                      : scanStage === 'scanning'
                      ? 'Scanning Payment Screenshot...'
                      : 'Reducing Remaining Amount...'
                    : submitting
                    ? 'Verifying & Reducing Balance...'
                    : willAutoReduce
                    ? `Verify & Reduce ${formatAmount(previewDeduction)} From Screenshot`
                    : 'Upload Payment Screenshot to Verify & Reduce'}
                </button>
              </form>
            )}
          </section>
        </div>
      </main>

      {/* Enlarged UPI QR Code Modal */}
      {qrModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`UPI Payment QR Code for ${medCase.patientName}`}
          className="fixed inset-0 z-50 bg-[#0B2545]/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setQrModalOpen(false)}
        >
          <div
            className="w-full max-w-md bg-white rounded-2xl p-6 flex flex-col items-center gap-4 border border-[#B9D0EC]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-full flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#F42E79]">
                  Verified Case · {medCase.caseCode}
                </p>
                <h2 className="text-lg font-bold text-[#0B2545] truncate">
                  {medCase.patientName}
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close enlarged QR code"
                onClick={() => setQrModalOpen(false)}
                className="w-9 h-9 rounded-lg border border-[#B9D0EC] bg-[#F0F7FF] text-[#0B2545] flex items-center justify-center hover:bg-[#ECF4FF] shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="w-full bg-white rounded-xl border border-[#B9D0EC] p-4 flex items-center justify-center">
              {uploadedQrDoc ? (
                <img
                  src={uploadedQrDoc.dataUrl}
                  alt={`Enlarged UPI Payment QR Code for ${medCase.patientName}`}
                  className="w-full max-w-[320px] max-h-[55vh] object-contain"
                />
              ) : (
                <QrCodeSvg
                  value={upiUri}
                  size={300}
                  ariaLabel={`Enlarged Verified UPI Payment QR Code for ${medCase.patientName}`}
                />
              )}
            </div>

            <div className="w-full bg-[#F0F7FF] rounded-lg border border-[#B9D0EC] px-3.5 py-2.5 flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#0B2545] tabular-nums truncate">
                {medCase.upiId}
              </span>
              <button
                type="button"
                onClick={() => void handleCopyUpi()}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#F42E79] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    Copy UPI
                  </>
                )}
              </button>
            </div>

            <div className="w-full flex flex-wrap items-center gap-2.5">
              <a
                href={upiUri}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#F42E79] text-white text-sm font-semibold hover:bg-[#D11D64] transition-colors whitespace-nowrap"
              >
                <ExternalLink className="w-4 h-4" aria-hidden="true" />
                Open UPI App
              </a>
              {uploadedQrDoc && (
                <a
                  href={uploadedQrDoc.dataUrl}
                  download={uploadedQrDoc.fileName || `upi-qr-${medCase.caseCode}.png`}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg border border-[#B9D0EC] bg-white text-[#0B2545] text-sm font-semibold hover:bg-[#ECF4FF] transition-colors whitespace-nowrap"
                >
                  <Download className="w-4 h-4" aria-hidden="true" />
                  Save QR
                </a>
              )}
            </div>

            <p className="text-[11px] text-[#4A6587] text-center leading-relaxed">
              Scan this code from any UPI app (GPay, PhonePe, Paytm, BHIM), then upload your payment
              screenshot to deduct the amount automatically.
            </p>
          </div>
        </div>
      )}

      {/* Thank You Confirmation Modal */}
      {thankYouModalOpen && recorded && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="thank-you-title"
          className="fixed inset-0 z-50 bg-[#0B2545]/70 flex items-center justify-center p-4"
          onClick={() => setThankYouModalOpen(false)}
        >
          <div
            className="w-full max-w-md bg-white rounded-2xl p-6 sm:p-7 flex flex-col items-center text-center gap-4 border border-[#B9D0EC]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-12 h-12 rounded-full bg-[#F0F7FF] text-[#0B2545] flex items-center justify-center">
              <CheckCircle2 className="w-7 h-7" aria-hidden="true" />
            </div>

            <div className="flex flex-col gap-1.5">
              <h2 id="thank-you-title" className="text-xl font-bold text-[#0B2545]">
                Thank you for donating.
              </h2>
              <p className="text-sm text-[#28466E] leading-relaxed">
                {recorded.caseFunded
                  ? `Your verified payment of ${formatAmount(recorded.amount)} has completed this medical fund request.`
                  : `Your payment of ${formatAmount(recorded.amount)} has been verified and deducted from the remaining amount.`}
              </p>
            </div>

            <div className="w-full bg-[#F0F7FF] border border-[#D6E4F5] rounded-xl p-4 grid grid-cols-2 gap-3 text-left text-xs tabular-nums">
              <div>
                <p className="text-[#4A6587]">Amount Deducted</p>
                <p className="font-bold text-[#0B2545] mt-0.5">
                  {formatAmount(recorded.appliedAmount)}
                </p>
              </div>
              <div>
                <p className="text-[#4A6587]">Remaining Balance</p>
                <p className="font-bold text-[#0B2545] mt-0.5">
                  {formatAmount(recorded.newRemaining)}
                </p>
              </div>
              <div className="col-span-2 pt-2 border-t border-[#D6E4F5]">
                <p className="text-[#4A6587]">UTR / Reference</p>
                <p className="font-semibold text-[#0B2545] break-all mt-0.5">{recorded.ref}</p>
              </div>
            </div>

            <div className="w-full flex flex-col sm:flex-row items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setThankYouModalOpen(false)}
                className="w-full sm:flex-1 px-4 py-2.5 rounded-lg bg-[#0F62FE] text-white text-sm font-semibold hover:bg-[#0A4EC4] transition-colors cursor-pointer"
              >
                Done
              </button>
              <button
                type="button"
                onClick={() => {
                  setThankYouModalOpen(false);
                  onNavigate('fund-dashboard');
                }}
                className="w-full sm:flex-1 px-4 py-2.5 rounded-lg border border-[#B9D0EC] bg-white text-[#0B2545] text-sm font-semibold hover:bg-[#ECF4FF] transition-colors cursor-pointer"
              >
                Back to Cases
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
