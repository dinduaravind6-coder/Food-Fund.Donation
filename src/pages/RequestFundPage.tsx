import { useMemo, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  HeartHandshake,
  History,
  Home,
  ShieldCheck,
  Stethoscope,
  X,
} from 'lucide-react';
import { useFoodShare } from '../context/FoodShareContext';
import { readMedicalDocument, type UploadedMedicalDocument } from '../lib/documents';
import {
  FIVE_LAKHS_INR,
  getInitials,
  getMedicalDeadlineDays,
  getMedicalFundSectionLabel,
} from '../lib/format';
import { getFundThresholdLabel } from '../lib/currency';
import { auth } from '../lib/firebase';
import { CountryCodeSelect } from '../components/CountryCodeSelect';
import { EmailOtpVerifier, type EmailVerificationState } from '../components/EmailOtpVerifier';
import { NotificationBell } from '../components/NotificationBell';
import { BrandLogo } from '../components/BrandLogo';
import {
  COUNTRY_DIAL_OPTIONS,
  REQUIRED_EMAIL_SUFFIX,
  handlePhoneKeyDown,
  sanitizeDigits,
  validatePhoneForCountry,
  validateRestrictedEmail,
} from '../lib/phone';
import type { AssistanceFor, Gender, RoutePath } from '../types';

interface RequestFundPageProps {
  onNavigate: (route: RoutePath) => void;
}

export function RequestFundPage({ onNavigate }: RequestFundPageProps) {
  const {
    firebaseUser,
    profile,
    signInWithGoogle,
    createMedicalRequest,
    countryCode: appCountryCode,
    currency,
    formatAmount,
  } = useFoodShare();
  const thresholdLabel = getFundThresholdLabel(currency, FIVE_LAKHS_INR);
  const thresholdAmountLabel = formatAmount(FIVE_LAKHS_INR);
  const currencySymbol = currency.symbol.trim();

  const [patientName, setPatientName] = useState('');
  const [age, setAge] = useState('');
  const [gender, setGender] = useState<Gender>('Female');
  const [phoneCountryCode, setPhoneCountryCode] = useState(() => appCountryCode || 'IN');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState(profile?.email || '');
  const [emailVerification, setEmailVerification] = useState<EmailVerificationState | null>(null);

  const activePhoneCountry = useMemo(
    () =>
      COUNTRY_DIAL_OPTIONS.find((c) => c.code === phoneCountryCode) ||
      COUNTRY_DIAL_OPTIONS.find((c) => c.code === 'IN') ||
      COUNTRY_DIAL_OPTIONS[0],
    [phoneCountryCode]
  );

  const phoneLiveCheck = phone.trim()
    ? validatePhoneForCountry(phoneCountryCode, phone)
    : null;
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [pincode, setPincode] = useState('');

  const [condition, setCondition] = useState('');
  const [hospitalName, setHospitalName] = useState('');
  const [doctorName, setDoctorName] = useState('');
  const [treatmentDetails, setTreatmentDetails] = useState('');

  const [requestedAmount, setRequestedAmount] = useState('');
  const [estimatedExpenses, setEstimatedExpenses] = useState('');
  const [assistanceFor, setAssistanceFor] = useState<AssistanceFor>('Surgery');
  const [purpose, setPurpose] = useState('');
  const [upiId, setUpiId] = useState('');

  const [medCertFileName, setMedCertFileName] = useState('');
  const [billFileName, setBillFileName] = useState('');
  const [supportingFileNames, setSupportingFileNames] = useState('');
  const [qrFileName, setQrFileName] = useState('');
  const [medCertDoc, setMedCertDoc] = useState<UploadedMedicalDocument | null>(null);
  const [billDoc, setBillDoc] = useState<UploadedMedicalDocument | null>(null);
  const [supportingDocs, setSupportingDocs] = useState<UploadedMedicalDocument[]>([]);
  const [qrDoc, setQrDoc] = useState<UploadedMedicalDocument | null>(null);
  const [docError, setDocError] = useState('');
  const [processingSlot, setProcessingSlot] = useState<string>('');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [submittedCode, setSubmittedCode] = useState('');
  const [submittedMeta, setSubmittedMeta] = useState<{ section: string; days: number } | null>(null);

  const handleSingleDocChange = async (
    file: File | undefined,
    docId: string,
    docType: 'med_cert' | 'bill' | 'qr',
    label: string,
    onName: (n: string) => void,
    onDoc: (d: UploadedMedicalDocument | null) => void
  ) => {
    setDocError('');
    if (!file) {
      onName('');
      onDoc(null);
      return;
    }
    onName(file.name);
    setProcessingSlot(docId);
    try {
      const processed = await readMedicalDocument(file, docId, docType, label);
      onDoc(processed);
    } catch (err) {
      onDoc(null);
      onName('');
      setDocError(err instanceof Error ? err.message : `Could not process ${label}.`);
    } finally {
      setProcessingSlot('');
    }
  };

  const handleSupportingDocsChange = async (fileList: FileList | null) => {
    setDocError('');
    const files = Array.from(fileList || []).slice(0, 4);
    if (files.length === 0) {
      setSupportingFileNames('');
      setSupportingDocs([]);
      return;
    }
    setProcessingSlot('supporting');
    setSupportingFileNames(files.map((f) => f.name).join(', '));
    const loaded: UploadedMedicalDocument[] = [];
    for (let i = 0; i < files.length; i += 1) {
      try {
        const docItem = await readMedicalDocument(
          files[i],
          `supporting_${i + 1}`,
          'supporting',
          `Supporting Document ${i + 1}`
        );
        loaded.push(docItem);
      } catch (err) {
        setDocError(err instanceof Error ? err.message : `Could not process ${files[i].name}.`);
      }
    }
    setSupportingDocs(loaded);
    setSupportingFileNames(loaded.map((d) => d.fileName).join(', '));
    setProcessingSlot('');
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (
      !patientName.trim() ||
      !condition.trim() ||
      !hospitalName.trim() ||
      !requestedAmount.trim() ||
      Number(requestedAmount) < 1000
    ) {
      setErrorMsg(
        `Please enter the patient's Full Name, Medical Condition, Hospital Name, and Requested Amount (minimum ${formatAmount(1000)}).`
      );
      return;
    }

    const phoneResult = validatePhoneForCountry(phoneCountryCode, phone);
    if (!phoneResult.valid) {
      setErrorMsg(
        phoneResult.error || 'Please enter a valid mobile number for the selected country.'
      );
      return;
    }

    const emailResult = validateRestrictedEmail(email);
    if (!emailResult.valid) {
      setErrorMsg(emailResult.error || `Email Address must end with ${REQUIRED_EMAIL_SUFFIX}.`);
      return;
    }

    const normalizedEmail = email.trim().toLowerCase();
    if (
      !emailVerification ||
      emailVerification.method !== 'otp' ||
      emailVerification.email.toLowerCase() !== normalizedEmail
    ) {
      setErrorMsg(
        'Please verify your email address by entering the 6-digit OTP received in your email inbox before submitting.'
      );
      return;
    }

    if (processingSlot) {
      setErrorMsg('Please wait a moment while your document image finishes processing.');
      return;
    }

    if (!medCertDoc || !billDoc) {
      setErrorMsg(
        'Please upload viewable Medical Certificate and Hospital Estimate / Bill files (JPG, PNG, WebP, or PDF) so administrators and donors can review them.'
      );
      return;
    }

    if (!qrDoc && !upiId.trim()) {
      setErrorMsg(
        'Please upload your Payment UPI QR Code image or enter a valid Recipient UPI ID.'
      );
      return;
    }

    setSubmitting(true);
    try {
      if (!firebaseUser) {
        await signInWithGoogle('Medical Aid Applicant');
      }
      const sharedDocs: UploadedMedicalDocument[] = [
        ...(medCertDoc ? [medCertDoc] : []),
        ...(billDoc ? [billDoc] : []),
        ...supportingDocs,
        ...(qrDoc ? [qrDoc] : []),
      ];
      const code = await createMedicalRequest({
        patientName,
        age: Number(age) || 35,
        gender,
        phone: phoneResult.formatted,
        email: email.trim(),
        address: address || city || 'Address provided upon review',
        city: city.trim(),
        state: stateName.trim(),
        pincode: pincode.trim(),
        condition,
        hospitalName,
        doctorName,
        treatmentDetails: treatmentDetails || purpose || condition,
        requestedAmount: Number(requestedAmount),
        estimatedExpenses: Number(estimatedExpenses) || Number(requestedAmount),
        assistanceFor,
        purpose: purpose || `Medical support for ${condition}`,
        upiId,
        medCertFileName,
        billFileName,
        supportingFileNames,
        qrFileName,
        verifiedEmail: emailVerification.email,
        emailVerificationMethod: emailVerification.method,
        sharedDocs,
      });
      const numericReqAmt = Number(requestedAmount);
      setSubmittedMeta({
        section: getMedicalFundSectionLabel(numericReqAmt),
        days: getMedicalDeadlineDays(numericReqAmt),
      });
      setSubmittedCode(code);
      setPatientName('');
      setCondition('');
      setHospitalName('');
      setRequestedAmount('');
      setEmailVerification(null);
      setMedCertFileName('');
      setBillFileName('');
      setSupportingFileNames('');
      setQrFileName('');
      setMedCertDoc(null);
      setBillDoc(null);
      setSupportingDocs([]);
      setQrDoc(null);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to submit request. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-[#F0F7FF] text-[#0B2545]">
      {/* Applicant Sidebar */}
      <aside className="w-full lg:w-64 bg-white border-b lg:border-b-0 lg:border-r border-[#B9D0EC] shrink-0 lg:min-h-screen flex flex-col justify-between">
        <div className="p-6 flex flex-col gap-6">
          <button
            type="button"
            onClick={() => onNavigate('dashboard')}
            className="text-xl font-bold tracking-tight text-[#0B2545] text-left cursor-pointer"
          >
            <span className="inline-flex items-center gap-2"><BrandLogo className="w-7 h-7" /><span>Food-Fund Donation</span></span>
          </button>

          <nav className="flex lg:flex-col gap-1 overflow-x-auto" aria-label="Applicant Navigation">
            <button
              type="button"
              onClick={() => onNavigate('request-fund')}
              className="flex items-center gap-3 px-3.5 py-2.5 rounded-lg bg-[#F0F7FF] text-[#0B2545] text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Stethoscope className="w-4 h-4" aria-hidden="true" />
              Fund Request
            </button>
            <button
              type="button"
              onClick={() => onNavigate('fund-dashboard')}
              className="flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-[#0B2545] hover:bg-[#ECF4FF] hover:text-[#0B2545] text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer"
            >
              <HeartHandshake className="w-4 h-4" aria-hidden="true" />
              Find Donation
            </button>
            <button
              type="button"
              onClick={() => onNavigate('donations-done')}
              className="flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-[#0B2545] hover:bg-[#ECF4FF] hover:text-[#0B2545] text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
              Donations Done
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
              {getInitials(profile?.name || patientName || 'Applicant')}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#0B2545] truncate">
                {profile?.name || patientName || 'Applicant'}
              </p>
              <p className="text-xs text-[#4A6587] truncate">Medical Aid Applicant</p>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 p-6 lg:p-10 max-w-5xl w-full">
        <div className="mb-4 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => onNavigate('fund-dashboard')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#B9D0EC] bg-white text-[#0B2545] text-xs font-semibold hover:bg-[#ECF4FF] cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            Back
          </button>
          <NotificationBell onNavigate={onNavigate} />
        </div>

        <header className="flex flex-wrap items-start justify-between gap-4 mb-8">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-[#0B2545]">
              Request Medical Financial Assistance
            </h1>
            <p className="text-sm text-[#0B2545] mt-1">
              Share your medical assistance requirements to connect with people willing to help.
            </p>
          </div>
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#F42E79] shrink-0">
            <ShieldCheck className="w-4 h-4" aria-hidden="true" />
            Admin verification required
          </p>
        </header>

        {submittedCode && (
          <div className="mb-6 bg-[#F0F7FF] border border-[#F42E79] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <Clock className="w-5 h-5 text-[#0B2545] shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <h2 className="text-sm font-bold text-[#0B2545]">
                  Fund Request Submitted for Verification
                </h2>
                <p className="text-sm text-[#0B2545]/90 mt-1">
                  Request ID: <strong className="tabular-nums">{submittedCode}</strong>
                  {submittedMeta ? (
                    <>
                      {' '}· Assigned section: <strong>{submittedMeta.section}</strong> (active for{' '}
                      {submittedMeta.days} days from submission once approved)
                    </>
                  ) : null}
                  . Your request now appears in your account under <strong>Activities</strong> and is visible on the <strong>Fund Donation</strong> page to everyone marked <strong>Awaiting Verification</strong>. Donations unlock automatically once approved by a Food-Fund Donation administrator.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onNavigate('activities')}
                className="px-4 py-2 rounded-lg bg-[#F42E79] text-white text-xs font-semibold hover:bg-[#D11D64] hover:text-white whitespace-nowrap cursor-pointer"
              >
                View My Request
              </button>
              <button
                type="button"
                onClick={() => onNavigate('fund-dashboard')}
                className="px-4 py-2 rounded-lg border border-[#F42E79]/60 bg-white text-[#0B2545] text-xs font-semibold hover:bg-[#ECF4FF] whitespace-nowrap cursor-pointer"
              >
                View Dashboard
              </button>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex flex-col gap-6" noValidate>
          {/* Section 1: Personal Info */}
          <section className="bg-white border border-[#B9D0EC] rounded-xl p-6">
            <h2 className="text-lg font-semibold text-[#0B2545] mb-4">Personal Information</h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <label className="flex flex-col gap-1.5 md:col-span-2">
                <span className="text-xs font-semibold text-[#0B2545]">Full Name *</span>
                <input
                  type="text"
                  required
                  placeholder="Enter patient full name"
                  value={patientName}
                  onChange={(e) => setPatientName(e.target.value)}
                  className="w-full rounded-lg border border-[#B9D0EC] bg-white px-3.5 py-2.5 text-sm text-[#0B2545]"
                />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold text-[#0B2545]">Age *</span>
                  <input
                    type="number"
                    min="1"
                    max="120"
                    placeholder="42"
                    value={age}
                    onChange={(e) => setAge(e.target.value)}
                    className="w-full rounded-lg border border-[#B9D0EC] bg-white px-3.5 py-2.5 text-sm text-[#0B2545] tabular-nums"
                  />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold text-[#0B2545]">Gender *</span>
                  <select
                    value={gender}
                    onChange={(e) => setGender(e.target.value as Gender)}
                    className="w-full rounded-lg border border-[#B9D0EC] bg-white px-3 py-2.5 text-sm text-[#0B2545]"
                  >
                    <option>Female</option>
                    <option>Male</option>
                    <option>Other</option>
                  </select>
                </label>
              </div>

              <div className="md:col-span-3 grid grid-cols-1 lg:grid-cols-12 gap-4">
                <div className="flex flex-col gap-1.5 lg:col-span-7">
                  <span className="text-xs font-semibold text-[#0B2545]">Phone Number *</span>
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                    <CountryCodeSelect
                      value={phoneCountryCode}
                      onChange={(code) => {
                        setPhoneCountryCode(code);
                        if (errorMsg) setErrorMsg('');
                      }}
                      ariaLabel="Applicant phone country code"
                      accent="amber"
                      className="sm:col-span-5"
                    />
                    <input
                      type="tel"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      autoComplete="tel-national"
                      aria-label="Applicant phone number"
                      required
                      maxLength={activePhoneCountry.maxDigits}
                      placeholder={activePhoneCountry.example}
                      value={phone}
                      onKeyDown={handlePhoneKeyDown}
                      onChange={(e) => {
                        const digits = sanitizeDigits(e.target.value).slice(
                          0,
                          activePhoneCountry.maxDigits
                        );
                        setPhone(digits);
                        if (errorMsg) setErrorMsg('');
                      }}
                      className="sm:col-span-7 w-full rounded-lg border border-[#B9D0EC] bg-white px-3.5 py-2.5 text-sm text-[#0B2545] tabular-nums focus:outline-none focus:border-[#F42E79]"
                    />
                  </div>
                  <p
                    className={`text-xs ${
                      phoneLiveCheck
                        ? phoneLiveCheck.valid
                          ? 'text-[#0B2545]'
                          : 'text-[#F42E79]'
                        : 'text-[#4A6587]'
                    }`}
                  >
                    {phoneLiveCheck
                      ? phoneLiveCheck.valid
                        ? `Valid ${activePhoneCountry.name} number: ${phoneLiveCheck.formatted}`
                        : phoneLiveCheck.error
                      : `${activePhoneCountry.name} (${activePhoneCountry.dialCode}): ${
                          activePhoneCountry.minDigits === activePhoneCountry.maxDigits
                            ? `${activePhoneCountry.minDigits} digits`
                            : `${activePhoneCountry.minDigits}–${activePhoneCountry.maxDigits} digits`
                        }, digits only (e.g. ${activePhoneCountry.example})`}
                  </p>
                  {firebaseUser?.phoneNumber && (
                    <p className="text-xs font-semibold text-[#0B2545] flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      Login Verified Mobile (shown to donors): {firebaseUser.phoneNumber}
                    </p>
                  )}
                </div>
                <div className="lg:col-span-5">
                  <EmailOtpVerifier
                    email={email}
                    onEmailChange={(val) => {
                      setEmail(val);
                      if (errorMsg) setErrorMsg('');
                    }}
                    purpose="fund_request"
                    accent="amber"
                    firebaseUser={firebaseUser}
                    ensureSignedIn={async () => {
                      await signInWithGoogle('Medical Aid Applicant');
                      return auth.currentUser;
                    }}
                    verification={emailVerification}
                    onVerificationChange={setEmailVerification}
                    label="Email Address * (OTP verification required)"
                  />
                </div>
              </div>

              <label className="flex flex-col gap-1.5 md:col-span-3">
                <span className="text-xs font-semibold text-[#0B2545]">Complete Address *</span>
                <input
                  type="text"
                  placeholder="House No., Street, Locality"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full rounded-lg border border-[#B9D0EC] bg-white px-3.5 py-2.5 text-sm text-[#0B2545]"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-[#0B2545]">City *</span>
                <input
                  type="text"
                  placeholder="Gurugram"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full rounded-lg border border-[#B9D0EC] bg-white px-3.5 py-2.5 text-sm text-[#0B2545]"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-[#0B2545]">State *</span>
                <input
                  type="text"
                  placeholder="Haryana"
                  value={stateName}
                  onChange={(e) => setStateName(e.target.value)}
                  className="w-full rounded-lg border border-[#B9D0EC] bg-white px-3.5 py-2.5 text-sm text-[#0B2545]"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-[#0B2545]">Pincode *</span>
                <input
                  type="text"
                  placeholder="122002"
                  value={pincode}
                  onChange={(e) => setPincode(e.target.value)}
                  className="w-full rounded-lg border border-[#B9D0EC] bg-white px-3.5 py-2.5 text-sm text-[#0B2545] tabular-nums"
                />
              </label>
            </div>
          </section>

          {/* Section 2: Medical Info */}
          <section className="bg-white border border-[#B9D0EC] rounded-xl p-6">
            <h2 className="text-lg font-semibold text-[#0B2545] mb-4">Medical Information</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-[#0B2545]">
                  Medical Condition / Diagnosis *
                </span>
                <input
                  type="text"
                  required
                  placeholder="e.g. Spinal Orthopedic Surgery"
                  value={condition}
                  onChange={(e) => setCondition(e.target.value)}
                  className="w-full rounded-lg border border-[#B9D0EC] bg-white px-3.5 py-2.5 text-sm text-[#0B2545]"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-[#0B2545]">Hospital Name *</span>
                <input
                  type="text"
                  required
                  placeholder="e.g. Fortis Memorial Research Institute"
                  value={hospitalName}
                  onChange={(e) => setHospitalName(e.target.value)}
                  className="w-full rounded-lg border border-[#B9D0EC] bg-white px-3.5 py-2.5 text-sm text-[#0B2545]"
                />
              </label>
              <label className="flex flex-col gap-1.5 md:col-span-2">
                <span className="text-xs font-semibold text-[#0B2545]">
                  Doctor Name (Optional)
                </span>
                <input
                  type="text"
                  placeholder="e.g. Dr. Arvind Malhotra"
                  value={doctorName}
                  onChange={(e) => setDoctorName(e.target.value)}
                  className="w-full rounded-lg border border-[#B9D0EC] bg-white px-3.5 py-2.5 text-sm text-[#0B2545]"
                />
              </label>
              <label className="flex flex-col gap-1.5 md:col-span-2">
                <span className="text-xs font-semibold text-[#0B2545]">
                  Medical Treatment Details *
                </span>
                <textarea
                  rows={3}
                  placeholder="Describe the recommended procedure, hospitalization duration, and urgency..."
                  value={treatmentDetails}
                  onChange={(e) => setTreatmentDetails(e.target.value)}
                  className="w-full rounded-lg border border-[#B9D0EC] bg-white px-3.5 py-2.5 text-sm text-[#0B2545]"
                />
              </label>
            </div>
          </section>

          {/* Section 3: Financial Info */}
          <section className="bg-white border border-[#B9D0EC] rounded-xl p-6">
            <h2 className="text-lg font-semibold text-[#0B2545] mb-4">Financial Information</h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-[#0B2545]">
                  Requested Amount ({currencySymbol}) *
                </span>
                <input
                  type="number"
                  min="1000"
                  required
                  placeholder="220000"
                  value={requestedAmount}
                  onChange={(e) => setRequestedAmount(e.target.value)}
                  className="w-full rounded-lg border border-[#B9D0EC] bg-white px-3.5 py-2.5 text-sm text-[#0B2545] tabular-nums"
                />
                <span className="text-xs text-[#28466E]">
                  Under {thresholdAmountLabel} assigns Below {thresholdLabel} (10 days); {thresholdAmountLabel}+ assigns Above {thresholdLabel} (20 days).
                </span>
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-[#0B2545]">
                  Estimated Medical Expenses ({currencySymbol}) *
                </span>
                <input
                  type="number"
                  min="1000"
                  placeholder="265000"
                  value={estimatedExpenses}
                  onChange={(e) => setEstimatedExpenses(e.target.value)}
                  className="w-full rounded-lg border border-[#B9D0EC] bg-white px-3.5 py-2.5 text-sm text-[#0B2545] tabular-nums"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-[#0B2545]">
                  Assistance Needed For *
                </span>
                <select
                  value={assistanceFor}
                  onChange={(e) => setAssistanceFor(e.target.value as AssistanceFor)}
                  className="w-full rounded-lg border border-[#B9D0EC] bg-white px-3.5 py-2.5 text-sm text-[#0B2545]"
                >
                  <option>Surgery</option>
                  <option>Hospitalization</option>
                  <option>Medicines</option>
                  <option>Medical Tests</option>
                  <option>Emergency Treatment</option>
                  <option>Other</option>
                </select>
              </label>
              <div className="md:col-span-3 rounded-lg border border-[#D6E4F5] bg-[#F0F7FF] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-[#0B2545]">
                    Assigned Fund Section (Auto-selected)
                  </p>
                  <p className="text-xs text-[#28466E] mt-0.5">
                    {Number(requestedAmount) >= 1000
                      ? Number(requestedAmount) < FIVE_LAKHS_INR
                        ? `Automatically placed in Below ${thresholdLabel} — stays active for 10 days from submission.`
                        : `Automatically placed in Above ${thresholdLabel} — stays active for 20 days from submission.`
                      : `Enter the requested amount above to assign Below ${thresholdLabel} or Above ${thresholdLabel} automatically.`}
                  </p>
                </div>
                <p
                  aria-live="polite"
                  className={`text-sm font-bold shrink-0 ${
                    Number(requestedAmount) >= 1000
                      ? Number(requestedAmount) < FIVE_LAKHS_INR
                        ? 'text-[#F42E79]'
                        : 'text-[#0B2545]'
                      : 'text-[#28466E]'
                  }`}
                >
                  {Number(requestedAmount) >= 1000
                    ? getMedicalFundSectionLabel(Number(requestedAmount))
                    : 'Waiting for amount'}
                </p>
              </div>
              <label className="flex flex-col gap-1.5 md:col-span-2">
                <span className="text-xs font-semibold text-[#0B2545]">
                  Purpose of Financial Assistance *
                </span>
                <input
                  type="text"
                  placeholder="e.g. Surgical implants, ICU bed charges, and post-operative medication"
                  value={purpose}
                  onChange={(e) => setPurpose(e.target.value)}
                  className="w-full rounded-lg border border-[#B9D0EC] bg-white px-3.5 py-2.5 text-sm text-[#0B2545]"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-[#0B2545]">Recipient UPI ID</span>
                <input
                  type="text"
                  placeholder="name@bank"
                  value={upiId}
                  onChange={(e) => setUpiId(e.target.value)}
                  className="w-full rounded-lg border border-[#B9D0EC] bg-white px-3.5 py-2.5 text-sm text-[#0B2545]"
                />
              </label>
            </div>
          </section>

          {/* Section 4: Document Upload */}
          <section className="bg-white border border-[#B9D0EC] rounded-xl p-6 flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-semibold text-[#0B2545]">
                Medical Documents &amp; Payment QR
              </h2>
              <span className="text-xs text-[#4A6587]">
                All uploads (including PDFs) are converted to viewable images for admins and donors
              </span>
            </div>

            {docError && (
              <p role="alert" className="text-xs font-medium text-[#F42E79] bg-[#F0F7FF] border border-[#FBCFE8] rounded-lg px-3 py-2">
                {docError}
              </p>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="flex flex-col gap-2 p-4 rounded-lg border border-[#B9D0EC] bg-[#F0F7FF]">
                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold text-[#0B2545]">Medical Certificate *</span>
                  <input
                    type="file"
                    accept=".pdf,image/jpeg,image/png,image/webp"
                    onChange={(e) =>
                      void handleSingleDocChange(
                        e.target.files?.[0],
                        'med_cert',
                        'med_cert',
                        'Medical Certificate',
                        setMedCertFileName,
                        setMedCertDoc
                      )
                    }
                    className="text-xs text-[#0B2545] mt-1"
                  />
                </label>
                {processingSlot === 'med_cert' ? (
                  <p className="text-xs text-[#F42E79]">Converting document into image preview...</p>
                ) : medCertDoc ? (
                  <div className="relative rounded-lg border border-[#B9D0EC] bg-white overflow-hidden">
                    <img
                      src={medCertDoc.dataUrl}
                      alt="Medical Certificate preview"
                      className="w-full h-36 object-contain bg-white"
                    />
                    <button
                      type="button"
                      aria-label="Remove Medical Certificate"
                      onClick={() => {
                        setMedCertDoc(null);
                        setMedCertFileName('');
                      }}
                      className="absolute top-1.5 right-1.5 p-1 rounded-md bg-[#0B2545]/70 text-white hover:bg-[#0A4EC4] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                ) : null}
                <span className={`text-xs ${medCertDoc ? 'text-[#0B2545] font-medium' : 'text-[#4A6587]'}`}>
                  {medCertDoc
                    ? `Ready as image: ${medCertDoc.fileName} (${medCertDoc.approxKB} KB)`
                    : 'Required — visible as an image to admin & donors'}
                </span>
              </div>

              <div className="flex flex-col gap-2 p-4 rounded-lg border border-[#B9D0EC] bg-[#F0F7FF]">
                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold text-[#0B2545]">Hospital Estimate / Bill *</span>
                  <input
                    type="file"
                    accept=".pdf,image/jpeg,image/png,image/webp"
                    onChange={(e) =>
                      void handleSingleDocChange(
                        e.target.files?.[0],
                        'bill',
                        'bill',
                        'Hospital Estimate / Bill',
                        setBillFileName,
                        setBillDoc
                      )
                    }
                    className="text-xs text-[#0B2545] mt-1"
                  />
                </label>
                {processingSlot === 'bill' ? (
                  <p className="text-xs text-[#F42E79]">Converting document into image preview...</p>
                ) : billDoc ? (
                  <div className="relative rounded-lg border border-[#B9D0EC] bg-white overflow-hidden">
                    <img
                      src={billDoc.dataUrl}
                      alt="Hospital Estimate preview"
                      className="w-full h-36 object-contain bg-white"
                    />
                    <button
                      type="button"
                      aria-label="Remove Hospital Estimate"
                      onClick={() => {
                        setBillDoc(null);
                        setBillFileName('');
                      }}
                      className="absolute top-1.5 right-1.5 p-1 rounded-md bg-[#0B2545]/70 text-white hover:bg-[#0A4EC4] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                ) : null}
                <span className={`text-xs ${billDoc ? 'text-[#0B2545] font-medium' : 'text-[#4A6587]'}`}>
                  {billDoc
                    ? `Ready as image: ${billDoc.fileName} (${billDoc.approxKB} KB)`
                    : 'Required — visible as an image to admin & donors'}
                </span>
              </div>

              <div className="flex flex-col gap-2 p-4 rounded-lg border border-[#B9D0EC] bg-[#F0F7FF]">
                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold text-[#0B2545]">
                    Supporting Medical Documents (up to 4)
                  </span>
                  <input
                    type="file"
                    accept=".pdf,image/jpeg,image/png,image/webp"
                    multiple
                    onChange={(e) => void handleSupportingDocsChange(e.target.files)}
                    className="text-xs text-[#0B2545] mt-1"
                  />
                </label>
                {processingSlot === 'supporting' ? (
                  <p className="text-xs text-[#F42E79]">Converting documents into image previews...</p>
                ) : supportingDocs.length > 0 ? (
                  <div className="grid grid-cols-2 gap-2">
                    {supportingDocs.map((docItem, idx) => (
                      <div
                        key={docItem.docId}
                        className="relative rounded-lg border border-[#B9D0EC] bg-white overflow-hidden"
                      >
                        <img
                          src={docItem.dataUrl}
                          alt={docItem.label}
                          className="w-full h-24 object-contain bg-white"
                        />
                        <button
                          type="button"
                          aria-label={`Remove ${docItem.label}`}
                          onClick={() => {
                            const next = supportingDocs.filter((_, i) => i !== idx);
                            setSupportingDocs(next);
                            setSupportingFileNames(next.map((d) => d.fileName).join(', '));
                          }}
                          className="absolute top-1 right-1 p-0.5 rounded bg-[#0B2545]/70 text-white hover:bg-[#0A4EC4] cursor-pointer"
                        >
                          <X className="w-3 h-3" aria-hidden="true" />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : null}
                <span className={`text-xs ${supportingDocs.length > 0 ? 'text-[#0B2545] font-medium' : 'text-[#4A6587]'}`}>
                  {supportingDocs.length > 0
                    ? `Ready as images: ${supportingDocs.length} ${supportingDocs.length === 1 ? 'file' : 'files'}`
                    : 'Lab reports, prescriptions, or discharge summary'}
                </span>
              </div>

              <div className="flex flex-col gap-2 p-4 rounded-lg border border-[#F9A8D4] bg-[#F0F7FF]/60">
                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold text-[#0B2545]">
                    Payment UPI QR Code {upiId.trim() ? '(Optional)' : '*'}
                  </span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) =>
                      void handleSingleDocChange(
                        e.target.files?.[0],
                        'qr',
                        'qr',
                        'Payment UPI QR Code',
                        setQrFileName,
                        setQrDoc
                      )
                    }
                    className="text-xs text-[#0B2545] mt-1"
                  />
                </label>
                {processingSlot === 'qr' ? (
                  <p className="text-xs text-[#0B2545]">Processing QR image...</p>
                ) : qrDoc ? (
                  <div className="relative rounded-lg border border-[#B9D0EC] bg-white overflow-hidden">
                    <img
                      src={qrDoc.dataUrl}
                      alt="Payment UPI QR preview"
                      className="w-full h-36 object-contain bg-white"
                    />
                    <button
                      type="button"
                      aria-label="Remove Payment UPI QR"
                      onClick={() => {
                        setQrDoc(null);
                        setQrFileName('');
                      }}
                      className="absolute top-1.5 right-1.5 p-1 rounded-md bg-[#0B2545]/70 text-white hover:bg-[#0A4EC4] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                ) : null}
                <span className={`text-xs ${qrDoc ? 'text-[#0B2545] font-medium' : 'text-[#0B2545]'}`}>
                  {qrDoc
                    ? `Ready as image: ${qrDoc.fileName} (${qrDoc.approxKB} KB)`
                    : 'Shown to admin before approval and donors when donating'}
                </span>
              </div>
            </div>
          </section>

          {/* Privacy Notice & Submit */}
          <div className="bg-[#F0F7FF] border border-[#F9A8D4] rounded-xl p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <ShieldCheck className="w-5 h-5 text-[#0B2545] shrink-0 mt-0.5" aria-hidden="true" />
              <p className="text-xs text-[#0B2545] leading-relaxed">
                Your uploaded document images are viewable by administrators before verification and by donors before donating so they can confirm your medical need.
              </p>
            </div>
            <button
              type="submit"
              disabled={submitting || Boolean(processingSlot)}
              className="px-6 py-3 rounded-lg bg-[#F42E79] text-white text-sm font-semibold hover:bg-[#D11D64] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              {submitting ? 'Submitting...' : 'Submit Fund Request'}
            </button>
          </div>

          {errorMsg && (
            <p role="alert" className="text-sm font-medium text-[#F42E79]">
              {errorMsg}
            </p>
          )}
        </form>
      </main>
    </div>
  );
}
