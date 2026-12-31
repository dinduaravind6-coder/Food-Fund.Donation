import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import {
  clampStr,
  compareMedicalByDeadline,
  formatExpiryLabel,
  generateSafeId,
  getFoodClaimerUids,
  isExpired,
  isMedicalRequestExpired,
} from '../lib/format';
import {
  formatCurrency,
  getCountryNameFromCode,
  getCurrencyForCountry,
  loadCountryPreference,
  matchesCountry,
  normalizeCountryCode,
  saveCountryPreference,
  setActiveCurrencyCountry,
  type CurrencyInfo,
} from '../lib/currency';
import { splitFormattedPhone } from '../lib/phone';
import { isSafeDocumentDataUrl, type UploadedMedicalDocument } from '../lib/documents';
import { normalizeUtrKey } from '../lib/paymentVerify';
import {
  FOOD_CATEGORY_IMAGE_KEY,
  SAMPLE_FOOD_DONATIONS,
  SAMPLE_MEDICAL_REQUESTS,
} from '../data/seedData';
import type {
  ActivityRecord,
  AdminLockInfo,
  AssistanceFor,
  ConditionCategory,
  Contribution,
  DietType,
  FoodCategory,
  FoodCondition,
  FoodDonation,
  FoodPrivateContact,
  FoodUnit,
  Gender,
  MedicalPrivateDocs,
  MedicalRequest,
  MedicalSharedDoc,
  MedicalStatus,
  NotificationItem,
  ScreenshotVerificationResult,
  UserProfile,
  UserType,
} from '../types';

export interface SubmitContributionOptions {
  screenshotDataUrl?: string;
  verification?: ScreenshotVerificationResult | null;
  donorPhone?: string;
}

export interface SubmitContributionResult {
  id: string;
  autoVerified: boolean;
  appliedAmount: number;
  newRaisedAmount: number;
  newRemainingAmount: number;
  caseFunded: boolean;
}

export interface CreateFoodInput {
  donorName: string;
  donorMobile: string;
  donorEmail: string;
  category: FoodCategory;
  foodName: string;
  quantity: number;
  unit: FoodUnit;
  dietType: DietType;
  condition: FoodCondition;
  preparedAt: string;
  expiryAt: string;
  notes: string;
  locality: string;
  country: string;
  state: string;
  village: string;
  mandal: string;
  district: string;
  pincode: string;
  coordinates: string;
  pickupAddress: string;
  imageDataUrl?: string;
  verifiedEmail?: string;
  emailVerificationMethod?: 'otp' | 'google';
}

export interface UpdateFoodInput {
  category: FoodCategory;
  foodName: string;
  quantity: number;
  unit: FoodUnit;
  dietType: DietType;
  condition: FoodCondition;
  preparedAt: string;
  expiryAt: string;
  notes: string;
  country: string;
  state: string;
  village: string;
  mandal: string;
  district: string;
  pincode: string;
  imageDataUrl?: string | null;
}

export interface CreateMedicalInput {
  patientName: string;
  age: number;
  gender: Gender;
  phone: string;
  email: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  condition: string;
  hospitalName: string;
  doctorName: string;
  treatmentDetails: string;
  requestedAmount: number;
  estimatedExpenses: number;
  assistanceFor: AssistanceFor;
  purpose: string;
  upiId: string;
  medCertFileName: string;
  billFileName: string;
  supportingFileNames: string;
  qrFileName: string;
  verifiedEmail?: string;
  emailVerificationMethod?: 'otp' | 'google';
  sharedDocs?: UploadedMedicalDocument[];
}

interface FoodShareContextValue {
  authReady: boolean;
  firebaseUser: User | null;
  profile: UserProfile | null;
  adminLock: AdminLockInfo | null;
  isAdmin: boolean;
  isPhoneVerified: boolean;
  loadingData: boolean;
  foodDonations: FoodDonation[];
  medicalRequests: MedicalRequest[];
  allMedicalRequests: MedicalRequest[];
  approvedMedicalRequests: MedicalRequest[];
  pendingMedicalRequests: MedicalRequest[];
  contributions: Contribution[];
  activities: ActivityRecord[];
  notifications: NotificationItem[];
  unreadNotificationCount: number;
  unlockedContacts: Record<string, FoodPrivateContact>;
  nowMs: number;
  countryCode: string;
  currency: CurrencyInfo;
  setCountryCode: (code: string) => void;
  formatAmount: (amount: number) => string;
  markNotificationRead: (id: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  signInWithGoogle: (
    preferredType?: UserType,
    memberDetails?: { name?: string; phone?: string; email?: string; countryCode?: string }
  ) => Promise<UserProfile>;
  updateMemberProfile: (
    name: string,
    userType: UserType,
    contact?: { phone?: string; email?: string; countryCode?: string }
  ) => Promise<void>;
  recordVerifiedPhone: (verifiedE164Phone: string, formattedPhone?: string) => Promise<void>;
  claimFirstAdmin: (adminDetails?: {
    name?: string;
    phone?: string;
    email?: string;
    countryCode?: string;
  }) => Promise<void>;
  signOutUser: () => Promise<void>;
  refreshPublicData: () => Promise<void>;
  createFoodDonation: (input: CreateFoodInput) => Promise<string>;
  claimFoodDonation: (
    donation: FoodDonation,
    orgName: string,
    requestedQuantity?: number
  ) => Promise<{
    contact: FoodPrivateContact | null;
    claimedQty: number;
    remainingQty: number;
  }>;
  markFoodCollected: (donation: FoodDonation) => Promise<void>;
  updateFoodDonation: (donation: FoodDonation, input: UpdateFoodInput) => Promise<void>;
  cancelFoodDonation: (donation: FoodDonation) => Promise<void>;
  loadFoodPrivateContact: (donation: FoodDonation) => Promise<FoodPrivateContact | null>;
  createMedicalRequest: (input: CreateMedicalInput) => Promise<string>;
  cancelMedicalRequest: (request: MedicalRequest) => Promise<void>;
  submitContribution: (
    request: MedicalRequest,
    amount: number,
    utrRef: string,
    screenshotName: string,
    options?: SubmitContributionOptions
  ) => Promise<SubmitContributionResult>;
  loadMedicalPrivateDocs: (request: MedicalRequest) => Promise<MedicalPrivateDocs | null>;
  loadMedicalSharedDocs: (request: MedicalRequest) => Promise<MedicalSharedDoc[]>;
  decideMedicalRequest: (
    request: MedicalRequest,
    decision: 'approved' | 'docs_required' | 'rejected',
    remarks: string,
    sealVerified: boolean,
    qrMatched: boolean
  ) => Promise<void>;
  verifyContribution: (contrib: Contribution, decision: 'verified' | 'rejected') => Promise<void>;
  seedSampleRecords: () => Promise<number>;
  clearAllRecords: () => Promise<number>;
}

const FoodShareContext = createContext<FoodShareContextValue | null>(null);

function getGoogleAccountEmail(user: User | null | undefined): string {
  if (!user) return '';
  const googleProviderInfo = user.providerData?.find((p) => p.providerId === 'google.com');
  return (user.email || googleProviderInfo?.email || '').trim();
}

function getGoogleAccountName(user: User | null | undefined): string {
  if (!user) return '';
  const googleProviderInfo = user.providerData?.find((p) => p.providerId === 'google.com');
  return (googleProviderInfo?.displayName || user.displayName || '').trim();
}

function deriveConditionCategory(condition: string, assistanceFor: AssistanceFor): ConditionCategory {
  const text = `${condition} ${assistanceFor}`.toLowerCase();
  if (text.includes('oncolog') || text.includes('chemo') || text.includes('cancer')) return 'Oncology';
  if (text.includes('dialys') || text.includes('renal') || text.includes('kidney')) return 'Dialysis';
  if (text.includes('surg') || text.includes('cardiac') || text.includes('ortho') || text.includes('valve')) {
    return 'Surgery';
  }
  return 'Other';
}

function extractTimestampMs(val: unknown, fallbackMs = 0): number {
  if (!val) return fallbackMs;
  if (typeof val === 'number') return val;
  if (
    typeof val === 'object' &&
    'toMillis' in val &&
    typeof (val as { toMillis: () => number }).toMillis === 'function'
  ) {
    return (val as { toMillis: () => number }).toMillis();
  }
  if (val instanceof Date) return val.getTime();
  return fallbackMs;
}

function upsertById<T extends { id: string }>(prev: T[], item: T): T[] {
  return [item, ...prev.filter((row) => row.id !== item.id)];
}

function mapMedicalSnapshotDoc(d: {
  id: string;
  data: () => unknown;
  metadata?: { hasPendingWrites?: boolean };
}): MedicalRequest {
  const raw = d.data() as Omit<MedicalRequest, 'id'>;
  const fallbackMs = d.metadata?.hasPendingWrites ? Date.now() : raw.createdAtMs || 0;
  return {
    ...raw,
    id: d.id,
    createdAtMs: extractTimestampMs(raw.createdAt, fallbackMs) || raw.createdAtMs,
  };
}

function mapContributionSnapshotDoc(d: {
  id: string;
  data: () => unknown;
  metadata?: { hasPendingWrites?: boolean };
}): Contribution {
  const raw = d.data() as Omit<Contribution, 'id'>;
  const fallbackMs = d.metadata?.hasPendingWrites ? Date.now() : raw.createdAtMs || 0;
  return {
    ...raw,
    id: d.id,
    createdAtMs: extractTimestampMs(raw.createdAt, fallbackMs) || raw.createdAtMs,
  };
}

function mapActivitySnapshotDoc(d: {
  id: string;
  data: () => unknown;
  metadata?: { hasPendingWrites?: boolean };
}): ActivityRecord {
  const raw = d.data() as Omit<ActivityRecord, 'id'>;
  const fallbackMs = d.metadata?.hasPendingWrites ? Date.now() : raw.createdAtMs || 0;
  return {
    ...raw,
    id: d.id,
    createdAtMs: extractTimestampMs(raw.createdAt, fallbackMs),
  };
}

function buildFoodLocationLabel(food: {
  village?: string;
  mandal?: string;
  district?: string;
  state?: string;
  country?: string;
  locality?: string;
}): string {
  const parts = [food.village, food.mandal, food.district, food.state, food.country].filter(Boolean);
  return clampStr(parts.length > 0 ? parts.join(', ') : food.locality || '', 160);
}

export function FoodShareProvider({ children }: { children: ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [adminLock, setAdminLock] = useState<AdminLockInfo | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [phoneAuthTick, setPhoneAuthTick] = useState(0);
  const [loadingData, setLoadingData] = useState(true);
  const [countryCode, setCountryCodeState] = useState<string>(() => {
    const initial = normalizeCountryCode(loadCountryPreference()) || 'IN';
    setActiveCurrencyCountry(initial);
    return initial;
  });
  const countryCodeRef = useRef<string>(countryCode);
  const persistedCountryRef = useRef<string>('IN');
  const [confirmedCountryCode, setConfirmedCountryCode] = useState<string>('IN');
  const [userCountrySynced, setUserCountrySynced] = useState<boolean>(false);
  const [authProfileReady, setAuthProfileReady] = useState<boolean>(false);
  const [listenerEpoch, setListenerEpoch] = useState<number>(0);
  const authFlowInProgressRef = useRef<boolean>(false);

  const currency = useMemo<CurrencyInfo>(() => getCurrencyForCountry(countryCode), [countryCode]);

  useEffect(() => {
    countryCodeRef.current = countryCode;
    setActiveCurrencyCountry(countryCode);
  }, [countryCode]);

  const formatAmount = useCallback(
    (amount: number) => formatCurrency(amount, currency),
    [currency]
  );

  // Separate real-time Firestore slices merged via Map so concurrent reads/writes never overwrite each other
  const [publicFood, setPublicFood] = useState<FoodDonation[]>([]);
  const [ownFood, setOwnFood] = useState<FoodDonation[]>([]);
  const [claimedFood, setClaimedFood] = useState<FoodDonation[]>([]);
  const [adminFood, setAdminFood] = useState<FoodDonation[]>([]);

  const [publicMedical, setPublicMedical] = useState<MedicalRequest[]>([]);
  const [ownMedical, setOwnMedical] = useState<MedicalRequest[]>([]);
  const [adminMedical, setAdminMedical] = useState<MedicalRequest[]>([]);

  const [ownContributions, setOwnContributions] = useState<Contribution[]>([]);
  const [receivedContributions, setReceivedContributions] = useState<Contribution[]>([]);
  const [adminContributions, setAdminContributions] = useState<Contribution[]>([]);

  const [ownActivities, setOwnActivities] = useState<ActivityRecord[]>([]);
  const [adminActivities, setAdminActivities] = useState<ActivityRecord[]>([]);

  const [localActivities, setLocalActivities] = useState<ActivityRecord[]>([]);
  const [liveNotifications, setLiveNotifications] = useState<NotificationItem[]>([]);
  const [localNotifications, setLocalNotifications] = useState<NotificationItem[]>([]);
  const [localFoodOverrides, setLocalFoodOverrides] = useState<Record<string, Partial<FoodDonation>>>({});
  const [localMedicalOverrides, setLocalMedicalOverrides] = useState<Record<string, Partial<MedicalRequest>>>({});
  const [unlockedContacts, setUnlockedContacts] = useState<Record<string, FoodPrivateContact>>({});
  const sharedDocsCacheRef = useRef<Map<string, MedicalSharedDoc[]>>(new Map());
  const sampleUsedUtrsRef = useRef<Set<string>>(new Set());
  const adminLockRef = useRef<AdminLockInfo | null>(null);
  const adminLockFetchedRef = useRef(false);
  const adminLockPromiseRef = useRef<Promise<AdminLockInfo | null> | null>(null);
  const loadSeqRef = useRef(0);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const setLiveFood = useCallback(
    (updater: (prev: FoodDonation[]) => FoodDonation[]) => {
      setOwnFood(updater);
      setClaimedFood(updater);
      setPublicFood(updater);
      setAdminFood(updater);
    },
    []
  );

  const setLiveMedical = useCallback(
    (updater: (prev: MedicalRequest[]) => MedicalRequest[]) => {
      setOwnMedical(updater);
      setPublicMedical(updater);
      setAdminMedical(updater);
    },
    []
  );

  const setLiveContributions = useCallback(
    (updater: (prev: Contribution[]) => Contribution[]) => {
      setOwnContributions(updater);
      setReceivedContributions(updater);
      setAdminContributions(updater);
    },
    []
  );

  const setLiveActivities = useCallback(
    (updater: (prev: ActivityRecord[]) => ActivityRecord[]) => {
      setOwnActivities(updater);
      setAdminActivities(updater);
    },
    []
  );

  const liveFood = useMemo<FoodDonation[]>(() => {
    const map = new Map<string, FoodDonation>();
    for (const item of publicFood) map.set(item.id, item);
    for (const item of claimedFood) map.set(item.id, item);
    for (const item of ownFood) map.set(item.id, item);
    for (const item of adminFood) map.set(item.id, item);
    return Array.from(map.values());
  }, [publicFood, claimedFood, ownFood, adminFood]);

  const liveMedical = useMemo<MedicalRequest[]>(() => {
    const map = new Map<string, MedicalRequest>();
    for (const item of publicMedical) map.set(item.id, item);
    for (const item of ownMedical) map.set(item.id, item);
    for (const item of adminMedical) map.set(item.id, item);
    return Array.from(map.values()).sort((a, b) => (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0));
  }, [publicMedical, ownMedical, adminMedical]);

  const liveContributions = useMemo<Contribution[]>(() => {
    const map = new Map<string, Contribution>();
    for (const item of ownContributions) map.set(item.id, item);
    for (const item of receivedContributions) map.set(item.id, item);
    for (const item of adminContributions) map.set(item.id, item);
    return Array.from(map.values()).sort((a, b) => (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0));
  }, [ownContributions, receivedContributions, adminContributions]);

  const liveActivities = useMemo<ActivityRecord[]>(() => {
    const map = new Map<string, ActivityRecord>();
    for (const item of ownActivities) map.set(item.id, item);
    for (const item of adminActivities) map.set(item.id, item);
    return Array.from(map.values()).sort((a, b) => (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0));
  }, [ownActivities, adminActivities]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const checkAdminLock = useCallback(async (force = false): Promise<AdminLockInfo | null> => {
    if (!force && adminLockFetchedRef.current) {
      return adminLockRef.current;
    }
    if (!force && adminLockPromiseRef.current) {
      return adminLockPromiseRef.current;
    }
    const promise = (async () => {
      try {
        const snap = await getDoc(doc(db, 'config', 'adminLock'));
        const data = snap.exists() ? (snap.data() as AdminLockInfo) : null;
        adminLockRef.current = data;
        adminLockFetchedRef.current = true;
        setAdminLock(data);
        return data;
      } catch {
        return adminLockRef.current;
      } finally {
        adminLockPromiseRef.current = null;
      }
    })();
    adminLockPromiseRef.current = promise;
    return promise;
  }, []);

  const checkUserAdmin = useCallback(
    async (user: User, prefetchedLock?: AdminLockInfo | null): Promise<boolean> => {
      const lockPromise =
        prefetchedLock !== undefined ? Promise.resolve(prefetchedLock) : checkAdminLock();
      if (!user.emailVerified) {
        await lockPromise;
        return false;
      }
      const [lockSnap, adminSnap] = await Promise.all([
        lockPromise,
        getDoc(doc(db, 'admins', user.uid)).catch(() => null),
      ]);
      // Strict single-Google-account lock: if adminLock exists, ONLY that exact UID can be admin.
      if (lockSnap && user.uid !== lockSnap.adminUid) {
        return false;
      }
      return Boolean(adminSnap && adminSnap.exists());
    },
    [checkAdminLock]
  );

  const loadUserProfile = useCallback(
    async (user: User, adminStatus: boolean): Promise<UserProfile> => {
      let phone: string | undefined;
      let verifiedPhone: string | undefined = user.phoneNumber || undefined;
      let phoneVerified = Boolean(user.phoneNumber);
      let contactEmail = getGoogleAccountEmail(user);

      const [contactSnap, profSnap] = await Promise.all([
        getDoc(doc(db, 'users', user.uid, 'private', 'contact')).catch(() => null),
        getDoc(doc(db, 'users', user.uid)).catch(() => null),
      ]);

      if (contactSnap && contactSnap.exists()) {
        const cData = contactSnap.data();
        if (typeof cData.phone === 'string' && cData.phone.trim()) phone = cData.phone.trim();
        if (
          !verifiedPhone &&
          cData.phoneVerified === true &&
          typeof cData.verifiedPhone === 'string' &&
          cData.verifiedPhone.trim()
        ) {
          verifiedPhone = cData.verifiedPhone.trim();
          phoneVerified = true;
        }
        if (!contactEmail && typeof cData.email === 'string' && cData.email.trim()) {
          contactEmail = cData.email.trim();
        }
      }

      const pref = normalizeCountryCode(loadCountryPreference(user.uid));
      const phoneCountry = (phone || verifiedPhone)
        ? normalizeCountryCode(splitFormattedPhone(phone || verifiedPhone, pref).countryCode)
        : undefined;

      if (profSnap && profSnap.exists()) {
        const data = profSnap.data();
        const storedCountry =
          typeof data.countryCode === 'string'
            ? normalizeCountryCode(data.countryCode)
            : undefined;
        const resolvedCountry = storedCountry || phoneCountry || pref || 'IN';
        let confirmedCountry = storedCountry || 'IN';

        // Backfill missing countryCode on existing profile so Firestore rules match viewer country
        if (!storedCountry) {
          try {
            await updateDoc(doc(db, 'users', user.uid), {
              countryCode: resolvedCountry,
              updatedAt: serverTimestamp(),
            });
            confirmedCountry = resolvedCountry;
          } catch (err) {
            console.warn('Could not backfill profile countryCode:', err);
          }
        }

        persistedCountryRef.current = confirmedCountry;
        setConfirmedCountryCode(confirmedCountry);
        setUserCountrySynced(true);
        const loaded: UserProfile = {
          uid: user.uid,
          name: String(data.name || user.displayName || 'Community Member'),
          userType: (data.userType as UserType) || 'Food Donor',
          email: contactEmail,
          phone: phone || verifiedPhone,
          verifiedPhone,
          phoneVerified,
          countryCode: resolvedCountry,
          isAdmin: adminStatus,
        };
        setProfile(loaded);
        countryCodeRef.current = resolvedCountry;
        setActiveCurrencyCountry(resolvedCountry);
        setCountryCodeState(resolvedCountry);
        saveCountryPreference(resolvedCountry, user.uid);
        return loaded;
      }

      const resolvedCountry = phoneCountry || pref || 'IN';
      // Firestore defaults missing user profiles to 'IN' until signInWithGoogle/claimFirstAdmin writes the doc
      persistedCountryRef.current = 'IN';
      setConfirmedCountryCode('IN');
      setUserCountrySynced(true);
      const fallback: UserProfile = {
        uid: user.uid,
        name: user.displayName || user.email?.split('@')[0] || 'Community Member',
        userType: 'Food Donor',
        email: contactEmail,
        phone: phone || verifiedPhone,
        verifiedPhone,
        phoneVerified,
        countryCode: resolvedCountry,
        isAdmin: adminStatus,
      };
      setProfile(fallback);
      countryCodeRef.current = resolvedCountry;
      setActiveCurrencyCountry(resolvedCountry);
      setCountryCodeState(resolvedCountry);
      saveCountryPreference(resolvedCountry, user.uid);
      return fallback;
    },
    []
  );

  // Ensures users/{uid}.countryCode in Firestore matches the country stamped onto newly created records
  const ensurePersistedCountry = useCallback(
    async (user: User, preferredCountry?: string): Promise<string> => {
      const target =
        normalizeCountryCode(preferredCountry || countryCodeRef.current || persistedCountryRef.current) ||
        'IN';
      if (persistedCountryRef.current === target) {
        return target;
      }
      try {
        const userRef = doc(db, 'users', user.uid);
        const snap = await getDoc(userRef);
        if (snap.exists()) {
          const existingCountry =
            typeof snap.data().countryCode === 'string'
              ? normalizeCountryCode(snap.data().countryCode)
              : undefined;
          if (existingCountry !== target) {
            await updateDoc(userRef, {
              countryCode: target,
              updatedAt: serverTimestamp(),
            });
          }
          persistedCountryRef.current = target;
          setConfirmedCountryCode(target);
          setUserCountrySynced(true);
          return target;
        }
        await setDoc(userRef, {
          uid: user.uid,
          name: clampStr(user.displayName || user.email?.split('@')[0] || 'Community Member', 120),
          userType: 'Food Donor',
          countryCode: target,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        persistedCountryRef.current = target;
        setConfirmedCountryCode(target);
        setUserCountrySynced(true);
        return target;
      } catch (err) {
        console.warn('Could not sync profile countryCode before write:', err);
        return normalizeCountryCode(persistedCountryRef.current) || 'IN';
      }
    },
    []
  );

  const loadCollections = useCallback(
    async (user: User | null, adminFlag: boolean, countryOverride?: string) => {
      const seq = ++loadSeqRef.current;
      const activeCountry = normalizeCountryCode(countryOverride || countryCodeRef.current) || 'IN';
      const confirmedCountry = user
        ? normalizeCountryCode(persistedCountryRef.current) || 'IN'
        : 'IN';
      const canQueryPublicCountry =
        (!user && activeCountry === 'IN') ||
        (Boolean(user) && activeCountry === confirmedCountry);

      const tasks: Promise<void>[] = [];

      if (adminFlag && user) {
        tasks.push(
          getDocs(
            query(
              collection(db, 'foodDonations'),
              where('status', 'in', ['available', 'claimed', 'collected']),
              limit(50)
            )
          )
            .then((snap) => {
              if (seq !== loadSeqRef.current) return;
              setAdminFood(
                snap.docs.map((d) => ({ ...(d.data() as Omit<FoodDonation, 'id'>), id: d.id }))
              );
            })
            .catch((err) => console.error('Could not refresh admin food donations:', err))
        );
        tasks.push(
          getDocs(query(collection(db, 'medicalRequests'), limit(100)))
            .then((snap) => {
              if (seq !== loadSeqRef.current) return;
              setAdminMedical(snap.docs.map(mapMedicalSnapshotDoc));
            })
            .catch((err) => console.error('Could not refresh admin medical requests:', err))
        );
        tasks.push(
          getDocs(query(collection(db, 'contributions'), limit(100)))
            .then((snap) => {
              if (seq !== loadSeqRef.current) return;
              setAdminContributions(snap.docs.map(mapContributionSnapshotDoc));
            })
            .catch((err) => console.error('Could not refresh admin contributions:', err))
        );
        tasks.push(
          getDocs(query(collection(db, 'activities'), limit(150)))
            .then((snap) => {
              if (seq !== loadSeqRef.current) return;
              setAdminActivities(snap.docs.map(mapActivitySnapshotDoc));
            })
            .catch((err) => console.error('Could not refresh admin activities:', err))
        );
      } else {
        if (canQueryPublicCountry) {
          tasks.push(
            getDocs(
              query(
                collection(db, 'foodDonations'),
                where('status', 'in', ['available', 'claimed', 'collected']),
                where('countryCode', '==', confirmedCountry),
                limit(50)
              )
            )
              .then((snap) => {
                if (seq !== loadSeqRef.current) return;
                setPublicFood(
                  snap.docs.map((d) => ({ ...(d.data() as Omit<FoodDonation, 'id'>), id: d.id }))
                );
              })
              .catch((err) => console.error('Could not load food donations:', err))
          );
        }
        tasks.push(
          getDocs(
            query(
              collection(db, 'medicalRequests'),
              where('status', 'in', ['pending', 'approved', 'funded']),
              limit(50)
            )
          )
            .then((snap) => {
              if (seq !== loadSeqRef.current) return;
              setPublicMedical(snap.docs.map(mapMedicalSnapshotDoc));
            })
            .catch((err) => console.error('Could not load public medical requests:', err))
        );
      }

      if (user) {
        tasks.push(
          getDocs(query(collection(db, 'foodDonations'), where('ownerId', '==', user.uid), limit(50)))
            .then((snap) => {
              if (seq !== loadSeqRef.current) return;
              setOwnFood(
                snap.docs.map((d) => ({ ...(d.data() as Omit<FoodDonation, 'id'>), id: d.id }))
              );
            })
            .catch((err) => console.error('Could not load user food donations:', err))
        );
        tasks.push(
          getDocs(
            query(
              collection(db, 'foodDonations'),
              where('claimedByUids', 'array-contains', user.uid),
              limit(50)
            )
          )
            .then((snap) => {
              if (seq !== loadSeqRef.current) return;
              setClaimedFood(
                snap.docs.map((d) => ({ ...(d.data() as Omit<FoodDonation, 'id'>), id: d.id }))
              );
            })
            .catch((err) => console.error('Could not load claimed food donations:', err))
        );
        tasks.push(
          getDocs(
            query(collection(db, 'medicalRequests'), where('applicantUid', '==', user.uid), limit(50))
          )
            .then((snap) => {
              if (seq !== loadSeqRef.current) return;
              setOwnMedical(snap.docs.map(mapMedicalSnapshotDoc));
            })
            .catch((err) => console.error('Could not load user medical requests:', err))
        );
        tasks.push(
          getDocs(
            query(collection(db, 'contributions'), where('donorUid', '==', user.uid), limit(50))
          )
            .then((snap) => {
              if (seq !== loadSeqRef.current) return;
              setOwnContributions(snap.docs.map(mapContributionSnapshotDoc));
            })
            .catch((err) => console.error('Could not load contributions:', err))
        );
        tasks.push(
          getDocs(
            query(collection(db, 'contributions'), where('recipientUid', '==', user.uid), limit(100))
          )
            .then((snap) => {
              if (seq !== loadSeqRef.current) return;
              setReceivedContributions(snap.docs.map(mapContributionSnapshotDoc));
            })
            .catch((err) => console.error('Could not load received contributions:', err))
        );
        tasks.push(
          getDocs(query(collection(db, 'activities'), where('ownerUid', '==', user.uid), limit(100)))
            .then((snap) => {
              if (seq !== loadSeqRef.current) return;
              setOwnActivities(snap.docs.map(mapActivitySnapshotDoc));
            })
            .catch((err) => console.error('Could not load account activities:', err))
        );
      }

      await Promise.all(tasks);
      if (seq === loadSeqRef.current) {
        setLoadingData(false);
      }
    },
    []
  );

  const setCountryCode = useCallback(
    (code: string) => {
      const info = setActiveCurrencyCountry(code);
      const nextCode = info.countryCode;
      const changed = nextCode !== countryCodeRef.current;
      countryCodeRef.current = nextCode;
      setCountryCodeState(nextCode);
      saveCountryPreference(nextCode, firebaseUser?.uid);
      if (firebaseUser && changed && !authFlowInProgressRef.current) {
        void (async () => {
          try {
            const userRef = doc(db, 'users', firebaseUser.uid);
            const snap = await getDoc(userRef);
            if (snap.exists()) {
              if (snap.data().countryCode !== nextCode) {
                await updateDoc(userRef, {
                  countryCode: nextCode,
                  updatedAt: serverTimestamp(),
                });
              }
              persistedCountryRef.current = nextCode;
              setConfirmedCountryCode(nextCode);
              setUserCountrySynced(true);
            } else {
              await setDoc(userRef, {
                uid: firebaseUser.uid,
                name: clampStr(
                  profile?.name || firebaseUser.displayName || 'Community Member',
                  120
                ),
                userType: profile?.userType || 'Food Donor',
                countryCode: nextCode,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
              persistedCountryRef.current = nextCode;
              setConfirmedCountryCode(nextCode);
              setUserCountrySynced(true);
            }
          } catch (err) {
            console.warn('Could not persist selected countryCode:', err);
          }
          setProfile((prev) => (prev ? { ...prev, countryCode: nextCode } : prev));
        })();
      }
    },
    [firebaseUser, profile?.name, profile?.userType]
  );

  useEffect(() => {
    const initialLockPromise = checkAdminLock();
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);

      if (user) {
        // signInWithGoogle / claimFirstAdmin will persist countryCode and mark profile ready once complete
        if (authFlowInProgressRef.current) return;
        setUnlockedContacts({});
        setPublicFood([]);
        setOwnFood([]);
        setClaimedFood([]);
        setAdminFood([]);
        setLocalFoodOverrides({});
        setLocalActivities([]);
        setLocalNotifications([]);
        setAuthProfileReady(false);
        setUserCountrySynced(false);
        void (async () => {
          try {
            const lock = await initialLockPromise;
            const adminStatus = await checkUserAdmin(user, lock);
            setIsAdmin(adminStatus);
            // Load and backfill users/{uid}.countryCode before attaching country-scoped listeners
            await loadUserProfile(user, adminStatus);
          } finally {
            setAuthProfileReady(true);
          }
        })();
      } else {
        setIsAdmin(false);
        setProfile(null);
        persistedCountryRef.current = 'IN';
        setConfirmedCountryCode('IN');
        setUserCountrySynced(false);
        setAuthProfileReady(true);
        setUnlockedContacts({});
        setPublicFood([]);
        setOwnFood([]);
        setClaimedFood([]);
        setOwnMedical([]);
        setOwnContributions([]);
        setReceivedContributions([]);
        setOwnActivities([]);
        setAdminFood([]);
        setAdminMedical([]);
        setAdminContributions([]);
        setAdminActivities([]);
        setLocalFoodOverrides({});
        setLocalActivities([]);
        setLocalNotifications([]);
        setLiveNotifications([]);
      }
    });
    return unsub;
  }, [checkAdminLock, checkUserAdmin, loadUserProfile]);

  // Real-time own records (always scoped strictly to the signed-in user's UID — never blocked by country mismatch)
  useEffect(() => {
    const uid = firebaseUser?.uid;
    if (!uid) {
      setOwnFood([]);
      setClaimedFood([]);
      setOwnMedical([]);
      setOwnContributions([]);
      setReceivedContributions([]);
      setOwnActivities([]);
      return;
    }

    let gotMedical = false;
    let gotActivities = false;
    const markSettled = () => {
      if (gotMedical || gotActivities) {
        setLoadingData(false);
      }
    };

    const unsubFood = onSnapshot(
      query(collection(db, 'foodDonations'), where('ownerId', '==', uid), limit(50)),
      (snap) => {
        setOwnFood(
          snap.docs.map((d) => ({ ...(d.data() as Omit<FoodDonation, 'id'>), id: d.id }))
        );
        setLoadingData(false);
      },
      (err) => console.error('Could not listen to user food donations:', err)
    );

    const unsubClaimedFood = onSnapshot(
      query(
        collection(db, 'foodDonations'),
        where('claimedByUids', 'array-contains', uid),
        limit(50)
      ),
      (snap) => {
        setClaimedFood(
          snap.docs.map((d) => ({ ...(d.data() as Omit<FoodDonation, 'id'>), id: d.id }))
        );
        setLoadingData(false);
      },
      (err) => console.error('Could not listen to claimed food donations:', err)
    );

    const unsubMedical = onSnapshot(
      query(collection(db, 'medicalRequests'), where('applicantUid', '==', uid), limit(50)),
      (snap) => {
        setOwnMedical(snap.docs.map(mapMedicalSnapshotDoc));
        gotMedical = true;
        markSettled();
      },
      (err) => {
        console.error('Could not listen to user medical requests:', err);
        gotMedical = true;
        markSettled();
      }
    );

    const unsubContrib = onSnapshot(
      query(collection(db, 'contributions'), where('donorUid', '==', uid), limit(50)),
      (snap) => {
        setOwnContributions(snap.docs.map(mapContributionSnapshotDoc));
      },
      (err) => console.error('Could not listen to user contributions:', err)
    );

    const unsubReceivedContrib = onSnapshot(
      query(collection(db, 'contributions'), where('recipientUid', '==', uid), limit(100)),
      (snap) => {
        setReceivedContributions(snap.docs.map(mapContributionSnapshotDoc));
      },
      (err) => console.error('Could not listen to received contributions:', err)
    );

    const unsubActivities = onSnapshot(
      query(collection(db, 'activities'), where('ownerUid', '==', uid), limit(100)),
      (snap) => {
        setOwnActivities(snap.docs.map(mapActivitySnapshotDoc));
        gotActivities = true;
        markSettled();
      },
      (err) => {
        console.error('Could not listen to user activities:', err);
        gotActivities = true;
        markSettled();
      }
    );

    return () => {
      unsubFood();
      unsubClaimedFood();
      unsubMedical();
      unsubContrib();
      unsubReceivedContrib();
      unsubActivities();
    };
  }, [firebaseUser?.uid, listenerEpoch]);

  // Real-time public country-scoped food listings (strictly matches firestore.rules country isolation)
  useEffect(() => {
    if (!authReady) return;
    const uid = firebaseUser?.uid;

    // Admins subscribe via the unfiltered admin listener below
    if (uid && isAdmin) {
      setPublicFood([]);
      return;
    }

    // Wait until users/{uid}.countryCode is confirmed in Firestore before querying country-scoped food list
    if (uid && (!authProfileReady || !userCountrySynced)) {
      return;
    }

    const queryCountry = uid ? confirmedCountryCode : 'IN';
    if (!uid && countryCode !== 'IN') {
      setPublicFood([]);
      setLoadingData(false);
      return;
    }

    const unsubPublicFood = onSnapshot(
      query(
        collection(db, 'foodDonations'),
        where('status', 'in', ['available', 'claimed', 'collected']),
        where('countryCode', '==', queryCountry),
        limit(50)
      ),
      (snap) => {
        setPublicFood(
          snap.docs.map((d) => ({ ...(d.data() as Omit<FoodDonation, 'id'>), id: d.id }))
        );
        setLoadingData(false);
      },
      (err) => {
        console.error('Could not listen to public food donations:', err);
        setLoadingData(false);
      }
    );

    return () => {
      unsubPublicFood();
    };
  }, [
    authReady,
    firebaseUser?.uid,
    isAdmin,
    authProfileReady,
    userCountrySynced,
    confirmedCountryCode,
    countryCode,
    listenerEpoch,
  ]);

  // Real-time public medical fund requests (visible across all accounts, new accounts, and countries)
  useEffect(() => {
    if (!authReady) return;
    const uid = firebaseUser?.uid;

    // Admins subscribe via the unfiltered admin listener below
    if (uid && isAdmin) {
      setPublicMedical([]);
      return;
    }

    const unsubPublicMedical = onSnapshot(
      query(
        collection(db, 'medicalRequests'),
        where('status', 'in', ['pending', 'approved', 'funded']),
        limit(50)
      ),
      (snap) => {
        setPublicMedical(snap.docs.map(mapMedicalSnapshotDoc));
        setLoadingData(false);
      },
      (err) => {
        console.error('Could not listen to public medical requests:', err);
        setLoadingData(false);
      }
    );

    return () => {
      unsubPublicMedical();
    };
  }, [authReady, firebaseUser?.uid, isAdmin, listenerEpoch]);

  // Real-time administrator listeners across all countries
  useEffect(() => {
    const uid = firebaseUser?.uid;
    if (!uid || !isAdmin || !authProfileReady) {
      setAdminFood([]);
      setAdminMedical([]);
      setAdminContributions([]);
      setAdminActivities([]);
      return;
    }

    const unsubAdminFood = onSnapshot(
      query(
        collection(db, 'foodDonations'),
        where('status', 'in', ['available', 'claimed', 'collected']),
        limit(50)
      ),
      (snap) => {
        setAdminFood(
          snap.docs.map((d) => ({ ...(d.data() as Omit<FoodDonation, 'id'>), id: d.id }))
        );
        setLoadingData(false);
      },
      (err) => console.error('Could not listen to admin food donations:', err)
    );

    const unsubAdminMedical = onSnapshot(
      query(collection(db, 'medicalRequests'), limit(100)),
      (snap) => {
        setAdminMedical(snap.docs.map(mapMedicalSnapshotDoc));
        setLoadingData(false);
      },
      (err) => {
        console.error('Could not listen to admin medical requests:', err);
        setLoadingData(false);
      }
    );

    const unsubAdminContrib = onSnapshot(
      query(collection(db, 'contributions'), limit(100)),
      (snap) => {
        setAdminContributions(snap.docs.map(mapContributionSnapshotDoc));
      },
      (err) => console.error('Could not listen to admin contributions:', err)
    );

    const unsubAdminActivities = onSnapshot(
      query(collection(db, 'activities'), limit(150)),
      (snap) => {
        setAdminActivities(snap.docs.map(mapActivitySnapshotDoc));
      },
      (err) => console.error('Could not listen to admin activities:', err)
    );

    return () => {
      unsubAdminFood();
      unsubAdminMedical();
      unsubAdminContrib();
      unsubAdminActivities();
    };
  }, [firebaseUser?.uid, isAdmin, authProfileReady, listenerEpoch]);

  // Real-time notifications inbox strictly scoped to the signed-in user
  useEffect(() => {
    const uid = firebaseUser?.uid;
    if (!uid) {
      setLiveNotifications([]);
      return;
    }
    const notifQ = query(
      collection(db, 'notifications'),
      where('recipientUid', '==', uid),
      limit(50)
    );
    const unsub = onSnapshot(
      notifQ,
      (snap) => {
        const rows: NotificationItem[] = snap.docs.map((d) => {
          const raw = d.data() as Omit<NotificationItem, 'id'>;
          return {
            ...raw,
            id: d.id,
            createdAtMs: extractTimestampMs(
              raw.createdAt,
              d.metadata?.hasPendingWrites ? Date.now() : 0
            ),
          };
        });
        setLiveNotifications(rows);
      },
      (err) => {
        console.error('Could not listen to notifications:', err);
      }
    );
    return unsub;
  }, [firebaseUser?.uid, listenerEpoch]);

  const refreshPublicData = useCallback(async () => {
    setListenerEpoch((v) => v + 1);
    await Promise.all([
      checkAdminLock(true),
      loadCollections(firebaseUser, isAdmin, countryCodeRef.current),
    ]);
  }, [checkAdminLock, loadCollections, firebaseUser, isAdmin]);

  const signInWithGoogle = useCallback(
    async (
      preferredType: UserType = 'Food Donor',
      memberDetails?: { name?: string; phone?: string; email?: string; countryCode?: string }
    ): Promise<UserProfile> => {
      authFlowInProgressRef.current = true;
      try {
      const cred = await signInWithPopup(auth, googleProvider);
      const user = cred.user;
      const previousUid = firebaseUser?.uid;
      if (previousUid !== user.uid) {
        setUnlockedContacts({});
        setPublicFood([]);
        setOwnFood([]);
        setClaimedFood([]);
        setAdminFood([]);
        setOwnMedical([]);
        setOwnContributions([]);
        setReceivedContributions([]);
        setOwnActivities([]);
        setAdminMedical([]);
        setAdminContributions([]);
        setAdminActivities([]);
        setLocalFoodOverrides({});
        setLocalActivities([]);
        setLocalNotifications([]);
        setLiveNotifications([]);
        setUserCountrySynced(false);
        setAuthProfileReady(false);
      }
      const userRef = doc(db, 'users', user.uid);
      const contactRef = doc(db, 'users', user.uid, 'private', 'contact');

      const [lock, adminStatus, existingSnap, existingContactSnap] = await Promise.all([
        checkAdminLock(),
        checkUserAdmin(user),
        getDoc(userRef),
        getDoc(contactRef),
      ]);
      const resolvedAdmin = Boolean(adminStatus && (!lock || user.uid === lock.adminUid));
      setIsAdmin(resolvedAdmin);

      const providedName = memberDetails?.name?.trim();
      const providedPhone = memberDetails?.phone?.trim();
      const providedEmail = memberDetails?.email?.trim();

      const displayName = clampStr(
        providedName ||
          (existingSnap.exists()
            ? String(existingSnap.data().name || user.displayName || 'Community Member')
            : user.displayName || user.email?.split('@')[0] || 'Community Member'),
        120
      );
      const chosenType: UserType = existingSnap.exists()
        ? ((existingSnap.data().userType as UserType) || preferredType)
        : preferredType;
      const googleEmail = getGoogleAccountEmail(user);
      const finalEmail = clampStr(
        googleEmail ||
          (existingContactSnap.exists() ? String(existingContactSnap.data().email || '') : '') ||
          providedEmail ||
          'unknown@foodshare.org.in',
        200
      );
      const finalPhone = providedPhone
        ? clampStr(providedPhone, 32)
        : existingContactSnap.exists() && typeof existingContactSnap.data().phone === 'string'
        ? clampStr(existingContactSnap.data().phone, 32)
        : undefined;

      const savedPref = normalizeCountryCode(loadCountryPreference(user.uid));
      const existingStoredCountry =
        existingSnap.exists() && typeof existingSnap.data().countryCode === 'string'
          ? normalizeCountryCode(existingSnap.data().countryCode)
          : undefined;
      const resolvedCountry =
        normalizeCountryCode(memberDetails?.countryCode) ||
        (finalPhone ? normalizeCountryCode(splitFormattedPhone(finalPhone, savedPref).countryCode) : undefined) ||
        existingStoredCountry ||
        savedPref ||
        'IN';

      try {
        const batch = writeBatch(db);
        let hasWrites = false;
        if (!existingSnap.exists()) {
          batch.set(userRef, {
            uid: user.uid,
            name: displayName,
            userType: chosenType,
            countryCode: resolvedCountry,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          hasWrites = true;
        } else if (providedName || existingStoredCountry !== resolvedCountry) {
          batch.update(userRef, {
            name: displayName,
            userType: chosenType,
            countryCode: resolvedCountry,
            updatedAt: serverTimestamp(),
          });
          hasWrites = true;
        }

        const storedEmail = existingContactSnap.exists()
          ? String(existingContactSnap.data().email || '')
          : '';
        if (!existingContactSnap.exists()) {
          const contactPayload: Record<string, unknown> = {
            uid: user.uid,
            email: finalEmail,
            updatedAt: serverTimestamp(),
          };
          if (finalPhone) contactPayload.phone = finalPhone;
          batch.set(contactRef, contactPayload);
          hasWrites = true;
        } else if (providedPhone || providedEmail || (googleEmail && storedEmail !== finalEmail)) {
          const updatePayload: Record<string, unknown> = {
            email: finalEmail,
            updatedAt: serverTimestamp(),
          };
          if (finalPhone) updatePayload.phone = finalPhone;
          batch.update(contactRef, updatePayload);
          hasWrites = true;
        }

        if (hasWrites) {
          await batch.commit();
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
      }

      const existingVerifiedPhone =
        user.phoneNumber ||
        (existingContactSnap.exists() &&
        existingContactSnap.data().phoneVerified === true &&
        typeof existingContactSnap.data().verifiedPhone === 'string'
          ? String(existingContactSnap.data().verifiedPhone)
          : undefined);
      const nextCurrency = setActiveCurrencyCountry(resolvedCountry);
      persistedCountryRef.current = nextCurrency.countryCode;
      setConfirmedCountryCode(nextCurrency.countryCode);
      setUserCountrySynced(true);
      countryCodeRef.current = nextCurrency.countryCode;
      setCountryCodeState(nextCurrency.countryCode);
      saveCountryPreference(nextCurrency.countryCode, user.uid);

      const nextProfile: UserProfile = {
        uid: user.uid,
        name: displayName,
        userType: chosenType,
        email: finalEmail,
        phone: finalPhone || existingVerifiedPhone,
        verifiedPhone: existingVerifiedPhone,
        phoneVerified: Boolean(existingVerifiedPhone),
        countryCode: nextCurrency.countryCode,
        isAdmin: resolvedAdmin,
      };
      setProfile(nextProfile);
      setFirebaseUser(user);
      setAuthProfileReady(true);
      if (previousUid !== user.uid) {
        setListenerEpoch((v) => v + 1);
      }
      return nextProfile;
      } finally {
        authFlowInProgressRef.current = false;
      }
    },
    [checkUserAdmin, checkAdminLock, firebaseUser?.uid]
  );

  const updateMemberProfile = useCallback(
    async (
      name: string,
      userType: UserType,
      contact?: { phone?: string; email?: string; countryCode?: string }
    ) => {
      if (!firebaseUser) throw new Error('Please sign in first.');
      const cleanName = clampStr(name, 120) || 'Community Member';
      const cleanEmail = contact?.email ? clampStr(contact.email, 200) : undefined;
      const cleanPhone = contact?.phone ? clampStr(contact.phone, 32) : undefined;

      try {
        const ref = doc(db, 'users', firebaseUser.uid);
        const contactRef = doc(db, 'users', firebaseUser.uid, 'private', 'contact');
        const authEmail = getGoogleAccountEmail(firebaseUser);
        const needContact = cleanEmail !== undefined || cleanPhone !== undefined;
        const [snap, cSnap] = await Promise.all([
          getDoc(ref),
          needContact ? getDoc(contactRef) : Promise.resolve(null),
        ]);

        const pref = normalizeCountryCode(loadCountryPreference(firebaseUser.uid));
        const resolvedCountry =
          normalizeCountryCode(contact?.countryCode) ||
          (cleanPhone ? normalizeCountryCode(splitFormattedPhone(cleanPhone, pref).countryCode) : undefined) ||
          (snap.exists() && typeof snap.data().countryCode === 'string'
            ? normalizeCountryCode(snap.data().countryCode)
            : undefined) ||
          countryCodeRef.current ||
          'IN';

        const batch = writeBatch(db);
        if (snap.exists()) {
          batch.update(ref, {
            name: cleanName,
            userType,
            countryCode: resolvedCountry,
            updatedAt: serverTimestamp(),
          });
        } else {
          batch.set(ref, {
            uid: firebaseUser.uid,
            name: cleanName,
            userType,
            countryCode: resolvedCountry,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        if (needContact) {
          const nextEmail = authEmail || profile?.email || cleanEmail || '';
          const payload: Record<string, unknown> = {
            email: nextEmail,
            updatedAt: serverTimestamp(),
          };
          if (cleanPhone) payload.phone = cleanPhone;
          if (cSnap && cSnap.exists()) {
            batch.update(contactRef, payload);
          } else {
            batch.set(contactRef, { uid: firebaseUser.uid, ...payload });
          }
        }
        await batch.commit();

        const nextCurrency = setActiveCurrencyCountry(resolvedCountry);
        persistedCountryRef.current = nextCurrency.countryCode;
        setConfirmedCountryCode(nextCurrency.countryCode);
        setUserCountrySynced(true);
        countryCodeRef.current = nextCurrency.countryCode;
        setCountryCodeState(nextCurrency.countryCode);
        saveCountryPreference(nextCurrency.countryCode, firebaseUser.uid);

        setProfile((prev) =>
          prev
            ? {
                ...prev,
                name: cleanName,
                userType,
                email: authEmail || prev.email || cleanEmail || '',
                phone: cleanPhone || prev.phone,
                countryCode: nextCurrency.countryCode,
              }
            : {
                uid: firebaseUser.uid,
                name: cleanName,
                userType,
                email: authEmail || cleanEmail || '',
                phone: cleanPhone,
                countryCode: nextCurrency.countryCode,
                isAdmin,
              }
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${firebaseUser.uid}`);
      }
    },
    [firebaseUser, isAdmin, profile?.email]
  );

  const recordVerifiedPhone = useCallback(
    async (verifiedE164Phone: string, formattedPhone?: string) => {
      const activeUser = auth.currentUser || firebaseUser;
      if (!activeUser) throw new Error('Please sign in first.');
      try {
        await activeUser.reload();
        await activeUser.getIdToken(true);
      } catch {
        // Proceed with linked phone number if reload fails transiently
      }
      const cleanE164 = clampStr(activeUser.phoneNumber || verifiedE164Phone, 32);
      const cleanFormatted = clampStr(formattedPhone || cleanE164, 32);
      const contactRef = doc(db, 'users', activeUser.uid, 'private', 'contact');
      const authEmail = clampStr(
        getGoogleAccountEmail(activeUser) || profile?.email || 'unknown@foodshare.org.in',
        200
      );
      try {
        const cSnap = await getDoc(contactRef);
        const existingPhone =
          cSnap.exists() && typeof cSnap.data().phone === 'string'
            ? cSnap.data().phone.trim()
            : '';
        const payload: Record<string, unknown> = {
          email: cSnap.exists() ? String(cSnap.data().email || authEmail) : authEmail,
          phone: existingPhone || cleanFormatted,
          verifiedPhone: cleanE164,
          phoneVerified: true,
          updatedAt: serverTimestamp(),
        };
        if (cSnap.exists()) {
          await updateDoc(contactRef, payload);
        } else {
          await setDoc(contactRef, { uid: activeUser.uid, ...payload });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `users/${activeUser.uid}/private/contact`);
      }

      setFirebaseUser(activeUser);
      setPhoneAuthTick((v) => v + 1);
      setProfile((prev) =>
        prev
          ? {
              ...prev,
              phone: prev.phone || cleanFormatted,
              verifiedPhone: cleanE164,
              phoneVerified: true,
            }
          : {
              uid: activeUser.uid,
              name: activeUser.displayName || 'Community Member',
              userType: 'Food Donor',
              email: authEmail,
              phone: cleanFormatted,
              verifiedPhone: cleanE164,
              phoneVerified: true,
              isAdmin,
            }
      );
    },
    [firebaseUser, isAdmin, profile?.email]
  );

  const claimFirstAdmin = useCallback(
    async (adminDetails?: {
      name?: string;
      phone?: string;
      email?: string;
      countryCode?: string;
    }) => {
      authFlowInProgressRef.current = true;
      try {
      const cred = await signInWithPopup(auth, googleProvider);
      const user = cred.user;
      setFirebaseUser(user);

      const currentLock = await checkAdminLock(true);

      if (currentLock && currentLock.adminUid !== user.uid) {
        await firebaseSignOut(auth);
        setFirebaseUser(null);
        setProfile(null);
        setIsAdmin(false);
        void loadCollections(null, false);
        throw new Error(
          `Access Denied: Administrator has already been claimed by ${currentLock.adminName}. Please sign in using the exact same Google account used during the first administrator login.`
        );
      }

      const providedName = adminDetails?.name?.trim();
      const providedPhone = adminDetails?.phone?.trim();
      const providedEmail = adminDetails?.email?.trim();

      const adminName = clampStr(
        providedName ||
          currentLock?.adminName ||
          user.displayName ||
          user.email?.split('@')[0] ||
          'Administrator',
        120
      );

      try {
        const batch = writeBatch(db);
        const adminRef = doc(db, 'admins', user.uid);
        const lockRef = doc(db, 'config', 'adminLock');
        const alreadyAdmin = (await getDoc(adminRef)).exists();

        if (!alreadyAdmin) {
          batch.set(adminRef, {
            uid: user.uid,
            name: adminName,
            createdAt: serverTimestamp(),
          });
        }
        if (!currentLock) {
          batch.set(lockRef, {
            adminUid: user.uid,
            adminName,
            claimedAt: serverTimestamp(),
          });
        }
        if (!alreadyAdmin || !currentLock) {
          await batch.commit();
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'admins');
      }

      const resolvedAdminCountry =
        normalizeCountryCode(adminDetails?.countryCode) ||
        (providedPhone
          ? normalizeCountryCode(
              splitFormattedPhone(providedPhone, loadCountryPreference(user.uid)).countryCode
            )
          : undefined) ||
        normalizeCountryCode(loadCountryPreference(user.uid)) ||
        'IN';

      // Persist administrator contact details privately in /users/{uid} and /users/{uid}/private/contact
      if (providedName || providedPhone || providedEmail || adminDetails?.countryCode) {
        try {
          const userRef = doc(db, 'users', user.uid);
          const contactRef = doc(db, 'users', user.uid, 'private', 'contact');
          const [uSnap, cSnap] = await Promise.all([getDoc(userRef), getDoc(contactRef)]);
          const chosenType: UserType = uSnap.exists()
            ? ((uSnap.data().userType as UserType) || 'Food Donor')
            : 'Food Donor';
          const finalEmail = clampStr(
            providedEmail ||
              (cSnap.exists() ? String(cSnap.data().email || '') : '') ||
              user.email ||
              'admin@foodshare.org.in',
            200
          );
          const finalPhone = providedPhone
            ? clampStr(providedPhone, 32)
            : cSnap.exists() && typeof cSnap.data().phone === 'string'
            ? clampStr(cSnap.data().phone, 32)
            : undefined;

          const profileBatch = writeBatch(db);
          if (!uSnap.exists()) {
            profileBatch.set(userRef, {
              uid: user.uid,
              name: adminName,
              userType: chosenType,
              countryCode: resolvedAdminCountry,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } else {
            profileBatch.update(userRef, {
              name: adminName,
              userType: chosenType,
              countryCode: resolvedAdminCountry,
              updatedAt: serverTimestamp(),
            });
          }

          const contactPayload: Record<string, unknown> = {
            email: finalEmail,
            updatedAt: serverTimestamp(),
          };
          if (finalPhone) contactPayload.phone = finalPhone;

          if (!cSnap.exists()) {
            profileBatch.set(contactRef, { uid: user.uid, ...contactPayload });
          } else {
            profileBatch.update(contactRef, contactPayload);
          }

          await profileBatch.commit();
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
        }
      }

      if (!currentLock) {
        const nextLock: AdminLockInfo = { adminUid: user.uid, adminName };
        adminLockRef.current = nextLock;
        adminLockFetchedRef.current = true;
        setAdminLock(nextLock);
      }
      setIsAdmin(true);
      const nextCurrency = setActiveCurrencyCountry(resolvedAdminCountry);
      if (providedName || providedPhone || providedEmail || adminDetails?.countryCode) {
        persistedCountryRef.current = nextCurrency.countryCode;
        setConfirmedCountryCode(nextCurrency.countryCode);
        setUserCountrySynced(true);
      }
      countryCodeRef.current = nextCurrency.countryCode;
      setCountryCodeState(nextCurrency.countryCode);
      saveCountryPreference(nextCurrency.countryCode, user.uid);
      await loadUserProfile(user, true);
      setAuthProfileReady(true);
      } finally {
        authFlowInProgressRef.current = false;
      }
    },
    [checkAdminLock, loadUserProfile]
  );

  const signOutUser = useCallback(async () => {
    setProfile(null);
    setIsAdmin(false);
    persistedCountryRef.current = 'IN';
    setConfirmedCountryCode('IN');
    setUserCountrySynced(false);
    setUnlockedContacts({});
    setPublicFood([]);
    setOwnFood([]);
    setClaimedFood([]);
    setOwnMedical([]);
    setOwnContributions([]);
    setReceivedContributions([]);
    setOwnActivities([]);
    setAdminFood([]);
    setAdminMedical([]);
    setAdminContributions([]);
    setAdminActivities([]);
    setLocalFoodOverrides({});
    setLocalActivities([]);
    setLiveNotifications([]);
    setLocalNotifications([]);
    await firebaseSignOut(auth);
  }, []);

  const createFoodDonation = useCallback(
    async (input: CreateFoodInput): Promise<string> => {
      const activeUser = firebaseUser || auth.currentUser;
      if (!activeUser) throw new Error('Please sign in with Google to publish a food donation.');
      const id = generateSafeId('fs');
      const refCode = `FS-2026-${Math.floor(1100 + Math.random() * 8800)}`;
      const shortDonor = clampStr(input.donorName.split(/\s+/).slice(0, 2).join(' '), 80);

      const activeCountry = await ensurePersistedCountry(
        activeUser,
        countryCodeRef.current || profile?.countryCode
      );
      const resolvedCountryName =
        clampStr(input.country, 100) || getCountryNameFromCode(activeCountry);

      const publicDoc: Record<string, unknown> = {
        id,
        refCode,
        ownerId: activeUser.uid,
        foodName: clampStr(input.foodName, 160),
        category: input.category,
        quantity: Number(input.quantity) || 1,
        originalQuantity: Number(input.quantity) || 1,
        unit: input.unit,
        dietType: input.dietType,
        condition: input.condition,
        preparedAt: clampStr(input.preparedAt, 40),
        expiryAt: clampStr(input.expiryAt, 40),
        expiryLabel: clampStr(formatExpiryLabel(input.expiryAt), 40),
        notes: clampStr(input.notes, 600),
        locality: clampStr(input.locality, 120),
        country: resolvedCountryName,
        countryCode: activeCountry,
        state: clampStr(input.state, 100),
        village: clampStr(input.village, 100),
        mandal: clampStr(input.mandal, 100),
        district: clampStr(input.district, 100),
        pincode: clampStr(input.pincode, 16),
        distanceKm: Number((1.2 + Math.random() * 6.5).toFixed(1)),
        coordinates: clampStr(input.coordinates, 64),
        donorDisplayName: shortDonor,
        imageKey: FOOD_CATEGORY_IMAGE_KEY(input.category),
        status: 'available' as const,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (input.imageDataUrl && input.imageDataUrl.startsWith('data:image/')) {
        publicDoc.imageDataUrl = input.imageDataUrl;
      }

      // Always store the donor's original Google sign-in account details so unlocked contact details
      // reflect the exact Google account they signed in with (not a separate form-typed email).
      const googleName = getGoogleAccountName(activeUser);
      const googleEmail = getGoogleAccountEmail(activeUser);
      const loginName = clampStr(googleName || profile?.name || input.donorName, 120);
      const loginEmail = clampStr(googleEmail || profile?.email || input.donorEmail, 200);
      const registeredPhone = profile?.phone ? clampStr(profile.phone, 32) : '';
      const pickupMobile = clampStr(input.donorMobile || registeredPhone, 32);

      const privateDoc: Record<string, unknown> = {
        ownerId: activeUser.uid,
        donorName: loginName,
        donorMobile: pickupMobile,
        donorEmail: loginEmail,
        pickupAddress: clampStr(input.pickupAddress, 300),
        updatedAt: serverTimestamp(),
      };
      if (loginName.length >= 1) privateDoc.accountName = loginName;
      if (loginEmail.length >= 3) privateDoc.accountEmail = loginEmail;
      if (registeredPhone.length >= 5) privateDoc.accountPhone = registeredPhone;
      const verifiedEmail = input.verifiedEmail ? clampStr(input.verifiedEmail.trim().toLowerCase(), 200) : '';
      if (verifiedEmail.length >= 3 && (input.emailVerificationMethod === 'otp' || input.emailVerificationMethod === 'google')) {
        privateDoc.verifiedEmail = verifiedEmail;
        privateDoc.emailVerificationMethod = input.emailVerificationMethod;
      }
      const verifiedPhone = activeUser.phoneNumber ? clampStr(activeUser.phoneNumber, 32) : '';
      if (verifiedPhone.length >= 5) {
        privateDoc.verifiedPhone = verifiedPhone;
        privateDoc.phoneVerified = true;
      }

      const qty = Number(input.quantity) || 1;
      const locLabel = buildFoodLocationLabel(input);
      const actId = generateSafeId('act');
      const activityDoc = {
        id: actId,
        ownerUid: activeUser.uid,
        ownerName: clampStr(input.donorName || profile?.name || 'Food Donor', 120),
        category: 'food' as const,
        direction: 'donated' as const,
        type: 'food_donated' as const,
        title: clampStr(input.foodName, 160),
        summary: clampStr(`Listed ${qty} ${input.unit} of ${input.category} for community pickup.`, 400),
        refId: id,
        refCode,
        counterpartyName: 'Community Listing',
        quantity: qty,
        unit: clampStr(input.unit, 40),
        remainingQuantity: qty,
        locationLabel: locLabel,
        status: 'available',
        createdAt: serverTimestamp(),
      };

      try {
        const batch = writeBatch(db);
        batch.set(doc(db, 'foodDonations', id), publicDoc);
        batch.set(doc(db, 'foodDonations', id, 'private', 'contact'), privateDoc);
        batch.set(doc(db, 'activities', actId), activityDoc);
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `foodDonations/${id}`);
      }

      const now = Date.now();
      setLiveFood((prev) => [
        {
          ...(publicDoc as unknown as FoodDonation),
          createdAt: now,
          updatedAt: now,
        },
        ...prev.filter((item) => item.id !== id),
      ]);
      setLiveActivities((prev) => [
        {
          ...(activityDoc as unknown as ActivityRecord),
          createdAt: now,
          createdAtMs: now,
        },
        ...prev,
      ]);
      return refCode;
    },
    [firebaseUser, profile?.name, profile?.email, profile?.phone, profile?.countryCode, ensurePersistedCountry, setLiveFood, setLiveActivities]
  );

  const loadFoodPrivateContact = useCallback(
    async (donation: FoodDonation): Promise<FoodPrivateContact | null> => {
      if (donation.isSample && donation.sampleContact) {
        setUnlockedContacts((prev) => ({ ...prev, [donation.id]: donation.sampleContact! }));
        return donation.sampleContact;
      }
      const activeUser = firebaseUser || auth.currentUser;
      if (!activeUser) return null;
      try {
        const snap = await getDoc(doc(db, 'foodDonations', donation.id, 'private', 'contact'));
        if (snap.exists()) {
          const data = snap.data() as FoodPrivateContact;
          setUnlockedContacts((prev) => ({ ...prev, [donation.id]: data }));
          return data;
        }
      } catch (err) {
        console.error('Could not load food donor contact:', err, {
          donationId: donation.id,
          uid: activeUser.uid,
        });
        return null;
      }
      return null;
    },
    [firebaseUser]
  );

  const claimFoodDonation = useCallback(
    async (
      donation: FoodDonation,
      orgName: string,
      requestedQuantity?: number
    ): Promise<{
      contact: FoodPrivateContact | null;
      claimedQty: number;
      remainingQty: number;
    }> => {
      const activeUser = auth.currentUser || firebaseUser;
      const viewerCountry = normalizeCountryCode(
        persistedCountryRef.current || countryCodeRef.current
      ) || 'IN';

      if (!donation.isSample) {
        if (!activeUser) {
          throw new Error('Please sign in with Google to request food collection.');
        }
        if (donation.ownerId && donation.ownerId === activeUser.uid) {
          throw new Error('You cannot claim your own food donation.');
        }
      }

      if (!isAdmin && !matchesCountry(donation, viewerCountry)) {
        throw new Error('This food donation is only available within its registered country.');
      }

      const initialAvailableQty = Number(donation.quantity);
      const qtyToClaim =
        requestedQuantity !== undefined ? Math.floor(Number(requestedQuantity)) : initialAvailableQty;

      if (!Number.isFinite(qtyToClaim) || qtyToClaim <= 0) {
        throw new Error('Please enter a valid positive quantity to request.');
      }
      if (qtyToClaim > initialAvailableQty) {
        throw new Error(`Requested quantity cannot exceed the available ${initialAvailableQty}.`);
      }

      const receiverLabel = clampStr(orgName || profile?.name || 'Registered Receiver', 120);

      if (donation.isSample) {
        const originalQty = donation.originalQuantity ?? initialAvailableQty;
        const remainingQty = Math.max(0, initialAvailableQty - qtyToClaim);
        const nextStatus = remainingQty === 0 ? 'claimed' : 'available';
        const locLabel = buildFoodLocationLabel(donation);
        const sampleUid = activeUser?.uid || 'local-ngo';
        const nextSampleClaimers = Array.from(
          new Set([...getFoodClaimerUids(donation), sampleUid])
        );
        setLocalFoodOverrides((prev) => ({
          ...prev,
          [donation.id]: {
            ...(prev[donation.id] || {}),
            quantity: remainingQty,
            originalQuantity: originalQty,
            lastClaimedQuantity: qtyToClaim,
            status: nextStatus,
            claimedByUid: sampleUid,
            claimedByUids: nextSampleClaimers,
            claimedByOrg: receiverLabel,
          },
        }));
        const sampleAct: ActivityRecord = {
          id: generateSafeId('act'),
          ownerUid: sampleUid,
          ownerName: receiverLabel,
          category: 'food',
          direction: 'received',
          type: 'food_received',
          title: clampStr(donation.foodName, 160),
          summary: clampStr(
            `Requested ${qtyToClaim} ${donation.unit} (${remainingQty} remaining).`,
            400
          ),
          refId: donation.id,
          refCode: donation.refCode,
          counterpartyName: clampStr(donation.donorDisplayName || 'Food Donor', 120),
          quantity: qtyToClaim,
          unit: clampStr(donation.unit, 40),
          remainingQuantity: remainingQty,
          locationLabel: locLabel,
          status: nextStatus === 'claimed' ? 'claimed' : 'requested',
          createdAtMs: Date.now(),
          isSample: true,
        };
        setLocalActivities((prev) => [sampleAct, ...prev]);
        setLocalNotifications((prev) => [
          {
            id: generateSafeId('ntf'),
            recipientUid: sampleUid,
            actorName: receiverLabel,
            category: 'food',
            type: 'food_claimed',
            title: clampStr(`Claimed: ${donation.foodName}`, 160),
            message: clampStr(
              `You claimed ${qtyToClaim} ${donation.unit}. Donor pickup details are now unlocked.`,
              400
            ),
            refId: donation.id,
            refCode: donation.refCode,
            read: false,
            createdAtMs: Date.now(),
            isSample: true,
          },
          ...prev,
        ]);
        if (donation.sampleContact) {
          setUnlockedContacts((prev) => ({ ...prev, [donation.id]: donation.sampleContact! }));
          return { contact: donation.sampleContact, claimedQty: qtyToClaim, remainingQty };
        }
        return { contact: null, claimedQty: qtyToClaim, remainingQty };
      }

      if (!activeUser) {
        throw new Error('Please sign in with Google to request food collection.');
      }

      // Validate that the signed-in Google account has a verified email and matching country before writing
      if (!isAdmin && activeUser.emailVerified === false) {
        throw new Error(
          'Your Google account email is not verified. Please sign in with a verified Google account to claim food.'
        );
      }

      const foodRef = doc(db, 'foodDonations', donation.id);
      const userRef = doc(db, 'users', activeUser.uid);

      let profileCountryCode = viewerCountry;
      try {
        const userSnap = await getDoc(userRef);
        if (userSnap.exists()) {
          const stored =
            typeof userSnap.data().countryCode === 'string'
              ? normalizeCountryCode(userSnap.data().countryCode)
              : undefined;
          if (stored) {
            profileCountryCode = stored;
            persistedCountryRef.current = stored;
          }
        }
      } catch {
        // Ignore transient profile read errors and proceed with viewerCountry
      }

      const buildClaimTxPayload = (txDonation: FoodDonation) => {
        if (txDonation.ownerId && txDonation.ownerId === activeUser.uid) {
          throw new Error('You cannot claim your own food donation.');
        }
        if (txDonation.status !== 'available' || Number(txDonation.quantity) <= 0) {
          throw new Error('This food donation has already been claimed by another user.');
        }
        const docCountry = normalizeCountryCode(txDonation.countryCode) || 'IN';
        if (!isAdmin && docCountry !== profileCountryCode) {
          throw new Error(
            `This food donation is registered in ${docCountry}, while your account country is set to ${profileCountryCode}.`
          );
        }
        const availableQty = Number(txDonation.quantity);
        if (qtyToClaim > availableQty) {
          throw new Error(
            `Only ${availableQty} ${txDonation.unit} remain available. Please reduce your requested quantity.`
          );
        }
        const originalQty = Number(txDonation.originalQuantity ?? availableQty) || availableQty;
        const remainingQty = Math.max(0, availableQty - qtyToClaim);
        const nextStatus: FoodDonation['status'] = remainingQty === 0 ? 'claimed' : 'available';
        const locLabel = buildFoodLocationLabel(txDonation);
        const existingClaimers = getFoodClaimerUids(txDonation);
        const nextClaimedByUids = Array.from(new Set([...existingClaimers, activeUser.uid]));

        const receiverActId = generateSafeId('act');
        const receiverActivity = {
          id: receiverActId,
          ownerUid: activeUser.uid,
          ownerName: clampStr(profile?.name || receiverLabel, 120),
          category: 'food' as const,
          direction: 'received' as const,
          type: 'food_received' as const,
          title: clampStr(txDonation.foodName, 160),
          summary: clampStr(
            `Requested ${qtyToClaim} ${txDonation.unit} from ${txDonation.donorDisplayName}. ${remainingQty} remaining.`,
            400
          ),
          refId: txDonation.id,
          refCode: clampStr(txDonation.refCode, 40),
          counterpartyName: clampStr(txDonation.donorDisplayName || 'Food Donor', 120),
          quantity: qtyToClaim,
          unit: clampStr(txDonation.unit, 40),
          remainingQuantity: remainingQty,
          locationLabel: locLabel,
          status: nextStatus === 'claimed' ? 'claimed' : 'requested',
          createdAt: serverTimestamp(),
        };

        const donorActId = generateSafeId('act');
        const donorNotifId = generateSafeId('ntf');
        const donorActivity = {
          id: donorActId,
          ownerUid: txDonation.ownerId,
          ownerName: clampStr(txDonation.donorDisplayName || 'Food Donor', 120),
          category: 'food' as const,
          direction: 'donated' as const,
          type: 'food_claimed' as const,
          title: clampStr(txDonation.foodName, 160),
          summary: clampStr(
            `${receiverLabel} requested ${qtyToClaim} ${txDonation.unit}. ${remainingQty} remaining.`,
            400
          ),
          refId: txDonation.id,
          refCode: clampStr(txDonation.refCode, 40),
          counterpartyName: receiverLabel,
          quantity: qtyToClaim,
          unit: clampStr(txDonation.unit, 40),
          remainingQuantity: remainingQty,
          locationLabel: locLabel,
          status: nextStatus === 'claimed' ? 'claimed' : 'partial_claim',
          createdAt: serverTimestamp(),
        };
        const donorNotif = {
          id: donorNotifId,
          recipientUid: txDonation.ownerId,
          actorName: receiverLabel,
          category: 'food' as const,
          type: 'food_claimed' as const,
          title: clampStr(`Food claimed: ${txDonation.foodName}`, 160),
          message: clampStr(
            `${receiverLabel} claimed ${qtyToClaim} ${txDonation.unit} from your donation (${txDonation.refCode}). ${remainingQty} remaining.`,
            400
          ),
          refId: txDonation.id,
          refCode: clampStr(txDonation.refCode, 40),
          read: false,
          createdAt: serverTimestamp(),
        };

        return {
          availableQty,
          originalQty,
          remainingQty,
          nextStatus,
          nextClaimedByUids,
          receiverActId,
          receiverActivity,
          donorActId,
          donorActivity,
          donorNotifId,
          donorNotif,
        };
      };

      const isPermissionDeniedError = (err: unknown): boolean => {
        if (!err) return false;
        const code = (err as { code?: unknown }).code;
        const msg = err instanceof Error ? err.message : String(err);
        return code === 'permission-denied' || /insufficient permissions|permission[- ]denied/i.test(msg);
      };

      let finalDonation: FoodDonation = donation;
      let finalRemainingQty = 0;
      let finalOriginalQty = 0;
      let finalNextStatus: FoodDonation['status'] = 'available';
      let finalClaimedByUids: string[] = [];
      let finalReceiverActivity: Record<string, unknown> = {};

      const buildFoodUpdatePayload = (
        txDonation: FoodDonation,
        payload: ReturnType<typeof buildClaimTxPayload>
      ) => {
        const updateFields: Record<
          string,
          string | number | string[] | ReturnType<typeof serverTimestamp>
        > = {
          quantity: payload.remainingQty,
          lastClaimedQuantity: qtyToClaim,
          status: payload.nextStatus,
          claimedByUid: activeUser.uid,
          claimedByUids: payload.nextClaimedByUids,
          claimedByOrg: receiverLabel,
          updatedAt: serverTimestamp(),
        };
        if (!txDonation.originalQuantity || Number(txDonation.originalQuantity) <= 0) {
          updateFields.originalQuantity = payload.originalQty;
        }
        return updateFields;
      };

      const executeClaimTransaction = async (includeDonorNotices: boolean) => {
        return runTransaction(db, async (tx) => {
          const snap = await tx.get(foodRef);
          if (!snap.exists()) {
            throw new Error('This food donation is no longer available.');
          }
          const txDonation: FoodDonation = {
            ...(snap.data() as Omit<FoodDonation, 'id'>),
            id: snap.id,
          };
          const payload = buildClaimTxPayload(txDonation);

          tx.update(foodRef, buildFoodUpdatePayload(txDonation, payload));
          tx.set(doc(db, 'activities', payload.receiverActId), payload.receiverActivity);
          if (
            includeDonorNotices &&
            txDonation.ownerId &&
            txDonation.ownerId !== activeUser.uid
          ) {
            tx.set(doc(db, 'activities', payload.donorActId), payload.donorActivity);
            tx.set(doc(db, 'notifications', payload.donorNotifId), payload.donorNotif);
          }

          return { txDonation, payload };
        });
      };

      try {
        const res = await executeClaimTransaction(true);
        finalDonation = res.txDonation;
        finalRemainingQty = res.payload.remainingQty;
        finalOriginalQty = res.payload.originalQty;
        finalNextStatus = res.payload.nextStatus;
        finalClaimedByUids = res.payload.nextClaimedByUids;
        finalReceiverActivity = res.payload.receiverActivity;
      } catch (err) {
        if (isPermissionDeniedError(err)) {
          console.warn(
            'Full claim transaction with donor notices denied; refreshing token and retrying core claim:',
            err
          );
          try {
            await activeUser.getIdTokenResult(true);
          } catch {
            // Ignore token refresh errors and proceed with retry
          }
          try {
            const res = await executeClaimTransaction(false);
            finalDonation = res.txDonation;
            finalRemainingQty = res.payload.remainingQty;
            finalOriginalQty = res.payload.originalQty;
            finalNextStatus = res.payload.nextStatus;
            finalClaimedByUids = res.payload.nextClaimedByUids;
            finalReceiverActivity = res.payload.receiverActivity;
          } catch (coreErr) {
            if (coreErr instanceof Error && !isPermissionDeniedError(coreErr)) {
              throw coreErr;
            }

            let liveDonationForSplit: FoodDonation = donation;
            try {
              const liveSnap = await getDoc(foodRef);
              if (liveSnap.exists()) {
                liveDonationForSplit = {
                  ...(liveSnap.data() as Omit<FoodDonation, 'id'>),
                  id: liveSnap.id,
                };
              }
            } catch {
              // Ignore read error
            }

            const splitPayload = buildClaimTxPayload(liveDonationForSplit);
            const foodUpdatePayload = buildFoodUpdatePayload(liveDonationForSplit, splitPayload);

            try {
              await updateDoc(foodRef, foodUpdatePayload);
            } catch (fErr) {
              console.error('Food claim update denied:', fErr, {
                uid: activeUser.uid,
                ownerId: liveDonationForSplit.ownerId,
                donationId: liveDonationForSplit.id,
                docCountry: normalizeCountryCode(liveDonationForSplit.countryCode) || 'IN',
                existingCountryRaw: liveDonationForSplit.countryCode,
                profileCountryCode,
                docStatus: liveDonationForSplit.status,
                docQty: liveDonationForSplit.quantity,
                remainingQty: splitPayload.remainingQty,
                claimedQty: qtyToClaim,
                claimedByOrgLen: receiverLabel.length,
                claimedByUidsLen: splitPayload.nextClaimedByUids.length,
                updateKeys: Object.keys(foodUpdatePayload).sort(),
                isAdmin,
                coreErr,
              });
              throw new Error(
                'Unable to claim this food donation with this account. Please refresh the page and ensure you are signed in with a verified Google account in the same country as the donation.'
              );
            }

            try {
              await setDoc(
                doc(db, 'activities', splitPayload.receiverActId),
                splitPayload.receiverActivity
              );
            } catch (aErr) {
              console.error('Food claimed, but receiver activity write failed:', aErr);
            }
            finalDonation = liveDonationForSplit;
            finalRemainingQty = splitPayload.remainingQty;
            finalOriginalQty = splitPayload.originalQty;
            finalNextStatus = splitPayload.nextStatus;
            finalClaimedByUids = splitPayload.nextClaimedByUids;
            finalReceiverActivity = splitPayload.receiverActivity;
          }
        } else {
          throw err;
        }
      }

      const now = Date.now();
      const updatedDonation: FoodDonation = {
        ...finalDonation,
        quantity: finalRemainingQty,
        originalQuantity: finalOriginalQty,
        lastClaimedQuantity: qtyToClaim,
        status: finalNextStatus,
        claimedByUid: activeUser.uid,
        claimedByUids: finalClaimedByUids,
        claimedByOrg: receiverLabel,
      };
      setLiveFood((prev) =>
        prev.map((item) => (item.id === finalDonation.id ? updatedDonation : item))
      );
      setClaimedFood((prev) => upsertById(prev, updatedDonation));
      setLiveActivities((prev) => [
        {
          ...(finalReceiverActivity as unknown as ActivityRecord),
          createdAt: now,
          createdAtMs: now,
        },
        ...prev,
      ]);
      const contact = await loadFoodPrivateContact(updatedDonation);
      return { contact, claimedQty: qtyToClaim, remainingQty: finalRemainingQty };
    },
    [firebaseUser, isAdmin, profile?.name, loadFoodPrivateContact]
  );

  const markFoodCollected = useCallback(
    async (donation: FoodDonation) => {
      if (donation.isSample) {
        setLocalFoodOverrides((prev) => ({
          ...prev,
          [donation.id]: { ...(prev[donation.id] || {}), status: 'collected' },
        }));
        return;
      }
      if (!firebaseUser) throw new Error('Please sign in first.');
      const actId = generateSafeId('act');
      const isDonor = donation.ownerId === firebaseUser.uid;
      try {
        const batch = writeBatch(db);
        batch.update(doc(db, 'foodDonations', donation.id), {
          status: 'collected',
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(db, 'activities', actId), {
          id: actId,
          ownerUid: firebaseUser.uid,
          ownerName: clampStr(profile?.name || firebaseUser.displayName || 'Community Member', 120),
          category: 'food' as const,
          direction: (isDonor ? 'donated' : 'received') as 'donated' | 'received',
          type: 'food_collected' as const,
          title: clampStr(donation.foodName, 160),
          summary: clampStr('Food pickup marked as collected.', 400),
          refId: donation.id,
          refCode: clampStr(donation.refCode, 40),
          counterpartyName: clampStr(
            isDonor ? donation.claimedByOrg || 'Receiver' : donation.donorDisplayName || 'Food Donor',
            120
          ),
          unit: clampStr(donation.unit, 40),
          locationLabel: buildFoodLocationLabel(donation),
          status: 'collected',
          createdAt: serverTimestamp(),
        });
        const actorName = clampStr(
          profile?.name || firebaseUser.displayName || 'Community Member',
          120
        );
        const notifyRecipients = isDonor
          ? getFoodClaimerUids(donation).filter((u) => u && u !== firebaseUser.uid)
          : donation.ownerId && donation.ownerId !== firebaseUser.uid
          ? [donation.ownerId]
          : [];
        for (const recipientUid of notifyRecipients) {
          const notifId = generateSafeId('ntf');
          batch.set(doc(db, 'notifications', notifId), {
            id: notifId,
            recipientUid,
            actorName,
            category: 'food' as const,
            type: 'food_collected' as const,
            title: clampStr(`Pickup collected: ${donation.foodName}`, 160),
            message: clampStr(
              `${actorName} marked "${donation.foodName}" (${donation.refCode}) as collected.`,
              400
            ),
            refId: donation.id,
            refCode: clampStr(donation.refCode, 40),
            read: false,
            createdAt: serverTimestamp(),
          });
        }
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `foodDonations/${donation.id}`);
      }
      const now = Date.now();
      setLiveFood((prev) =>
        prev.map((item) =>
          item.id === donation.id ? { ...item, status: 'collected' } : item
        )
      );
      setLiveActivities((prev) => [
        {
          id: actId,
          ownerUid: firebaseUser.uid,
          ownerName: clampStr(profile?.name || firebaseUser.displayName || 'Community Member', 120),
          category: 'food',
          direction: isDonor ? 'donated' : 'received',
          type: 'food_collected',
          title: clampStr(donation.foodName, 160),
          summary: clampStr('Food pickup marked as collected.', 400),
          refId: donation.id,
          refCode: clampStr(donation.refCode, 40),
          counterpartyName: clampStr(
            isDonor ? donation.claimedByOrg || 'Receiver' : donation.donorDisplayName || 'Food Donor',
            120
          ),
          unit: clampStr(donation.unit, 40),
          locationLabel: buildFoodLocationLabel(donation),
          status: 'collected',
          createdAtMs: now,
        },
        ...prev,
      ]);
    },
    [firebaseUser, profile?.name]
  );

  const updateFoodDonation = useCallback(
    async (donation: FoodDonation, input: UpdateFoodInput): Promise<void> => {
      if (!firebaseUser) {
        throw new Error('Please sign in with the donor account to edit this food donation.');
      }
      if (donation.ownerId !== firebaseUser.uid) {
        throw new Error('Only the owner of this food donation can edit it.');
      }
      if (donation.status !== 'available') {
        throw new Error('Only available food donations can be edited.');
      }
      const nextQty = Math.floor(Number(input.quantity));
      if (!Number.isFinite(nextQty) || nextQty <= 0) {
        throw new Error('Please enter a valid positive quantity.');
      }

      const composedLocality = clampStr(
        [input.village.trim(), input.mandal.trim(), input.district.trim()]
          .filter(Boolean)
          .join(', '),
        120
      );
      const nextOriginalQty = Math.max(donation.originalQuantity ?? donation.quantity, nextQty);
      const nextExpiryLabel = clampStr(formatExpiryLabel(input.expiryAt), 40);
      const locLabel = buildFoodLocationLabel({
        village: input.village.trim(),
        mandal: input.mandal.trim(),
        district: input.district.trim(),
        state: input.state.trim(),
        country: input.country.trim(),
        locality: composedLocality,
      });

      const updateFields: Record<string, unknown> = {
        foodName: clampStr(input.foodName, 160),
        category: input.category,
        quantity: nextQty,
        originalQuantity: nextOriginalQty,
        unit: input.unit,
        dietType: input.dietType,
        condition: input.condition,
        preparedAt: clampStr(input.preparedAt, 40),
        expiryAt: clampStr(input.expiryAt, 40),
        expiryLabel: nextExpiryLabel,
        notes: clampStr(input.notes, 600),
        locality: composedLocality || donation.locality,
        country: clampStr(input.country, 100),
        state: clampStr(input.state, 100),
        village: clampStr(input.village, 100),
        mandal: clampStr(input.mandal, 100),
        district: clampStr(input.district, 100),
        pincode: clampStr(input.pincode, 16),
        imageKey: FOOD_CATEGORY_IMAGE_KEY(input.category),
        updatedAt: serverTimestamp(),
      };

      if (input.imageDataUrl === null && donation.imageDataUrl) {
        updateFields.imageDataUrl = deleteField();
      } else if (input.imageDataUrl && input.imageDataUrl.startsWith('data:image/')) {
        updateFields.imageDataUrl = input.imageDataUrl;
      }

      const actId = generateSafeId('act');
      const editActivity = {
        id: actId,
        ownerUid: firebaseUser.uid,
        ownerName: clampStr(profile?.name || donation.donorDisplayName || 'Food Donor', 120),
        category: 'food' as const,
        direction: 'donated' as const,
        type: 'food_edited' as const,
        title: clampStr(input.foodName, 160),
        summary: clampStr(
          `Updated food donation (${nextQty} ${input.unit}, expires ${nextExpiryLabel}).`,
          400
        ),
        refId: donation.id,
        refCode: clampStr(donation.refCode, 40),
        counterpartyName: 'Community Listing',
        quantity: nextQty,
        unit: clampStr(input.unit, 40),
        remainingQuantity: nextQty,
        locationLabel: locLabel,
        status: 'available',
        createdAt: serverTimestamp(),
      };

      if (donation.isSample) {
        setLocalFoodOverrides((prev) => ({
          ...prev,
          [donation.id]: {
            ...(prev[donation.id] || {}),
            foodName: updateFields.foodName as string,
            category: input.category,
            quantity: nextQty,
            originalQuantity: nextOriginalQty,
            unit: input.unit,
            dietType: input.dietType,
            condition: input.condition,
            preparedAt: updateFields.preparedAt as string,
            expiryAt: updateFields.expiryAt as string,
            expiryLabel: nextExpiryLabel,
            notes: updateFields.notes as string,
            locality: updateFields.locality as string,
            country: updateFields.country as string,
            state: updateFields.state as string,
            village: updateFields.village as string,
            mandal: updateFields.mandal as string,
            district: updateFields.district as string,
            pincode: updateFields.pincode as string,
            imageKey: FOOD_CATEGORY_IMAGE_KEY(input.category),
            imageDataUrl:
              input.imageDataUrl === null
                ? undefined
                : input.imageDataUrl || donation.imageDataUrl,
          },
        }));
        setLocalActivities((prev) => [
          { ...editActivity, createdAt: undefined, createdAtMs: Date.now(), isSample: true },
          ...prev,
        ]);
        return;
      }

      try {
        const batch = writeBatch(db);
        batch.update(doc(db, 'foodDonations', donation.id), updateFields);
        batch.set(doc(db, 'activities', actId), editActivity);
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `foodDonations/${donation.id}`);
      }

      const now = Date.now();
      setLiveFood((prev) =>
        prev.map((item) =>
          item.id === donation.id
            ? {
                ...item,
                foodName: updateFields.foodName as string,
                category: input.category,
                quantity: nextQty,
                originalQuantity: nextOriginalQty,
                unit: input.unit,
                dietType: input.dietType,
                condition: input.condition,
                preparedAt: updateFields.preparedAt as string,
                expiryAt: updateFields.expiryAt as string,
                expiryLabel: nextExpiryLabel,
                notes: updateFields.notes as string,
                locality: updateFields.locality as string,
                country: updateFields.country as string,
                state: updateFields.state as string,
                village: updateFields.village as string,
                mandal: updateFields.mandal as string,
                district: updateFields.district as string,
                pincode: updateFields.pincode as string,
                imageKey: FOOD_CATEGORY_IMAGE_KEY(input.category),
                imageDataUrl:
                  input.imageDataUrl === null
                    ? undefined
                    : input.imageDataUrl || item.imageDataUrl,
              }
            : item
        )
      );
      setLiveActivities((prev) => [
        {
          ...(editActivity as unknown as ActivityRecord),
          createdAt: now,
          createdAtMs: now,
        },
        ...prev,
      ]);
    },
    [firebaseUser, profile?.name]
  );

  const cancelFoodDonation = useCallback(
    async (donation: FoodDonation): Promise<void> => {
      if (!firebaseUser) {
        throw new Error('Please sign in with the donor account to cancel this food donation.');
      }
      if (donation.ownerId !== firebaseUser.uid) {
        throw new Error('Only the owner of this food donation can cancel it.');
      }
      if (donation.status !== 'available' && donation.status !== 'claimed') {
        throw new Error('This food donation can no longer be cancelled.');
      }

      const actId = generateSafeId('act');
      const cancelActivity = {
        id: actId,
        ownerUid: firebaseUser.uid,
        ownerName: clampStr(profile?.name || donation.donorDisplayName || 'Food Donor', 120),
        category: 'food' as const,
        direction: 'donated' as const,
        type: 'food_cancelled' as const,
        title: clampStr(donation.foodName, 160),
        summary: clampStr(
          `Cancelled food donation listing (${donation.refCode}). Removed from Browse Food.`,
          400
        ),
        refId: donation.id,
        refCode: clampStr(donation.refCode, 40),
        counterpartyName: 'Community Listing',
        quantity: donation.quantity,
        unit: clampStr(donation.unit, 40),
        remainingQuantity: 0,
        locationLabel: buildFoodLocationLabel(donation),
        status: 'cancelled',
        createdAt: serverTimestamp(),
      };

      if (donation.isSample) {
        setLocalFoodOverrides((prev) => ({
          ...prev,
          [donation.id]: {
            ...(prev[donation.id] || {}),
            status: 'cancelled',
          },
        }));
        setLocalActivities((prev) => [
          { ...cancelActivity, createdAt: undefined, createdAtMs: Date.now(), isSample: true },
          ...prev,
        ]);
        return;
      }

      try {
        const batch = writeBatch(db);
        batch.update(doc(db, 'foodDonations', donation.id), {
          status: 'cancelled',
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(db, 'activities', actId), cancelActivity);
        const actorName = clampStr(
          profile?.name || firebaseUser.displayName || donation.donorDisplayName || 'Food Donor',
          120
        );
        const cancelRecipients = getFoodClaimerUids(donation).filter(
          (u) => u && u !== firebaseUser.uid
        );
        for (const recipientUid of cancelRecipients) {
          const notifId = generateSafeId('ntf');
          batch.set(doc(db, 'notifications', notifId), {
            id: notifId,
            recipientUid,
            actorName,
            category: 'food' as const,
            type: 'food_cancelled' as const,
            title: clampStr(`Donation cancelled: ${donation.foodName}`, 160),
            message: clampStr(
              `${actorName} cancelled the food donation "${donation.foodName}" (${donation.refCode}).`,
              400
            ),
            refId: donation.id,
            refCode: clampStr(donation.refCode, 40),
            read: false,
            createdAt: serverTimestamp(),
          });
        }
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `foodDonations/${donation.id}`);
      }

      const now = Date.now();
      setLiveFood((prev) =>
        prev.map((item) =>
          item.id === donation.id ? { ...item, status: 'cancelled' } : item
        )
      );
      setLiveActivities((prev) => [
        {
          ...(cancelActivity as unknown as ActivityRecord),
          createdAt: now,
          createdAtMs: now,
        },
        ...prev,
      ]);
    },
    [firebaseUser, profile?.name]
  );

  const cancelMedicalRequest = useCallback(
    async (request: MedicalRequest): Promise<void> => {
      if (!firebaseUser) {
        throw new Error('Please sign in with the requester account to cancel this fund request.');
      }
      if (request.applicantUid !== firebaseUser.uid) {
        throw new Error('Only the person who placed this fund request can cancel it.');
      }
      if (
        request.status !== 'pending' &&
        request.status !== 'approved' &&
        request.status !== 'docs_required'
      ) {
        throw new Error('This fund request can no longer be cancelled.');
      }

      const actId = generateSafeId('act');
      const cancelActivity = {
        id: actId,
        ownerUid: firebaseUser.uid,
        ownerName: clampStr(profile?.name || request.patientName || 'Applicant', 120),
        category: 'fund' as const,
        direction: 'received' as const,
        type: 'fund_cancelled' as const,
        title: clampStr(`${request.patientName} — ${request.condition}`, 160),
        summary: clampStr(
          `Cancelled fund request (${request.caseCode}). Removed from the public Fund Donation dashboard.`,
          400
        ),
        refId: request.id,
        refCode: clampStr(request.caseCode, 40),
        counterpartyName: clampStr(request.hospitalName || 'Medical Request', 120),
        amount: request.requestedAmount,
        locationLabel: clampStr(`${request.city}, ${request.state}`, 160),
        status: 'cancelled',
        createdAt: serverTimestamp(),
      };

      if (request.isSample) {
        setLocalMedicalOverrides((prev) => ({
          ...prev,
          [request.id]: {
            ...(prev[request.id] || {}),
            status: 'cancelled',
          },
        }));
        setLocalActivities((prev) => [
          { ...cancelActivity, createdAt: undefined, createdAtMs: Date.now(), isSample: true },
          ...prev,
        ]);
        return;
      }

      try {
        const batch = writeBatch(db);
        batch.update(doc(db, 'medicalRequests', request.id), {
          status: 'cancelled',
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(db, 'activities', actId), cancelActivity);
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `medicalRequests/${request.id}`);
      }

      const now = Date.now();
      setLiveMedical((prev) =>
        prev.map((item) =>
          item.id === request.id ? { ...item, status: 'cancelled' } : item
        )
      );
      setLiveActivities((prev) => [
        {
          ...(cancelActivity as unknown as ActivityRecord),
          createdAt: now,
          createdAtMs: now,
        },
        ...prev,
      ]);
    },
    [firebaseUser, profile?.name]
  );

  const createMedicalRequest = useCallback(
    async (input: CreateMedicalInput): Promise<string> => {
      const activeUser = firebaseUser || auth.currentUser;
      if (!activeUser) throw new Error('Please sign in with Google to submit a medical aid request.');
      const id = generateSafeId('med');
      const caseCode = `MED-${Math.floor(8910 + Math.random() * 980)}`;

      const activeCountry = await ensurePersistedCountry(
        activeUser,
        countryCodeRef.current || profile?.countryCode
      );

      const publicDoc: Record<string, unknown> = {
        id,
        caseCode,
        applicantUid: activeUser.uid,
        patientName: clampStr(input.patientName, 120),
        age: Math.max(1, Math.min(120, Math.round(Number(input.age) || 30))),
        gender: input.gender,
        city: clampStr(input.city, 80),
        state: clampStr(input.state, 80),
        countryCode: activeCountry,
        condition: clampStr(input.condition, 160),
        conditionCategory: deriveConditionCategory(input.condition, input.assistanceFor),
        hospitalName: clampStr(input.hospitalName, 160),
        doctorName: clampStr(input.doctorName, 120),
        treatmentDetails: clampStr(input.treatmentDetails, 1200),
        assistanceFor: input.assistanceFor,
        purpose: clampStr(input.purpose, 300),
        requestedAmount: Math.max(1000, Math.round(Number(input.requestedAmount) || 1000)),
        estimatedExpenses: Math.max(1000, Math.round(Number(input.estimatedExpenses) || 1000)),
        raisedAmount: 0,
        upiId: clampStr(input.upiId || `${input.patientName.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 14)}@okaxis`, 120),
        status: 'pending' as MedicalStatus,
        adminRemarks: '',
        checklistSealVerified: false,
        checklistQrMatched: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      const verifiedEmail = input.verifiedEmail ? clampStr(input.verifiedEmail.trim().toLowerCase(), 200) : '';
      if (verifiedEmail.length >= 3 && (input.emailVerificationMethod === 'otp' || input.emailVerificationMethod === 'google')) {
        publicDoc.verifiedEmail = verifiedEmail;
        publicDoc.emailVerificationMethod = input.emailVerificationMethod;
      }
      const verifiedPhone = activeUser.phoneNumber ? clampStr(activeUser.phoneNumber, 32) : '';
      if (verifiedPhone.length >= 5) {
        publicDoc.verifiedPhone = verifiedPhone;
        publicDoc.phoneVerified = true;
      }

      const privateDocs: Record<string, unknown> = {
        applicantUid: activeUser.uid,
        phone: clampStr(input.phone, 32),
        email: clampStr(input.email, 200),
        address: clampStr(input.address, 300),
        pincode: clampStr(input.pincode, 16),
        medCertFileName: clampStr(input.medCertFileName || 'medical_certificate.pdf', 200),
        billFileName: clampStr(input.billFileName || 'hospital_estimate.pdf', 200),
        supportingFileNames: clampStr(input.supportingFileNames || 'Not provided', 400),
        qrFileName: clampStr(input.qrFileName || 'payment_upi_qr.png', 200),
        updatedAt: serverTimestamp(),
      };
      if (verifiedEmail.length >= 3 && (input.emailVerificationMethod === 'otp' || input.emailVerificationMethod === 'google')) {
        privateDocs.verifiedEmail = verifiedEmail;
        privateDocs.emailVerificationMethod = input.emailVerificationMethod;
      }
      if (verifiedPhone.length >= 5) {
        privateDocs.verifiedPhone = verifiedPhone;
        privateDocs.phoneVerified = true;
      }

      const reqAmount = Math.max(1000, Math.round(Number(input.requestedAmount) || 1000));
      const actId = generateSafeId('act');
      const activityDoc = {
        id: actId,
        ownerUid: activeUser.uid,
        ownerName: clampStr(profile?.name || input.patientName || 'Applicant', 120),
        category: 'fund' as const,
        direction: 'received' as const,
        type: 'fund_requested' as const,
        title: clampStr(`${input.patientName} — ${input.condition}`, 160),
        summary: clampStr(`Submitted medical aid request at ${input.hospitalName}.`, 400),
        refId: id,
        refCode: caseCode,
        counterpartyName: clampStr(input.hospitalName, 120),
        amount: reqAmount,
        locationLabel: clampStr(`${input.city}, ${input.state}`, 160),
        status: 'pending',
        createdAt: serverTimestamp(),
      };

      const validSharedDocs = (input.sharedDocs || []).filter((d) =>
        isSafeDocumentDataUrl(d.dataUrl)
      );

      try {
        const batch = writeBatch(db);
        batch.set(doc(db, 'medicalRequests', id), publicDoc);
        batch.set(doc(db, 'medicalRequests', id, 'private', 'documents'), privateDocs);
        for (const docItem of validSharedDocs) {
          const safeDocId = clampStr(docItem.docId.replace(/[^a-zA-Z0-9_-]/g, ''), 120) || generateSafeId('doc');
          batch.set(doc(db, 'medicalRequests', id, 'sharedDocs', safeDocId), {
            docId: safeDocId,
            requestId: id,
            applicantUid: activeUser.uid,
            docType: docItem.docType,
            label: clampStr(docItem.label, 120),
            fileName: clampStr(docItem.fileName, 200),
            mimeType: docItem.mimeType,
            dataUrl: docItem.dataUrl,
            createdAt: serverTimestamp(),
          });
        }
        batch.set(doc(db, 'activities', actId), activityDoc);
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `medicalRequests/${id}`);
      }

      sharedDocsCacheRef.current.delete(id);
      const now = Date.now();
      setOwnMedical((prev) =>
        upsertById(prev, {
          ...(publicDoc as unknown as MedicalRequest),
          createdAt: now,
          createdAtMs: now,
        })
      );
      setOwnActivities((prev) =>
        upsertById(prev, {
          ...(activityDoc as unknown as ActivityRecord),
          createdAt: now,
          createdAtMs: now,
        })
      );
      if (isAdmin) {
        setAdminMedical((prev) =>
          upsertById(prev, {
            ...(publicDoc as unknown as MedicalRequest),
            createdAt: now,
            createdAtMs: now,
          })
        );
        setAdminActivities((prev) =>
          upsertById(prev, {
            ...(activityDoc as unknown as ActivityRecord),
            createdAt: now,
            createdAtMs: now,
          })
        );
      }
      return caseCode;
    },
    [firebaseUser, isAdmin, profile?.name, profile?.countryCode, ensurePersistedCountry]
  );

  const submitContribution = useCallback(
    async (
      request: MedicalRequest,
      amount: number,
      utrRef: string,
      screenshotName: string,
      options?: SubmitContributionOptions
    ): Promise<SubmitContributionResult> => {
      const id = generateSafeId('ctr');
      const verification = options?.verification || null;
      const safeScreenshotUrl =
        options?.screenshotDataUrl &&
        options.screenshotDataUrl.length <= 350000 &&
        /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(options.screenshotDataUrl)
          ? options.screenshotDataUrl
          : undefined;

      const remainingBefore = Math.max(0, request.requestedAmount - request.raisedAmount);
      if (remainingBefore <= 0 || request.status === 'funded') {
        throw new Error('This medical fund request has already reached its required amount.');
      }

      const canAutoVerify = Boolean(
        safeScreenshotUrl &&
          verification &&
          verification.verified &&
          verification.paymentStatus === 'success' &&
          verification.extractedAmount !== null &&
          Number.isFinite(verification.extractedAmount) &&
          verification.extractedAmount >= 1 &&
          verification.normalizedUtr.length >= 8 &&
          verification.upiCheck !== 'mismatch'
      );

      if (!canAutoVerify || !verification || !safeScreenshotUrl) {
        throw new Error(
          'A verified payment screenshot showing the completed paid amount and UTR is required. Manual amount entry is disabled to prevent fraud.'
        );
      }

      // Strictly use the amount and UTR extracted from the payment screenshot (never the caller-supplied amount).
      const finalAmount = Math.round(verification.extractedAmount!);
      const finalUtrDisplay = clampStr(verification.utrRef || verification.normalizedUtr, 64);
      const utrKey = verification.normalizedUtr || normalizeUtrKey(finalUtrDisplay);
      const appliedAmount = Math.min(finalAmount, remainingBefore);
      const nextRaisedAmount = Math.min(request.requestedAmount, request.raisedAmount + appliedAmount);
      const nextRemainingAmount = Math.max(0, request.requestedAmount - nextRaisedAmount);
      const caseFunded = nextRaisedAmount >= request.requestedAmount;
      void amount;
      void utrRef;

      if (request.isSample) {
        if (canAutoVerify && sampleUsedUtrsRef.current.has(utrKey)) {
          throw new Error(
            'This UTR / payment screenshot has already been used for another donation. Each payment can only be applied once.'
          );
        }
        if (canAutoVerify) {
          sampleUsedUtrsRef.current.add(utrKey);
          setLocalMedicalOverrides((prev) => ({
            ...prev,
            [request.id]: {
              ...(prev[request.id] || {}),
              raisedAmount: nextRaisedAmount,
              status: caseFunded ? 'funded' : 'approved',
              lastAutoUtr: utrKey,
            },
          }));
        }

        const sampleEmail = clampStr(profile?.email || firebaseUser?.email || '', 200);
        const samplePhone = clampStr(
          (options?.donorPhone || profile?.verifiedPhone || profile?.phone || '').trim(),
          30
        );
        const sampleContrib: Contribution = {
          id,
          requestId: request.id,
          caseCode: request.caseCode,
          donorUid: firebaseUser?.uid || 'guest-donor',
          recipientUid: request.applicantUid || undefined,
          donorName: profile?.name || 'Community Donor',
          donorEmail: sampleEmail || undefined,
          donorPhone: samplePhone || undefined,
          amount: finalAmount,
          utrRef: finalUtrDisplay,
          screenshotName: clampStr(screenshotName || 'Not attached', 200),
          screenshotDataUrl: safeScreenshotUrl,
          autoVerified: canAutoVerify,
          verificationMethod: canAutoVerify ? 'screenshot_auto' : undefined,
          extractedAmount: verification?.extractedAmount ?? undefined,
          extractedUtr: utrKey.length >= 8 ? utrKey : undefined,
          extractedRecipientUpi: verification?.recipientUpiId || undefined,
          extractedStatus: verification?.paymentStatus,
          verificationSummary: verification?.summary
            ? clampStr(verification.summary, 400)
            : undefined,
          status: canAutoVerify ? 'verified' : 'pending',
          createdAtMs: Date.now(),
          isSample: true,
        };
        setLiveContributions((prev) => [sampleContrib, ...prev]);
        const sampleAct: ActivityRecord = {
          id: generateSafeId('act'),
          ownerUid: firebaseUser?.uid || 'guest-donor',
          ownerName: profile?.name || 'Community Donor',
          category: 'fund',
          direction: 'donated',
          type: 'fund_donated',
          title: clampStr(`Support for ${request.patientName}`, 160),
          summary: clampStr(
            canAutoVerify
              ? `Screenshot verified (${request.caseCode}). Deducted ${formatCurrency(appliedAmount, currency)}; remaining ${formatCurrency(nextRemainingAmount, currency)}.`
              : `Submitted contribution awaiting verification (${request.caseCode}).`,
            400
          ),
          refId: id,
          refCode: request.caseCode,
          counterpartyName: clampStr(request.patientName, 120),
          amount: finalAmount,
          locationLabel: clampStr(`${request.city}, ${request.state}`, 160),
          status: canAutoVerify ? 'verified' : 'pending',
          createdAtMs: Date.now(),
          isSample: true,
        };
        setLocalActivities((prev) => [sampleAct, ...prev]);
        return {
          id,
          autoVerified: canAutoVerify,
          appliedAmount,
          newRaisedAmount: nextRaisedAmount,
          newRemainingAmount: nextRemainingAmount,
          caseFunded,
        };
      }

      if (!firebaseUser) {
        throw new Error('Please sign in with Google to record your UPI transaction reference.');
      }

      if (canAutoVerify && utrKey.length < 8) {
        throw new Error('A valid UTR / transaction reference is required for automatic deduction.');
      }

      const donorLabel = clampStr(profile?.name || firebaseUser.displayName || 'Donor', 120);
      const donorEmailVal = clampStr(profile?.email || firebaseUser.email || '', 200);
      const donorPhoneVal = clampStr(
        (options?.donorPhone || profile?.verifiedPhone || profile?.phone || '').trim(),
        30
      );
      const recipientUidVal =
        request.applicantUid && /^[a-zA-Z0-9_-]{1,128}$/.test(request.applicantUid)
          ? request.applicantUid
          : '';
      const actId = generateSafeId('act');

      const contribPayload: Record<string, unknown> = {
        id,
        requestId: request.id,
        caseCode: clampStr(request.caseCode, 40),
        donorUid: firebaseUser.uid,
        donorName: donorLabel,
        amount: finalAmount,
        utrRef: finalUtrDisplay,
        screenshotName: clampStr(screenshotName || 'Not attached', 200),
        status: canAutoVerify ? 'verified' : 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (recipientUidVal) {
        contribPayload.recipientUid = recipientUidVal;
      }
      if (donorEmailVal) {
        contribPayload.donorEmail = donorEmailVal;
      }
      if (donorPhoneVal) {
        contribPayload.donorPhone = donorPhoneVal;
      }
      if (safeScreenshotUrl) {
        contribPayload.screenshotDataUrl = safeScreenshotUrl;
      }
      if (verification) {
        contribPayload.extractedStatus = verification.paymentStatus;
        if (verification.extractedAmount !== null) {
          contribPayload.extractedAmount = Math.round(verification.extractedAmount);
        }
        if (utrKey.length >= 8) {
          contribPayload.extractedUtr = utrKey;
        }
        if (verification.recipientUpiId) {
          contribPayload.extractedRecipientUpi = clampStr(verification.recipientUpiId, 120);
        }
        if (verification.summary) {
          contribPayload.verificationSummary = clampStr(verification.summary, 400);
        }
      }
      if (canAutoVerify) {
        contribPayload.autoVerified = true;
        contribPayload.verificationMethod = 'screenshot_auto';
      }

      try {
        const batch = writeBatch(db);
        if (canAutoVerify) {
          batch.set(doc(db, 'usedUtrs', utrKey), {
            utrKey,
            requestId: request.id,
            contributionId: id,
            donorUid: firebaseUser.uid,
            amount: finalAmount,
            createdAt: serverTimestamp(),
          });
          batch.update(doc(db, 'medicalRequests', request.id), {
            raisedAmount: nextRaisedAmount,
            status: caseFunded ? 'funded' : 'approved',
            lastAutoUtr: utrKey,
            updatedAt: serverTimestamp(),
          });
        }
        batch.set(doc(db, 'contributions', id), contribPayload);
        batch.set(doc(db, 'activities', actId), {
          id: actId,
          ownerUid: firebaseUser.uid,
          ownerName: donorLabel,
          category: 'fund' as const,
          direction: 'donated' as const,
          type: 'fund_donated' as const,
          title: clampStr(`Support for ${request.patientName}`, 160),
          summary: clampStr(
            canAutoVerify
              ? `Screenshot verified (${request.caseCode}). Deducted ${formatCurrency(appliedAmount, currency)}; remaining ${formatCurrency(nextRemainingAmount, currency)}.`
              : `Submitted medical fund contribution (${request.caseCode}).`,
            400
          ),
          refId: id,
          refCode: clampStr(request.caseCode, 40),
          counterpartyName: clampStr(request.patientName, 120),
          amount: finalAmount,
          locationLabel: clampStr(`${request.city}, ${request.state}`, 160),
          status: canAutoVerify ? 'verified' : 'pending',
          createdAt: serverTimestamp(),
        });
        if (canAutoVerify && request.applicantUid && request.applicantUid !== firebaseUser.uid) {
          const recvActId = generateSafeId('act');
          batch.set(doc(db, 'activities', recvActId), {
            id: recvActId,
            ownerUid: request.applicantUid,
            ownerName: clampStr(request.patientName || 'Applicant', 120),
            category: 'fund' as const,
            direction: 'received' as const,
            type: 'fund_received' as const,
            title: clampStr(`Auto-verified donation for ${request.caseCode}`, 160),
            summary: clampStr(
              `${formatCurrency(appliedAmount, currency)} from ${donorLabel} reduced your remaining amount to ${formatCurrency(nextRemainingAmount, currency)}.`,
              400
            ),
            refId: id,
            refCode: clampStr(request.caseCode, 40),
            counterpartyName: donorLabel,
            amount: appliedAmount,
            locationLabel: clampStr(`${request.city}, ${request.state}`, 160),
            status: 'verified',
            createdAt: serverTimestamp(),
          });
        }
        if (request.applicantUid && request.applicantUid !== firebaseUser.uid) {
          const notifId = generateSafeId('ntf');
          batch.set(doc(db, 'notifications', notifId), {
            id: notifId,
            recipientUid: request.applicantUid,
            actorName: donorLabel,
            category: 'fund' as const,
            type: 'fund_received' as const,
            title: clampStr(
              canAutoVerify
                ? `Auto-verified contribution: ${request.caseCode}`
                : `New contribution for ${request.caseCode}`,
              160
            ),
            message: clampStr(
              canAutoVerify
                ? `${donorLabel}'s payment screenshot (${formatCurrency(appliedAmount, currency)}) was verified and deducted automatically. Remaining: ${formatCurrency(nextRemainingAmount, currency)}.`
                : `${donorLabel} submitted a ${formatCurrency(finalAmount, currency)} contribution (pending verification).`,
              400
            ),
            refId: id,
            refCode: clampStr(request.caseCode, 40),
            read: false,
            createdAt: serverTimestamp(),
          });
        }
        await batch.commit();
      } catch (err) {
        if (
          canAutoVerify &&
          err instanceof Error &&
          err.message.toLowerCase().includes('permission')
        ) {
          // Check whether the atomic rejection was caused by a duplicate UTR
          try {
            const dupSnap = await getDoc(doc(db, 'usedUtrs', utrKey));
            if (dupSnap.exists()) {
              throw new Error(
                `This UTR reference (${finalUtrDisplay}) has already been used for another donation. Each payment screenshot can only be applied once.`
              );
            }
          } catch (lookupErr) {
            if (lookupErr instanceof Error && lookupErr.message.includes('already been used')) {
              throw lookupErr;
            }
          }
          throw new Error(
            'Could not auto-apply this donation. The UTR may already be used or the case balance just changed—please refresh and try again.'
          );
        }
        handleFirestoreError(err, OperationType.CREATE, `contributions/${id}`);
      }

      const now = Date.now();
      if (canAutoVerify) {
        setLiveMedical((prev) =>
          prev.map((m) =>
            m.id === request.id
              ? {
                  ...m,
                  raisedAmount: nextRaisedAmount,
                  status: caseFunded ? 'funded' : 'approved',
                  lastAutoUtr: utrKey,
                }
              : m
          )
        );
      }
      setLiveContributions((prev) => [
        {
          id,
          requestId: request.id,
          caseCode: clampStr(request.caseCode, 40),
          donorUid: firebaseUser.uid,
          recipientUid: recipientUidVal || undefined,
          donorName: donorLabel,
          donorEmail: donorEmailVal || undefined,
          donorPhone: donorPhoneVal || undefined,
          amount: finalAmount,
          utrRef: finalUtrDisplay,
          screenshotName: clampStr(screenshotName || 'Not attached', 200),
          screenshotDataUrl: safeScreenshotUrl,
          autoVerified: canAutoVerify,
          verificationMethod: canAutoVerify ? 'screenshot_auto' : undefined,
          extractedAmount: verification?.extractedAmount ?? undefined,
          extractedUtr: utrKey.length >= 8 ? utrKey : undefined,
          extractedRecipientUpi: verification?.recipientUpiId || undefined,
          extractedStatus: verification?.paymentStatus,
          verificationSummary: verification?.summary
            ? clampStr(verification.summary, 400)
            : undefined,
          status: canAutoVerify ? 'verified' : 'pending',
          createdAtMs: now,
        },
        ...prev.filter((item) => item.id !== id),
      ]);
      setLiveActivities((prev) => [
        {
          id: actId,
          ownerUid: firebaseUser.uid,
          ownerName: donorLabel,
          category: 'fund',
          direction: 'donated',
          type: 'fund_donated',
          title: clampStr(`Support for ${request.patientName}`, 160),
          summary: clampStr(
            canAutoVerify
              ? `Screenshot verified (${request.caseCode}). Deducted ${formatCurrency(appliedAmount, currency)}; remaining ${formatCurrency(nextRemainingAmount, currency)}.`
              : `Submitted medical fund contribution (${request.caseCode}).`,
            400
          ),
          refId: id,
          refCode: clampStr(request.caseCode, 40),
          counterpartyName: clampStr(request.patientName, 120),
          amount: finalAmount,
          locationLabel: clampStr(`${request.city}, ${request.state}`, 160),
          status: canAutoVerify ? 'verified' : 'pending',
          createdAtMs: now,
        },
        ...prev,
      ]);
      return {
        id,
        autoVerified: canAutoVerify,
        appliedAmount,
        newRaisedAmount: nextRaisedAmount,
        newRemainingAmount: nextRemainingAmount,
        caseFunded,
      };
    },
    [firebaseUser, isAdmin, profile?.name, profile?.email, profile?.phone, profile?.verifiedPhone, currency]
  );

  const loadMedicalPrivateDocs = useCallback(
    async (request: MedicalRequest): Promise<MedicalPrivateDocs | null> => {
      if (request.isSample && request.sampleDocs) return request.sampleDocs;
      if (!firebaseUser) return null;
      try {
        const snap = await getDoc(doc(db, 'medicalRequests', request.id, 'private', 'documents'));
        if (snap.exists()) return snap.data() as MedicalPrivateDocs;
      } catch {
        return null;
      }
      return null;
    },
    [firebaseUser]
  );

  const loadMedicalSharedDocs = useCallback(
    async (request: MedicalRequest): Promise<MedicalSharedDoc[]> => {
      if (request.isSample) return [];
      const cached = sharedDocsCacheRef.current.get(request.id);
      if (cached) return cached;
      try {
        const snap = await getDocs(collection(db, 'medicalRequests', request.id, 'sharedDocs'));
        const docs = snap.docs.map((d) => d.data() as MedicalSharedDoc);
        sharedDocsCacheRef.current.set(request.id, docs);
        return docs;
      } catch (err) {
        console.warn('Could not load medical documents for', request.id, err);
        return [];
      }
    },
    []
  );

  const decideMedicalRequest = useCallback(
    async (
      request: MedicalRequest,
      decision: 'approved' | 'docs_required' | 'rejected',
      remarks: string,
      sealVerified: boolean,
      qrMatched: boolean
    ) => {
      if (request.isSample) {
        setLocalMedicalOverrides((prev) => ({
          ...prev,
          [request.id]: {
            status: decision,
            adminRemarks: remarks,
            checklistSealVerified: sealVerified,
            checklistQrMatched: qrMatched,
          },
        }));
        return;
      }

      if (!firebaseUser || !isAdmin) {
        throw new Error('Administrator authorization required.');
      }

      try {
        const batch = writeBatch(db);
        batch.update(doc(db, 'medicalRequests', request.id), {
          status: decision,
          adminRemarks: clampStr(remarks, 800),
          checklistSealVerified: sealVerified,
          checklistQrMatched: qrMatched,
          updatedAt: serverTimestamp(),
        });
        let matchingAct = liveActivities.find(
          (a) => a.type === 'fund_requested' && a.refId === request.id && !a.isSample
        );
        if (!matchingAct) {
          try {
            const actSnap = await getDocs(
              query(
                collection(db, 'activities'),
                where('refId', '==', request.id),
                limit(5)
              )
            );
            const foundDoc = actSnap.docs.find((d) => d.data().type === 'fund_requested');
            if (foundDoc) {
              matchingAct = mapActivitySnapshotDoc(foundDoc);
            }
          } catch {
            // Non-blocking: request status update still proceeds atomically
          }
        }
        if (matchingAct) {
          batch.update(doc(db, 'activities', matchingAct.id), {
            status: decision,
            summary: clampStr(
              `Request ${decision.replace('_', ' ')}${remarks.trim() ? `: ${remarks.trim()}` : '.'}`,
              400
            ),
          });
        }
        if (request.applicantUid) {
          const notifId = generateSafeId('ntf');
          const statusLabel =
            decision === 'approved'
              ? 'Approved'
              : decision === 'docs_required'
              ? 'Documents Required'
              : 'Rejected';
          batch.set(doc(db, 'notifications', notifId), {
            id: notifId,
            recipientUid: request.applicantUid,
            actorName: clampStr(profile?.name || 'Administrator', 120),
            category: 'fund' as const,
            type: 'fund_status' as const,
            title: clampStr(`Fund request ${statusLabel}: ${request.caseCode}`, 160),
            message: clampStr(
              `Your medical fund request (${request.caseCode}) is now ${statusLabel.toLowerCase()}${remarks.trim() ? `: ${remarks.trim()}` : '.'}`,
              400
            ),
            refId: request.id,
            refCode: clampStr(request.caseCode, 40),
            read: false,
            createdAt: serverTimestamp(),
          });
        }
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `medicalRequests/${request.id}`);
      }

      setLiveMedical((prev) =>
        prev.map((m) =>
          m.id === request.id
            ? {
                ...m,
                status: decision,
                adminRemarks: clampStr(remarks, 800),
                checklistSealVerified: sealVerified,
                checklistQrMatched: qrMatched,
              }
            : m
        )
      );
      setLiveActivities((prev) =>
        prev.map((a) =>
          a.type === 'fund_requested' && a.refId === request.id && !a.isSample
            ? {
                ...a,
                status: decision,
                summary: clampStr(
                  `Request ${decision.replace('_', ' ')}${remarks.trim() ? `: ${remarks.trim()}` : '.'}`,
                  400
                ),
              }
            : a
        )
      );
    },
    [firebaseUser, isAdmin, liveActivities, profile?.name]
  );

  const verifyContribution = useCallback(
    async (contrib: Contribution, decision: 'verified' | 'rejected') => {
      if (contrib.isSample) {
        setLiveContributions((prev) =>
          prev.map((c) => (c.id === contrib.id ? { ...c, status: decision } : c))
        );
        if (decision === 'verified') {
          const target = SAMPLE_MEDICAL_REQUESTS.find((r) => r.id === contrib.requestId);
          if (target) {
            const currentRaised =
              localMedicalOverrides[target.id]?.raisedAmount ?? target.raisedAmount;
            const nextRaised = currentRaised + contrib.amount;
            setLocalMedicalOverrides((prev) => ({
              ...prev,
              [target.id]: {
                ...(prev[target.id] || {}),
                raisedAmount: nextRaised,
                status: nextRaised >= target.requestedAmount ? 'funded' : 'approved',
              },
            }));
          }
        }
        return;
      }

      if (!firebaseUser || !isAdmin) throw new Error('Administrator authorization required.');

      try {
        const batch = writeBatch(db);
        batch.update(doc(db, 'contributions', contrib.id), {
          status: decision,
          updatedAt: serverTimestamp(),
        });
        const donorAct = liveActivities.find(
          (a) => a.type === 'fund_donated' && a.refId === contrib.id && !a.isSample
        );
        if (donorAct) {
          batch.update(doc(db, 'activities', donorAct.id), {
            status: decision,
            summary: clampStr(
              decision === 'verified'
                ? `Contribution verified for ${contrib.caseCode}.`
                : `Contribution marked rejected for ${contrib.caseCode}.`,
              400
            ),
          });
        }
        if (decision === 'verified') {
          const reqSnap = await getDoc(doc(db, 'medicalRequests', contrib.requestId));
          if (reqSnap.exists()) {
            const data = reqSnap.data();
            const nextRaised = Number(data.raisedAmount || 0) + contrib.amount;
            const goal = Number(data.requestedAmount || 0);
            batch.update(doc(db, 'medicalRequests', contrib.requestId), {
              raisedAmount: nextRaised,
              status: nextRaised >= goal ? 'funded' : 'approved',
              updatedAt: serverTimestamp(),
            });
            const applicantUid = typeof data.applicantUid === 'string' ? data.applicantUid : '';
            if (applicantUid) {
              const recvActId = generateSafeId('act');
              batch.set(doc(db, 'activities', recvActId), {
                id: recvActId,
                ownerUid: applicantUid,
                ownerName: clampStr(String(data.patientName || 'Applicant'), 120),
                category: 'fund' as const,
                direction: 'received' as const,
                type: 'fund_received' as const,
                title: clampStr(`Fund received for ${contrib.caseCode}`, 160),
                summary: clampStr(`Verified contribution from ${contrib.donorName}.`, 400),
                refId: contrib.id,
                refCode: clampStr(contrib.caseCode, 40),
                counterpartyName: clampStr(contrib.donorName, 120),
                amount: Math.round(contrib.amount),
                locationLabel: clampStr(`${String(data.city || '')}, ${String(data.state || '')}`, 160),
                status: 'verified',
                createdAt: serverTimestamp(),
              });
              const reqNotifId = generateSafeId('ntf');
              batch.set(doc(db, 'notifications', reqNotifId), {
                id: reqNotifId,
                recipientUid: applicantUid,
                actorName: clampStr(contrib.donorName, 120),
                category: 'fund' as const,
                type: 'contribution_status' as const,
                title: clampStr(`Contribution verified: ${contrib.caseCode}`, 160),
                message: clampStr(
                  `${formatCurrency(Math.round(contrib.amount), currency)} from ${contrib.donorName} has been verified for your case.`,
                  400
                ),
                refId: contrib.id,
                refCode: clampStr(contrib.caseCode, 40),
                read: false,
                createdAt: serverTimestamp(),
              });
            }
          }
        }
        if (contrib.donorUid) {
          const donorNotifId = generateSafeId('ntf');
          batch.set(doc(db, 'notifications', donorNotifId), {
            id: donorNotifId,
            recipientUid: contrib.donorUid,
            actorName: clampStr(profile?.name || 'Administrator', 120),
            category: 'fund' as const,
            type: 'contribution_status' as const,
            title: clampStr(
              `Contribution ${decision === 'verified' ? 'verified' : 'rejected'}: ${contrib.caseCode}`,
              160
            ),
            message: clampStr(
              decision === 'verified'
                ? `Your ${formatCurrency(Math.round(contrib.amount), currency)} contribution to ${contrib.caseCode} has been verified.`
                : `Your ${formatCurrency(Math.round(contrib.amount), currency)} contribution to ${contrib.caseCode} could not be verified.`,
              400
            ),
            refId: contrib.id,
            refCode: clampStr(contrib.caseCode, 40),
            read: false,
            createdAt: serverTimestamp(),
          });
        }
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `contributions/${contrib.id}`);
      }

      setLiveContributions((prev) =>
        prev.map((c) => (c.id === contrib.id ? { ...c, status: decision } : c))
      );
      if (decision === 'verified') {
        setLiveMedical((prev) =>
          prev.map((m) => {
            if (m.id !== contrib.requestId) return m;
            const nextRaised = Number(m.raisedAmount || 0) + contrib.amount;
            const goal = Number(m.requestedAmount || 0);
            return {
              ...m,
              raisedAmount: nextRaised,
              status: nextRaised >= goal ? 'funded' : 'approved',
            };
          })
        );
      }
      setLiveActivities((prev) =>
        prev.map((a) =>
          a.type === 'fund_donated' && a.refId === contrib.id && !a.isSample
            ? {
                ...a,
                status: decision,
                summary: clampStr(
                  decision === 'verified'
                    ? `Contribution verified for ${contrib.caseCode}.`
                    : `Contribution marked rejected for ${contrib.caseCode}.`,
                  400
                ),
              }
            : a
        )
      );
    },
    [firebaseUser, isAdmin, liveActivities, localMedicalOverrides, profile?.name, currency]
  );

  const seedSampleRecords = useCallback(async (): Promise<number> => {
    if (!firebaseUser || !isAdmin) {
      throw new Error('Only an authorized administrator can seed sample records.');
    }
    const batch = writeBatch(db);
    let count = 0;

    for (const food of SAMPLE_FOOD_DONATIONS) {
      batch.set(doc(db, 'foodDonations', food.id), {
        id: food.id,
        refCode: food.refCode,
        ownerId: firebaseUser.uid,
        foodName: food.foodName,
        category: food.category,
        quantity: food.quantity,
        unit: food.unit,
        dietType: food.dietType,
        condition: food.condition,
        preparedAt: food.preparedAt,
        expiryAt: food.expiryAt,
        expiryLabel: food.expiryLabel,
        notes: food.notes,
        locality: food.locality,
        pincode: food.pincode,
        distanceKm: food.distanceKm,
        coordinates: food.coordinates,
        donorDisplayName: food.donorDisplayName,
        imageKey: food.imageKey,
        status: food.status,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      if (food.sampleContact) {
        batch.set(doc(db, 'foodDonations', food.id, 'private', 'contact'), {
          ownerId: firebaseUser.uid,
          donorName: food.sampleContact.donorName,
          donorMobile: food.sampleContact.donorMobile,
          donorEmail: food.sampleContact.donorEmail,
          pickupAddress: food.sampleContact.pickupAddress,
          updatedAt: serverTimestamp(),
        });
      }
      count++;
    }

    for (const med of SAMPLE_MEDICAL_REQUESTS) {
      batch.set(doc(db, 'medicalRequests', med.id), {
        id: med.id,
        caseCode: med.caseCode,
        applicantUid: firebaseUser.uid,
        patientName: med.patientName,
        age: med.age,
        gender: med.gender,
        city: med.city,
        state: med.state,
        condition: med.condition,
        conditionCategory: med.conditionCategory,
        hospitalName: med.hospitalName,
        doctorName: med.doctorName,
        treatmentDetails: med.treatmentDetails,
        assistanceFor: med.assistanceFor,
        purpose: med.purpose,
        requestedAmount: med.requestedAmount,
        estimatedExpenses: med.estimatedExpenses,
        raisedAmount: med.raisedAmount,
        upiId: med.upiId,
        status: med.status,
        adminRemarks: med.adminRemarks,
        checklistSealVerified: med.checklistSealVerified,
        checklistQrMatched: med.checklistQrMatched,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      if (med.sampleDocs) {
        batch.set(doc(db, 'medicalRequests', med.id, 'private', 'documents'), {
          applicantUid: firebaseUser.uid,
          phone: med.sampleDocs.phone,
          email: med.sampleDocs.email,
          address: med.sampleDocs.address,
          pincode: med.sampleDocs.pincode,
          medCertFileName: med.sampleDocs.medCertFileName,
          billFileName: med.sampleDocs.billFileName,
          supportingFileNames: med.sampleDocs.supportingFileNames,
          qrFileName: med.sampleDocs.qrFileName,
          updatedAt: serverTimestamp(),
        });
      }
      count++;
    }

    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'seed');
    }

    await loadCollections(firebaseUser, isAdmin);
    return count;
  }, [firebaseUser, isAdmin, loadCollections]);

  const clearAllRecords = useCallback(async (): Promise<number> => {
    if (!firebaseUser || !isAdmin) {
      throw new Error('Only an authorized administrator can clear application records.');
    }

    let deletedTotal = 0;

    const deleteRefsInChunks = async (refs: Array<ReturnType<typeof doc>>) => {
      const CHUNK_SIZE = 250;
      for (let i = 0; i < refs.length; i += CHUNK_SIZE) {
        const chunk = refs.slice(i, i + CHUNK_SIZE);
        const batch = writeBatch(db);
        for (const ref of chunk) {
          batch.delete(ref);
        }
        await batch.commit();
        deletedTotal += chunk.length;
      }
    };

    const wipeSimpleCollection = async (name: string) => {
      while (true) {
        const snap = await getDocs(query(collection(db, name), limit(100)));
        if (snap.empty) break;
        await deleteRefsInChunks(snap.docs.map((d) => d.ref));
      }
    };

    try {
      // Wipe food donations and their private contact subdocuments
      while (true) {
        const snap = await getDocs(query(collection(db, 'foodDonations'), limit(50)));
        if (snap.empty) break;
        const refs: Array<ReturnType<typeof doc>> = [];
        for (const d of snap.docs) {
          refs.push(doc(db, 'foodDonations', d.id, 'private', 'contact'));
          refs.push(d.ref);
        }
        await deleteRefsInChunks(refs);
      }

      // Wipe medical requests, private documents, and shared document subcollections
      while (true) {
        const snap = await getDocs(query(collection(db, 'medicalRequests'), limit(50)));
        if (snap.empty) break;
        const refs: Array<ReturnType<typeof doc>> = [];
        for (const d of snap.docs) {
          const sharedSnap = await getDocs(
            query(collection(db, 'medicalRequests', d.id, 'sharedDocs'), limit(100))
          );
          for (const sd of sharedSnap.docs) {
            refs.push(sd.ref);
          }
          refs.push(doc(db, 'medicalRequests', d.id, 'private', 'documents'));
          refs.push(d.ref);
        }
        await deleteRefsInChunks(refs);
      }

      await wipeSimpleCollection('contributions');
      await wipeSimpleCollection('usedUtrs');
      await wipeSimpleCollection('activities');
      await wipeSimpleCollection('notifications');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, 'clearAllRecords');
    }

    sampleUsedUtrsRef.current.clear();
    setLocalFoodOverrides({});
    setLocalMedicalOverrides({});
    setLiveFood(() => []);
    setLiveMedical(() => []);
    setLiveContributions(() => []);
    setLiveActivities(() => []);
    setLiveNotifications([]);
    setUnlockedContacts({});

    return deletedTotal;
  }, [firebaseUser, isAdmin, setLiveFood, setLiveMedical, setLiveContributions, setLiveActivities]);

  const foodDonations = useMemo<FoodDonation[]>(() => {
    const liveIds = new Set(liveFood.map((f) => f.id));
    const mergedSamples = SAMPLE_FOOD_DONATIONS.filter((s) => !liveIds.has(s.id)).map((s) => ({
      ...s,
      ...(localFoodOverrides[s.id] || {}),
    }));
    // Automatically hide all expired, cancelled, or other-country food donations
    return [...liveFood, ...mergedSamples].filter(
      (item) =>
        item.status !== 'cancelled' &&
        !isExpired(item.expiryAt, nowMs) &&
        matchesCountry(item, countryCode)
    );
  }, [liveFood, localFoodOverrides, nowMs, countryCode]);

  const allMedicalRequests = useMemo<MedicalRequest[]>(() => {
    const liveIds = new Set(liveMedical.map((m) => m.id));
    const mergedSamples = SAMPLE_MEDICAL_REQUESTS.filter((s) => !liveIds.has(s.id)).map((s) => ({
      ...s,
      ...(localMedicalOverrides[s.id] || {}),
    }));
    return [...liveMedical, ...mergedSamples];
  }, [liveMedical, localMedicalOverrides]);

  const medicalRequests = useMemo<MedicalRequest[]>(
    () => allMedicalRequests,
    [allMedicalRequests]
  );

  const approvedMedicalRequests = useMemo(
    () =>
      medicalRequests
        .filter(
          (m) =>
            (m.status === 'approved' || m.status === 'funded') &&
            !isMedicalRequestExpired(m, nowMs)
        )
        .sort((a, b) => compareMedicalByDeadline(a, b, nowMs)),
    [medicalRequests, nowMs]
  );

  const pendingMedicalRequests = useMemo(
    () =>
      medicalRequests
        .filter((m) => m.status === 'pending' && !isMedicalRequestExpired(m, nowMs))
        .sort(
          (a, b) => (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0) || b.caseCode.localeCompare(a.caseCode)
        ),
    [medicalRequests, nowMs]
  );

  const activities = useMemo<ActivityRecord[]>(() => {
    const merged = [...localActivities, ...liveActivities];
    return merged.sort((a, b) => (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0));
  }, [localActivities, liveActivities]);

  const notifications = useMemo<NotificationItem[]>(() => {
    const merged = [...localNotifications, ...liveNotifications];
    return merged.sort((a, b) => (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0));
  }, [localNotifications, liveNotifications]);

  const unreadNotificationCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const markNotificationRead = useCallback(
    async (id: string) => {
      const target = notifications.find((n) => n.id === id);
      if (!target || target.read) return;
      if (target.isSample) {
        setLocalNotifications((prev) =>
          prev.map((n) => (n.id === id ? { ...n, read: true } : n))
        );
        return;
      }
      if (!firebaseUser) return;
      // Optimistic update for instant UI feedback
      setLiveNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, read: true } : n))
      );
      try {
        await updateDoc(doc(db, 'notifications', id), {
          read: true,
          readAt: serverTimestamp(),
        });
      } catch (err) {
        setLiveNotifications((prev) =>
          prev.map((n) => (n.id === id ? { ...n, read: false } : n))
        );
        handleFirestoreError(err, OperationType.UPDATE, `notifications/${id}`);
      }
    },
    [notifications, firebaseUser]
  );

  const markAllNotificationsRead = useCallback(async () => {
    const unread = notifications.filter((n) => !n.read);
    if (unread.length === 0) return;

    const sampleIds = new Set(unread.filter((n) => n.isSample).map((n) => n.id));
    if (sampleIds.size > 0) {
      setLocalNotifications((prev) =>
        prev.map((n) => (sampleIds.has(n.id) ? { ...n, read: true } : n))
      );
    }

    const liveUnread = unread.filter((n) => !n.isSample);
    if (liveUnread.length === 0 || !firebaseUser) return;

    const liveIds = new Set(liveUnread.map((n) => n.id));
    // Optimistic update for instant UI feedback
    setLiveNotifications((prev) =>
      prev.map((n) => (liveIds.has(n.id) ? { ...n, read: true } : n))
    );
    try {
      const batch = writeBatch(db);
      liveUnread.forEach((n) => {
        batch.update(doc(db, 'notifications', n.id), {
          read: true,
          readAt: serverTimestamp(),
        });
      });
      await batch.commit();
    } catch (err) {
      setLiveNotifications((prev) =>
        prev.map((n) => (liveIds.has(n.id) ? { ...n, read: false } : n))
      );
      handleFirestoreError(err, OperationType.UPDATE, 'notifications');
    }
  }, [notifications, firebaseUser]);

  const isPhoneVerified = useMemo(
    () =>
      Boolean(
        auth.currentUser?.phoneNumber ||
          firebaseUser?.phoneNumber ||
          (profile?.phoneVerified && profile?.verifiedPhone)
      ),
    [firebaseUser?.phoneNumber, profile?.phoneVerified, profile?.verifiedPhone, phoneAuthTick]
  );

  const value = useMemo<FoodShareContextValue>(
    () => ({
      authReady,
      firebaseUser,
      profile,
      adminLock,
      isAdmin,
      isPhoneVerified,
      loadingData,
      foodDonations,
      medicalRequests,
      allMedicalRequests,
      approvedMedicalRequests,
      pendingMedicalRequests,
      contributions: liveContributions,
      activities,
      notifications,
      unreadNotificationCount,
      unlockedContacts,
      nowMs,
      countryCode,
      currency,
      setCountryCode,
      formatAmount,
      markNotificationRead,
      markAllNotificationsRead,
      signInWithGoogle,
      updateMemberProfile,
      recordVerifiedPhone,
      claimFirstAdmin,
      signOutUser,
      refreshPublicData,
      createFoodDonation,
      claimFoodDonation,
      markFoodCollected,
      updateFoodDonation,
      cancelFoodDonation,
      loadFoodPrivateContact,
      createMedicalRequest,
      cancelMedicalRequest,
      submitContribution,
      loadMedicalPrivateDocs,
      loadMedicalSharedDocs,
      decideMedicalRequest,
      verifyContribution,
      seedSampleRecords,
      clearAllRecords,
    }),
    [
      authReady,
      firebaseUser,
      profile,
      adminLock,
      isAdmin,
      isPhoneVerified,
      loadingData,
      foodDonations,
      medicalRequests,
      allMedicalRequests,
      approvedMedicalRequests,
      pendingMedicalRequests,
      liveContributions,
      activities,
      notifications,
      unreadNotificationCount,
      unlockedContacts,
      nowMs,
      countryCode,
      currency,
      setCountryCode,
      formatAmount,
      markNotificationRead,
      markAllNotificationsRead,
      signInWithGoogle,
      updateMemberProfile,
      recordVerifiedPhone,
      claimFirstAdmin,
      signOutUser,
      refreshPublicData,
      createFoodDonation,
      claimFoodDonation,
      markFoodCollected,
      updateFoodDonation,
      cancelFoodDonation,
      loadFoodPrivateContact,
      createMedicalRequest,
      cancelMedicalRequest,
      submitContribution,
      loadMedicalPrivateDocs,
      loadMedicalSharedDocs,
      decideMedicalRequest,
      verifyContribution,
      seedSampleRecords,
      clearAllRecords,
    ]
  );

  return <FoodShareContext.Provider value={value}>{children}</FoodShareContext.Provider>;
}

export function useFoodShare(): FoodShareContextValue {
  const ctx = useContext(FoodShareContext);
  if (!ctx) throw new Error('useFoodShare must be used inside FoodShareProvider');
  return ctx;
}
