import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ClipboardCheck,
  Eye,
  Globe,
  Lock,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Utensils,
  X,
} from 'lucide-react';
import { useFoodShare } from '../context/FoodShareContext';
import {
  formatMedicalDeadlineShort,
  getMedicalDeadlineDays,
  getMedicalFundSectionLabel,
  isMedicalNearDeadline,
  isMedicalRequestExpired,
} from '../lib/format';
import { getCountryNameFromCode, resolveRecordCountryCode } from '../lib/currency';
import {
  COUNTRY_DIAL_OPTIONS,
  handlePhoneKeyDown,
  sanitizeDigits,
  validateEmailAddress,
  validatePhoneForCountry,
} from '../lib/phone';
import { ConfirmModal } from '../components/ConfirmModal';
import { CountryCodeSelect } from '../components/CountryCodeSelect';
import { MedicalDocumentsViewer } from '../components/MedicalDocumentsViewer';
import { NotificationBell } from '../components/NotificationBell';
import type {
  Contribution,
  MedicalPrivateDocs,
  MedicalRequest,
  MedicalSharedDoc,
  RoutePath,
} from '../types';

interface AdminVerificationPageProps {
  onNavigate: (route: RoutePath, param?: string) => void;
}

const STATUS_LABEL: Record<string, string> = {
  pending: 'Under Verification',
  approved: 'Approved',
  docs_required: 'Documents Required',
  rejected: 'Rejected',
  funded: 'Funded',
  cancelled: 'Cancelled',
};

export function AdminVerificationPage({ onNavigate }: AdminVerificationPageProps) {
  const {
    firebaseUser,
    profile,
    isAdmin,
    adminLock,
    allMedicalRequests: medicalRequests,
    contributions,
    claimFirstAdmin,
    loadMedicalPrivateDocs,
    loadMedicalSharedDocs,
    decideMedicalRequest,
    verifyContribution,
    clearAllRecords,
    refreshPublicData,
    nowMs,
    countryCode: appCountryCode,
    formatAmount,
  } = useFoodShare();

  const [selectedId, setSelectedId] = useState<string>('');
  const [privateDocs, setPrivateDocs] = useState<MedicalPrivateDocs | null>(null);
  const [sharedDocs, setSharedDocs] = useState<MedicalSharedDoc[]>([]);
  const [docsLoading, setDocsLoading] = useState(false);
  const [sealVerified, setSealVerified] = useState(true);
  const [qrMatched, setQrMatched] = useState(true);
  const [remarks, setRemarks] = useState('');
  const [gateName, setGateName] = useState('');
  const [gateCountryCode, setGateCountryCode] = useState(() => appCountryCode || 'IN');
  const [gateMobile, setGateMobile] = useState('');
  const [gateEmail, setGateEmail] = useState('');
  const [gateError, setGateError] = useState('');
  const [gateBusy, setGateBusy] = useState(false);

  const activeGateCountry =
    COUNTRY_DIAL_OPTIONS.find((c) => c.code === gateCountryCode) || COUNTRY_DIAL_OPTIONS[0];
  const gatePhoneLiveCheck = gateMobile.trim()
    ? validatePhoneForCountry(gateCountryCode, gateMobile)
    : null;

  const [toastMsg, setToastMsg] = useState('');
  const [busyAction, setBusyAction] = useState(false);
  const [clearBusy, setClearBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);
  const [modalAction, setModalAction] = useState<'approved' | 'docs_required' | 'rejected' | null>(
    null
  );
  const [selectedScreenshot, setSelectedScreenshot] = useState<Contribution | null>(null);

  useEffect(() => {
    if (!selectedScreenshot) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedScreenshot(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedScreenshot]);

  // Pick initial pending item or first item, or clear when empty
  useEffect(() => {
    if (!medicalRequests.length) {
      if (selectedId) setSelectedId('');
      return;
    }
    if (selectedId && medicalRequests.some((r) => r.id === selectedId)) return;
    const pendingFirst = medicalRequests.find((r) => r.status === 'pending') || medicalRequests[0];
    setSelectedId(pendingFirst.id);
  }, [medicalRequests, selectedId]);

  const activeCase: MedicalRequest | null =
    medicalRequests.find((r) => r.id === selectedId) || null;

  useEffect(() => {
    if (!activeCase || !isAdmin) return;
    let cancelled = false;
    setSealVerified(activeCase.checklistSealVerified);
    setQrMatched(activeCase.checklistQrMatched);
    setRemarks(activeCase.adminRemarks || '');
    setPrivateDocs(null);
    setSharedDocs([]);
    setDocsLoading(true);
    void loadMedicalPrivateDocs(activeCase).then((res) => {
      if (!cancelled) setPrivateDocs(res);
    });
    void loadMedicalSharedDocs(activeCase)
      .then((docs) => {
        if (!cancelled) setSharedDocs(docs);
      })
      .finally(() => {
        if (!cancelled) setDocsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeCase?.id, isAdmin, loadMedicalPrivateDocs, loadMedicalSharedDocs]);

  const handleGateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setGateError('');

    const cleanName = gateName.trim();
    if (cleanName.length < 2) {
      setGateError('Please enter your Administrator Name (at least 2 characters).');
      return;
    }

    const phoneResult = validatePhoneForCountry(gateCountryCode, gateMobile);
    if (!phoneResult.valid) {
      setGateError(
        phoneResult.error || 'Please enter a valid mobile number for the selected country.'
      );
      return;
    }

    const cleanEmail = gateEmail.trim();
    if (!validateEmailAddress(cleanEmail)) {
      setGateError('Please enter a valid Administrator Email ID.');
      return;
    }

    setGateBusy(true);
    try {
      await claimFirstAdmin({
        name: cleanName,
        phone: phoneResult.formatted,
        email: cleanEmail,
        countryCode: gateCountryCode,
      });
    } catch (err) {
      setGateError(
        err instanceof Error ? err.message : 'Invalid administrator credentials. Access denied.'
      );
    } finally {
      setGateBusy(false);
    }
  };

  const handleConfirmDecision = async () => {
    if (!activeCase || !modalAction) return;
    setBusyAction(true);
    try {
      await decideMedicalRequest(activeCase, modalAction, remarks, sealVerified, qrMatched);
      if (modalAction === 'approved') {
        setToastMsg(
          `${activeCase.caseCode} approved and published to the Medical Fund Donation Dashboard.`
        );
      } else if (modalAction === 'rejected') {
        setToastMsg(`${activeCase.caseCode} rejected and kept hidden from public view.`);
      } else {
        setToastMsg(`Additional documents requested from ${activeCase.patientName}.`);
      }
      setModalAction(null);
    } catch (err) {
      setToastMsg(err instanceof Error ? err.message : 'Unable to save decision.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleVerifyContrib = async (contrib: Contribution, decision: 'verified' | 'rejected') => {
    try {
      await verifyContribution(contrib, decision);
      setToastMsg(
        decision === 'verified'
          ? `Contribution ${contrib.utrRef} verified and added to ${contrib.caseCode}.`
          : `Contribution ${contrib.utrRef} marked rejected.`
      );
    } catch (err) {
      setToastMsg(err instanceof Error ? err.message : 'Could not update contribution.');
    }
  };

  const handleClearAllRecords = async () => {
    setClearBusy(true);
    try {
      const deletedCount = await clearAllRecords();
      setClearConfirmOpen(false);
      setSelectedId('');
      setPrivateDocs(null);
      setSharedDocs([]);
      setToastMsg(
        deletedCount > 0
          ? `Cleared ${deletedCount} previous database records. The application is ready for a fresh launch.`
          : 'No previous records found. The application is already clean.'
      );
    } catch (err) {
      setToastMsg(err instanceof Error ? err.message : 'Could not clear previous records.');
    } finally {
      setClearBusy(false);
    }
  };

  const pendingCount = medicalRequests.filter((r) => r.status === 'pending').length;
  const pendingContribs = contributions.filter((c) => c.status === 'pending');
  const autoVerifiedContribs = contributions.filter(
    (c) => c.status === 'verified' && (c.autoVerified || c.verificationMethod === 'screenshot_auto')
  );

  // Restricted Admin Gate when signed out or non-admin
  if (!firebaseUser || !isAdmin) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-[#F0F7FF] text-[#0B2545]">
        <div className="w-full max-w-md bg-white border border-[#B9D0EC] rounded-xl p-8 flex flex-col gap-5">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => onNavigate('dashboard')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#B9D0EC] bg-white text-[#0B2545] text-xs font-semibold hover:bg-[#ECF4FF] cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              Back
            </button>
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#F42E79] whitespace-nowrap">
              <Lock className="w-3.5 h-3.5" aria-hidden="true" />
              {adminLock ? 'Claimed as Administrator' : 'Unclaimed'}
            </span>
          </div>

          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#0F62FE] text-white flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-[#0B2545]">Administrator Sign In</h1>
              <p className="text-xs text-[#4A6587]">
                {adminLock
                  ? `Claimed by ${adminLock.adminName}.`
                  : 'Authorized Food-Fund Donation verification officers only.'}
              </p>
            </div>
          </div>

          <form onSubmit={handleGateSubmit} className="flex flex-col gap-4" noValidate>
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-[#0B2545]">Administrator Name</span>
              <input
                type="text"
                autoComplete="name"
                required
                placeholder="Enter administrator name"
                value={gateName}
                onChange={(e) => {
                  setGateName(e.target.value);
                  if (gateError) setGateError('');
                }}
                className="w-full rounded-lg border border-[#B9D0EC] bg-white px-3.5 py-2.5 text-sm text-[#0B2545] focus:outline-none focus:border-[#0F62FE]"
              />
            </label>

            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-[#0B2545]">Mobile Number</span>
              <div className="grid grid-cols-12 gap-2">
                <CountryCodeSelect
                  value={gateCountryCode}
                  onChange={(code) => {
                    setGateCountryCode(code);
                    if (gateError) setGateError('');
                  }}
                  ariaLabel="Administrator country code"
                  accent="slate"
                  className="col-span-5"
                />
                <input
                  type="tel"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  autoComplete="tel-national"
                  aria-label="Administrator mobile number"
                  required
                  maxLength={activeGateCountry.maxDigits}
                  placeholder={activeGateCountry.example}
                  value={gateMobile}
                  onKeyDown={handlePhoneKeyDown}
                  onChange={(e) => {
                    const digits = sanitizeDigits(e.target.value).slice(
                      0,
                      activeGateCountry.maxDigits
                    );
                    setGateMobile(digits);
                    if (gateError) setGateError('');
                  }}
                  className="col-span-7 rounded-lg border border-[#B9D0EC] bg-white px-3.5 py-2.5 text-sm text-[#0B2545] tabular-nums focus:outline-none focus:border-[#0F62FE]"
                />
              </div>
              <p
                className={`text-xs ${
                  gatePhoneLiveCheck
                    ? gatePhoneLiveCheck.valid
                      ? 'text-[#0B2545]'
                      : 'text-[#F42E79]'
                    : 'text-[#4A6587]'
                }`}
              >
                {gatePhoneLiveCheck
                  ? gatePhoneLiveCheck.valid
                    ? `Valid ${activeGateCountry.name} number: ${gatePhoneLiveCheck.formatted}`
                    : gatePhoneLiveCheck.error
                  : `${activeGateCountry.name} (${activeGateCountry.dialCode}): ${
                      activeGateCountry.minDigits === activeGateCountry.maxDigits
                        ? `${activeGateCountry.minDigits} digits`
                        : `${activeGateCountry.minDigits}–${activeGateCountry.maxDigits} digits`
                    }, e.g. ${activeGateCountry.example}`}
              </p>
            </div>

            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-[#0B2545]">Email ID</span>
              <input
                type="email"
                autoComplete="email"
                required
                placeholder="admin@example.com"
                value={gateEmail}
                onChange={(e) => {
                  setGateEmail(e.target.value);
                  if (gateError) setGateError('');
                }}
                className="w-full rounded-lg border border-[#B9D0EC] bg-white px-3.5 py-2.5 text-sm text-[#0B2545] focus:outline-none focus:border-[#0F62FE]"
              />
            </label>

            {gateError && (
              <p role="alert" className="text-xs font-medium text-[#F42E79]">
                {gateError}
              </p>
            )}

            <button
              type="submit"
              disabled={gateBusy}
              className="w-full px-5 py-3 rounded-lg bg-[#0F62FE] text-white text-sm font-semibold hover:bg-[#0A4EC4] cursor-pointer disabled:opacity-60 whitespace-nowrap"
            >
              {gateBusy
                ? 'Verifying...'
                : adminLock
                ? 'Continue with Google as Admin'
                : 'Claim & Continue with Google'}
            </button>
          </form>

          <p className="text-xs text-[#0B2545] leading-relaxed bg-[#F0F7FF] rounded-lg p-3.5">
            {adminLock
              ? `This portal remains marked as Claimed as Administrator even after sign-out. To sign back in as Administrator, use the exact same Google account used during the first administrator login.`
              : 'No administrator is registered yet. The first Google account to sign in here will be permanently claimed as the sole Food-Fund Donation Administrator.'}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-[#F0F7FF] text-[#0B2545]">
      {/* Dark Slate Admin Sidebar */}
      <aside className="w-full lg:w-64 bg-[#0B2545] text-white shrink-0 lg:min-h-screen flex flex-col justify-between">
        <div className="p-6 flex flex-col gap-6">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#0F62FE] text-white flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <span className="text-base font-bold text-white block leading-tight">
                Food-Fund Donation Admin
              </span>
              <span className="text-xs text-[#BFDBFE]">Governance Portal</span>
            </div>
          </div>

          <nav className="flex lg:flex-col gap-1 overflow-x-auto" aria-label="Administrator Navigation">
            <button
              type="button"
              onClick={() => onNavigate('admin')}
              className="flex items-center gap-3 px-3.5 py-2.5 rounded-lg bg-[#F42E79] text-white text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ClipboardCheck className="w-4 h-4" aria-hidden="true" />
              Medical Verification
            </button>
            <button
              type="button"
              onClick={() => onNavigate('fund-dashboard')}
              className="flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-white/90 hover:bg-white/10 text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Globe className="w-4 h-4" aria-hidden="true" />
              Public Fund Board
            </button>
            <button
              type="button"
              onClick={() => onNavigate('available-food')}
              className="flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-white/90 hover:bg-white/10 text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Utensils className="w-4 h-4" aria-hidden="true" />
              Food Listings
            </button>
            <button
              type="button"
              onClick={() => onNavigate('dashboard')}
              className="flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-white/90 hover:bg-white/10 text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
              Exit Admin
            </button>
          </nav>
        </div>

        <div className="hidden lg:block p-6 border-t border-white/15">
          <p className="text-sm font-semibold text-white truncate">
            {profile?.name || 'Administrator'}
          </p>
          <p className="text-xs text-[#BFDBFE] truncate">Chief Verification Officer</p>
        </div>
      </aside>

      {/* Main Admin Workspace */}
      <main className="flex-1 p-6 lg:p-10 max-w-7xl w-full flex flex-col gap-6">
        <div className="flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => onNavigate('dashboard')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#B9D0EC] bg-white text-[#0B2545] text-xs font-semibold hover:bg-[#ECF4FF] cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            Back
          </button>
          <NotificationBell onNavigate={onNavigate} />
        </div>

        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-[#0B2545]">
              Medical Request Verification
            </h1>
            <p className="text-sm text-[#0B2545] mt-1">
              Review medical certificates, hospital estimates, and QR codes. Pending requests appear marked Awaiting Verification; donations unlock upon approval.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-sm font-semibold text-[#F42E79] tabular-nums">
              {pendingCount} pending verification
            </span>
            <button
              type="button"
              disabled={refreshing}
              onClick={() => {
                setRefreshing(true);
                void refreshPublicData().finally(() => setRefreshing(false));
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#B9D0EC] bg-white text-[#0B2545] text-xs font-semibold hover:bg-[#ECF4FF] cursor-pointer disabled:opacity-60 whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
              Refresh
            </button>
            <button
              type="button"
              disabled={clearBusy}
              onClick={() => setClearConfirmOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#FBCFE8] bg-white text-[#F42E79] text-xs font-semibold hover:bg-[#ECF4FF] cursor-pointer disabled:opacity-60 whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              {clearBusy ? 'Clearing...' : 'Clear All Records'}
            </button>
          </div>
        </header>

        {toastMsg && (
          <div className="bg-[#F0F7FF] border border-[#0F62FE] rounded-xl p-4 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="w-5 h-5 text-[#0B2545] shrink-0" aria-hidden="true" />
              <p className="text-sm text-[#0B2545]">{toastMsg}</p>
            </div>
            <button
              type="button"
              onClick={() => setToastMsg('')}
              className="text-xs font-semibold text-[#0B2545] hover:underline shrink-0 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Incoming Applications Table */}
        <section className="bg-white border border-[#B9D0EC] rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-[#F0F7FF] border-b border-[#B9D0EC]">
                <tr className="text-xs font-semibold text-[#0B2545]">
                  <th scope="col" className="px-4 py-3">Request ID</th>
                  <th scope="col" className="px-4 py-3">Applicant Name</th>
                  <th scope="col" className="px-4 py-3">Country</th>
                  <th scope="col" className="px-4 py-3">Medical Condition</th>
                  <th scope="col" className="px-4 py-3 text-right">Requested</th>
                  <th scope="col" className="px-4 py-3">Deadline</th>
                  <th scope="col" className="px-4 py-3">Status</th>
                  <th scope="col" className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D6E4F5] text-sm">
                {medicalRequests.map((req) => {
                  const isSelected = req.id === selectedId;
                  const expired = isMedicalRequestExpired(req, nowMs);
                  const near = isMedicalNearDeadline(req, nowMs);
                  const deadlineLabel = formatMedicalDeadlineShort(req, nowMs);
                  const windowDays = getMedicalDeadlineDays(req.requestedAmount);
                  const reqCountry = resolveRecordCountryCode(req);
                  return (
                    <tr
                      key={req.id}
                      onClick={() => setSelectedId(req.id)}
                      className={`cursor-pointer transition-colors ${
                        isSelected ? 'bg-[#F0F7FF]/50' : 'hover:bg-[#ECF4FF]'
                      }`}
                    >
                      <td className="px-4 py-3 text-[#0B2545] font-medium tabular-nums whitespace-nowrap">
                        {req.caseCode}
                      </td>
                      <td className="px-4 py-3 text-[#0B2545] font-semibold whitespace-nowrap">
                        {req.patientName}
                      </td>
                      <td className="px-4 py-3 text-[#0B2545] text-xs whitespace-nowrap">
                        {getCountryNameFromCode(reqCountry)} ({reqCountry})
                      </td>
                      <td className="px-4 py-3 text-[#0B2545]">{req.condition}</td>
                      <td className="px-4 py-3 text-[#0B2545] text-right tabular-nums whitespace-nowrap">
                        <div>{formatAmount(req.requestedAmount)}</div>
                        <div className="text-[11px] font-medium text-[#28466E]">
                          {getMedicalFundSectionLabel(req.requestedAmount)}
                        </div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`text-xs tabular-nums ${
                            expired
                              ? 'font-semibold text-[#F42E79]'
                              : near
                              ? 'font-semibold text-[#F42E79]'
                              : 'text-[#28466E]'
                          }`}
                        >
                          {deadlineLabel || `${windowDays}d window`}
                        </span>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`text-xs font-semibold ${
                            expired
                              ? 'text-[#F42E79]'
                              : req.status === 'approved' || req.status === 'funded'
                              ? 'text-[#0B2545]'
                              : req.status === 'rejected' || req.status === 'cancelled'
                              ? 'text-[#F42E79]'
                              : 'text-[#F42E79]'
                          }`}
                        >
                          {expired ? 'Expired' : STATUS_LABEL[req.status] || req.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        {expired || req.status === 'cancelled' ? (
                          <span className="text-xs font-medium text-[#4A6587]">
                            {req.status === 'cancelled' ? 'Cancelled' : 'Disabled'}
                          </span>
                        ) : req.status === 'approved' || req.status === 'funded' ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onNavigate('qr-donation', req.id);
                            }}
                            className="text-xs font-semibold text-[#F42E79] hover:underline cursor-pointer"
                          >
                            View Live
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedId(req.id);
                            }}
                            className="text-xs font-semibold text-[#0B2545] hover:underline cursor-pointer"
                          >
                            {isSelected ? 'Reviewing' : 'Review'}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        {/* Active Review Panel */}
        {activeCase && (
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 bg-white border border-[#B9D0EC] rounded-xl p-6 flex flex-col gap-5">
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#B9D0EC] pb-4">
                <div>
                  <h2 className="text-lg font-bold text-[#0B2545]">
                    Application Review: {activeCase.caseCode}
                  </h2>
                  <p className="text-xs text-[#4A6587] mt-0.5">
                    {activeCase.submittedLabel || 'Submitted'} ·{' '}
                    {getMedicalFundSectionLabel(activeCase.requestedAmount)} ·{' '}
                    {activeCase.hospitalName}
                    {(() => {
                      const lbl = formatMedicalDeadlineShort(activeCase, nowMs);
                      const days = getMedicalDeadlineDays(activeCase.requestedAmount);
                      return lbl ? ` · ${lbl} (${days}d window)` : '';
                    })()}
                  </p>
                </div>
                <span className="text-xs font-semibold text-[#4A6587]">Private admin view</span>
              </div>

              <MedicalDocumentsViewer
                docs={sharedDocs}
                loading={docsLoading}
                title="Submitted Document Images & Payment QR (Review Before Verifying)"
                emptyLabel="No uploaded document images were attached to this request."
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[#B9D0EC]">
                <div className="bg-[#F0F7FF] rounded-lg p-4">
                  <p className="text-xs font-semibold text-[#0B2545]">Hospital, Estimate &amp; UPI</p>
                  <p className="text-sm font-semibold text-[#0B2545] mt-1 tabular-nums">
                    Est. total: {formatAmount(activeCase.estimatedExpenses)}
                  </p>
                  <p className="text-xs text-[#4A6587] mt-1">
                    {activeCase.doctorName ? `Attending: ${activeCase.doctorName}` : 'Doctor listed on estimate'}
                  </p>
                  <p className="text-xs text-[#4A6587] mt-1 tabular-nums break-all">
                    UPI ID: {activeCase.upiId}
                  </p>
                </div>
                <div className="bg-[#F0F7FF] rounded-lg p-4">
                  <p className="text-xs font-semibold text-[#0B2545]">Private Applicant Contact</p>
                  <p className="text-sm font-medium text-[#0B2545] mt-1 tabular-nums">
                    {privateDocs?.phone || 'Restricted'}
                  </p>
                  {((activeCase.phoneVerified && activeCase.verifiedPhone) ||
                    (privateDocs?.phoneVerified && privateDocs?.verifiedPhone)) && (
                    <p className="text-xs font-semibold text-[#0B2545] mt-1 flex items-center gap-1 tabular-nums">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      Verified Mobile (OTP Verified):{' '}
                      {activeCase.verifiedPhone || privateDocs?.verifiedPhone}
                    </p>
                  )}
                  <p className="text-xs text-[#4A6587] mt-1 break-all">
                    {privateDocs?.verifiedEmail || privateDocs?.email || ''}
                  </p>
                  {privateDocs?.emailVerificationMethod && (
                    <p className="text-xs font-semibold text-[#0B2545] mt-1 flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      {privateDocs.emailVerificationMethod === 'otp'
                        ? 'Email OTP Verified'
                        : 'Google Account Verified'}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex flex-col gap-2 pt-2">
                <h3 className="text-xs font-semibold text-[#0B2545]">Verification Checklist</h3>
                <label className="flex items-center gap-2.5 text-sm text-[#0B2545] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={sealVerified}
                    onChange={(e) => setSealVerified(e.target.checked)}
                    className="rounded border-[#8FC0FA] text-[#0B2545]"
                  />
                  Hospital seal &amp; doctor registration verified
                </label>
                <label className="flex items-center gap-2.5 text-sm text-[#0B2545] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={qrMatched}
                    onChange={(e) => setQrMatched(e.target.checked)}
                    className="rounded border-[#8FC0FA] text-[#0B2545]"
                  />
                  QR payee name matches applicant or hospital
                </label>
              </div>
            </div>

            {/* Decision & Remarks */}
            <div className="lg:col-span-5 bg-white border border-[#B9D0EC] rounded-xl p-6 flex flex-col justify-between gap-5">
              <div className="flex flex-col gap-3">
                <h2 className="text-lg font-bold text-[#0B2545]">Administrator Decision</h2>
                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold text-[#0B2545]">
                    Administrator Remarks
                  </span>
                  <textarea
                    rows={4}
                    placeholder="Record verification notes or reason for rejection..."
                    value={remarks}
                    onChange={(e) => setRemarks(e.target.value)}
                    className="w-full rounded-lg border border-[#B9D0EC] bg-white px-3.5 py-2.5 text-sm text-[#0B2545]"
                  />
                </label>
              </div>

              {activeCase.status === 'cancelled' ? (
                <div className="rounded-lg border border-[#FBCFE8] bg-[#F0F7FF] p-4 text-xs text-[#F42E79] leading-relaxed">
                  This fund request was cancelled by the applicant. Cancellation is strictly reserved for the requester, and this case is hidden from public donations.
                </div>
              ) : (
                <div className="flex flex-col gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setModalAction('approved')}
                    className="w-full px-5 py-2.5 rounded-lg bg-[#0F62FE] text-white text-sm font-semibold hover:bg-[#0A4EC4] transition-colors cursor-pointer"
                  >
                    Approve &amp; Publish Case
                  </button>
                  <button
                    type="button"
                    onClick={() => setModalAction('docs_required')}
                    className="w-full px-5 py-2.5 rounded-lg bg-[#F42E79] text-white text-sm font-semibold hover:bg-[#D11D64] hover:text-white transition-colors cursor-pointer"
                  >
                    Request Additional Documents
                  </button>
                  <button
                    type="button"
                    onClick={() => setModalAction('rejected')}
                    className="w-full px-5 py-2.5 rounded-lg bg-[#F42E79] text-white text-sm font-semibold hover:opacity-90 transition-opacity cursor-pointer"
                  >
                    Reject Request
                  </button>
                </div>
              )}
            </div>
          </section>
        )}

        {/* Pending UPI Contribution Verification Queue */}
        {pendingContribs.length > 0 && (
          <section className="bg-white border border-[#B9D0EC] rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#B9D0EC]">
              <h2 className="text-base font-bold text-[#0B2545]">
                Pending UPI Contributions ({pendingContribs.length})
              </h2>
              <p className="text-xs text-[#4A6587] mt-0.5">
                Confirm UTR references and uploaded payment screenshots against bank statements before verifying.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead className="bg-[#F0F7FF] border-b border-[#B9D0EC] text-xs font-semibold text-[#0B2545]">
                  <tr>
                    <th className="px-4 py-3">Case</th>
                    <th className="px-4 py-3">Donor</th>
                    <th className="px-4 py-3">UTR Reference</th>
                    <th className="px-4 py-3">Screenshot</th>
                    <th className="px-4 py-3 text-right">Amount</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D6E4F5]">
                  {pendingContribs.map((c) => (
                    <tr key={c.id}>
                      <td className="px-4 py-3 font-medium tabular-nums whitespace-nowrap">{c.caseCode}</td>
                      <td className="px-4 py-3">{c.donorName}</td>
                      <td className="px-4 py-3 tabular-nums text-[#0B2545]">{c.utrRef}</td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {c.screenshotDataUrl ? (
                          <button
                            type="button"
                            onClick={() => setSelectedScreenshot(c)}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-[#0B2545] hover:text-[#0B2545] hover:underline cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                            View
                          </button>
                        ) : (
                          <span className="text-xs text-[#4A6587]">None</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold tabular-nums whitespace-nowrap">
                        {formatAmount(c.amount)}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => void handleVerifyContrib(c, 'verified')}
                          className="text-xs font-semibold text-[#0B2545] hover:underline mr-3 cursor-pointer"
                        >
                          Verify
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleVerifyContrib(c, 'rejected')}
                          className="text-xs font-semibold text-[#F42E79] hover:underline cursor-pointer"
                        >
                          Reject
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* Auto-Verified Screenshot Deductions Audit */}
        {autoVerifiedContribs.length > 0 && (
          <section className="bg-white border border-[#B9D0EC] rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#B9D0EC]">
              <h2 className="text-base font-bold text-[#0B2545]">
                Auto-Verified Screenshot Deductions ({autoVerifiedContribs.length})
              </h2>
              <p className="text-xs text-[#4A6587] mt-0.5">
                Payments whose amounts were automatically read from donor screenshots and deducted from the required goal. Inspect screenshots anytime.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead className="bg-[#F0F7FF] border-b border-[#B9D0EC] text-xs font-semibold text-[#0B2545]">
                  <tr>
                    <th className="px-4 py-3">Case</th>
                    <th className="px-4 py-3">Donor</th>
                    <th className="px-4 py-3">UTR Reference</th>
                    <th className="px-4 py-3 text-right">Amount</th>
                    <th className="px-4 py-3">Screenshot</th>
                    <th className="px-4 py-3 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D6E4F5]">
                  {autoVerifiedContribs.map((c) => (
                    <tr key={c.id}>
                      <td className="px-4 py-3 font-medium tabular-nums whitespace-nowrap">{c.caseCode}</td>
                      <td className="px-4 py-3">{c.donorName}</td>
                      <td className="px-4 py-3 tabular-nums text-[#0B2545]">{c.utrRef}</td>
                      <td className="px-4 py-3 text-right font-semibold tabular-nums whitespace-nowrap">
                        {formatAmount(c.amount)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {c.screenshotDataUrl ? (
                          <button
                            type="button"
                            onClick={() => setSelectedScreenshot(c)}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-[#0B2545] hover:text-[#0B2545] hover:underline cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                            View
                          </button>
                        ) : (
                          <span className="text-xs text-[#4A6587]">None</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <span className="text-xs font-semibold text-[#0B2545]">Auto-Verified</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </main>

      <ConfirmModal
        open={modalAction !== null}
        busy={busyAction}
        title={
          modalAction === 'approved'
            ? 'Approve Medical Request?'
            : modalAction === 'rejected'
            ? 'Reject Medical Request?'
            : 'Request Additional Documents?'
        }
        body={
          modalAction === 'approved'
            ? `${activeCase?.caseCode} will be marked Verified, published to the public Fund Donation Dashboard, and its UPI QR page will be enabled.`
            : modalAction === 'rejected'
            ? `${activeCase?.caseCode} will remain hidden from the public dashboard and your remarks will be recorded.`
            : `Applicant ${activeCase?.patientName} will be notified to upload updated medical documents.`
        }
        confirmLabel={
          modalAction === 'approved'
            ? 'Approve & Publish'
            : modalAction === 'rejected'
            ? 'Reject'
            : 'Send Request'
        }
        confirmVariant={
          modalAction === 'approved'
            ? 'primary'
            : modalAction === 'rejected'
            ? 'danger'
            : 'secondary'
        }
        onCancel={() => setModalAction(null)}
        onConfirm={() => void handleConfirmDecision()}
      />

      <ConfirmModal
        open={clearConfirmOpen}
        busy={clearBusy}
        title="Clear All Previous Records?"
        body="This permanently deletes all food donations, medical fund requests, uploaded documents, contributions, used UTR locks, activities, and notifications so the application starts completely fresh. User accounts and administrator access will remain intact."
        confirmLabel="Clear All Records"
        confirmVariant="danger"
        onCancel={() => setClearConfirmOpen(false)}
        onConfirm={() => void handleClearAllRecords()}
      />

      {selectedScreenshot && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Payment screenshot for ${selectedScreenshot.caseCode}`}
          onClick={() => setSelectedScreenshot(null)}
          className="fixed inset-0 z-50 bg-[#0B2545]/65 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[90vh] bg-white rounded-xl border border-[#B9D0EC] overflow-hidden flex flex-col"
          >
            <div className="px-5 py-4 border-b border-[#B9D0EC] flex items-center justify-between gap-4">
              <div>
                <h3 className="text-base font-bold text-[#0B2545]">
                  Payment Screenshot · {selectedScreenshot.caseCode}
                </h3>
                <p className="text-xs text-[#4A6587] mt-0.5">
                  Donor: {selectedScreenshot.donorName} · Recorded: {formatAmount(selectedScreenshot.amount)} · UTR: {selectedScreenshot.utrRef}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close screenshot viewer"
                onClick={() => setSelectedScreenshot(null)}
                className="p-1.5 rounded-lg text-[#0B2545] hover:bg-[#ECF4FF] cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto flex flex-col gap-4">
              {selectedScreenshot.screenshotDataUrl && (
                <div className="bg-[#F0F7FF] border border-[#B9D0EC] rounded-lg p-3 flex items-center justify-center">
                  <img
                    src={selectedScreenshot.screenshotDataUrl}
                    alt={`UPI payment screenshot submitted by ${selectedScreenshot.donorName}`}
                    className="max-h-[55vh] w-auto object-contain rounded"
                  />
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-[#F0F7FF] rounded-lg p-4">
                <div>
                  <span className="font-semibold text-[#0B2545] block">Detected Status</span>
                  <span className="text-[#0B2545] capitalize">
                    {selectedScreenshot.extractedStatus || (selectedScreenshot.autoVerified ? 'success' : 'Not scanned')}
                  </span>
                </div>
                <div>
                  <span className="font-semibold text-[#0B2545] block">Detected Amount</span>
                  <span className="text-[#0B2545] tabular-nums">
                    {typeof selectedScreenshot.extractedAmount === 'number'
                      ? formatAmount(selectedScreenshot.extractedAmount)
                      : 'Not detected'}
                  </span>
                </div>
                <div>
                  <span className="font-semibold text-[#0B2545] block">Detected UTR</span>
                  <span className="text-[#0B2545] tabular-nums break-all">
                    {selectedScreenshot.extractedUtr || selectedScreenshot.utrRef || 'Not detected'}
                  </span>
                </div>
                <div>
                  <span className="font-semibold text-[#0B2545] block">Detected Recipient UPI</span>
                  <span className="text-[#0B2545] break-all">
                    {selectedScreenshot.extractedRecipientUpi || 'Not visible'}
                  </span>
                </div>
                {selectedScreenshot.verificationSummary && (
                  <div className="sm:col-span-2 pt-2 border-t border-[#8FC0FA]/70">
                    <span className="font-semibold text-[#0B2545] block">Scan Summary</span>
                    <span className="text-[#0B2545]">{selectedScreenshot.verificationSummary}</span>
                  </div>
                )}
              </div>
            </div>

            <div className="px-5 py-3 border-t border-[#B9D0EC] flex items-center justify-end gap-2">
              {selectedScreenshot.status === 'pending' && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      const c = selectedScreenshot;
                      setSelectedScreenshot(null);
                      void handleVerifyContrib(c, 'rejected');
                    }}
                    className="px-4 py-2 rounded-lg bg-[#F42E79] text-white text-xs font-semibold hover:opacity-90 cursor-pointer"
                  >
                    Reject
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const c = selectedScreenshot;
                      setSelectedScreenshot(null);
                      void handleVerifyContrib(c, 'verified');
                    }}
                    className="px-4 py-2 rounded-lg bg-[#0F62FE] text-white text-xs font-semibold hover:bg-[#0A4EC4] cursor-pointer"
                  >
                    Verify &amp; Add Amount
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => setSelectedScreenshot(null)}
                className="px-4 py-2 rounded-lg border border-[#B9D0EC] bg-white text-[#0B2545] text-xs font-semibold hover:bg-[#ECF4FF] cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
