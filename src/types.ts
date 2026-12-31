export type RoutePath =
  | 'home'
  | 'dashboard'
  | 'donate-food'
  | 'available-food'
  | 'fund-dashboard'
  | 'donations-done'
  | 'qr-donation'
  | 'request-fund'
  | 'activities'
  | 'login'
  | 'admin';

export type UserType =
  | 'Food Donor'
  | 'NGO / Orphanage'
  | 'Medical Aid Applicant'
  | 'Financial Donor'
  | 'Fund / Fund User';

export interface UserProfile {
  uid: string;
  name: string;
  userType: UserType;
  email: string;
  phone?: string;
  phoneVerified?: boolean;
  verifiedPhone?: string;
  countryCode?: string;
  isAdmin: boolean;
}

export interface AdminLockInfo {
  adminUid: string;
  adminName: string;
  claimedAt?: unknown;
}

export type FoodCategory =
  | 'Cooked Meals'
  | 'Rice and Grains'
  | 'Fruits'
  | 'Vegetables'
  | 'Bakery Items'
  | 'Packaged Food'
  | 'Other';

export type FoodUnit =
  | 'Meals / Servings'
  | 'Kilograms (kg)'
  | 'Packets'
  | 'Boxes';

export type DietType = 'Vegetarian' | 'Non-Vegetarian' | 'Vegan';
export type FoodCondition = 'Freshly Prepared' | 'Refrigerated' | 'Sealed / Packaged';
export type FoodImageKey = 'cooked_meals' | 'grains_produce' | 'bakery_items' | 'generic';
export type FoodStatus = 'available' | 'claimed' | 'collected' | 'cancelled';

export interface FoodDonation {
  id: string;
  refCode: string;
  ownerId: string;
  foodName: string;
  category: FoodCategory;
  quantity: number;
  originalQuantity?: number;
  lastClaimedQuantity?: number;
  unit: FoodUnit;
  dietType: DietType;
  condition: FoodCondition;
  preparedAt: string;
  expiryAt: string;
  expiryLabel: string;
  notes: string;
  locality: string;
  country?: string;
  countryCode?: string;
  state?: string;
  village?: string;
  mandal?: string;
  district?: string;
  pincode: string;
  distanceKm: number;
  coordinates: string;
  donorDisplayName: string;
  imageKey: FoodImageKey;
  imageDataUrl?: string;
  status: FoodStatus;
  claimedByUid?: string;
  claimedByUids?: string[];
  claimedByOrg?: string;
  isSample?: boolean;
  /** Preview-only contact for bundled showcase items (live items load from /private/contact) */
  sampleContact?: FoodPrivateContact;
}

export interface FoodPrivateContact {
  ownerId: string;
  donorName: string;
  donorMobile: string;
  donorEmail: string;
  pickupAddress: string;
  accountName?: string;
  accountEmail?: string;
  accountPhone?: string;
  verifiedEmail?: string;
  emailVerificationMethod?: 'otp' | 'google';
  verifiedPhone?: string;
  phoneVerified?: boolean;
}

export type Gender = 'Female' | 'Male' | 'Other';
export type ConditionCategory = 'Surgery' | 'Oncology' | 'Dialysis' | 'Other';
export type AssistanceFor =
  | 'Surgery'
  | 'Hospitalization'
  | 'Medicines'
  | 'Medical Tests'
  | 'Emergency Treatment'
  | 'Other';

export type MedicalStatus =
  | 'pending'
  | 'approved'
  | 'docs_required'
  | 'rejected'
  | 'funded'
  | 'cancelled';

export interface MedicalRequest {
  id: string;
  caseCode: string;
  applicantUid: string;
  patientName: string;
  age: number;
  gender: Gender;
  city: string;
  state: string;
  countryCode?: string;
  condition: string;
  conditionCategory: ConditionCategory;
  hospitalName: string;
  doctorName: string;
  treatmentDetails: string;
  assistanceFor: AssistanceFor;
  purpose: string;
  requestedAmount: number;
  estimatedExpenses: number;
  raisedAmount: number;
  upiId: string;
  status: MedicalStatus;
  adminRemarks: string;
  checklistSealVerified: boolean;
  checklistQrMatched: boolean;
  submittedLabel?: string;
  createdAt?: unknown;
  createdAtMs?: number;
  verifiedEmail?: string;
  emailVerificationMethod?: 'otp' | 'google';
  verifiedPhone?: string;
  phoneVerified?: boolean;
  lastAutoUtr?: string;
  isSample?: boolean;
  sampleDocs?: MedicalPrivateDocs;
}

export interface MedicalPrivateDocs {
  applicantUid: string;
  phone: string;
  email: string;
  address: string;
  pincode: string;
  medCertFileName: string;
  billFileName: string;
  supportingFileNames: string;
  qrFileName: string;
  verifiedEmail?: string;
  emailVerificationMethod?: 'otp' | 'google';
  verifiedPhone?: string;
  phoneVerified?: boolean;
}

export interface MedicalSharedDoc {
  docId: string;
  requestId: string;
  applicantUid: string;
  docType: 'med_cert' | 'bill' | 'supporting' | 'qr';
  label: string;
  fileName: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp' | 'application/pdf';
  dataUrl: string;
}

export type ContributionStatus = 'pending' | 'verified' | 'rejected';

export interface ScreenshotVerificationResult {
  verified: boolean;
  isPaymentScreenshot: boolean;
  paymentStatus: 'success' | 'pending' | 'failed' | 'unclear';
  extractedAmount: number | null;
  currency: string;
  utrRef: string;
  normalizedUtr: string;
  recipientUpiId: string;
  recipientName: string;
  paymentApp: string;
  timestampText: string;
  upiCheck: 'match' | 'mismatch' | 'not_visible';
  amountMatches: boolean | null;
  issues: string[];
  summary: string;
  scannedAt: number;
}

export interface Contribution {
  id: string;
  requestId: string;
  caseCode: string;
  donorUid: string;
  recipientUid?: string;
  donorName: string;
  donorEmail?: string;
  donorPhone?: string;
  amount: number;
  utrRef: string;
  screenshotName: string;
  screenshotDataUrl?: string;
  autoVerified?: boolean;
  verificationMethod?: 'admin' | 'screenshot_auto';
  extractedAmount?: number;
  extractedUtr?: string;
  extractedRecipientUpi?: string;
  extractedStatus?: 'success' | 'pending' | 'failed' | 'unclear';
  verificationSummary?: string;
  status: ContributionStatus;
  createdAt?: unknown;
  createdAtMs?: number;
  isSample?: boolean;
}

export type ActivityCategory = 'food' | 'fund';
export type ActivityDirection = 'donated' | 'received';
export type ActivityType =
  | 'food_donated'
  | 'food_received'
  | 'food_claimed'
  | 'food_collected'
  | 'food_edited'
  | 'food_cancelled'
  | 'fund_donated'
  | 'fund_requested'
  | 'fund_received'
  | 'fund_cancelled';

export interface ActivityRecord {
  id: string;
  ownerUid: string;
  ownerName: string;
  category: ActivityCategory;
  direction: ActivityDirection;
  type: ActivityType;
  title: string;
  summary: string;
  refId: string;
  refCode: string;
  counterpartyName: string;
  quantity?: number;
  unit?: string;
  remainingQuantity?: number;
  amount?: number;
  locationLabel?: string;
  status: string;
  createdAt?: unknown;
  createdAtMs?: number;
  isSample?: boolean;
}

export type NotificationCategory = 'food' | 'fund';
export type NotificationType =
  | 'food_claimed'
  | 'food_collected'
  | 'food_cancelled'
  | 'food_message'
  | 'fund_status'
  | 'fund_received'
  | 'contribution_status';

export interface NotificationItem {
  id: string;
  recipientUid: string;
  actorName: string;
  category: NotificationCategory;
  type: NotificationType;
  title: string;
  message: string;
  refId: string;
  refCode: string;
  senderUid?: string;
  read: boolean;
  createdAt?: unknown;
  createdAtMs?: number;
  readAt?: unknown;
  isSample?: boolean;
}

export interface FoodMessage {
  id: string;
  donationId: string;
  refCode: string;
  foodName: string;
  donorUid: string;
  receiverUid: string;
  senderUid: string;
  senderName: string;
  recipientUid: string;
  text: string;
  createdAt?: unknown;
  createdAtMs?: number;
}
