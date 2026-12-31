import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  History,
  Home,
  Lock,
  MessageSquare,
  Pencil,
  PlusCircle,
  Search,
  ShieldCheck,
  Trash2,
  Utensils,
  X,
} from 'lucide-react';
import { useFoodShare } from '../context/FoodShareContext';
import { FOOD_IMAGE_MAP } from '../data/seedData';
import {
  compareFoodByExpiryPriority,
  formatTimeRemainingShort,
  getFoodClaimerUids,
  getInitials,
  isExpired,
  isExpiringSoon,
  isFoodClaimedByUid,
  isNearExpiry,
  NEAR_EXPIRY_HOURS,
} from '../lib/format';
import {
  getCountryName,
  getStateName,
  getStateOptions,
  useDistrictOptions,
} from '../lib/locations';
import { ConfirmModal } from '../components/ConfirmModal';
import { EditFoodModal } from '../components/EditFoodModal';
import { NotificationBell } from '../components/NotificationBell';
import { BrandLogo } from '../components/BrandLogo';
import { SafeImage } from '../components/SafeImage';
import { SearchableSelect, type SearchableOption } from '../components/SearchableSelect';
import type { FoodDonation, RoutePath } from '../types';

interface AvailableFoodPageProps {
  onNavigate: (route: RoutePath) => void;
}

function shortUnitLabel(unit: FoodDonation['unit']): string {
  if (unit === 'Meals / Servings') return 'Meals';
  if (unit === 'Kilograms (kg)') return 'kg';
  return unit;
}

function formatFoodLocation(food: FoodDonation): string {
  const parts = [food.village, food.mandal, food.district, food.state, food.country].filter(Boolean);
  const base = parts.length > 0 ? parts.join(', ') : food.locality;
  return `${base}${food.pincode ? ` · PIN ${food.pincode}` : ''}`;
}

function isFoodClaimedByUser(food: FoodDonation, uid: string | undefined): boolean {
  return isFoodClaimedByUid(food, uid);
}

function formatClaimError(err: unknown): string {
  const fallback = 'Unable to request collection. Please sign in and try again.';
  if (!(err instanceof Error) || !err.message) return fallback;
  const raw = err.message.trim();
  if (raw.startsWith('{') && raw.endsWith('}')) {
    try {
      const parsed = JSON.parse(raw) as { error?: string; authInfo?: { userId?: string | null } };
      const inner = typeof parsed.error === 'string' ? parsed.error : '';
      if (!parsed.authInfo?.userId) {
        return 'Please sign in with Google to request food collection.';
      }
      if (/insufficient permissions|permission[- ]denied/i.test(inner)) {
        return 'Unable to claim this food donation with this account. Please refresh the page and ensure you are signed in with a verified Google account in the same country as the donation.';
      }
      if (inner) return inner;
    } catch {
      // Fall through to raw message
    }
  }
  if (/insufficient permissions|permission[- ]denied/i.test(raw)) {
    return 'Unable to claim this food donation with this account. Please refresh the page and ensure you are signed in with a verified Google account in the same country as the donation.';
  }
  return raw;
}

export function AvailableFoodPage({ onNavigate }: AvailableFoodPageProps) {
  const {
    firebaseUser,
    profile,
    foodDonations,
    unlockedContacts,
    claimFoodDonation,
    markFoodCollected,
    updateFoodDonation,
    cancelFoodDonation,
    loadFoodPrivateContact,
    countryCode: appCountryCode,
  } = useFoodShare();

  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const countryIso = appCountryCode || 'IN';
  const [stateIso, setStateIso] = useState('');
  const [districtFilter, setDistrictFilter] = useState('');
  const [sortBy, setSortBy] = useState<'expiring' | 'quantity'>('expiring');
  const [toastMsg, setToastMsg] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  // Partial Quantity Collection Request Modal State
  const [claimTarget, setClaimTarget] = useState<FoodDonation | null>(null);
  const [receiverOrg, setReceiverOrg] = useState('');
  const [requestQtyInput, setRequestQtyInput] = useState('');
  const [claimModalError, setClaimModalError] = useState('');
  const [claimBusy, setClaimBusy] = useState(false);

  // Owner-only Edit & Cancel State
  const [editTarget, setEditTarget] = useState<FoodDonation | null>(null);
  const [cancelTarget, setCancelTarget] = useState<FoodDonation | null>(null);
  const [cancelBusy, setCancelBusy] = useState(false);

  useEffect(() => {
    setStateIso('');
    setDistrictFilter('');
  }, [countryIso]);

  const stateOptionsRaw = useMemo(
    () => (countryIso ? getStateOptions(countryIso) : []),
    [countryIso]
  );

  const stateFilterOptions = useMemo<SearchableOption[]>(
    () => [{ value: '', label: 'All States' }, ...stateOptionsRaw],
    [stateOptionsRaw]
  );

  const districtOptionsRaw = useDistrictOptions(countryIso, stateIso);

  const districtFilterOptions = useMemo<SearchableOption[]>(
    () => [{ value: '', label: 'All Districts' }, ...districtOptionsRaw],
    [districtOptionsRaw]
  );

  const selectedCountryName = countryIso ? getCountryName(countryIso) : '';
  const selectedStateName = countryIso && stateIso ? getStateName(countryIso, stateIso) : '';

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return foodDonations
      .filter((item) => {
        if (isExpired(item.expiryAt, nowMs)) {
          return false;
        }
        const claimedByMe = isFoodClaimedByUser(item, firebaseUser?.uid);
        const publiclyAvailable = item.status === 'available' && item.quantity >= 5;
        // Keep out-of-quantity / <5 / claimed items visible ONLY to the user who claimed them
        // so they can always view unlocked donor details and mark pickup collected.
        const visibleAsMyClaim =
          claimedByMe &&
          (item.status === 'claimed' || (item.status === 'available' && item.quantity < 5));
        if (!publiclyAvailable && !visibleAsMyClaim) {
          return false;
        }
        const matchesText =
          !q ||
          item.foodName.toLowerCase().includes(q) ||
          item.locality.toLowerCase().includes(q) ||
          (item.village?.toLowerCase().includes(q) ?? false) ||
          (item.mandal?.toLowerCase().includes(q) ?? false) ||
          (item.district?.toLowerCase().includes(q) ?? false) ||
          (item.state?.toLowerCase().includes(q) ?? false) ||
          (item.country?.toLowerCase().includes(q) ?? false) ||
          item.pincode.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q);
        const matchesCat = categoryFilter === 'all' || item.category === categoryFilter;
        const matchesCountry =
          !selectedCountryName ||
          (item.country?.toLowerCase() === selectedCountryName.toLowerCase());
        const matchesState =
          !selectedStateName ||
          (item.state?.toLowerCase() === selectedStateName.toLowerCase());
        const matchesDistrict =
          !districtFilter ||
          (item.district?.toLowerCase() === districtFilter.toLowerCase());
        return matchesText && matchesCat && matchesCountry && matchesState && matchesDistrict;
      })
      .sort((a, b) => compareFoodByExpiryPriority(a, b, sortBy, nowMs));
  }, [
    foodDonations,
    firebaseUser?.uid,
    searchQuery,
    categoryFilter,
    selectedCountryName,
    selectedStateName,
    districtFilter,
    sortBy,
    nowMs,
  ]);

  // Automatically fetch unlocked donor contact details once for any visible listing claimed by the current user
  const attemptedContactIdsRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    attemptedContactIdsRef.current.clear();
    setClaimTarget(null);
    setClaimModalError('');
  }, [firebaseUser?.uid]);

  useEffect(() => {
    const uid = firebaseUser?.uid;
    filtered.forEach((food) => {
      if (
        isFoodClaimedByUser(food, uid) &&
        !unlockedContacts[food.id] &&
        !attemptedContactIdsRef.current.has(food.id)
      ) {
        attemptedContactIdsRef.current.add(food.id);
        void loadFoodPrivateContact(food);
      }
    });
  }, [filtered, firebaseUser?.uid, unlockedContacts, loadFoodPrivateContact]);

  const urgentCount = useMemo(
    () =>
      filtered.filter((f) => isNearExpiry(f.expiryAt, NEAR_EXPIRY_HOURS, nowMs)).length,
    [filtered, nowMs]
  );

  const myClaimedVisibleCount = useMemo(
    () =>
      foodDonations.filter(
        (f) =>
          !isExpired(f.expiryAt, nowMs) &&
          isFoodClaimedByUser(f, firebaseUser?.uid) &&
          (f.status === 'claimed' || (f.status === 'available' && f.quantity < 5))
      ).length,
    [foodDonations, firebaseUser?.uid, nowMs]
  );

  const activeCount = foodDonations.filter(
    (f) => f.status === 'available' && f.quantity >= 5 && !isExpired(f.expiryAt, nowMs)
  ).length;
  const hasFilters = Boolean(
    searchQuery.trim() || categoryFilter !== 'all' || stateIso || districtFilter
  );

  const resetFilters = () => {
    setSearchQuery('');
    setCategoryFilter('all');
    setStateIso('');
    setDistrictFilter('');
  };

  const openClaimModal = (food: FoodDonation) => {
    setErrorMsg('');
    setClaimModalError('');
    setClaimTarget(food);
    setReceiverOrg(profile?.name || '');
    setRequestQtyInput(String(food.quantity));
  };

  const closeClaimModal = () => {
    if (claimBusy) return;
    setClaimTarget(null);
    setClaimModalError('');
  };

  const handleConfirmClaim = async (e: FormEvent) => {
    e.preventDefault();
    if (!claimTarget) return;
    setClaimModalError('');

    const parsedQty = Math.floor(Number(requestQtyInput));
    if (!Number.isFinite(parsedQty) || parsedQty <= 0) {
      setClaimModalError('Please enter a valid positive quantity you want to receive.');
      return;
    }
    if (parsedQty > claimTarget.quantity) {
      setClaimModalError(
        `You can request up to ${claimTarget.quantity} ${shortUnitLabel(claimTarget.unit)}.`
      );
      return;
    }
    const orgName = receiverOrg.trim() || profile?.name || 'Registered Receiver';

    setClaimBusy(true);
    setBusyId(claimTarget.id);
    try {
      const result = await claimFoodDonation(claimTarget, orgName, parsedQty);
      const unitLabel = shortUnitLabel(claimTarget.unit);
      if (result.remainingQty >= 5) {
        setToastMsg(
          `Requested ${result.claimedQty} ${unitLabel} from "${claimTarget.foodName}". Donor pickup details are shown on the card below, and ${result.remainingQty} ${unitLabel} remain for others.`
        );
      } else if (result.remainingQty > 0) {
        setToastMsg(
          `Requested ${result.claimedQty} ${unitLabel} from "${claimTarget.foodName}". Donor pickup details are shown on your card below. Fewer than 5 ${unitLabel} remain, so this listing is hidden from other users.`
        );
      } else {
        setToastMsg(
          `Claimed all remaining ${result.claimedQty} ${unitLabel} of "${claimTarget.foodName}". Donor pickup details are unlocked on your card below, and this listing is now hidden from other users.`
        );
      }
      setClaimTarget(null);
    } catch (err) {
      setClaimModalError(formatClaimError(err));
    } finally {
      setClaimBusy(false);
      setBusyId(null);
    }
  };

  const handleMarkCollected = async (food: FoodDonation) => {
    setErrorMsg('');
    setBusyId(food.id);
    try {
      await markFoodCollected(food);
      setToastMsg(`"${food.foodName}" marked as collected. Thank you for rescuing this meal!`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update status.');
    } finally {
      setBusyId(null);
    }
  };

  const handleUnlockContact = async (food: FoodDonation) => {
    await loadFoodPrivateContact(food);
  };

  const handleConfirmCancel = async () => {
    if (!cancelTarget) return;
    setErrorMsg('');
    setCancelBusy(true);
    try {
      await cancelFoodDonation(cancelTarget);
      setToastMsg(`"${cancelTarget.foodName}" has been cancelled and removed from Browse Food.`);
      setCancelTarget(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to cancel this donation.');
      setCancelTarget(null);
    } finally {
      setCancelBusy(false);
    }
  };

  const liveRequestedQty = Math.floor(Number(requestQtyInput) || 0);
  const liveRemainingPreview = claimTarget
    ? Math.max(0, claimTarget.quantity - Math.max(0, liveRequestedQty))
    : 0;

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-[#F0F7FF] text-[#0B2545]">
      {/* NGO Sidebar */}
      <aside className="w-full lg:w-64 bg-white border-b lg:border-b-0 lg:border-r border-[#B9D0EC] shrink-0 lg:min-h-screen flex flex-col justify-between">
        <div className="p-6 flex flex-col gap-6">
          <button
            type="button"
            onClick={() => onNavigate('dashboard')}
            className="text-xl font-bold tracking-tight text-[#0B2545] text-left cursor-pointer"
          >
            <span className="inline-flex items-center gap-2"><BrandLogo className="w-7 h-7" /><span>Food-Fund Donation</span></span>
          </button>

          <nav className="flex lg:flex-col gap-1 overflow-x-auto" aria-label="NGO Navigation">
            <button
              type="button"
              onClick={() => onNavigate('available-food')}
              className="flex items-center gap-3 px-3.5 py-2.5 rounded-lg bg-[#F0F7FF] text-[#0B2545] text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Utensils className="w-4 h-4" aria-hidden="true" />
              Browse Food
            </button>
            <button
              type="button"
              onClick={() => onNavigate('donate-food')}
              className="flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-[#0B2545] hover:bg-[#ECF4FF] hover:text-[#0B2545] text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer"
            >
              <PlusCircle className="w-4 h-4" aria-hidden="true" />
              Donate Food
            </button>
            <button
              type="button"
              onClick={() => onNavigate('activities')}
              className="flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-[#0B2545] hover:bg-[#ECF4FF] hover:text-[#0B2545] text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer"
            >
              <History className="w-4 h-4" aria-hidden="true" />
              Activities
            </button>
            <button
              type="button"
              onClick={() => onNavigate('dashboard')}
              className="flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-[#0B2545] hover:bg-[#ECF4FF] hover:text-[#0B2545] text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Home className="w-4 h-4" aria-hidden="true" />
              Home
            </button>
          </nav>
        </div>

        <div className="hidden lg:block p-6 border-t border-[#B9D0EC]">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-[#F0F7FF] text-[#0B2545] flex items-center justify-center text-xs font-bold shrink-0">
              {getInitials(profile?.name || 'Member')}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#0B2545] truncate">
                {profile?.name || 'Member'}
              </p>
              <p className="text-xs text-[#4A6587] truncate">
                {profile ? profile.userType : 'Registered NGO'}
              </p>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 p-6 lg:p-10 max-w-6xl w-full">
        <div className="mb-4 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => onNavigate('dashboard')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#B9D0EC] bg-white text-[#0B2545] text-xs font-semibold hover:bg-[#ECF4FF] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            Back
          </button>
          <NotificationBell onNavigate={onNavigate} />
        </div>

        <header className="flex flex-wrap items-end justify-between gap-4 mb-6">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-[#0B2545]">
              Available Food Donations
            </h1>
            <p className="text-sm text-[#0B2545] mt-1">
              Showing food donations in {selectedCountryName || countryIso}. Filter by State and District, and request only the quantity you need.
            </p>
          </div>
          <div className="text-right">
            <p className="text-sm font-semibold text-[#0B2545] tabular-nums">
              {activeCount} active {activeCount === 1 ? 'listing' : 'listings'} available
            </p>
            {myClaimedVisibleCount > 0 && (
              <p className="text-xs font-semibold text-[#0B2545] tabular-nums mt-0.5">
                {myClaimedVisibleCount} claimed {myClaimedVisibleCount === 1 ? 'pickup' : 'pickups'} showing donor details for you
              </p>
            )}
            {urgentCount > 0 && (
              <p className="text-xs font-semibold text-[#F42E79] tabular-nums mt-0.5">
                {urgentCount} near expiry (within {NEAR_EXPIRY_HOURS}h) pinned at top
              </p>
            )}
          </div>
        </header>

        {/* Search & Location Filter Bar (Country, State, District) */}
        <section className="bg-white border border-[#B9D0EC] rounded-xl p-4 mb-6 flex flex-col gap-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div className="relative">
              <Search
                className="w-4 h-4 text-[#4A6587] absolute left-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                type="search"
                placeholder="Search food, village, mandal, or PIN..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full rounded-lg border border-[#B9D0EC] bg-[#F0F7FF] pl-9 pr-3 py-2.5 text-sm text-[#0B2545]"
              />
            </div>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="Filter by category"
              className="w-full rounded-lg border border-[#B9D0EC] bg-white px-3 py-2.5 text-sm text-[#0B2545]"
            >
              <option value="all">All Categories</option>
              <option value="Cooked Meals">Cooked Meals</option>
              <option value="Rice and Grains">Rice and Grains</option>
              <option value="Bakery Items">Bakery Items</option>
              <option value="Fruits">Fruits</option>
              <option value="Vegetables">Vegetables</option>
              <option value="Packaged Food">Packaged Food</option>
              <option value="Other">Other</option>
            </select>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'expiring' | 'quantity')}
              aria-label="Sort listings"
              className="w-full rounded-lg border border-[#B9D0EC] bg-white px-3 py-2.5 text-sm text-[#0B2545]"
            >
              <option value="expiring">Sort by Expiring Soon</option>
              <option value="quantity">Sort by Most Quantity</option>
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div
              className="w-full rounded-lg border border-[#B9D0EC] bg-[#F0F7FF] px-3 py-2.5 text-sm text-[#0B2545] flex items-center justify-between gap-2"
              aria-label="Active country"
            >
              <span className="font-medium truncate">
                {selectedCountryName || countryIso} ({countryIso})
              </span>
              <Lock className="w-3.5 h-3.5 text-[#4A6587] shrink-0" aria-hidden="true" />
            </div>

            <SearchableSelect
              options={stateFilterOptions}
              value={stateIso}
              onChange={(nextStateIso) => {
                setStateIso(nextStateIso);
                setDistrictFilter('');
              }}
              disabled={!countryIso || stateOptionsRaw.length === 0}
              placeholder={countryIso ? 'All States' : 'Select country first'}
              searchPlaceholder="Search state..."
              ariaLabel="Filter by state"
              emptyText="No matching states"
            />

            <SearchableSelect
              options={districtFilterOptions}
              value={districtFilter}
              onChange={setDistrictFilter}
              disabled={!stateIso || districtOptionsRaw.length === 0}
              placeholder={stateIso ? 'All Districts' : 'Select state first'}
              searchPlaceholder="Search district..."
              ariaLabel="Filter by district"
              emptyText="No matching districts"
            />
          </div>

          {hasFilters && (
            <div className="flex items-center justify-end">
              <button
                type="button"
                onClick={resetFilters}
                className="text-xs font-semibold text-[#0B2545] hover:underline cursor-pointer"
              >
                Clear All Filters
              </button>
            </div>
          )}
        </section>

        {toastMsg && (
          <div className="mb-6 bg-[#F0F7FF] border border-[#0F62FE] rounded-xl p-4 flex items-center justify-between gap-4">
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

        {errorMsg && (
          <div className="mb-6 bg-[#F0F7FF] border border-[#F9A8D4] rounded-xl p-4 text-sm text-[#0B2545]">
            {errorMsg}
          </div>
        )}

        {filtered.length === 0 ? (
          <div className="bg-white border border-[#B9D0EC] rounded-xl p-12 text-center flex flex-col items-center gap-3">
            <p className="text-base font-semibold text-[#0B2545]">No matching food donations</p>
            <p className="text-sm text-[#4A6587]">
              Try adjusting your Country, State, District, or category filters.
            </p>
            <button
              type="button"
              onClick={resetFilters}
              className="mt-2 px-4 py-2 rounded-lg border border-[#B9D0EC] bg-white text-sm font-semibold text-[#0B2545] hover:bg-[#ECF4FF] cursor-pointer"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-stretch">
            {filtered.map((food) => {
              const contact = unlockedContacts[food.id];
              const nearExpiry = isNearExpiry(food.expiryAt, NEAR_EXPIRY_HOURS, nowMs);
              const urgent = nearExpiry || isExpiringSoon(food.expiryAt);
              const timeLeftLabel = nearExpiry
                ? formatTimeRemainingShort(food.expiryAt, nowMs)
                : null;
              const unitLabel = shortUnitLabel(food.unit);
              const originalQty = food.originalQuantity ?? food.quantity;
              const isPartiallyClaimed = food.quantity > 0 && food.quantity < originalQty;
              const isClaimedByMe = isFoodClaimedByUser(food, firebaseUser?.uid);
              const isOwner = Boolean(firebaseUser?.uid && food.ownerId === firebaseUser.uid);

              return (
                <article
                  key={food.id}
                  className={`bg-white border rounded-xl overflow-hidden flex flex-col justify-between ${
                    isClaimedByMe && (food.status === 'claimed' || food.quantity < 5)
                      ? 'border-[#0F62FE]/50 border-l-4 border-l-[#0F62FE]'
                      : nearExpiry
                      ? 'border-[#F9A8D4] border-l-4 border-l-[#F42E79]'
                      : 'border-[#B9D0EC]'
                  }`}
                >
                  <div>
                    <SafeImage
                      src={food.imageDataUrl || FOOD_IMAGE_MAP[food.imageKey]}
                      alt={food.foodName}
                      className="w-full h-44 object-cover"
                      fallbackLabel={food.category}
                    />
                    <div className="p-5 flex flex-col gap-2">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-[#0B2545]">{food.category}</span>
                        <span
                          className={`font-semibold tabular-nums ${
                            urgent ? 'text-[#F42E79]' : 'text-[#0B2545]'
                          }`}
                        >
                          {timeLeftLabel ? `Priority · ${timeLeftLabel}` : food.expiryLabel}
                        </span>
                      </div>

                      <h2 className="text-base font-semibold text-[#0B2545] leading-snug">
                        {food.foodName}
                      </h2>

                      <p className="text-xs font-semibold text-[#0B2545] tabular-nums">
                        {food.quantity > 0 ? (
                          <>
                            {food.quantity} {unitLabel} available
                            {isPartiallyClaimed && (
                              <span className="font-normal text-[#4A6587]">
                                {' '}
                                (of {originalQty} donated)
                              </span>
                            )}
                          </>
                        ) : (
                          <span className="text-[#0B2545]">
                            {isClaimedByMe
                              ? getFoodClaimerUids(food).length > 1
                                ? `All ${originalQty} ${unitLabel} claimed (including your portion)`
                                : `All ${originalQty} ${unitLabel} claimed by you`
                              : `0 ${unitLabel} remaining (all ${originalQty} claimed)`}
                          </span>
                        )}
                      </p>

                      {isClaimedByMe && (food.status === 'claimed' || food.quantity < 5) && (
                        <p className="text-xs font-semibold text-[#0B2545] bg-[#F0F7FF] rounded-md px-2.5 py-1.5">
                          Hidden from other users · Donor details unlocked for your pickup
                        </p>
                      )}

                      <p className="text-xs text-[#4A6587]">
                        {food.dietType} · {food.condition}
                      </p>

                      <p className="text-xs text-[#4A6587] tabular-nums">
                        {formatFoodLocation(food)}
                      </p>

                      <p className="text-xs text-[#0B2545]">
                        Donor: {food.donorDisplayName}
                        {isClaimedByMe && contact && (contact.accountEmail || contact.donorEmail) && (
                          <span className="font-semibold text-[#0B2545] break-all">
                            {' '}· {contact.accountEmail || contact.donorEmail} (Google Account)
                          </span>
                        )}
                        {food.status === 'claimed' && (
                          <span className="text-[#F42E79] font-semibold">
                            {' '}
                            · {isClaimedByMe ? 'Claimed by You' : 'Fully Claimed'}
                          </span>
                        )}
                        {food.status === 'collected' && (
                          <span className="text-[#0B2545] font-semibold"> · Collected</span>
                        )}
                      </p>

                      {isClaimedByMe && contact ? (
                        <div className="mt-2 pt-2.5 border-t border-[#B9D0EC] bg-[#F0F7FF]/60 -mx-1 px-3 py-2.5 rounded-lg text-xs text-[#0B2545] flex flex-col gap-1">
                          <p className="font-bold text-[#0B2545] flex items-center gap-1.5">
                            <ShieldCheck className="w-3.5 h-3.5 text-[#0B2545] shrink-0" aria-hidden="true" />
                            Verified Donor Account
                          </p>
                          <p className="font-semibold text-[#0B2545]">
                            {contact.accountName || contact.donorName}
                          </p>
                          {(contact.accountEmail || contact.donorEmail) && (
                            <p className="text-[#0B2545] break-all">
                              <span className="font-semibold text-[#0B2545]">
                                Google Verified Email:
                              </span>{' '}
                              {contact.accountEmail || contact.donorEmail}
                            </p>
                          )}
                          {contact.phoneVerified && contact.verifiedPhone ? (
                            <p className="text-[#0B2545] tabular-nums">
                              <span className="font-semibold text-[#0B2545]">
                                Verified Mobile (OTP Verified):
                              </span>{' '}
                              {contact.verifiedPhone}
                            </p>
                          ) : (
                            (contact.accountPhone || contact.donorMobile) && (
                              <p className="text-[#0B2545] tabular-nums">
                                <span className="font-semibold">Registered Mobile:</span>{' '}
                                {contact.accountPhone || contact.donorMobile}
                              </p>
                            )
                          )}
                          {contact.donorMobile &&
                            contact.donorMobile !== (contact.phoneVerified && contact.verifiedPhone ? contact.verifiedPhone : contact.accountPhone) && (
                              <p className="text-[#0B2545] tabular-nums">
                                <span className="font-semibold text-[#0B2545]">Pickup Mobile:</span>{' '}
                                {contact.donorMobile}
                              </p>
                            )}
                          <p className="text-[#4A6587]">{contact.pickupAddress}</p>
                        </div>
                      ) : isClaimedByMe ? (
                        <button
                          type="button"
                          onClick={() => void handleUnlockContact(food)}
                          className="mt-1 inline-flex items-center gap-1.5 text-xs font-semibold text-[#0B2545] hover:underline cursor-pointer"
                        >
                          <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                          View Pickup Contact
                        </button>
                      ) : (
                        <p className="text-xs text-[#4A6587] pt-1">
                          Contact unlocks upon collection request
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="p-5 pt-0 flex flex-col gap-2">
                    {food.status === 'available' && food.quantity > 0 && !isOwner && (
                      <button
                        type="button"
                        disabled={busyId === food.id}
                        onClick={() => openClaimModal(food)}
                        className="w-full px-4 py-2.5 rounded-lg bg-[#0F62FE] text-white text-sm font-semibold hover:bg-[#0A4EC4] transition-colors cursor-pointer disabled:opacity-60"
                      >
                        {busyId === food.id ? 'Requesting...' : 'Request Collection'}
                      </button>
                    )}
                    {isOwner && food.status === 'available' && (
                      <p className="text-xs font-semibold text-[#4A6587] text-center py-1">
                        Your donation listing
                      </p>
                    )}
                    {isOwner && food.status === 'available' && (
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setEditTarget(food)}
                          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-[#B9D0EC] bg-white text-[#0B2545] text-xs font-semibold hover:bg-[#ECF4FF] transition-colors cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => setCancelTarget(food)}
                          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-[#FBCFE8] bg-white text-[#F42E79] text-xs font-semibold hover:bg-[#ECF4FF] transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          Cancel
                        </button>
                      </div>
                    )}
                    {food.status === 'claimed' && (isClaimedByMe || isOwner) && (
                      <button
                        type="button"
                        disabled={busyId === food.id}
                        onClick={() => void handleMarkCollected(food)}
                        className="w-full px-4 py-2.5 rounded-lg border border-[#0F62FE] bg-[#F0F7FF] text-[#0B2545] text-sm font-semibold hover:bg-[#0A4EC4] hover:text-white transition-colors cursor-pointer disabled:opacity-60"
                      >
                        {busyId === food.id ? 'Updating...' : 'Mark Collected'}
                      </button>
                    )}
                    {food.status === 'collected' && (
                      <span className="w-full text-center px-4 py-2.5 rounded-lg bg-[#F0F7FF] text-[#0B2545] text-sm font-semibold">
                        Collected
                      </span>
                    )}
                    {!food.isSample && isClaimedByMe && !isOwner && firebaseUser?.uid && (
                      <button
                        type="button"
                        onClick={() => {
                          window.dispatchEvent(
                            new CustomEvent('foodshare:open-food-thread', {
                              detail: {
                                donationId: food.id,
                                refCode: food.refCode || 'FOOD',
                                foodName: food.foodName || 'Food Donation',
                                donorUid: food.ownerId,
                                receiverUid: firebaseUser.uid,
                                counterpartyName:
                                  contact?.accountName ||
                                  contact?.donorName ||
                                  food.donorDisplayName ||
                                  'Food Donor',
                              },
                            })
                          );
                        }}
                        className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#0F62FE] text-white text-sm font-semibold hover:bg-[#0A4EC4] transition-colors cursor-pointer"
                      >
                        <MessageSquare className="w-4 h-4" aria-hidden="true" />
                        Message Donor
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>

      {/* Request Quantity Modal */}
      {claimTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B2545]/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="claim-modal-title"
          onClick={closeClaimModal}
        >
          <div
            className="w-full max-w-md bg-white border border-[#B9D0EC] rounded-2xl p-6 flex flex-col gap-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="claim-modal-title" className="text-lg font-bold text-[#0B2545]">
                  Request Food Quantity
                </h2>
                <p className="text-xs text-[#4A6587] mt-0.5">{claimTarget.foodName}</p>
              </div>
              <button
                type="button"
                aria-label="Close request modal"
                onClick={closeClaimModal}
                className="p-1.5 rounded-lg text-[#4A6587] hover:bg-[#ECF4FF] hover:text-[#0B2545] cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="rounded-lg bg-[#F0F7FF] p-3.5 text-xs flex flex-col gap-1">
              <p className="font-semibold text-[#0B2545] tabular-nums">
                Available right now: {claimTarget.quantity} {shortUnitLabel(claimTarget.unit)}
              </p>
              <p className="text-[#0B2545]">{formatFoodLocation(claimTarget)}</p>
              <p className="text-[#4A6587]">Donor: {claimTarget.donorDisplayName}</p>
            </div>

            <form onSubmit={handleConfirmClaim} className="flex flex-col gap-4" noValidate>
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-[#0B2545]">
                  Receiver / Organization Name
                </span>
                <input
                  type="text"
                  required
                  value={receiverOrg}
                  onChange={(e) => setReceiverOrg(e.target.value)}
                  className="w-full rounded-lg border border-[#B9D0EC] bg-white px-3.5 py-2.5 text-sm text-[#0B2545] focus:outline-none focus:border-[#0F62FE]"
                />
              </label>

              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#0B2545]">
                    Quantity Needed ({shortUnitLabel(claimTarget.unit)}) *
                  </span>
                  {claimTarget.quantity >= 4 && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setRequestQtyInput(String(Math.max(1, Math.floor(claimTarget.quantity * 0.25))))
                        }
                        className="px-2 py-0.5 rounded bg-[#F0F7FF] hover:bg-[#ECF4FF] text-xs font-semibold text-[#0B2545] cursor-pointer"
                      >
                        25%
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setRequestQtyInput(String(Math.max(1, Math.floor(claimTarget.quantity * 0.5))))
                        }
                        className="px-2 py-0.5 rounded bg-[#F0F7FF] hover:bg-[#ECF4FF] text-xs font-semibold text-[#0B2545] cursor-pointer"
                      >
                        50%
                      </button>
                      <button
                        type="button"
                        onClick={() => setRequestQtyInput(String(claimTarget.quantity))}
                        className="px-2 py-0.5 rounded bg-[#F0F7FF] hover:bg-[#0A4EC4] hover:text-white text-xs font-semibold text-[#0B2545] cursor-pointer"
                      >
                        All
                      </button>
                    </div>
                  )}
                </div>
                <input
                  type="number"
                  min={1}
                  max={claimTarget.quantity}
                  step={1}
                  required
                  value={requestQtyInput}
                  onChange={(e) => {
                    setRequestQtyInput(e.target.value);
                    if (claimModalError) setClaimModalError('');
                  }}
                  className="w-full rounded-lg border border-[#B9D0EC] bg-white px-3.5 py-2.5 text-sm text-[#0B2545] tabular-nums focus:outline-none focus:border-[#0F62FE]"
                />
                <p className="text-xs text-[#0B2545] tabular-nums">
                  {liveRequestedQty > 0 && liveRequestedQty <= claimTarget.quantity
                    ? liveRemainingPreview === 0
                      ? `Remaining after your request: 0 ${shortUnitLabel(claimTarget.unit)} — stays visible to you with donor details, hidden from other users.`
                      : liveRemainingPreview < 5
                      ? `Remaining after your request: ${liveRemainingPreview} ${shortUnitLabel(claimTarget.unit)} — stays visible to you with donor details, hidden from other users.`
                      : `Remaining after your request: ${liveRemainingPreview} ${shortUnitLabel(claimTarget.unit)} — donor details will unlock for you.`
                    : `Enter a quantity between 1 and ${claimTarget.quantity}.`}
                </p>
              </div>

              {claimModalError && (
                <p role="alert" className="text-xs font-medium text-[#F42E79]">
                  {claimModalError}
                </p>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={claimBusy}
                  onClick={closeClaimModal}
                  className="px-4 py-2.5 rounded-lg border border-[#B9D0EC] bg-white text-xs font-semibold text-[#0B2545] hover:bg-[#ECF4FF] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={claimBusy}
                  className="px-5 py-2.5 rounded-lg bg-[#0F62FE] text-white text-xs font-semibold hover:bg-[#0A4EC4] cursor-pointer disabled:opacity-60 whitespace-nowrap"
                >
                  {claimBusy
                    ? 'Submitting...'
                    : `Confirm Request${
                        liveRequestedQty > 0 && liveRequestedQty <= claimTarget.quantity
                          ? ` (${liveRequestedQty} ${shortUnitLabel(claimTarget.unit)})`
                          : ''
                      }`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <EditFoodModal
        donation={editTarget}
        onClose={() => setEditTarget(null)}
        onSave={async (donation, input) => {
          await updateFoodDonation(donation, input);
          setToastMsg(`"${input.foodName}" has been updated.`);
        }}
      />

      <ConfirmModal
        open={Boolean(cancelTarget)}
        title="Cancel Food Donation?"
        body={
          cancelTarget
            ? `Are you sure you want to cancel "${cancelTarget.foodName}" (${cancelTarget.refCode})? It will immediately disappear from Browse Food and stop further collection requests.`
            : ''
        }
        confirmLabel="Cancel Donation"
        confirmVariant="danger"
        busy={cancelBusy}
        onCancel={() => !cancelBusy && setCancelTarget(null)}
        onConfirm={() => void handleConfirmCancel()}
      />
    </div>
  );
}
