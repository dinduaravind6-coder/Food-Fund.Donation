import { formatCurrency, getActiveCurrency, getFundSectionDisplayLabel, type CurrencyInfo } from './currency';

export function formatINR(amount: number, currency?: CurrencyInfo): string {
  return formatCurrency(amount, currency || getActiveCurrency());
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'FS';
  return parts
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

export function generateSafeId(prefix: string): string {
  const cleanPrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '');
  const rand = Math.random().toString(36).slice(2, 8);
  return `${cleanPrefix}-${Date.now().toString(36)}-${rand}`;
}

export function formatExpiryLabel(isoDateTime: string): string {
  if (!isoDateTime) return 'Today';
  const date = new Date(isoDateTime);
  if (Number.isNaN(date.getTime())) return isoDateTime.slice(0, 16);
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const day = date.getDate();
  const months = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
  ];
  return `${day} ${months[date.getMonth()]}, ${hh}:${mm}`;
}

export function isExpiringSoon(expiryAt: string): boolean {
  const ms = new Date(expiryAt).getTime() - Date.now();
  if (Number.isNaN(ms)) return false;
  return ms < 1000 * 60 * 60 * 18;
}

export const NEAR_EXPIRY_HOURS = 5;

export function toLocalDateTimeInput(ms: number): string {
  const d = new Date(ms);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}T${hh}:${min}`;
}

export function getMsUntilExpiry(expiryAt: string, nowMs: number = Date.now()): number {
  const target = new Date(expiryAt).getTime();
  if (Number.isNaN(target)) return Number.POSITIVE_INFINITY;
  return target - nowMs;
}

/**
 * Returns true when a food item's expiry timestamp has passed (expired).
 */
export function isExpired(expiryAt: string, nowMs: number = Date.now()): boolean {
  const target = new Date(expiryAt).getTime();
  if (Number.isNaN(target)) return false;
  return target <= nowMs;
}

/**
 * Returns true when a food item is within the final `minHours` (default 5 hours) before expiry.
 */
export function isNearExpiry(
  expiryAt: string,
  minHours: number = NEAR_EXPIRY_HOURS,
  nowMs: number = Date.now()
): boolean {
  const msLeft = getMsUntilExpiry(expiryAt, nowMs);
  return Number.isFinite(msLeft) && msLeft > 0 && msLeft <= minHours * 60 * 60 * 1000;
}

export function formatTimeRemainingShort(
  expiryAt: string,
  nowMs: number = Date.now()
): string | null {
  const msLeft = getMsUntilExpiry(expiryAt, nowMs);
  if (!Number.isFinite(msLeft) || msLeft <= 0) return null;
  const totalMinutes = Math.max(1, Math.ceil(msLeft / (60 * 1000)));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours > 0 && minutes > 0) return `${hours}h ${minutes}m left`;
  if (hours > 0) return `${hours}h left`;
  return `${minutes}m left`;
}

/**
 * Prioritizes food within 5 hours of expiry at the very top of the list (soonest first),
 * followed by upcoming food (> 5h left), and finally past-expiry items.
 */
export function compareFoodByExpiryPriority(
  a: { expiryAt: string; quantity: number },
  b: { expiryAt: string; quantity: number },
  sortBy: 'expiring' | 'quantity' = 'expiring',
  nowMs: number = Date.now()
): number {
  const aMs = getMsUntilExpiry(a.expiryAt, nowMs);
  const bMs = getMsUntilExpiry(b.expiryAt, nowMs);
  const fiveHoursMs = NEAR_EXPIRY_HOURS * 60 * 60 * 1000;

  const tier = (ms: number) => {
    if (Number.isFinite(ms) && ms > 0 && ms <= fiveHoursMs) return 0; // Urgent: <= 5h left
    if (ms > fiveHoursMs) return 1; // Upcoming: > 5h left
    return 2; // Past expiry / unscheduled
  };

  const aTier = tier(aMs);
  const bTier = tier(bMs);
  if (aTier !== bTier) return aTier - bTier;

  // Always order urgent items (<= 5h left) by soonest expiry first
  if (aTier === 0) return aMs - bMs;

  if (sortBy === 'quantity') {
    return b.quantity - a.quantity;
  }

  return aMs - bMs;
}

export const FIVE_LAKHS_INR = 500000;
export const BELOW_FIVE_LAKHS_DEADLINE_DAYS = 10;
export const ABOVE_FIVE_LAKHS_DEADLINE_DAYS = 20;
export const MEDICAL_NEAR_DEADLINE_DAYS = 2;

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

export interface MedicalDeadlineSubject {
  requestedAmount: number;
  createdAtMs?: number;
  submittedLabel?: string;
  caseCode?: string;
}

export type MedicalFundSection = 'below_5_lakhs' | 'above_5_lakhs';

export function getMedicalFundSection(requestedAmount: number): MedicalFundSection {
  return requestedAmount < FIVE_LAKHS_INR ? 'below_5_lakhs' : 'above_5_lakhs';
}

export function getMedicalFundSectionLabel(requestedAmount: number, currency?: CurrencyInfo): string {
  return getFundSectionDisplayLabel(requestedAmount, currency || getActiveCurrency(), FIVE_LAKHS_INR);
}

export function getMedicalDeadlineDays(requestedAmount: number): number {
  return getMedicalFundSection(requestedAmount) === 'below_5_lakhs'
    ? BELOW_FIVE_LAKHS_DEADLINE_DAYS
    : ABOVE_FIVE_LAKHS_DEADLINE_DAYS;
}

export function getMedicalRequestCreatedAtMs(
  req: Pick<MedicalDeadlineSubject, 'createdAtMs' | 'submittedLabel'>
): number | null {
  if (typeof req.createdAtMs === 'number' && Number.isFinite(req.createdAtMs) && req.createdAtMs > 0) {
    return req.createdAtMs;
  }
  if (req.submittedLabel) {
    const parsed = new Date(req.submittedLabel).getTime();
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return null;
}

export function getMedicalDeadlineMs(req: MedicalDeadlineSubject): number | null {
  const createdMs = getMedicalRequestCreatedAtMs(req);
  if (createdMs === null) return null;
  return createdMs + getMedicalDeadlineDays(req.requestedAmount) * DAY_MS;
}

export function getMedicalMsRemaining(
  req: MedicalDeadlineSubject,
  nowMs: number = Date.now()
): number {
  const deadlineMs = getMedicalDeadlineMs(req);
  if (deadlineMs === null) return Number.POSITIVE_INFINITY;
  return deadlineMs - nowMs;
}

export function isMedicalRequestExpired(
  req: MedicalDeadlineSubject,
  nowMs: number = Date.now()
): boolean {
  const deadlineMs = getMedicalDeadlineMs(req);
  if (deadlineMs === null) return false;
  return deadlineMs <= nowMs;
}

export function isMedicalNearDeadline(
  req: MedicalDeadlineSubject,
  nowMs: number = Date.now()
): boolean {
  const msLeft = getMedicalMsRemaining(req, nowMs);
  return Number.isFinite(msLeft) && msLeft > 0 && msLeft <= MEDICAL_NEAR_DEADLINE_DAYS * DAY_MS;
}

export function formatMedicalDeadlineDate(deadlineMs: number): string {
  const d = new Date(deadlineMs);
  const months = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
  ];
  return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
}

export function formatMedicalDeadlineShort(
  req: MedicalDeadlineSubject,
  nowMs: number = Date.now()
): string | null {
  const deadlineMs = getMedicalDeadlineMs(req);
  if (deadlineMs === null) return null;
  const msLeft = deadlineMs - nowMs;
  if (msLeft <= 0) return 'Expired';
  const days = Math.floor(msLeft / DAY_MS);
  const hours = Math.floor((msLeft % DAY_MS) / HOUR_MS);
  if (days >= 1) {
    if (hours > 0) return `${days}d ${hours}h left`;
    return days === 1 ? '1 day left' : `${days} days left`;
  }
  if (hours >= 1) return `${hours}h left`;
  const mins = Math.max(1, Math.ceil(msLeft / (60 * 1000)));
  return `${mins}m left`;
}

/**
 * Always pins medical fund requests with <= 2 days remaining at the very top (soonest first),
 * followed by active requests (> 2 days left), unknown timestamps, and expired items.
 */
export function compareMedicalByDeadline<T extends MedicalDeadlineSubject>(
  a: T,
  b: T,
  nowMs: number = Date.now(),
  secondaryCompare?: (a: T, b: T) => number
): number {
  const aMs = getMedicalMsRemaining(a, nowMs);
  const bMs = getMedicalMsRemaining(b, nowMs);
  const urgentWindowMs = MEDICAL_NEAR_DEADLINE_DAYS * DAY_MS;

  const tier = (ms: number) => {
    if (Number.isFinite(ms) && ms > 0 && ms <= urgentWindowMs) return 0; // Urgent: <= 2 days left
    if (Number.isFinite(ms) && ms > urgentWindowMs) return 1; // Active: > 2 days left
    if (!Number.isFinite(ms)) return 2; // Active without known timestamp
    return 3; // Expired
  };

  const aTier = tier(aMs);
  const bTier = tier(bMs);
  if (aTier !== bTier) return aTier - bTier;
  if (aTier === 0 && aMs !== bMs) return aMs - bMs; // Urgent always ordered soonest first
  if (secondaryCompare) return secondaryCompare(a, b);
  if (aTier === 1 && aMs !== bMs) return aMs - bMs;
  return (b.caseCode || '').localeCompare(a.caseCode || '');
}

/**
 * Generates a deterministic 21x21 QR-like SVG matrix with crisp finder patterns
 * seeded from the UPI payment string for crisp vector display.
 */
export function buildQrMatrix(seed: string): boolean[][] {
  const size = 21;
  const grid: boolean[][] = Array.from({ length: size }, () =>
    Array.from({ length: size }, () => false)
  );

  const drawFinder = (ox: number, oy: number) => {
    for (let y = 0; y < 7; y++) {
      for (let x = 0; x < 7; x++) {
        const isEdge = x === 0 || x === 6 || y === 0 || y === 6;
        const isInner = x >= 2 && x <= 4 && y >= 2 && y <= 4;
        grid[oy + y][ox + x] = isEdge || isInner;
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(size - 7, 0);
  drawFinder(0, size - 7);

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    grid[6][i] = i % 2 === 0;
    grid[i][6] = i % 2 === 0;
  }

  // Deterministic hash stream for data modules
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const inTopLeft = x < 8 && y < 8;
      const inTopRight = x >= size - 8 && y < 8;
      const inBottomLeft = x < 8 && y >= size - 8;
      const onTiming = x === 6 || y === 6;
      if (inTopLeft || inTopRight || inBottomLeft || onTiming) continue;

      h ^= (x * 31 + y * 17) & 0xff;
      h = Math.imul(h, 16777619);
      grid[y][x] = (h >>> 31) === 1 || ((h >>> 12) & 3) === 0;
    }
  }

  return grid;
}

export function clampStr(val: string, maxLen: number): string {
  return val.trim().slice(0, maxLen);
}

export interface FoodClaimSubject {
  claimedByUid?: string;
  claimedByUids?: string[];
  isSample?: boolean;
}

/**
 * Returns the deduplicated list of user UIDs who have claimed any portion
 * of a food donation, combining the append-only `claimedByUids` array with
 * the legacy scalar `claimedByUid` field for backward compatibility.
 */
export function getFoodClaimerUids(food: FoodClaimSubject): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  if (Array.isArray(food.claimedByUids)) {
    for (const uid of food.claimedByUids) {
      if (typeof uid === 'string' && uid.trim() && !seen.has(uid)) {
        seen.add(uid);
        out.push(uid);
      }
    }
  }
  if (typeof food.claimedByUid === 'string' && food.claimedByUid.trim() && !seen.has(food.claimedByUid)) {
    seen.add(food.claimedByUid);
    out.push(food.claimedByUid);
  }
  return out;
}

export function isFoodClaimedByUid(food: FoodClaimSubject, uid: string | undefined): boolean {
  const claimers = getFoodClaimerUids(food);
  if (claimers.length === 0) return false;
  if (food.isSample) {
    return claimers.includes(uid || 'local-ngo');
  }
  return Boolean(uid && claimers.includes(uid));
}

