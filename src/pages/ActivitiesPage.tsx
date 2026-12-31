import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowLeft,
  ArrowUpRight,
  HeartHandshake,
  History,
  Lock,
  Pencil,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  Utensils,
} from 'lucide-react';
import { ConfirmModal } from '../components/ConfirmModal';
import { EditFoodModal } from '../components/EditFoodModal';
import { NotificationBell } from '../components/NotificationBell';
import { BrandLogo } from '../components/BrandLogo';
import { useFoodShare } from '../context/FoodShareContext';
import { getFoodClaimerUids, getInitials } from '../lib/format';
import type { ActivityRecord, FoodDonation, MedicalRequest, RoutePath } from '../types';

interface ActivitiesPageProps {
  onNavigate: (route: RoutePath, param?: string) => void;
}

function formatActivityDate(ms?: number): string {
  if (!ms || ms <= 0) return 'Recorded';
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) return 'Recorded';
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}, ${hh}:${mm}`;
}

function shortUnit(unit?: string): string {
  if (!unit) return '';
  if (unit === 'Meals / Servings') return 'Meals';
  if (unit === 'Kilograms (kg)') return 'kg';
  return unit;
}

function activityTypeLabel(type: ActivityRecord['type']): string {
  switch (type) {
    case 'food_donated':
      return 'Food Donated';
    case 'food_received':
      return 'Food Received';
    case 'food_claimed':
      return 'Food Claimed';
    case 'food_collected':
      return 'Food Collected';
    case 'food_edited':
      return 'Food Updated';
    case 'food_cancelled':
      return 'Food Cancelled';
    case 'fund_donated':
      return 'Fund Donated';
    case 'fund_requested':
      return 'Fund Requested';
    case 'fund_received':
      return 'Fund Received';
    case 'fund_cancelled':
      return 'Fund Cancelled';
    default:
      return 'Activity';
  }
}

function statusDisplay(status: string): { label: string; className: string } {
  const s = status.toLowerCase();
  if (s === 'verified' || s === 'approved' || s === 'collected' || s === 'funded') {
    return {
      label: s.charAt(0).toUpperCase() + s.slice(1),
      className: 'text-[#0B2545]',
    };
  }
  if (s === 'rejected' || s === 'cancelled') {
    return { label: s === 'cancelled' ? 'Cancelled' : 'Rejected', className: 'text-[#F42E79]' };
  }
  if (s === 'docs_required') {
    return { label: 'Docs Required', className: 'text-[#F42E79]' };
  }
  if (s === 'partial_claim') {
    return { label: 'Partially Claimed', className: 'text-[#F42E79]' };
  }
  if (s === 'claimed') {
    return { label: 'Claimed', className: 'text-[#F42E79]' };
  }
  if (s === 'requested') {
    return { label: 'Requested', className: 'text-[#0B2545]' };
  }
  if (s === 'available') {
    return { label: 'Available', className: 'text-[#0B2545]' };
  }
  return {
    label: s ? s.charAt(0).toUpperCase() + s.slice(1).replace(/_/g, ' ') : 'Pending',
    className: 'text-[#0B2545]',
  };
}

export function ActivitiesPage({ onNavigate }: ActivitiesPageProps) {
  const {
    firebaseUser,
    profile,
    isAdmin,
    loadingData,
    activities,
    foodDonations,
    allMedicalRequests,
    contributions,
    unlockedContacts,
    loadFoodPrivateContact,
    updateFoodDonation,
    cancelFoodDonation,
    cancelMedicalRequest,
    refreshPublicData,
    currency,
    formatAmount,
  } = useFoodShare();

  const [donorCaseFilter, setDonorCaseFilter] = useState<string>('all');
  const [donorSearch, setDonorSearch] = useState('');
  const [scope, setScope] = useState<'mine' | 'all'>('mine');
  const [selectedOwnerUid, setSelectedOwnerUid] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'food' | 'fund'>('all');
  const [directionFilter, setDirectionFilter] = useState<'all' | 'donated' | 'received'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [editTarget, setEditTarget] = useState<FoodDonation | null>(null);
  const [cancelTarget, setCancelTarget] = useState<FoodDonation | null>(null);
  const [cancelFundTarget, setCancelFundTarget] = useState<MedicalRequest | null>(null);
  const [cancelBusy, setCancelBusy] = useState(false);
  const [actionMsg, setActionMsg] = useState('');
  const [actionError, setActionError] = useState('');
  const [loadingContactIds, setLoadingContactIds] = useState<Record<string, boolean>>({});
  const [openContactIds, setOpenContactIds] = useState<Record<string, boolean>>({});
  const [contactErrors, setContactErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    setLoadingContactIds({});
    setOpenContactIds({});
    setContactErrors({});
  }, [firebaseUser?.uid]);

  const handleToggleFoodDonorContact = async (act: ActivityRecord) => {
    const foodId = act.refId;
    if (!foodId) return;
    if (openContactIds[foodId]) {
      setOpenContactIds((prev) => ({ ...prev, [foodId]: false }));
      return;
    }
    setOpenContactIds((prev) => ({ ...prev, [foodId]: true }));
    if (unlockedContacts[foodId]) return;
    setContactErrors((prev) => ({ ...prev, [foodId]: '' }));
    setLoadingContactIds((prev) => ({ ...prev, [foodId]: true }));
    try {
      const targetFood =
        activeFoodById.get(foodId) ||
        ({ id: foodId, isSample: act.isSample } as FoodDonation);
      const contact = await loadFoodPrivateContact(targetFood);
      if (!contact) {
        setContactErrors((prev) => ({
          ...prev,
          [foodId]: 'Donor details are unavailable for this record.',
        }));
      }
    } finally {
      setLoadingContactIds((prev) => ({ ...prev, [foodId]: false }));
    }
  };

  const activeFoodById = useMemo(() => {
    const map = new Map<string, FoodDonation>();
    for (const f of foodDonations) {
      map.set(f.id, f);
    }
    return map;
  }, [foodDonations]);

  // Strictly scoped to own requests or admin so other countries' requests are never exposed
  const activeMedicalById = useMemo(() => {
    const map = new Map<string, MedicalRequest>();
    const uid = firebaseUser?.uid;
    for (const m of allMedicalRequests) {
      if (isAdmin || (uid && m.applicantUid === uid)) {
        map.set(m.id, m);
      }
    }
    return map;
  }, [allMedicalRequests, firebaseUser?.uid, isAdmin]);

  // Merge persisted activity documents with synthesized backfill entries for older records
  const combinedActivities = useMemo<ActivityRecord[]>(() => {
    const existingKeys = new Set(activities.map((a) => `${a.type}:${a.refId}:${a.ownerUid}`));
    const backfilled: ActivityRecord[] = [];
    const uid = firebaseUser?.uid;

    for (const food of foodDonations) {
      if (food.isSample) continue;
      if (isAdmin || food.ownerId === uid) {
        const key = `food_donated:${food.id}:${food.ownerId}`;
        if (!existingKeys.has(key)) {
          const origQty = food.originalQuantity ?? food.quantity;
          const locParts = [food.village, food.mandal, food.district, food.state, food.country].filter(Boolean);
          backfilled.push({
            id: `bf-fd-${food.id}`,
            ownerUid: food.ownerId,
            ownerName: food.donorDisplayName || 'Food Donor',
            category: 'food',
            direction: 'donated',
            type: 'food_donated',
            title: food.foodName,
            summary: `Donated ${origQty} ${food.unit} (${food.quantity} remaining).`,
            refId: food.id,
            refCode: food.refCode,
            counterpartyName: food.claimedByOrg || 'Community Listing',
            quantity: origQty,
            unit: food.unit,
            remainingQuantity: food.quantity,
            locationLabel: locParts.length > 0 ? locParts.join(', ') : food.locality,
            status: food.status,
            createdAtMs: 0,
          });
          existingKeys.add(key);
        }
      }
      const claimerUids = getFoodClaimerUids(food);
      for (const claimerUid of claimerUids) {
        if (!isAdmin && claimerUid !== uid) continue;
        const key = `food_received:${food.id}:${claimerUid}`;
        if (!existingKeys.has(key)) {
          const locParts = [food.village, food.mandal, food.district, food.state, food.country].filter(Boolean);
          backfilled.push({
            id: `bf-fr-${food.id}-${claimerUid}`,
            ownerUid: claimerUid,
            ownerName: claimerUid === food.claimedByUid ? food.claimedByOrg || 'Receiver' : 'Receiver',
            category: 'food',
            direction: 'received',
            type: 'food_received',
            title: food.foodName,
            summary: `Requested ${food.lastClaimedQuantity ?? food.originalQuantity ?? food.quantity} ${food.unit}.`,
            refId: food.id,
            refCode: food.refCode,
            counterpartyName: food.donorDisplayName || 'Food Donor',
            quantity: food.lastClaimedQuantity ?? food.originalQuantity ?? food.quantity,
            unit: food.unit,
            remainingQuantity: food.quantity,
            locationLabel: locParts.length > 0 ? locParts.join(', ') : food.locality,
            status: food.status,
            createdAtMs: 0,
          });
          existingKeys.add(key);
        }
      }
    }

    for (const req of allMedicalRequests) {
      if (req.isSample) continue;
      if (isAdmin || req.applicantUid === uid) {
        const key = `fund_requested:${req.id}:${req.applicantUid}`;
        if (!existingKeys.has(key)) {
          const remaining = Math.max(0, req.requestedAmount - (req.raisedAmount || 0));
          const progressNote =
            req.raisedAmount > 0
              ? ` Raised ${formatAmount(req.raisedAmount)} of ${formatAmount(req.requestedAmount)} (${formatAmount(remaining)} left).`
              : '';
          backfilled.push({
            id: `bf-mr-${req.id}`,
            ownerUid: req.applicantUid,
            ownerName: req.patientName || 'Applicant',
            category: 'fund',
            direction: 'received',
            type: 'fund_requested',
            title: `${req.patientName} — ${req.condition}`,
            summary: `Medical aid request at ${req.hospitalName}.${progressNote}`,
            refId: req.id,
            refCode: req.caseCode,
            counterpartyName: req.hospitalName,
            amount: req.requestedAmount,
            locationLabel: `${req.city}, ${req.state}`,
            status: req.status,
            createdAtMs: req.createdAtMs || 0,
          });
          existingKeys.add(key);
        }
      }
    }

    for (const ctr of contributions) {
      if (ctr.isSample) continue;
      if (isAdmin || ctr.donorUid === uid) {
        const key = `fund_donated:${ctr.id}:${ctr.donorUid}`;
        if (!existingKeys.has(key)) {
          backfilled.push({
            id: `bf-ct-${ctr.id}`,
            ownerUid: ctr.donorUid,
            ownerName: ctr.donorName || 'Donor',
            category: 'fund',
            direction: 'donated',
            type: 'fund_donated',
            title: `Contribution for ${ctr.caseCode}`,
            summary: `UPI fund contribution (${ctr.status}).`,
            refId: ctr.id,
            refCode: ctr.caseCode,
            counterpartyName: ctr.caseCode,
            amount: ctr.amount,
            status: ctr.status,
            createdAtMs: 0,
          });
          existingKeys.add(key);
        }
      }
    }

    // Keep fund_requested rows synced with the live medical request's status and balance
    const syncedActivities = activities.map((act) => {
      if (act.type !== 'fund_requested') return act;
      const liveMed = activeMedicalById.get(act.refId);
      if (!liveMed) return act;
      const remaining = Math.max(0, liveMed.requestedAmount - (liveMed.raisedAmount || 0));
      const baseSummary = act.summary;
      const progressNote =
        liveMed.raisedAmount > 0 && !baseSummary.includes('remaining') && !baseSummary.includes('Raised ')
          ? ` Raised ${formatAmount(liveMed.raisedAmount)} of ${formatAmount(liveMed.requestedAmount)} (${formatAmount(remaining)} left).`
          : '';
      return {
        ...act,
        status: liveMed.status,
        amount: liveMed.requestedAmount,
        summary: `${baseSummary}${progressNote}`,
        createdAtMs: act.createdAtMs || liveMed.createdAtMs || 0,
      };
    });

    return [...syncedActivities, ...backfilled].sort(
      (a, b) => (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0)
    );
  }, [
    activities,
    foodDonations,
    allMedicalRequests,
    activeMedicalById,
    contributions,
    firebaseUser?.uid,
    isAdmin,
    formatAmount,
  ]);

  // Unique account list for Admin view dropdown
  const accountOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const a of combinedActivities) {
      if (!map.has(a.ownerUid)) {
        map.set(a.ownerUid, a.ownerName || 'Community Member');
      }
    }
    return Array.from(map.entries()).map(([uid, name]) => ({ uid, name }));
  }, [combinedActivities]);

  const scopedActivities = useMemo(() => {
    if (!firebaseUser) return [];
    if (isAdmin && scope === 'all') {
      if (selectedOwnerUid === 'all') return combinedActivities;
      return combinedActivities.filter((a) => a.ownerUid === selectedOwnerUid);
    }
    return combinedActivities.filter((a) => a.ownerUid === firebaseUser.uid || a.isSample);
  }, [combinedActivities, firebaseUser, isAdmin, scope, selectedOwnerUid]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return scopedActivities.filter((a) => {
      // Funds received from donors are displayed exclusively in their own dedicated section
      if (a.type === 'fund_received') return false;
      if (categoryFilter !== 'all' && a.category !== categoryFilter) return false;
      if (directionFilter !== 'all' && a.direction !== directionFilter) return false;
      if (!q) return true;
      return (
        a.title.toLowerCase().includes(q) ||
        a.summary.toLowerCase().includes(q) ||
        a.refCode.toLowerCase().includes(q) ||
        a.counterpartyName.toLowerCase().includes(q) ||
        a.ownerName.toLowerCase().includes(q) ||
        (a.locationLabel?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [scopedActivities, categoryFilter, directionFilter, searchQuery]);

  // Contributions received for this user's own fund requests (or all requests for admin),
  // merged with any legacy fund_received activity records created before recipientUid existed.
  const receivedDonorRows = useMemo(() => {
    const uid = firebaseUser?.uid;
    if (!uid) return [];
    const showAll = isAdmin && scope === 'all';
    const myRequestIds = new Set(
      allMedicalRequests.filter((m) => m.applicantUid === uid).map((m) => m.id)
    );
    const medByCaseCode = new Map<string, MedicalRequest>();
    for (const m of allMedicalRequests) {
      if (m.caseCode) medByCaseCode.set(m.caseCode, m);
    }

    const rowMap = new Map<
      string,
      {
        id: string;
        requestId: string;
        caseCode: string;
        donorName: string;
        donorEmail?: string;
        donorPhone?: string;
        utrRef: string;
        amount: number;
        status: string;
        createdAtMs?: number;
      }
    >();

    for (const c of contributions) {
      if (!showAll && c.recipientUid !== uid && !myRequestIds.has(c.requestId)) {
        continue;
      }
      rowMap.set(c.id, {
        id: c.id,
        requestId: c.requestId,
        caseCode: c.caseCode,
        donorName: c.donorName,
        donorEmail: c.donorEmail,
        donorPhone: c.donorPhone,
        utrRef: c.utrRef,
        amount: c.amount || 0,
        status: c.status,
        createdAtMs: c.createdAtMs,
      });
    }

    // Backfill older verified donor payments from fund_received activity entries (actual donated amount only)
    for (const act of scopedActivities) {
      if (act.type !== 'fund_received') continue;
      if (rowMap.has(act.refId)) continue;
      const matchedMed = act.refCode ? medByCaseCode.get(act.refCode) : undefined;
      rowMap.set(act.refId || act.id, {
        id: act.refId || act.id,
        requestId: matchedMed?.id || act.refCode || act.refId || act.id,
        caseCode: act.refCode || matchedMed?.caseCode || '—',
        donorName: act.counterpartyName || 'Community Donor',
        donorEmail: undefined,
        donorPhone: undefined,
        utrRef: '',
        amount: act.amount ?? 0,
        status: act.status || 'verified',
        createdAtMs: act.createdAtMs,
      });
    }

    return Array.from(rowMap.values()).sort((a, b) => (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0));
  }, [contributions, scopedActivities, allMedicalRequests, firebaseUser?.uid, isAdmin, scope]);

  const summaryStats = useMemo(() => {
    let foodDonatedCount = 0;
    let foodReceivedCount = 0;
    let fundDonatedTotal = 0;

    for (const a of scopedActivities) {
      if (a.type === 'food_donated') foodDonatedCount += 1;
      if (a.type === 'food_received') foodReceivedCount += 1;
      if (a.type === 'fund_donated' && a.status !== 'rejected') {
        fundDonatedTotal += a.amount ?? 0;
      }
    }

    // Strictly sum actual funds received from donors — never fall back to requestedAmount
    const fundReceivedTotal = receivedDonorRows.reduce(
      (sum, row) => (row.status.toLowerCase() !== 'rejected' ? sum + (row.amount || 0) : sum),
      0
    );

    return {
      foodDonatedCount,
      foodReceivedCount,
      fundDonatedTotal,
      fundReceivedTotal,
    };
  }, [scopedActivities, receivedDonorRows]);

  const donorCaseOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const row of receivedDonorRows) {
      if (!map.has(row.requestId)) {
        const med = activeMedicalById.get(row.requestId);
        map.set(
          row.requestId,
          med ? `${row.caseCode} — ${med.patientName}` : row.caseCode
        );
      }
    }
    return Array.from(map.entries()).map(([id, label]) => ({ id, label }));
  }, [receivedDonorRows, activeMedicalById]);

  const filteredDonorRows = useMemo(() => {
    const q = donorSearch.trim().toLowerCase();
    return receivedDonorRows.filter((c) => {
      if (donorCaseFilter !== 'all' && c.requestId !== donorCaseFilter) return false;
      if (!q) return true;
      return (
        c.donorName.toLowerCase().includes(q) ||
        (c.donorEmail?.toLowerCase().includes(q) ?? false) ||
        (c.donorPhone?.toLowerCase().includes(q) ?? false) ||
        c.utrRef.toLowerCase().includes(q) ||
        c.caseCode.toLowerCase().includes(q)
      );
    });
  }, [receivedDonorRows, donorCaseFilter, donorSearch]);

  const receivedDonorTotal = useMemo(
    () =>
      filteredDonorRows.reduce(
        (sum, row) => (row.status.toLowerCase() !== 'rejected' ? sum + (row.amount || 0) : sum),
        0
      ),
    [filteredDonorRows]
  );

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await refreshPublicData();
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col text-[#0B2545]">
      {/* Top Navigation */}
      <header className="sticky top-0 z-30 bg-white border-b border-[#B9D0EC]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => onNavigate('dashboard')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#B9D0EC] bg-white text-[#0B2545] text-xs font-semibold hover:bg-[#ECF4FF] whitespace-nowrap shrink-0 cursor-pointer"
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

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#0B2545]" aria-label="Activities Navigation">
            <button
              type="button"
              onClick={() => onNavigate('available-food')}
              className="hover:text-[#0B2545] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Browse Food
            </button>
            <button
              type="button"
              onClick={() => onNavigate('donate-food')}
              className="hover:text-[#0B2545] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Donate Food
            </button>
            <button
              type="button"
              onClick={() => onNavigate('fund-dashboard')}
              className="hover:text-[#D11D64] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Fund Donation
            </button>
            <button
              type="button"
              onClick={() => onNavigate('donations-done')}
              className="hover:text-[#0B2545] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Donations Done
            </button>
            <button
              type="button"
              onClick={() => onNavigate('activities')}
              className="text-[#0B2545] font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              Activities
            </button>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <NotificationBell onNavigate={onNavigate} />
            <button
              type="button"
              onClick={() => onNavigate('login')}
              className="px-4 py-2 rounded-lg bg-[#0F62FE] text-white text-xs font-semibold hover:bg-[#0A4EC4] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {profile ? profile.name.split(' ')[0] : 'Login'}
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-10 flex flex-col gap-6">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-xl bg-[#F0F7FF] text-[#0B2545] flex items-center justify-center shrink-0 mt-0.5">
              <History className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-3xl font-bold tracking-tight text-[#0B2545]">
                Account Activities
              </h1>
              <p className="text-sm text-[#0B2545] mt-1">
                Complete personal history of your food and fund donations and receivings.
              </p>
            </div>
          </div>

          {firebaseUser && (
            <button
              type="button"
              disabled={refreshing}
              onClick={() => void handleRefresh()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#B9D0EC] bg-white text-xs font-semibold text-[#0B2545] hover:bg-[#ECF4FF] cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
              Refresh
            </button>
          )}
        </header>

        {!firebaseUser ? (
          <section className="bg-white border border-[#B9D0EC] rounded-2xl p-10 text-center max-w-xl mx-auto flex flex-col items-center gap-4 my-6">
            <div className="w-12 h-12 rounded-full bg-[#F0F7FF] text-[#0B2545] flex items-center justify-center">
              <History className="w-6 h-6" aria-hidden="true" />
            </div>
            <h2 className="text-xl font-bold text-[#0B2545]">Sign in to view your activity history</h2>
            <p className="text-sm text-[#0B2545] leading-relaxed">
              Every member has a private activity timeline covering all food donations, food collections, medical fund contributions, and fund requests.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => onNavigate('login')}
                className="px-5 py-2.5 rounded-lg bg-[#0F62FE] text-white text-sm font-semibold hover:bg-[#0A4EC4] cursor-pointer"
              >
                Sign In with Google
              </button>
              <button
                type="button"
                onClick={() => onNavigate('dashboard')}
                className="px-5 py-2.5 rounded-lg border border-[#B9D0EC] bg-white text-sm font-semibold text-[#0B2545] hover:bg-[#ECF4FF] cursor-pointer"
              >
                Back to Home
              </button>
            </div>
          </section>
        ) : (
          <>
            {/* Active Profile Bar & Admin Scope Toggle */}
            <section className="bg-white border border-[#B9D0EC] rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-full bg-[#F0F7FF] text-[#0B2545] flex items-center justify-center text-xs font-bold shrink-0">
                  {getInitials(profile?.name || firebaseUser.displayName || 'Member')}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#0B2545] truncate">
                    {isAdmin && scope === 'all'
                      ? selectedOwnerUid === 'all'
                        ? 'All Community Members'
                        : accountOptions.find((o) => o.uid === selectedOwnerUid)?.name || 'Selected Member'
                      : profile?.name || firebaseUser.displayName || 'Community Member'}
                  </p>
                  <p className="text-xs text-[#4A6587] truncate">
                    {isAdmin && scope === 'all'
                      ? 'Administrator audit view of individual account histories'
                      : `${profile?.userType || 'Community Member'} · Personal Activity History`}
                  </p>
                </div>
              </div>

              {isAdmin && (
                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex rounded-lg bg-[#F0F7FF] border border-[#B9D0EC] p-1 gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setScope('mine');
                        setSelectedOwnerUid('all');
                      }}
                      className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                        scope === 'mine'
                          ? 'bg-white text-[#0B2545] border border-[#B9D0EC]'
                          : 'text-[#0B2545] hover:text-[#0B2545]'
                      }`}
                    >
                      My Account
                    </button>
                    <button
                      type="button"
                      onClick={() => setScope('all')}
                      className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                        scope === 'all'
                          ? 'bg-[#0F62FE] text-white'
                          : 'text-[#0B2545] hover:text-[#0B2545]'
                      }`}
                    >
                      All Accounts
                    </button>
                  </div>

                  {scope === 'all' && accountOptions.length > 0 && (
                    <select
                      value={selectedOwnerUid}
                      onChange={(e) => setSelectedOwnerUid(e.target.value)}
                      aria-label="Filter by community member"
                      className="rounded-lg border border-[#B9D0EC] bg-white px-3 py-2 text-xs font-medium text-[#0B2545]"
                    >
                      <option value="all">All Community Members ({accountOptions.length})</option>
                      {accountOptions.map((opt) => (
                        <option key={opt.uid} value={opt.uid}>
                          {opt.name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              )}
            </section>

            {/* Summary KPI Cards */}
            <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <article className="bg-white border border-[#B9D0EC] rounded-xl p-5 flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-[#4A6587]">Food Donated</p>
                  <p className="text-2xl font-bold text-[#0B2545] tabular-nums mt-1">
                    {summaryStats.foodDonatedCount}
                  </p>
                </div>
                <div className="w-10 h-10 rounded-full bg-[#F0F7FF] text-[#0B2545] flex items-center justify-center shrink-0">
                  <ArrowUpRight className="w-5 h-5" aria-hidden="true" />
                </div>
              </article>

              <article className="bg-white border border-[#B9D0EC] rounded-xl p-5 flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-[#4A6587]">Food Received</p>
                  <p className="text-2xl font-bold text-[#0B2545] tabular-nums mt-1">
                    {summaryStats.foodReceivedCount}
                  </p>
                </div>
                <div className="w-10 h-10 rounded-full bg-[#F0F7FF] text-[#0B2545] flex items-center justify-center shrink-0">
                  <ArrowDownLeft className="w-5 h-5" aria-hidden="true" />
                </div>
              </article>

              <article className="bg-white border border-[#B9D0EC] rounded-xl p-5 flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-[#4A6587]">Fund Donated</p>
                  <p className="text-2xl font-bold text-[#0B2545] tabular-nums mt-1">
                    {formatAmount(summaryStats.fundDonatedTotal)}
                  </p>
                </div>
                <div className="w-10 h-10 rounded-full bg-[#F0F7FF] text-[#0B2545] flex items-center justify-center shrink-0">
                  <span className="text-base font-bold leading-none" aria-hidden="true">
                    {currency.symbol.trim()}
                  </span>
                </div>
              </article>

              <button
                type="button"
                onClick={() =>
                  document
                    .getElementById('funds-received-section')
                    ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                }
                className="bg-white border border-[#B9D0EC] hover:border-[#F42E79]/60 rounded-xl p-5 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
              >
                <div>
                  <p className="text-xs font-semibold text-[#4A6587]">Fund Received</p>
                  <p className="text-2xl font-bold text-[#0B2545] tabular-nums mt-1">
                    {formatAmount(summaryStats.fundReceivedTotal)}
                  </p>
                </div>
                <div className="w-10 h-10 rounded-full bg-[#F0F7FF] text-[#0B2545] flex items-center justify-center shrink-0">
                  <HeartHandshake className="w-5 h-5" aria-hidden="true" />
                </div>
              </button>
            </section>

            {/* Standalone Section: Funds Received from Donors Only */}
            <section
              id="funds-received-section"
              className="scroll-mt-24 flex flex-col gap-4 pt-2"
              aria-labelledby="funds-received-heading"
            >
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-3 pb-3 border-b border-[#F9A8D4]">
                <div>
                  <h2 id="funds-received-heading" className="text-xl font-bold tracking-tight text-[#0B2545]">
                    Funds Received from Donors
                  </h2>
                  <p className="text-xs sm:text-sm text-[#0B2545] mt-0.5 tabular-nums">
                    {filteredDonorRows.length}{' '}
                    {filteredDonorRows.length === 1 ? 'donation' : 'donations'} received · Total:{' '}
                    <strong className="text-[#0B2545]">{formatAmount(receivedDonorTotal)}</strong>{' '}
                    · Private to you{isAdmin ? ' and admins' : ' and Food-Fund Donation admin'}
                  </p>
                </div>

                {receivedDonorRows.length > 0 && (
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                    {donorCaseOptions.length > 1 && (
                      <select
                        value={donorCaseFilter}
                        onChange={(e) => setDonorCaseFilter(e.target.value)}
                        aria-label="Filter received donations by fund request"
                        className="rounded-lg border border-[#B9D0EC] bg-white px-3 py-2 text-xs font-medium text-[#0B2545]"
                      >
                        <option value="all">All Fund Requests</option>
                        {donorCaseOptions.map((opt) => (
                          <option key={opt.id} value={opt.id}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    )}

                    <div className="relative">
                      <Search
                        className="w-4 h-4 text-[#4A6587] absolute left-3 top-1/2 -translate-y-1/2"
                        aria-hidden="true"
                      />
                      <input
                        type="search"
                        placeholder="Search name, email, phone, UTR..."
                        value={donorSearch}
                        onChange={(e) => setDonorSearch(e.target.value)}
                        className="w-full sm:w-64 rounded-lg border border-[#B9D0EC] bg-white pl-9 pr-3 py-2 text-xs text-[#0B2545]"
                      />
                    </div>
                  </div>
                )}
              </div>

              {filteredDonorRows.length === 0 ? (
                <div className="bg-white border border-[#B9D0EC] rounded-xl px-6 py-8 text-center">
                  <p className="text-sm font-semibold text-[#0B2545]">
                    {receivedDonorRows.length === 0
                      ? 'No funds received from donors yet'
                      : 'No matching donor records'}
                  </p>
                  <p className="text-xs text-[#4A6587] mt-1 max-w-lg mx-auto leading-relaxed">
                    {receivedDonorRows.length === 0
                      ? 'When donors complete verified payments toward your fund request, their name, email, mobile number, UTR number, and amount appear here automatically.'
                      : 'Try clearing your search or selecting a different fund request.'}
                  </p>
                </div>
              ) : (
                <div className="bg-white border border-[#B9D0EC] rounded-xl overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse min-w-[760px]">
                      <thead>
                        <tr className="bg-[#F0F7FF] border-b border-[#F9A8D4] text-[11px] font-semibold uppercase tracking-wide text-[#0B2545]">
                          <th className="py-3 px-4">Date</th>
                          <th className="py-3 px-4">Case ID</th>
                          <th className="py-3 px-4">Donor Name</th>
                          <th className="py-3 px-4">Email</th>
                          <th className="py-3 px-4">Mobile Number</th>
                          <th className="py-3 px-4">UTR Number</th>
                          <th className="py-3 px-4 text-right">Amount Donated</th>
                          <th className="py-3 px-4">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#D6E4F5] text-xs text-[#0B2545]">
                        {filteredDonorRows.map((row) => {
                          const st = statusDisplay(row.status);
                          return (
                            <tr key={row.id} className="hover:bg-[#ECF4FF] transition-colors">
                              <td className="py-3.5 px-4 text-[#4A6587] whitespace-nowrap tabular-nums">
                                {formatActivityDate(row.createdAtMs)}
                              </td>
                              <td className="py-3.5 px-4 font-semibold whitespace-nowrap tabular-nums">
                                {row.caseCode}
                              </td>
                              <td className="py-3.5 px-4 font-medium whitespace-nowrap">
                                {row.donorName}
                              </td>
                              <td className="py-3.5 px-4 text-[#0B2545] break-all">
                                {row.donorEmail || 'Not provided'}
                              </td>
                              <td className="py-3.5 px-4 text-[#0B2545] whitespace-nowrap tabular-nums">
                                {row.donorPhone || 'Not provided'}
                              </td>
                              <td className="py-3.5 px-4 font-medium whitespace-nowrap tabular-nums">
                                {row.utrRef || 'Not recorded'}
                              </td>
                              <td className="py-3.5 px-4 text-right font-bold text-[#0B2545] whitespace-nowrap tabular-nums">
                                {formatAmount(row.amount)}
                              </td>
                              <td className="py-3.5 px-4 whitespace-nowrap">
                                <span className={`font-semibold ${st.className}`}>
                                  {st.label}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </section>

            {/* Standalone Section: General Activity History */}
            <section className="flex flex-col gap-4 pt-6 border-t border-[#B9D0EC]" aria-labelledby="activity-history-heading">
              <div>
                <h2 id="activity-history-heading" className="text-xl font-bold tracking-tight text-[#0B2545]">
                  Other Activities &amp; History
                </h2>
                <p className="text-xs sm:text-sm text-[#0B2545] mt-0.5">
                  Your food donations, collections, outgoing fund contributions, and submitted fund requests.
                </p>
              </div>

            {/* Filter Bar */}
            <section className="bg-white border border-[#B9D0EC] rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="inline-flex rounded-lg bg-[#F0F7FF] border border-[#B9D0EC] p-1 gap-1 self-start">
                {(['all', 'food', 'fund'] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategoryFilter(cat)}
                    className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                      categoryFilter === cat
                        ? cat === 'fund'
                          ? 'bg-[#F42E79] text-white'
                          : 'bg-[#0F62FE] text-white'
                        : 'text-[#0B2545] hover:text-[#0B2545]'
                    }`}
                  >
                    {cat === 'all' ? 'All' : cat === 'food' ? 'Food' : 'Fund'}
                  </button>
                ))}
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 flex-1 md:max-w-lg">
                <select
                  value={directionFilter}
                  onChange={(e) => setDirectionFilter(e.target.value as 'all' | 'donated' | 'received')}
                  aria-label="Filter by action type"
                  className="rounded-lg border border-[#B9D0EC] bg-white px-3 py-2 text-xs font-medium text-[#0B2545]"
                >
                  <option value="all">All Actions</option>
                  <option value="donated">Donated</option>
                  <option value="received">Received / Requested</option>
                </select>

                <div className="relative flex-1">
                  <Search
                    className="w-4 h-4 text-[#4A6587] absolute left-3 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    placeholder="Search title, reference, location..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full rounded-lg border border-[#B9D0EC] bg-[#F0F7FF] pl-9 pr-3 py-2 text-xs text-[#0B2545]"
                  />
                </div>
              </div>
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

            {/* Activity Timeline */}
            {loadingData ? (
              <div className="bg-white border border-[#B9D0EC] rounded-xl p-10 text-center text-sm text-[#4A6587]">
                Loading activity history...
              </div>
            ) : filtered.length === 0 ? (
              <div className="bg-white border border-[#B9D0EC] rounded-xl p-12 text-center flex flex-col items-center gap-3">
                <p className="text-base font-semibold text-[#0B2545]">No activities found yet</p>
                <p className="text-sm text-[#4A6587] max-w-md">
                  Donate surplus food, request food collection, contribute to verified medical cases, or submit a fund request to see your full history here.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-3 mt-2">
                  <button
                    type="button"
                    onClick={() => onNavigate('donate-food')}
                    className="px-4 py-2 rounded-lg bg-[#0F62FE] text-white text-xs font-semibold hover:bg-[#0A4EC4] cursor-pointer"
                  >
                    Donate Food
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('available-food')}
                    className="px-4 py-2 rounded-lg border border-[#B9D0EC] bg-white text-xs font-semibold text-[#0B2545] hover:bg-[#ECF4FF] cursor-pointer"
                  >
                    Browse Food
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('fund-dashboard')}
                    className="px-4 py-2 rounded-lg bg-[#F42E79] text-white text-xs font-semibold hover:bg-[#D11D64] hover:text-white cursor-pointer"
                  >
                    Fund Donation
                  </button>
                </div>
              </div>
            ) : (
              <section className="bg-white border border-[#B9D0EC] rounded-xl divide-y divide-[#D6E4F5]">
                {filtered.map((act) => {
                  const isFood = act.category === 'food';
                  const st = statusDisplay(act.status);
                  const unitLabel = shortUnit(act.unit);

                  return (
                    <article
                      key={act.id}
                      className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[#ECF4FF] transition-colors"
                    >
                      <div className="flex items-start gap-4 min-w-0">
                        <div
                          className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                            isFood
                              ? 'bg-[#F0F7FF] text-[#0B2545]'
                              : 'bg-[#F0F7FF] text-[#0B2545]'
                          }`}
                        >
                          {isFood ? (
                            <Utensils className="w-5 h-5" aria-hidden="true" />
                          ) : (
                            <span className="text-base font-bold leading-none" aria-hidden="true">
                              {currency.symbol.trim()}
                            </span>
                          )}
                        </div>

                        <div className="min-w-0 flex flex-col gap-1">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                            <span
                              className={`font-semibold ${
                                isFood ? 'text-[#0B2545]' : 'text-[#F42E79]'
                              }`}
                            >
                              {activityTypeLabel(act.type)}
                            </span>
                            <span className="text-[#647C99]" aria-hidden="true">
                              ·
                            </span>
                            <span className={`font-semibold ${st.className}`}>{st.label}</span>
                            {act.refCode && (
                              <>
                                <span className="text-[#647C99]" aria-hidden="true">
                                  ·
                                </span>
                                <span className="text-[#4A6587] tabular-nums">{act.refCode}</span>
                              </>
                            )}
                            {isAdmin && scope === 'all' && (
                              <>
                                <span className="text-[#647C99]" aria-hidden="true">
                                  ·
                                </span>
                                <span className="text-[#0B2545] font-medium">{act.ownerName}</span>
                              </>
                            )}
                          </div>

                          <h2 className="text-sm sm:text-base font-semibold text-[#0B2545] leading-snug">
                            {act.title}
                          </h2>

                          <p className="text-xs text-[#0B2545] leading-relaxed">{act.summary}</p>

                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#4A6587]">
                            {act.counterpartyName && <span>With: {act.counterpartyName}</span>}
                            {act.locationLabel && <span>{act.locationLabel}</span>}
                            <span className="tabular-nums">{formatActivityDate(act.createdAtMs)}</span>
                          </div>

                          {act.type === 'food_received' && act.refId && (isAdmin || act.ownerUid === firebaseUser?.uid) && (
                            <div className="mt-2">
                              <button
                                type="button"
                                onClick={() => void handleToggleFoodDonorContact(act)}
                                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F62FE] hover:underline cursor-pointer"
                              >
                                <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                {openContactIds[act.refId] ? 'Hide Donor Details' : 'View Donor Details'}
                              </button>

                              {openContactIds[act.refId] && (
                                <div className="mt-2 rounded-lg border border-[#B9D0EC] bg-[#F0F7FF] px-3 py-2.5 text-xs text-[#0B2545] flex flex-col gap-1 max-w-md">
                                  {loadingContactIds[act.refId] ? (
                                    <p className="text-[#4A6587]">Loading donor details...</p>
                                  ) : unlockedContacts[act.refId] ? (
                                    (() => {
                                      const contact = unlockedContacts[act.refId];
                                      return (
                                        <>
                                          <p className="font-bold text-[#0B2545] flex items-center gap-1.5">
                                            <ShieldCheck className="w-3.5 h-3.5 text-[#0B2545] shrink-0" aria-hidden="true" />
                                            Unlocked Donor Details
                                          </p>
                                          <p className="font-semibold text-[#0B2545]">
                                            {contact.accountName || contact.donorName}
                                          </p>
                                          {(contact.accountEmail || contact.donorEmail) && (
                                            <p className="break-all">
                                              <span className="font-semibold">Email:</span>{' '}
                                              {contact.accountEmail || contact.donorEmail}
                                            </p>
                                          )}
                                          {contact.phoneVerified && contact.verifiedPhone ? (
                                            <p className="tabular-nums">
                                              <span className="font-semibold">Verified Mobile:</span>{' '}
                                              {contact.verifiedPhone}
                                            </p>
                                          ) : (
                                            (contact.accountPhone || contact.donorMobile) && (
                                              <p className="tabular-nums">
                                                <span className="font-semibold">Mobile:</span>{' '}
                                                {contact.accountPhone || contact.donorMobile}
                                              </p>
                                            )
                                          )}
                                          {contact.donorMobile &&
                                            contact.donorMobile !==
                                              (contact.phoneVerified && contact.verifiedPhone
                                                ? contact.verifiedPhone
                                                : contact.accountPhone) && (
                                              <p className="tabular-nums">
                                                <span className="font-semibold">Pickup Mobile:</span>{' '}
                                                {contact.donorMobile}
                                              </p>
                                            )}
                                          <p className="text-[#4A6587]">{contact.pickupAddress}</p>
                                        </>
                                      );
                                    })()
                                  ) : (
                                    <p className="text-[#4A6587]">
                                      {contactErrors[act.refId] || 'Donor details are unavailable.'}
                                    </p>
                                  )}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="sm:text-right shrink-0 pl-14 sm:pl-0 flex flex-col sm:items-end gap-2">
                        {isFood && act.quantity !== undefined ? (
                          <div>
                            <p className="text-base font-bold text-[#0B2545] tabular-nums">
                              {act.direction === 'received' ? '+' : ''}
                              {act.quantity} {unitLabel}
                            </p>
                            {act.remainingQuantity !== undefined && (
                              <p className="text-xs text-[#4A6587] tabular-nums">
                                {act.remainingQuantity} {unitLabel} left
                              </p>
                            )}
                          </div>
                        ) : act.amount !== undefined ? (
                          <p className="text-base font-bold text-[#0B2545] tabular-nums">
                            {formatAmount(act.amount)}
                          </p>
                        ) : null}

                        {(() => {
                          const liveFoodDoc =
                            act.type === 'food_donated' ? activeFoodById.get(act.refId) : undefined;
                          const canOwnerManageFood =
                            Boolean(liveFoodDoc) &&
                            Boolean(firebaseUser) &&
                            liveFoodDoc?.ownerId === firebaseUser?.uid &&
                            liveFoodDoc?.status === 'available';
                          if (canOwnerManageFood && liveFoodDoc) {
                            return (
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => setEditTarget(liveFoodDoc)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#B9D0EC] bg-white text-[#0B2545] text-xs font-semibold hover:bg-[#ECF4FF] cursor-pointer"
                                >
                                  <Pencil className="w-3 h-3" aria-hidden="true" />
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setCancelTarget(liveFoodDoc)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#FBCFE8] bg-white text-[#F42E79] text-xs font-semibold hover:bg-[#ECF4FF] cursor-pointer"
                                >
                                  <Trash2 className="w-3 h-3" aria-hidden="true" />
                                  Cancel
                                </button>
                              </div>
                            );
                          }

                          const liveMedDoc =
                            act.type === 'fund_requested'
                              ? activeMedicalById.get(act.refId)
                              : undefined;
                          const canOwnerCancelFund =
                            Boolean(liveMedDoc) &&
                            Boolean(firebaseUser) &&
                            liveMedDoc?.applicantUid === firebaseUser?.uid &&
                            (liveMedDoc?.status === 'pending' ||
                              liveMedDoc?.status === 'approved' ||
                              liveMedDoc?.status === 'docs_required');
                          if (canOwnerCancelFund && liveMedDoc) {
                            return (
                              <button
                                type="button"
                                onClick={() => setCancelFundTarget(liveMedDoc)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#FBCFE8] bg-white text-[#F42E79] text-xs font-semibold hover:bg-[#ECF4FF] cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" aria-hidden="true" />
                                Cancel Request
                              </button>
                            );
                          }

                          return null;
                        })()}
                      </div>
                    </article>
                  );
                })}
              </section>
            )}
            </section>
          </>
        )}
      </main>

      <EditFoodModal
        donation={editTarget}
        onClose={() => setEditTarget(null)}
        onSave={async (donation, input) => {
          setActionError('');
          await updateFoodDonation(donation, input);
          setActionMsg(`"${input.foodName}" has been updated.`);
        }}
      />

      <ConfirmModal
        open={Boolean(cancelTarget)}
        title="Cancel Food Donation?"
        body={
          cancelTarget
            ? `Are you sure you want to cancel "${cancelTarget.foodName}" (${cancelTarget.refCode})? It will immediately disappear from Browse Food and stop further requests.`
            : ''
        }
        confirmLabel="Cancel Donation"
        confirmVariant="danger"
        busy={cancelBusy}
        onCancel={() => !cancelBusy && setCancelTarget(null)}
        onConfirm={async () => {
          if (!cancelTarget) return;
          setActionError('');
          setCancelBusy(true);
          try {
            await cancelFoodDonation(cancelTarget);
            setActionMsg(`"${cancelTarget.foodName}" has been cancelled.`);
            setCancelTarget(null);
          } catch (err) {
            setActionError(err instanceof Error ? err.message : 'Unable to cancel this donation.');
            setCancelTarget(null);
          } finally {
            setCancelBusy(false);
          }
        }}
      />

      <ConfirmModal
        open={Boolean(cancelFundTarget)}
        title="Cancel Fund Request?"
        body={
          cancelFundTarget
            ? `Are you sure you want to cancel fund request ${cancelFundTarget.caseCode} for "${cancelFundTarget.patientName}"? It will be removed from the Fund Donation dashboard and stop further contributions.`
            : ''
        }
        confirmLabel="Cancel Fund Request"
        confirmVariant="danger"
        busy={cancelBusy}
        onCancel={() => !cancelBusy && setCancelFundTarget(null)}
        onConfirm={async () => {
          if (!cancelFundTarget) return;
          setActionError('');
          setCancelBusy(true);
          try {
            await cancelMedicalRequest(cancelFundTarget);
            setActionMsg(`Fund request ${cancelFundTarget.caseCode} has been cancelled.`);
            setCancelFundTarget(null);
          } catch (err) {
            setActionError(
              err instanceof Error ? err.message : 'Unable to cancel this fund request.'
            );
            setCancelFundTarget(null);
          } finally {
            setCancelBusy(false);
          }
        }}
      />
    </div>
  );
}
