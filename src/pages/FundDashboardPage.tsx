import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Clock, Search, ShieldCheck, Trash2, X } from 'lucide-react';
import { useFoodShare } from '../context/FoodShareContext';
import { ConfirmModal } from '../components/ConfirmModal';
import { MedicalDocumentsViewer } from '../components/MedicalDocumentsViewer';
import { NotificationBell } from '../components/NotificationBell';
import { BrandLogo } from '../components/BrandLogo';
import {
  ABOVE_FIVE_LAKHS_DEADLINE_DAYS,
  BELOW_FIVE_LAKHS_DEADLINE_DAYS,
  compareMedicalByDeadline,
  FIVE_LAKHS_INR,
  formatMedicalDeadlineDate,
  formatMedicalDeadlineShort,
  getMedicalDeadlineDays,
  getMedicalDeadlineMs,
  getMedicalFundSection,
  getMedicalFundSectionLabel,
  isMedicalNearDeadline,
} from '../lib/format';
import { getFundThresholdLabel } from '../lib/currency';
import type { MedicalRequest, MedicalSharedDoc, RoutePath } from '../types';

interface FundDashboardPageProps {
  onNavigate: (route: RoutePath, param?: string) => void;
}

export function FundDashboardPage({ onNavigate }: FundDashboardPageProps) {
  const {
    firebaseUser,
    approvedMedicalRequests,
    pendingMedicalRequests,
    cancelMedicalRequest,
    loadMedicalSharedDocs,
    nowMs,
    currency,
    formatAmount,
  } = useFoodShare();
  const thresholdLabel = getFundThresholdLabel(currency, FIVE_LAKHS_INR);
  const thresholdAmountLabel = formatAmount(FIVE_LAKHS_INR);
  const [searchPatient, setSearchPatient] = useState('');
  const [conditionFilter, setConditionFilter] = useState('all');
  const [amountFilter, setAmountFilter] = useState('all');
  const [sortBy, setSortBy] = useState<'deadline' | 'priority' | 'recent'>('deadline');
  const [selectedCaseSnapshot, setSelectedCase] = useState<MedicalRequest | null>(null);
  const selectedCase = useMemo(
    () =>
      selectedCaseSnapshot
        ? approvedMedicalRequests.find((c) => c.id === selectedCaseSnapshot.id) ||
          pendingMedicalRequests.find((c) => c.id === selectedCaseSnapshot.id) ||
          selectedCaseSnapshot
        : null,
    [approvedMedicalRequests, pendingMedicalRequests, selectedCaseSnapshot]
  );
  const [cancelTarget, setCancelTarget] = useState<MedicalRequest | null>(null);
  const [cancelBusy, setCancelBusy] = useState(false);
  const [actionMsg, setActionMsg] = useState('');
  const [actionError, setActionError] = useState('');
  const [docsByCaseId, setDocsByCaseId] = useState<Record<string, MedicalSharedDoc[]>>({});
  const [loadingByCaseId, setLoadingByCaseId] = useState<Record<string, boolean>>({});
  const fetchedIdsRef = useRef<Set<string>>(new Set());
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    const liveCases = [...approvedMedicalRequests, ...pendingMedicalRequests].filter(
      (c) => !c.isSample
    );
    const missing = liveCases.filter((c) => !fetchedIdsRef.current.has(c.id));
    if (missing.length === 0) return;

    for (const c of missing) fetchedIdsRef.current.add(c.id);
    setLoadingByCaseId((prev) => {
      const next = { ...prev };
      for (const c of missing) next[c.id] = true;
      return next;
    });

    for (const medCase of missing) {
      void loadMedicalSharedDocs(medCase)
        .then((docs) => {
          if (mountedRef.current) {
            setDocsByCaseId((prev) => ({ ...prev, [medCase.id]: docs }));
          }
        })
        .finally(() => {
          if (mountedRef.current) {
            setLoadingByCaseId((prev) => ({ ...prev, [medCase.id]: false }));
          }
        });
    }
  }, [approvedMedicalRequests, pendingMedicalRequests, loadMedicalSharedDocs]);

  const stats = useMemo(() => {
    const totalRequested = approvedMedicalRequests.reduce((acc, r) => acc + r.requestedAmount, 0);
    const totalRaised = approvedMedicalRequests.reduce((acc, r) => acc + r.raisedAmount, 0);
    const fundedCount = approvedMedicalRequests.filter(
      (r) => r.status === 'funded' || r.raisedAmount >= r.requestedAmount
    ).length;
    const belowFiveCount = approvedMedicalRequests.filter(
      (r) => getMedicalFundSection(r.requestedAmount) === 'below_5_lakhs'
    ).length;
    const aboveFiveCount = approvedMedicalRequests.length - belowFiveCount;
    return {
      approvedCount: approvedMedicalRequests.length,
      pendingCount: pendingMedicalRequests.length,
      totalRequested,
      totalRaised,
      fundedCount,
      belowFiveCount,
      aboveFiveCount,
    };
  }, [approvedMedicalRequests, pendingMedicalRequests]);

  const filtered = useMemo(() => {
    const q = searchPatient.trim().toLowerCase();
    return approvedMedicalRequests
      .filter((c) => {
        const matchText =
          !q ||
          c.patientName.toLowerCase().includes(q) ||
          c.condition.toLowerCase().includes(q) ||
          c.hospitalName.toLowerCase().includes(q) ||
          c.city.toLowerCase().includes(q);
        const matchCond = conditionFilter === 'all' || c.conditionCategory === conditionFilter;
        const section = getMedicalFundSection(c.requestedAmount);
        const matchAmt =
          amountFilter === 'all' ||
          (amountFilter === 'below5' && section === 'below_5_lakhs') ||
          (amountFilter === 'above5' && section === 'above_5_lakhs');
        return matchText && matchCond && matchAmt;
      })
      .sort((a, b) => {
        if (sortBy === 'priority') {
          return compareMedicalByDeadline(a, b, nowMs, (x, y) => {
            const pctX = x.raisedAmount / Math.max(1, x.requestedAmount);
            const pctY = y.raisedAmount / Math.max(1, y.requestedAmount);
            return pctY - pctX;
          });
        }
        if (sortBy === 'recent') {
          return compareMedicalByDeadline(
            a,
            b,
            nowMs,
            (x, y) => (y.createdAtMs ?? 0) - (x.createdAtMs ?? 0) || y.caseCode.localeCompare(x.caseCode)
          );
        }
        return compareMedicalByDeadline(a, b, nowMs);
      });
  }, [approvedMedicalRequests, searchPatient, conditionFilter, amountFilter, sortBy, nowMs]);

  const belowFiveLakhs = useMemo(
    () => filtered.filter((c) => getMedicalFundSection(c.requestedAmount) === 'below_5_lakhs'),
    [filtered]
  );

  const aboveFiveLakhs = useMemo(
    () => filtered.filter((c) => getMedicalFundSection(c.requestedAmount) === 'above_5_lakhs'),
    [filtered]
  );

  const pendingFiltered = useMemo(() => {
    const q = searchPatient.trim().toLowerCase();
    return pendingMedicalRequests.filter((c) => {
      const matchText =
        !q ||
        c.patientName.toLowerCase().includes(q) ||
        c.condition.toLowerCase().includes(q) ||
        c.hospitalName.toLowerCase().includes(q) ||
        c.city.toLowerCase().includes(q);
      const matchCond = conditionFilter === 'all' || c.conditionCategory === conditionFilter;
      const section = getMedicalFundSection(c.requestedAmount);
      const matchAmt =
        amountFilter === 'all' ||
        (amountFilter === 'below5' && section === 'below_5_lakhs') ||
        (amountFilter === 'above5' && section === 'above_5_lakhs');
      return matchText && matchCond && matchAmt;
    });
  }, [pendingMedicalRequests, searchPatient, conditionFilter, amountFilter]);

  const hasSearchOrConditionFilter =
    searchPatient.trim().length > 0 || conditionFilter !== 'all';

  const sectionCounts = useMemo(() => {
    const q = searchPatient.trim().toLowerCase();
    let below = 0;
    let above = 0;
    for (const c of approvedMedicalRequests) {
      const matchText =
        !q ||
        c.patientName.toLowerCase().includes(q) ||
        c.condition.toLowerCase().includes(q) ||
        c.hospitalName.toLowerCase().includes(q) ||
        c.city.toLowerCase().includes(q);
      const matchCond = conditionFilter === 'all' || c.conditionCategory === conditionFilter;
      if (!matchText || !matchCond) continue;
      if (getMedicalFundSection(c.requestedAmount) === 'below_5_lakhs') below += 1;
      else above += 1;
    }
    return { below, above };
  }, [approvedMedicalRequests, searchPatient, conditionFilter]);

  const jumpToSection = (id: string) => {
    if (amountFilter !== 'all') {
      setAmountFilter('all');
      window.setTimeout(
        () => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
        0
      );
      return;
    }
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const renderCaseCard = (med: MedicalRequest) => {
    const isPending = med.status === 'pending';
    const pct = Math.min(
      100,
      Math.round((med.raisedAmount / Math.max(1, med.requestedAmount)) * 100)
    );
    const remaining = Math.max(0, med.requestedAmount - med.raisedAmount);
    const deadlineMs = getMedicalDeadlineMs(med);
    const deadlineShort = formatMedicalDeadlineShort(med, nowMs);
    const nearDeadline = !isPending && isMedicalNearDeadline(med, nowMs);
    return (
      <article
        key={med.id}
        className={`ff-card bg-white rounded-2xl p-6 flex flex-col justify-between gap-5 ${
          isPending
            ? 'border border-[#F9A8D4] border-l-4 border-l-[#F42E79]'
            : nearDeadline
              ? 'border border-[#F42E79]/45 border-l-4 border-l-[#F42E79]'
              : 'border border-[#D6E4F5]'
        }`}
      >
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1">
            <p className={`text-xs font-semibold ${isPending ? 'text-[#F42E79]' : 'text-[#F42E79]'}`}>
              {isPending
                ? 'Awaiting Verification'
                : med.status === 'funded'
                  ? 'Funded'
                  : 'Verified'}{' '}
              · {med.caseCode}
            </p>
            <h3 className="text-lg font-bold text-[#0B2545]">{med.patientName}</h3>
            <p className="text-xs text-[#28466E]">{med.hospitalName}</p>
          </div>

          <p className="text-sm font-medium text-[#0B2545]">{med.condition}</p>
          <p className="text-xs text-[#28466E]">
            Assistance: {med.assistanceFor} · {med.city}, {med.state}
          </p>
          {deadlineShort && (
            <p
              className={`inline-flex items-center gap-1.5 text-xs tabular-nums ${
                nearDeadline ? 'font-semibold text-[#F42E79]' : 'text-[#28466E]'
              }`}
            >
              <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>
                {nearDeadline ? 'Expiring soon · ' : ''}
                {deadlineShort}
                {deadlineMs ? ` · closes ${formatMedicalDeadlineDate(deadlineMs)}` : ''}
              </span>
            </p>
          )}
          {med.verifiedEmail && (
            <p className="text-xs text-[#0B2545] break-all">
              <span className="font-semibold text-[#0B2545]">
                Verified Email (
                {med.emailVerificationMethod === 'otp' ? 'OTP Verified' : 'Verified'}):
              </span>{' '}
              {med.verifiedEmail}
            </p>
          )}
          {med.phoneVerified && med.verifiedPhone && (
            <p className="text-xs text-[#0B2545] tabular-nums">
              <span className="font-semibold text-[#0B2545]">
                Verified Mobile (OTP Verified):
              </span>{' '}
              {med.verifiedPhone}
            </p>
          )}

          <div className="pt-2 flex flex-col gap-1.5">
            <div className="w-full h-2 rounded-full bg-[#F0F7FF] overflow-hidden">
              <div
                className={`h-full rounded-full ff-progress-fill ${
                  med.status === 'funded' ? 'bg-[#0F62FE]' : 'bg-[#F42E79]'
                }`}
                style={{ width: `${pct}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-xs tabular-nums">
              <span className="text-[#0B2545] font-semibold">
                {formatAmount(med.raisedAmount)} received
              </span>
              <span className="text-[#28466E]">{formatAmount(remaining)} left</span>
            </div>
            <p className="text-xs text-[#28466E] tabular-nums">
              Requested: {formatAmount(med.requestedAmount)}
            </p>
          </div>

          {!med.isSample && (
            <div className="pt-2 border-t border-[#D6E4F5]">
              <MedicalDocumentsViewer
                docs={docsByCaseId[med.id] || []}
                loading={Boolean(loadingByCaseId[med.id])}
                includeQr={false}
                compact
                title="Submitted Documents"
                emptyLabel="No document images uploaded yet."
              />
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 pt-4 border-t border-[#D6E4F5]">
          {isPending ? (
            <span className="flex-1 inline-flex items-center justify-center px-4 py-2.5 rounded-lg bg-[#F0F7FF] border border-[#D6E4F5] text-[#0B2545] text-xs font-semibold whitespace-nowrap">
              Pending Admin Approval
            </span>
          ) : (
            <button
              type="button"
              onClick={() => onNavigate('qr-donation', med.id)}
              className="ff-btn flex-1 px-4 py-2.5 rounded-lg bg-[#F42E79] text-white text-sm font-semibold hover:bg-[#D11D64] whitespace-nowrap cursor-pointer"
            >
              Donate Now
            </button>
          )}
          <button
            type="button"
            onClick={() => setSelectedCase(med)}
            className="ff-btn px-4 py-2.5 rounded-lg bg-white border border-[#D6E4F5] text-[#0B2545] text-sm font-semibold hover:bg-[#ECF4FF] whitespace-nowrap cursor-pointer"
          >
            View Details
          </button>
          {Boolean(firebaseUser) &&
            med.applicantUid === firebaseUser?.uid &&
            med.status === 'approved' && (
              <button
                type="button"
                onClick={() => setCancelTarget(med)}
                className="ff-btn w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-[#FBCFE8] bg-white text-[#F42E79] text-xs font-semibold hover:bg-[#ECF4FF] cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                Cancel My Request
              </button>
            )}
        </div>
      </article>
    );
  };

  return (
    <div className="min-h-screen flex flex-col text-[#0B2545]">
      {/* Top Navigation */}
      <header className="sticky top-0 z-30 bg-[#F0F7FF]/95 backdrop-blur-sm border-b border-[#D6E4F5]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => onNavigate('dashboard')}
              className="ff-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D6E4F5] bg-white text-[#0B2545] text-xs font-semibold hover:bg-[#ECF4FF] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              Back
            </button>
            <button
              type="button"
              onClick={() => onNavigate('dashboard')}
              className="text-lg font-bold tracking-tight text-[#0B2545] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span className="inline-flex items-center gap-2"><BrandLogo className="w-7 h-7" /><span>Food-Fund Donation</span></span>
            </button>
          </div>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium" aria-label="Fund Module Navigation">
            <button
              type="button"
              onClick={() => onNavigate('fund-dashboard')}
              className="ff-nav-link text-[#0B2545] font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              Find Donation
            </button>
            <button
              type="button"
              onClick={() => onNavigate('donations-done')}
              className="ff-nav-link text-[#28466E] hover:text-[#0B2545] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Donations Done
            </button>
            <button
              type="button"
              onClick={() => onNavigate('request-fund')}
              className="ff-nav-link text-[#28466E] hover:text-[#0B2545] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Fund Request
            </button>
            <button
              type="button"
              onClick={() => onNavigate('activities')}
              className="ff-nav-link text-[#28466E] hover:text-[#0B2545] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Activities
            </button>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <NotificationBell onNavigate={onNavigate} />
            <button
              type="button"
              onClick={() => onNavigate('request-fund')}
              className="ff-btn px-4 py-2 rounded-lg bg-[#F42E79] text-white text-xs font-semibold hover:bg-[#D11D64] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Request Medical Aid
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-10 flex flex-col gap-8">
        {/* Page Heading */}
        <section className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <h1
              className="text-3xl font-bold tracking-tight text-[#0B2545]"
              style={{ textWrap: 'balance' }}
            >
              Make a Difference. Support Someone&apos;s Treatment.
            </h1>
            <p className="text-sm text-[#0B2545] mt-2 max-w-2xl leading-relaxed">
              Verified medical requests accept donations immediately. Newly submitted requests also appear below marked Awaiting Verification so everyone can view them while admin review is in progress.
            </p>
          </div>
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#F42E79] shrink-0">
            <ShieldCheck className="w-4 h-4" aria-hidden="true" />
            Donations open after verification
          </p>
        </section>

        {actionMsg && (
          <div className="bg-[#F0F7FF] border border-[#0F62FE] rounded-xl px-4 py-3 flex items-center justify-between gap-3 text-sm text-[#0B2545]">
            <span>{actionMsg}</span>
            <button
              type="button"
              onClick={() => setActionMsg('')}
              className="text-xs font-semibold hover:underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}
        {actionError && (
          <div className="bg-[#F0F7FF] border border-[#F9A8D4] rounded-xl px-4 py-3 text-sm text-[#0B2545]">
            {actionError}
          </div>
        )}

        {/* Total Statistics (Hairline-Divided Strip) */}
        <section className="ff-reveal-1 bg-white border border-[#D6E4F5] rounded-2xl p-6 grid grid-cols-2 lg:grid-cols-4 gap-6 lg:gap-0 lg:divide-x lg:divide-[#D6E4F5]">
          <div className="lg:pr-6">
            <p className="text-xs font-medium text-[#28466E]">Approved cases</p>
            <p className="text-2xl font-bold text-[#0B2545] tabular-nums mt-1">
              {stats.approvedCount}
            </p>
            {stats.pendingCount > 0 && (
              <p className="text-xs text-[#F42E79] tabular-nums mt-0.5">
                {stats.pendingCount} awaiting verification
              </p>
            )}
          </div>
          <div className="lg:px-6">
            <p className="text-xs font-medium text-[#28466E]">Total requested</p>
            <p className="text-2xl font-bold text-[#0B2545] tabular-nums mt-1">
              {formatAmount(stats.totalRequested)}
            </p>
          </div>
          <div className="lg:px-6">
            <p className="text-xs font-medium text-[#28466E]">Total contributed</p>
            <p className="text-2xl font-bold text-[#F42E79] tabular-nums mt-1">
              {formatAmount(stats.totalRaised)}
            </p>
          </div>
          <div className="lg:pl-6">
            <p className="text-xs font-medium text-[#28466E]">Funded cases</p>
            <p className="text-2xl font-bold text-[#0B2545] tabular-nums mt-1">
              {stats.fundedCount}
            </p>
          </div>
        </section>

        {/* Search & Filter Bar */}
        <section className="bg-white border border-[#D6E4F5] rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="relative">
            <Search
              className="w-4 h-4 text-[#28466E] absolute left-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="search"
              placeholder="Search by patient or hospital..."
              value={searchPatient}
              onChange={(e) => setSearchPatient(e.target.value)}
              className="w-full rounded-lg border border-[#D6E4F5] bg-[#F0F7FF] pl-9 pr-3 py-2 text-sm text-[#0B2545]"
            />
          </div>
          <select
            value={conditionFilter}
            onChange={(e) => setConditionFilter(e.target.value)}
            aria-label="Filter by medical condition"
            className="w-full rounded-lg border border-[#D6E4F5] bg-white px-3 py-2 text-sm text-[#0B2545]"
          >
            <option value="all">All Medical Conditions</option>
            <option value="Surgery">Surgery</option>
            <option value="Oncology">Oncology Care</option>
            <option value="Dialysis">Dialysis &amp; Renal</option>
            <option value="Other">Other</option>
          </select>
          <select
            value={amountFilter}
            onChange={(e) => setAmountFilter(e.target.value)}
            aria-label="Filter by amount section"
            className="w-full rounded-lg border border-[#D6E4F5] bg-white px-3 py-2 text-sm text-[#0B2545]"
          >
            <option value="all">All Sections (Below &amp; Above {thresholdLabel})</option>
            <option value="below5">Below {thresholdLabel} (&lt; {thresholdAmountLabel})</option>
            <option value="above5">Above {thresholdLabel} ({thresholdAmountLabel}+)</option>
          </select>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'deadline' | 'priority' | 'recent')}
            aria-label="Sort cases"
            className="w-full rounded-lg border border-[#D6E4F5] bg-white px-3 py-2 text-sm text-[#0B2545]"
          >
            <option value="deadline">Sort by Nearest Deadline</option>
            <option value="priority">Sort by Highest Progress</option>
            <option value="recent">Sort by Recently Added</option>
          </select>
        </section>

        {/* Section Index */}
        <div
          className="flex flex-wrap items-center gap-6 border-b border-[#D6E4F5] text-sm"
          role="navigation"
          aria-label="Fund Request Sections"
        >
          <button
            type="button"
            onClick={() => jumpToSection('below-5-lakhs')}
            className={`pb-3 border-b-2 transition-colors font-semibold tabular-nums cursor-pointer ${
              amountFilter === 'below5'
                ? 'border-[#F42E79] text-[#0B2545]'
                : 'border-transparent hover:border-[#F42E79] text-[#0B2545] hover:text-[#D11D64]'
            }`}
          >
            Below {thresholdLabel} ({sectionCounts.below})
          </button>
          <button
            type="button"
            onClick={() => jumpToSection('above-5-lakhs')}
            className={`pb-3 border-b-2 transition-colors font-semibold tabular-nums cursor-pointer ${
              amountFilter === 'above5'
                ? 'border-[#0F62FE] text-[#0B2545]'
                : 'border-transparent hover:border-[#0F62FE] text-[#28466E] hover:text-[#0B2545]'
            }`}
          >
            Above {thresholdLabel} ({sectionCounts.above})
          </button>
          {stats.pendingCount > 0 && (
            <button
              type="button"
              onClick={() =>
                document
                  .getElementById('awaiting-verification')
                  ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
              }
              className="pb-3 border-b-2 border-transparent hover:border-[#F42E79] text-[#F42E79] hover:text-[#0B2545] transition-colors font-semibold tabular-nums cursor-pointer"
            >
              Awaiting Verification ({pendingFiltered.length})
            </button>
          )}
          <span className="pb-3 text-xs text-[#28466E] sm:ml-auto">
            Requests with 1–2 days left always appear at the top of each section.
          </span>
        </div>

        {/* Sectioned Cases */}
        {filtered.length === 0 && pendingFiltered.length === 0 && hasSearchOrConditionFilter ? (
          <div className="bg-white border border-[#D6E4F5] rounded-2xl p-12 text-center flex flex-col items-center gap-3">
            <p className="text-base font-semibold text-[#0B2545]">No matching fund requests</p>
            <p className="text-sm text-[#28466E]">
              Try resetting your search filters to view all approved medical requests.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchPatient('');
                setConditionFilter('all');
                setAmountFilter('all');
              }}
              className="ff-btn mt-2 px-4 py-2 rounded-lg border border-[#D6E4F5] bg-white text-sm font-semibold text-[#0B2545] hover:bg-[#ECF4FF] cursor-pointer"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-12">
            {(amountFilter === 'all' || amountFilter === 'below5') && (
              <section id="below-5-lakhs" className="scroll-mt-24 flex flex-col gap-5">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 pb-3 border-b border-[#D6E4F5]">
                  <div>
                    <h2 className="text-xl font-bold tracking-tight text-[#0B2545]">
                      Below {thresholdLabel}
                    </h2>
                    <p className="text-sm text-[#28466E] mt-0.5">
                      Approved fund requests under {thresholdAmountLabel} · active for{' '}
                      {BELOW_FIVE_LAKHS_DEADLINE_DAYS} days from request, nearest deadline first.
                    </p>
                  </div>
                  <p className="text-xs font-semibold text-[#28466E] tabular-nums shrink-0">
                    {belowFiveLakhs.length}{' '}
                    {belowFiveLakhs.length === 1 ? 'request' : 'requests'}
                    {hasSearchOrConditionFilter ? ` of ${stats.belowFiveCount}` : ''}
                  </p>
                </div>

                {belowFiveLakhs.length === 0 ? (
                  <div className="bg-white border border-[#D6E4F5] rounded-2xl p-8 text-center">
                    <p className="text-sm font-semibold text-[#0B2545]">
                      No active approved fund requests below {thresholdAmountLabel} right now.
                    </p>
                    <p className="text-xs text-[#28466E] mt-1">
                      Submitted requests under {thresholdAmountLabel} appear here automatically once verified and stay active for {BELOW_FIVE_LAKHS_DEADLINE_DAYS} days.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-stretch">
                    {belowFiveLakhs.map(renderCaseCard)}
                  </div>
                )}
              </section>
            )}

            {(amountFilter === 'all' || amountFilter === 'above5') && (
              <section id="above-5-lakhs" className="scroll-mt-24 flex flex-col gap-5">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 pb-3 border-b border-[#D6E4F5]">
                  <div>
                    <h2 className="text-xl font-bold tracking-tight text-[#0B2545]">
                      Above {thresholdLabel}
                    </h2>
                    <p className="text-sm text-[#28466E] mt-0.5">
                      Approved fund requests of {thresholdAmountLabel} and above · active for{' '}
                      {ABOVE_FIVE_LAKHS_DEADLINE_DAYS} days from request, nearest deadline first.
                    </p>
                  </div>
                  <p className="text-xs font-semibold text-[#28466E] tabular-nums shrink-0">
                    {aboveFiveLakhs.length}{' '}
                    {aboveFiveLakhs.length === 1 ? 'request' : 'requests'}
                    {hasSearchOrConditionFilter ? ` of ${stats.aboveFiveCount}` : ''}
                  </p>
                </div>

                {aboveFiveLakhs.length === 0 ? (
                  <div className="bg-white border border-[#D6E4F5] rounded-2xl p-8 text-center">
                    <p className="text-sm font-semibold text-[#0B2545]">
                      No active approved fund requests of {thresholdAmountLabel} or above right now.
                    </p>
                    <p className="text-xs text-[#28466E] mt-1">
                      Submitted requests of {thresholdAmountLabel} and above appear here automatically once verified and stay active for {ABOVE_FIVE_LAKHS_DEADLINE_DAYS} days.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-stretch">
                    {aboveFiveLakhs.map(renderCaseCard)}
                  </div>
                )}
              </section>
            )}

            {pendingFiltered.length > 0 && (
              <section id="awaiting-verification" className="scroll-mt-24 flex flex-col gap-5">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 pb-3 border-b border-[#F9A8D4]">
                  <div>
                    <h2 className="text-xl font-bold tracking-tight text-[#0B2545]">
                      Requested Funds (Awaiting Verification)
                    </h2>
                    <p className="text-sm text-[#28466E] mt-0.5">
                      Recently submitted medical requests visible to all members. Donations unlock automatically once an administrator approves the case.
                    </p>
                  </div>
                  <p className="text-xs font-semibold text-[#F42E79] tabular-nums shrink-0">
                    {pendingFiltered.length}{' '}
                    {pendingFiltered.length === 1 ? 'request' : 'requests'}
                    {hasSearchOrConditionFilter ? ` of ${stats.pendingCount}` : ''}
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-stretch">
                  {pendingFiltered.map(renderCaseCard)}
                </div>
              </section>
            )}
          </div>
        )}
      </main>

      {/* Case Details Modal */}
      {selectedCase && (
        <div
          className="fixed inset-0 z-50 bg-[#0B2545]/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setSelectedCase(null)}
        >
          <div
            className="ff-modal-enter bg-white border border-[#D6E4F5] rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 flex flex-col gap-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-[#B9D0EC] pb-4">
              <div>
                <p className={`text-xs font-semibold ${selectedCase.status === 'pending' ? 'text-[#F42E79]' : 'text-[#F42E79]'}`}>
                  {selectedCase.status === 'pending'
                    ? 'Awaiting Verification'
                    : selectedCase.status === 'funded'
                      ? 'Funded'
                      : 'Verified'}{' '}
                  · {selectedCase.caseCode} ·{' '}
                  {getMedicalFundSectionLabel(selectedCase.requestedAmount)}
                </p>
                <h2 className="text-xl font-bold text-[#0B2545] mt-1">
                  {selectedCase.patientName}
                </h2>
                <p className="text-xs text-[#28466E] mt-0.5">
                  {selectedCase.age} yrs · {selectedCase.gender} · {selectedCase.city},{' '}
                  {selectedCase.state}
                </p>
                {(() => {
                  const deadlineMs = getMedicalDeadlineMs(selectedCase);
                  const deadlineShort = formatMedicalDeadlineShort(selectedCase, nowMs);
                  if (!deadlineShort) return null;
                  const near = isMedicalNearDeadline(selectedCase, nowMs);
                  return (
                    <p
                      className={`inline-flex items-center gap-1.5 text-xs mt-1.5 tabular-nums ${
                        near ? 'font-semibold text-[#F42E79]' : 'text-[#28466E]'
                      }`}
                    >
                      <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>
                        {deadlineShort}
                        {deadlineMs
                          ? ` · closes ${formatMedicalDeadlineDate(deadlineMs)} (${getMedicalDeadlineDays(selectedCase.requestedAmount)}-day window)`
                          : ''}
                      </span>
                    </p>
                  );
                })()}
              </div>
              <button
                type="button"
                aria-label="Close details"
                onClick={() => setSelectedCase(null)}
                className="p-1.5 rounded-lg text-[#4A6587] hover:bg-[#ECF4FF] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex flex-col gap-3 text-sm text-[#0B2545]">
              <div>
                <p className="text-xs font-semibold text-[#0B2545]">Diagnosis &amp; Hospital</p>
                <p className="mt-0.5">
                  {selectedCase.condition} — {selectedCase.hospitalName}
                  {selectedCase.doctorName ? ` (${selectedCase.doctorName})` : ''}
                </p>
              </div>
              <div>
                <p className="text-xs font-semibold text-[#0B2545]">Treatment Details</p>
                <p className="mt-0.5 leading-relaxed">{selectedCase.treatmentDetails}</p>
              </div>
              <div>
                <p className="text-xs font-semibold text-[#0B2545]">Purpose of Assistance</p>
                <p className="mt-0.5">{selectedCase.purpose}</p>
              </div>
              <div className="grid grid-cols-2 gap-3 pt-2">
                <div className="bg-[#F0F7FF] rounded-lg p-3">
                  <p className="text-xs text-[#4A6587]">Requested</p>
                  <p className="text-base font-bold text-[#0B2545] tabular-nums">
                    {formatAmount(selectedCase.requestedAmount)}
                  </p>
                </div>
                <div className="bg-[#F0F7FF] rounded-lg p-3">
                  <p className="text-xs text-[#0B2545]">Received</p>
                  <p className="text-base font-bold text-[#0B2545] tabular-nums">
                    {formatAmount(selectedCase.raisedAmount)}
                  </p>
                </div>
              </div>
              {selectedCase.phoneVerified && selectedCase.verifiedPhone && (
                <p className="text-xs text-[#0B2545] tabular-nums">
                  <span className="font-semibold text-[#0B2545]">
                    Verified Mobile (OTP Verified):
                  </span>{' '}
                  {selectedCase.verifiedPhone}
                </p>
              )}
              <div className="pt-3 border-t border-[#B9D0EC]">
                <MedicalDocumentsViewer
                  docs={selectedCase ? docsByCaseId[selectedCase.id] || [] : []}
                  loading={selectedCase ? Boolean(loadingByCaseId[selectedCase.id]) : false}
                  includeQr={false}
                  title="Applicant Medical Document Images"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-3 pt-3 border-t border-[#D6E4F5]">
              {Boolean(firebaseUser) &&
                selectedCase.applicantUid === firebaseUser?.uid &&
                selectedCase.status === 'approved' && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = selectedCase;
                      setSelectedCase(null);
                      setCancelTarget(target);
                    }}
                    className="ff-btn mr-auto inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#FBCFE8] bg-white text-[#F42E79] text-sm font-semibold hover:bg-[#ECF4FF] cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                    Cancel Request
                  </button>
                )}
              <button
                type="button"
                onClick={() => setSelectedCase(null)}
                className="ff-btn px-4 py-2 rounded-lg border border-[#D6E4F5] bg-white text-sm font-semibold text-[#0B2545] hover:bg-[#ECF4FF] cursor-pointer"
              >
                Close
              </button>
              {selectedCase.status === 'pending' ? (
                <span className="px-4 py-2 rounded-lg bg-[#F0F7FF] border border-[#D6E4F5] text-sm font-semibold text-[#0B2545]">
                  Awaiting Admin Approval
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    const id = selectedCase.id;
                    setSelectedCase(null);
                    onNavigate('qr-donation', id);
                  }}
                  className="ff-btn px-5 py-2 rounded-lg bg-[#F42E79] text-white text-sm font-semibold hover:bg-[#D11D64] cursor-pointer"
                >
                  Proceed to Donate
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(cancelTarget)}
        title="Cancel Fund Request?"
        body={
          cancelTarget
            ? `Are you sure you want to cancel fund request ${cancelTarget.caseCode} for "${cancelTarget.patientName}"? It will immediately disappear from the public Fund Donation dashboard and stop further contributions.`
            : ''
        }
        confirmLabel="Cancel Fund Request"
        confirmVariant="danger"
        busy={cancelBusy}
        onCancel={() => !cancelBusy && setCancelTarget(null)}
        onConfirm={async () => {
          if (!cancelTarget) return;
          setActionError('');
          setCancelBusy(true);
          try {
            await cancelMedicalRequest(cancelTarget);
            setActionMsg(`Fund request ${cancelTarget.caseCode} has been cancelled.`);
            setCancelTarget(null);
          } catch (err) {
            setActionError(
              err instanceof Error ? err.message : 'Unable to cancel this fund request.'
            );
            setCancelTarget(null);
          } finally {
            setCancelBusy(false);
          }
        }}
      />
    </div>
  );
}
