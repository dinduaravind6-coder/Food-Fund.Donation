import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  FileText,
  Lock,
  Search,
  X,
} from 'lucide-react';
import { useFoodShare } from '../context/FoodShareContext';
import { MedicalDocumentsViewer } from '../components/MedicalDocumentsViewer';
import { NotificationBell } from '../components/NotificationBell';
import { BrandLogo } from '../components/BrandLogo';
import {
  formatMedicalDeadlineDate,
  getMedicalDeadlineDays,
  getMedicalDeadlineMs,
  getMedicalFundSection,
  getMedicalFundSectionLabel,
  isMedicalRequestExpired,
} from '../lib/format';
import { getFundThresholdLabel } from '../lib/currency';
import type { MedicalRequest, MedicalSharedDoc, RoutePath } from '../types';

interface DonationsDonePageProps {
  onNavigate: (route: RoutePath, param?: string) => void;
}

type DoneCategory = 'achieved' | 'expired';

function classifyDoneCase(med: MedicalRequest, nowMs: number): DoneCategory | null {
  const isAchieved =
    med.status === 'funded' ||
    (med.status === 'approved' && med.raisedAmount >= med.requestedAmount && med.requestedAmount > 0);
  if (isAchieved) return 'achieved';

  if (med.status === 'approved' && isMedicalRequestExpired(med, nowMs)) {
    return 'expired';
  }
  return null;
}

export function DonationsDonePage({ onNavigate }: DonationsDonePageProps) {
  const { medicalRequests, loadMedicalSharedDocs, nowMs, currency, formatAmount } = useFoodShare();
  const thresholdLabel = getFundThresholdLabel(currency);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | DoneCategory>('all');
  const [sectionFilter, setSectionFilter] = useState<'all' | 'below5' | 'above5'>('all');
  const [selectedCaseSnapshot, setSelectedCase] = useState<MedicalRequest | null>(null);
  const selectedCase = useMemo(
    () =>
      selectedCaseSnapshot
        ? medicalRequests.find((c) => c.id === selectedCaseSnapshot.id) || selectedCaseSnapshot
        : null,
    [medicalRequests, selectedCaseSnapshot]
  );
  const [docsByCaseId, setDocsByCaseId] = useState<Record<string, MedicalSharedDoc[]>>({});
  const [loadingByCaseId, setLoadingByCaseId] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!selectedCase) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedCase(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedCase]);

  const doneCases = useMemo(() => {
    const items: Array<{ med: MedicalRequest; category: DoneCategory; sortTs: number }> = [];
    for (const med of medicalRequests) {
      const category = classifyDoneCase(med, nowMs);
      if (!category) continue;
      const deadlineMs = getMedicalDeadlineMs(med);
      const sortTs = deadlineMs ?? med.createdAtMs ?? 0;
      items.push({ med, category, sortTs });
    }
    return items.sort((a, b) => b.sortTs - a.sortTs);
  }, [medicalRequests, nowMs]);

  const stats = useMemo(() => {
    let achievedCount = 0;
    let expiredCount = 0;
    let totalReceived = 0;
    for (const item of doneCases) {
      if (item.category === 'achieved') achievedCount += 1;
      else expiredCount += 1;
      totalReceived += Math.max(0, item.med.raisedAmount || 0);
    }
    return {
      totalCount: doneCases.length,
      achievedCount,
      expiredCount,
      totalReceived,
    };
  }, [doneCases]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return doneCases.filter(({ med, category }) => {
      if (statusFilter !== 'all' && category !== statusFilter) return false;
      const section = getMedicalFundSection(med.requestedAmount);
      if (sectionFilter === 'below5' && section !== 'below_5_lakhs') return false;
      if (sectionFilter === 'above5' && section !== 'above_5_lakhs') return false;
      if (!q) return true;
      return (
        med.patientName.toLowerCase().includes(q) ||
        med.hospitalName.toLowerCase().includes(q) ||
        med.condition.toLowerCase().includes(q) ||
        med.caseCode.toLowerCase().includes(q) ||
        med.city.toLowerCase().includes(q)
      );
    });
  }, [doneCases, searchQuery, statusFilter, sectionFilter]);

  const achievedList = useMemo(
    () => filtered.filter((item) => item.category === 'achieved'),
    [filtered]
  );
  const expiredList = useMemo(
    () => filtered.filter((item) => item.category === 'expired'),
    [filtered]
  );

  const openDetails = (med: MedicalRequest) => {
    setSelectedCase(med);
    if (docsByCaseId[med.id] || loadingByCaseId[med.id]) return;
    setLoadingByCaseId((prev) => ({ ...prev, [med.id]: true }));
    void loadMedicalSharedDocs(med)
      .then((docs) => {
        setDocsByCaseId((prev) => ({ ...prev, [med.id]: docs }));
      })
      .finally(() => {
        setLoadingByCaseId((prev) => ({ ...prev, [med.id]: false }));
      });
  };

  const renderCaseCard = (med: MedicalRequest, category: DoneCategory) => {
    const pct = Math.min(
      100,
      Math.round((med.raisedAmount / Math.max(1, med.requestedAmount)) * 100)
    );
    const isAchieved = category === 'achieved';
    const deadlineMs = getMedicalDeadlineMs(med);

    return (
      <article
        key={med.id}
        className="bg-white border border-[#D6E4F5] rounded-2xl p-6 flex flex-col justify-between gap-5"
      >
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#28466E] tabular-nums">
              {med.caseCode} · {getMedicalFundSectionLabel(med.requestedAmount)}
            </span>
            <span
              className={`inline-flex items-center gap-1 text-xs font-semibold ${
                isAchieved ? 'text-[#0B2545]' : 'text-[#4A6587]'
              }`}
            >
              {isAchieved ? (
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              ) : (
                <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              )}
              {isAchieved ? 'Goal Achieved' : 'Expired'}
            </span>
          </div>

          <div>
            <h3 className="text-lg font-bold text-[#0B2545]">{med.patientName}</h3>
            <p className="text-sm text-[#0B2545] mt-0.5">
              {med.condition} · {med.hospitalName}
            </p>
            <p className="text-xs text-[#4A6587] mt-1">
              {med.age} yrs · {med.gender} · {med.city}
              {med.state ? `, ${med.state}` : ''}
            </p>
          </div>

          <div className="flex flex-col gap-1.5 pt-1">
            <div className="w-full h-2 rounded-full bg-[#F0F7FF] overflow-hidden">
              <div
                className={`h-full rounded-full ${isAchieved ? 'bg-[#0F62FE]' : 'bg-[#F42E79]'}`}
                style={{ width: `${pct}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-xs tabular-nums">
              <span className="font-semibold text-[#0B2545]">
                {formatAmount(med.raisedAmount)} received
              </span>
              <span className="text-[#28466E]">
                Goal {formatAmount(med.requestedAmount)} ({pct}%)
              </span>
            </div>
          </div>

          {deadlineMs && (
            <p className="text-xs text-[#4A6587] tabular-nums">
              {isAchieved ? 'Funding window:' : 'Closed on:'}{' '}
              {formatMedicalDeadlineDate(deadlineMs)} (
              {getMedicalDeadlineDays(med.requestedAmount)}-day window)
            </p>
          )}
        </div>

        <div className="pt-3 border-t border-[#D6E4F5] flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-1 text-xs font-medium text-[#4A6587]">
            <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            View only
          </span>
          <button
            type="button"
            onClick={() => openDetails(med)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#B9D0EC] bg-[#F0F7FF] text-xs font-semibold text-[#0B2545] hover:bg-[#ECF4FF] transition-colors cursor-pointer whitespace-nowrap"
          >
            <FileText className="w-3.5 h-3.5" aria-hidden="true" />
            View Details &amp; Documents
          </button>
        </div>
      </article>
    );
  };

  const selectedCategory = selectedCase ? classifyDoneCase(selectedCase, nowMs) : null;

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

          <nav
            className="hidden md:flex items-center gap-6 text-sm font-medium"
            aria-label="Donations Done Navigation"
          >
            <button
              type="button"
              onClick={() => onNavigate('fund-dashboard')}
              className="ff-nav-link text-[#28466E] hover:text-[#0B2545] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Find Donation
            </button>
            <button
              type="button"
              onClick={() => onNavigate('donations-done')}
              className="ff-nav-link text-[#0B2545] font-semibold whitespace-nowrap shrink-0 cursor-pointer"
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
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-10 flex flex-col gap-8">
        {/* Heading */}
        <section className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-[#0B2545]">Donations Done</h1>
            <p className="text-sm text-[#0B2545] mt-2 max-w-2xl leading-relaxed">
              Archive of medical fund requests that have achieved their required amount or passed
              their closing deadline. This section is strictly view-only—you can inspect patient
              details, uploaded documents, and total funds received.
            </p>
          </div>
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#28466E] shrink-0">
            <Lock className="w-4 h-4" aria-hidden="true" />
            Read-only archive · Donations closed
          </p>
        </section>

        {/* Summary Strip */}
        <section className="bg-white border border-[#D6E4F5] rounded-2xl p-6 grid grid-cols-2 lg:grid-cols-4 gap-6 lg:gap-0 lg:divide-x lg:divide-[#D6E4F5]">
          <div className="lg:pr-6">
            <p className="text-xs font-medium text-[#28466E]">Total closed cases</p>
            <p className="text-2xl font-bold text-[#0B2545] tabular-nums mt-1">
              {stats.totalCount}
            </p>
          </div>
          <div className="lg:px-6">
            <p className="text-xs font-medium text-[#28466E]">Goal achieved</p>
            <p className="text-2xl font-bold text-[#0B2545] tabular-nums mt-1">
              {stats.achievedCount}
            </p>
          </div>
          <div className="lg:px-6">
            <p className="text-xs font-medium text-[#28466E]">Expired</p>
            <p className="text-2xl font-bold text-[#4A6587] tabular-nums mt-1">
              {stats.expiredCount}
            </p>
          </div>
          <div className="lg:pl-6">
            <p className="text-xs font-medium text-[#28466E]">Total funds received</p>
            <p className="text-2xl font-bold text-[#F42E79] tabular-nums mt-1">
              {formatAmount(stats.totalReceived)}
            </p>
          </div>
        </section>

        {/* Search & Filter */}
        <section className="bg-white border border-[#D6E4F5] rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="relative">
            <Search
              className="w-4 h-4 text-[#28466E] absolute left-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search patient, hospital, or case ID..."
              aria-label="Search completed or expired cases"
              className="w-full rounded-lg border border-[#B9D0EC] bg-[#F0F7FF] pl-9 pr-3 py-2 text-sm text-[#0B2545] focus:outline-none focus:border-[#0F62FE]"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | DoneCategory)}
            aria-label="Filter by completion status"
            className="w-full rounded-lg border border-[#B9D0EC] bg-[#F0F7FF] px-3 py-2 text-sm text-[#0B2545]"
          >
            <option value="all">All Closed Cases</option>
            <option value="achieved">Goal Achieved Only</option>
            <option value="expired">Expired Only</option>
          </select>
          <select
            value={sectionFilter}
            onChange={(e) => setSectionFilter(e.target.value as 'all' | 'below5' | 'above5')}
            aria-label="Filter by amount tier"
            className="w-full rounded-lg border border-[#B9D0EC] bg-[#F0F7FF] px-3 py-2 text-sm text-[#0B2545]"
          >
            <option value="all">All Amount Tiers</option>
            <option value="below5">Below {thresholdLabel}</option>
            <option value="above5">Above {thresholdLabel}</option>
          </select>
        </section>

        {/* Cases List */}
        {filtered.length === 0 ? (
          <section className="bg-white border border-dashed border-[#F42E79] rounded-2xl p-10 text-center flex flex-col items-center gap-2">
            <h2 className="text-lg font-bold text-[#0B2545]">
              {doneCases.length === 0
                ? 'No completed or expired donations yet'
                : 'No matching cases found'}
            </h2>
            <p className="text-sm text-[#28466E] max-w-md">
              {doneCases.length === 0
                ? 'Requests that reach their full target amount or expire after their funding window will appear here automatically for read-only viewing.'
                : 'Try adjusting your search or filter selections.'}
            </p>
          </section>
        ) : (
          <div className="flex flex-col gap-10">
            {(statusFilter === 'all' || statusFilter === 'achieved') && achievedList.length > 0 && (
              <section className="flex flex-col gap-4">
                <div className="flex items-center justify-between border-b border-[#D6E4F5] pb-2.5">
                  <h2 className="text-xl font-bold text-[#0B2545]">
                    Goal Achieved ({achievedList.length})
                  </h2>
                  <span className="text-xs font-medium text-[#0B2545]">
                    Required fund reached
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {achievedList.map(({ med, category }) => renderCaseCard(med, category))}
                </div>
              </section>
            )}

            {(statusFilter === 'all' || statusFilter === 'expired') && expiredList.length > 0 && (
              <section className="flex flex-col gap-4">
                <div className="flex items-center justify-between border-b border-[#D6E4F5] pb-2.5">
                  <h2 className="text-xl font-bold text-[#0B2545]">
                    Expired Donations ({expiredList.length})
                  </h2>
                  <span className="text-xs font-medium text-[#4A6587]">
                    Funding window ended
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {expiredList.map(({ med, category }) => renderCaseCard(med, category))}
                </div>
              </section>
            )}
          </div>
        )}
      </main>

      {/* Strictly Read-Only Case Details & Documents Modal */}
      {selectedCase && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Details and documents for ${selectedCase.patientName}`}
          className="fixed inset-0 z-50 bg-[#0B2545]/60 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setSelectedCase(null)}
        >
          <div
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-white border border-[#D6E4F5] rounded-2xl p-6 sm:p-7 flex flex-col gap-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-[#D6E4F5] pb-4">
              <div>
                <p className="text-xs font-semibold tabular-nums flex items-center gap-1.5">
                  <span
                    className={
                      selectedCategory === 'achieved' ? 'text-[#0B2545]' : 'text-[#4A6587]'
                    }
                  >
                    {selectedCategory === 'achieved' ? 'Goal Achieved' : 'Expired'}
                  </span>
                  <span className="text-[#647C99]">·</span>
                  <span className="text-[#28466E]">
                    {selectedCase.caseCode} · {getMedicalFundSectionLabel(selectedCase.requestedAmount)}
                  </span>
                </p>
                <h2 className="text-xl font-bold text-[#0B2545] mt-1">
                  {selectedCase.patientName}
                </h2>
                <p className="text-xs text-[#28466E] mt-0.5">
                  {selectedCase.age} yrs · {selectedCase.gender} · {selectedCase.city}
                  {selectedCase.state ? `, ${selectedCase.state}` : ''}
                </p>
                {(() => {
                  const deadlineMs = getMedicalDeadlineMs(selectedCase);
                  if (!deadlineMs) return null;
                  return (
                    <p className="inline-flex items-center gap-1.5 text-xs text-[#4A6587] mt-1.5 tabular-nums">
                      <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>
                        {selectedCategory === 'achieved' ? 'Window ended' : 'Expired on'}{' '}
                        {formatMedicalDeadlineDate(deadlineMs)} (
                        {getMedicalDeadlineDays(selectedCase.requestedAmount)}-day window)
                      </span>
                    </p>
                  );
                })()}
              </div>
              <button
                type="button"
                aria-label="Close case details"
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

              <div className="grid grid-cols-3 gap-3 pt-2">
                <div className="bg-[#F0F7FF] rounded-lg p-3">
                  <p className="text-xs text-[#4A6587]">Required</p>
                  <p className="text-base font-bold text-[#0B2545] tabular-nums mt-0.5">
                    {formatAmount(selectedCase.requestedAmount)}
                  </p>
                </div>
                <div className="bg-[#F0F7FF] rounded-lg p-3">
                  <p className="text-xs text-[#0B2545]">Fund Received</p>
                  <p className="text-base font-bold text-[#0B2545] tabular-nums mt-0.5">
                    {formatAmount(selectedCase.raisedAmount)}
                  </p>
                </div>
                <div className="bg-[#F0F7FF] border border-[#D6E4F5] rounded-lg p-3">
                  <p className="text-xs text-[#4A6587]">Remaining</p>
                  <p className="text-base font-bold text-[#0B2545] tabular-nums mt-0.5">
                    {formatAmount(Math.max(0, selectedCase.requestedAmount - selectedCase.raisedAmount))}
                  </p>
                </div>
              </div>

              {selectedCase.phoneVerified && selectedCase.verifiedPhone && (
                <p className="text-xs text-[#0B2545] tabular-nums">
                  <span className="font-semibold text-[#0B2545]">Verified Mobile:</span>{' '}
                  {selectedCase.verifiedPhone}
                </p>
              )}

              <div className="pt-3 border-t border-[#B9D0EC]">
                <MedicalDocumentsViewer
                  docs={docsByCaseId[selectedCase.id] || []}
                  loading={Boolean(loadingByCaseId[selectedCase.id])}
                  includeQr={false}
                  title="Patient Medical Documents (Read-Only)"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#D6E4F5]">
              <span className="inline-flex items-center gap-1.5 text-xs text-[#4A6587]">
                <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                This request is closed. Donations and actions are disabled.
              </span>
              <button
                type="button"
                onClick={() => setSelectedCase(null)}
                className="px-4 py-2 rounded-lg border border-[#B9D0EC] bg-white text-sm font-semibold text-[#0B2545] hover:bg-[#ECF4FF] cursor-pointer"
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
