import { useEffect, useMemo, useRef, useState, type ChangeEvent, type DragEvent, type FormEvent } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  History,
  Home,
  ImagePlus,
  Lock,
  Package,
  PlusCircle,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useFoodShare } from '../context/FoodShareContext';
import { getInitials, isExpired, toLocalDateTimeInput } from '../lib/format';
import { readFileAsCompressedDataUrl } from '../lib/image';
import {
  getCountryName,
  getStateName,
  getStateOptions,
  useDistrictOptions,
} from '../lib/locations';
import { auth } from '../lib/firebase';
import { SearchableSelect } from '../components/SearchableSelect';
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
import type { DietType, FoodCategory, FoodCondition, FoodUnit, RoutePath } from '../types';

interface DonateFoodPageProps {
  onNavigate: (route: RoutePath) => void;
}

export function DonateFoodPage({ onNavigate }: DonateFoodPageProps) {
  const { firebaseUser, profile, countryCode: appCountryCode, signInWithGoogle, createFoodDonation } =
    useFoodShare();

  const [donorName, setDonorName] = useState('');
  const [donorCountryCode, setDonorCountryCode] = useState(() => appCountryCode || 'IN');
  const [donorMobile, setDonorMobile] = useState('');
  const [donorEmail, setDonorEmail] = useState('');
  const [donorEmailVerification, setDonorEmailVerification] =
    useState<EmailVerificationState | null>(null);

  const activeDonorCountry = useMemo(
    () =>
      COUNTRY_DIAL_OPTIONS.find((c) => c.code === donorCountryCode) ||
      COUNTRY_DIAL_OPTIONS.find((c) => c.code === 'IN') ||
      COUNTRY_DIAL_OPTIONS[0],
    [donorCountryCode]
  );

  const donorPhoneLiveCheck = donorMobile.trim()
    ? validatePhoneForCountry(donorCountryCode, donorMobile)
    : null;

  const [category, setCategory] = useState<FoodCategory>('Cooked Meals');
  const [foodName, setFoodName] = useState('');
  const [quantity, setQuantity] = useState('');
  const [unit, setUnit] = useState<FoodUnit>('Meals / Servings');
  const [dietType, setDietType] = useState<DietType>('Vegetarian');
  const [condition, setCondition] = useState<FoodCondition>('Freshly Prepared');
  const [preparedAt, setPreparedAt] = useState(() => toLocalDateTimeInput(Date.now()));
  const [expiryAt, setExpiryAt] = useState(() =>
    toLocalDateTimeInput(Date.now() + 6 * 60 * 60 * 1000)
  );
  const [notes, setNotes] = useState('');

  const countryIso = appCountryCode || 'IN';
  const [stateIso, setStateIso] = useState('');
  const [stateManual, setStateManual] = useState('');
  const [village, setVillage] = useState('');
  const [mandal, setMandal] = useState('');
  const [district, setDistrict] = useState('');
  const [pincode, setPincode] = useState('');

  useEffect(() => {
    setStateIso('');
    setStateManual('');
    setDistrict('');
  }, [countryIso]);

  const selectedCountryName = useMemo(() => getCountryName(countryIso), [countryIso]);
  const stateOptions = useMemo(() => getStateOptions(countryIso), [countryIso]);
  const selectedStateName =
    stateOptions.length > 0 ? getStateName(countryIso, stateIso) : stateManual.trim();
  const districtOptions = useDistrictOptions(
    stateOptions.length > 0 ? countryIso : '',
    stateOptions.length > 0 ? stateIso : ''
  );

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [foodImageDataUrl, setFoodImageDataUrl] = useState<string>('');
  const [foodImageName, setFoodImageName] = useState<string>('');
  const [foodImageKB, setFoodImageKB] = useState<number>(0);
  const [imageError, setImageError] = useState('');
  const [imageBusy, setImageBusy] = useState(false);
  const [dragActive, setDragActive] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [publishedRef, setPublishedRef] = useState('');

  const locationSummary = [
    village.trim(),
    mandal.trim(),
    district.trim(),
    selectedStateName,
    selectedCountryName,
  ]
    .filter(Boolean)
    .join(', ');

  const processSelectedImage = async (file: File | undefined) => {
    if (!file) return;
    setImageError('');
    setImageBusy(true);
    try {
      const result = await readFileAsCompressedDataUrl(file);
      setFoodImageDataUrl(result.dataUrl);
      setFoodImageName(result.fileName);
      setFoodImageKB(result.approxKB);
    } catch (err) {
      setImageError(err instanceof Error ? err.message : 'Unable to upload image.');
    } finally {
      setImageBusy(false);
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    void processSelectedImage(file);
    e.target.value = '';
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    void processSelectedImage(file);
  };

  const handleClearImage = () => {
    setFoodImageDataUrl('');
    setFoodImageName('');
    setFoodImageKB(0);
    setImageError('');
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const missingFields: string[] = [];
    if (!donorName.trim()) missingFields.push('Donor Name');
    if (!donorMobile.trim()) missingFields.push('Mobile Number');
    if (!donorEmail.trim()) missingFields.push('Email Address');
    if (!category.trim()) missingFields.push('Food Category');
    if (!foodName.trim()) missingFields.push('Food Name');
    if (!quantity.trim() || !Number.isFinite(Number(quantity)) || Number(quantity) <= 0) {
      missingFields.push('Quantity');
    }
    if (!unit.trim()) missingFields.push('Unit');
    if (!dietType.trim()) missingFields.push('Diet Type');
    if (!condition.trim()) missingFields.push('Food Condition');
    if (!preparedAt.trim()) missingFields.push('Preparation Date & Time');
    if (!expiryAt.trim()) missingFields.push('Food Expiry Date & Time');
    if (!foodImageDataUrl.trim()) missingFields.push('Food Image');
    if (!countryIso || !selectedCountryName) missingFields.push('Country');
    if (!selectedStateName) missingFields.push('State / Province');
    if (!district.trim()) missingFields.push('District');
    if (!village.trim()) missingFields.push('Village');
    if (!mandal.trim()) missingFields.push('Mandal');
    if (!pincode.trim()) missingFields.push('PIN Code');

    if (missingFields.length > 0) {
      setErrorMsg(
        `Please complete all required fields before submitting (only Additional Details is optional). Missing: ${missingFields.join(', ')}.`
      );
      return;
    }

    const phoneResult = validatePhoneForCountry(donorCountryCode, donorMobile);
    if (!phoneResult.valid) {
      setErrorMsg(
        phoneResult.error || 'Please enter a valid mobile number for the selected country.'
      );
      return;
    }

    const emailResult = validateRestrictedEmail(donorEmail);
    if (!emailResult.valid) {
      setErrorMsg(emailResult.error || `Email Address must end with ${REQUIRED_EMAIL_SUFFIX}.`);
      return;
    }

    const normalizedDonorEmail = donorEmail.trim().toLowerCase();
    if (
      !donorEmailVerification ||
      donorEmailVerification.method !== 'otp' ||
      donorEmailVerification.email.toLowerCase() !== normalizedDonorEmail
    ) {
      setErrorMsg(
        'Please verify your email address by entering the 6-digit OTP received in your email inbox before publishing.'
      );
      return;
    }

    if (isExpired(expiryAt)) {
      setErrorMsg('Expiry time must be in the future so receivers can collect the food in time.');
      return;
    }

    const cleanPin = pincode.replace(/\D/g, '');
    if (cleanPin.length < 4 || cleanPin.length > 10) {
      setErrorMsg('Please enter a valid PIN code.');
      return;
    }

    setSubmitting(true);
    try {
      if (!firebaseUser) {
        await signInWithGoogle('Food Donor');
      }
      const composedLocality = [village.trim(), mandal.trim(), district.trim()]
        .filter(Boolean)
        .join(', ');
      const composedAddress = [locationSummary, cleanPin].filter(Boolean).join(' - ');
      const refCode = await createFoodDonation({
        donorName,
        donorMobile: phoneResult.formatted,
        donorEmail: donorEmail.trim(),
        category,
        foodName,
        quantity: Number(quantity),
        unit,
        dietType,
        condition,
        preparedAt,
        expiryAt,
        notes,
        locality: composedLocality,
        country: selectedCountryName,
        state: selectedStateName,
        village: village.trim(),
        mandal: mandal.trim(),
        district: district.trim(),
        pincode: cleanPin,
        coordinates: '',
        pickupAddress: composedAddress,
        imageDataUrl: foodImageDataUrl || undefined,
        verifiedEmail: donorEmailVerification.email,
        emailVerificationMethod: donorEmailVerification.method,
      });
      setPublishedRef(refCode);
      setFoodName('');
      setQuantity('');
      setNotes('');
      setDonorEmailVerification(null);
      handleClearImage();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to publish donation. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-[#F0F7FF] text-[#0B2545]">
      {/* Food Donor Sidebar */}
      <aside className="w-full lg:w-64 bg-white border-b lg:border-b-0 lg:border-r border-[#B9D0EC] shrink-0 lg:min-h-screen flex flex-col justify-between">
        <div className="p-6 flex flex-col gap-6">
          <button
            type="button"
            onClick={() => onNavigate('dashboard')}
            className="text-xl font-bold tracking-tight text-[#0B2545] text-left cursor-pointer"
          >
            <span className="inline-flex items-center gap-2"><BrandLogo className="w-7 h-7" /><span>Food-Fund Donation</span></span>
          </button>

          <nav className="flex lg:flex-col gap-1 overflow-x-auto" aria-label="Food Donor Navigation">
            <button
              type="button"
              onClick={() => onNavigate('donate-food')}
              className="flex items-center gap-3 px-3.5 py-2.5 rounded-lg bg-[#F0F7FF] text-[#0B2545] text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              <PlusCircle className="w-4 h-4" aria-hidden="true" />
              Donate Food
            </button>
            <button
              type="button"
              onClick={() => onNavigate('available-food')}
              className="flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-[#0B2545] hover:bg-[#ECF4FF] hover:text-[#0B2545] text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Package className="w-4 h-4" aria-hidden="true" />
              Browse Food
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
              {getInitials(profile?.name || donorName)}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#0B2545] truncate">
                {profile?.name || donorName}
              </p>
              <p className="text-xs text-[#4A6587] truncate">
                {profile ? profile.userType : 'Food Donor'}
              </p>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 p-6 lg:p-10 max-w-5xl w-full">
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

        <header className="flex flex-wrap items-center justify-between gap-4 mb-8">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-[#0B2545]">Donate Excess Food</h1>
            <p className="text-sm text-[#0B2545] mt-1">
              Log surplus food with an accurate expiry window so nearby NGOs can arrange immediate pickup.
            </p>
          </div>
          {!firebaseUser && (
            <button
              type="button"
              onClick={() => void signInWithGoogle('Food Donor')}
              className="px-4 py-2 rounded-lg border border-[#8FC0FA] bg-[#F0F7FF] text-[#0B2545] text-xs font-semibold hover:bg-[#0A4EC4] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign In to Publish
            </button>
          )}
        </header>

        {publishedRef && (
          <div className="mb-6 bg-[#F0F7FF] border border-[#0F62FE] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-[#0B2545] shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <h2 className="text-sm font-bold text-[#0B2545]">Food Donation Published</h2>
                <p className="text-sm text-[#0B2545]/90 mt-0.5">
                  Reference ID: <strong className="tabular-nums">{publishedRef}</strong>. Nearby NGOs can now view and claim your pickup.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('available-food')}
              className="px-4 py-2 rounded-lg bg-[#0F62FE] text-white text-xs font-semibold hover:bg-[#0A4EC4] whitespace-nowrap shrink-0 cursor-pointer"
            >
              View Listing
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex flex-col gap-6" noValidate>
          {/* Donor Info */}
          <section className="bg-white border border-[#B9D0EC] rounded-xl p-6">
            <h2 className="text-lg font-semibold text-[#0B2545]">Donor Information</h2>
            <p className="text-xs text-[#0B2545] mt-1 mb-4">
              For receiver security, your verified login account details (name, login email, and registered mobile number) are automatically shared after a receiver claims your donation.
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-[#0B2545]">Donor Name *</span>
                <input
                  type="text"
                  required
                  value={donorName}
                  onChange={(e) => setDonorName(e.target.value)}
                  placeholder="Enter donor name"
                  className="w-full rounded-lg border border-[#B9D0EC] bg-white px-3.5 py-2.5 text-sm text-[#0B2545] focus:outline-none focus:border-[#0F62FE]"
                />
              </label>
              <div className="md:col-span-2">
                <EmailOtpVerifier
                  email={donorEmail}
                  onEmailChange={(val) => {
                    setDonorEmail(val);
                    if (errorMsg) setErrorMsg('');
                  }}
                  purpose="food_donation"
                  accent="green"
                  firebaseUser={firebaseUser}
                  ensureSignedIn={async () => {
                    await signInWithGoogle('Food Donor');
                    return auth.currentUser;
                  }}
                  verification={donorEmailVerification}
                  onVerificationChange={setDonorEmailVerification}
                  label="Email Address * (OTP verification required)"
                />
              </div>
              <div className="flex flex-col gap-1.5 md:col-span-2">
                <span className="text-xs font-semibold text-[#0B2545]">Mobile Number *</span>
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                  <CountryCodeSelect
                    value={donorCountryCode}
                    onChange={(code) => {
                      setDonorCountryCode(code);
                      if (errorMsg) setErrorMsg('');
                    }}
                    ariaLabel="Donor mobile country code"
                    accent="green"
                    className="sm:col-span-5"
                  />
                  <input
                    type="tel"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    autoComplete="tel-national"
                    aria-label="Donor mobile number"
                    required
                    maxLength={activeDonorCountry.maxDigits}
                    value={donorMobile}
                    onKeyDown={handlePhoneKeyDown}
                    onChange={(e) => {
                      const digits = sanitizeDigits(e.target.value).slice(
                        0,
                        activeDonorCountry.maxDigits
                      );
                      setDonorMobile(digits);
                      if (errorMsg) setErrorMsg('');
                    }}
                    placeholder={activeDonorCountry.example}
                    className="sm:col-span-7 w-full rounded-lg border border-[#B9D0EC] bg-white px-3.5 py-2.5 text-sm text-[#0B2545] tabular-nums focus:outline-none focus:border-[#0F62FE]"
                  />
                </div>
                <p
                  className={`text-xs ${
                    donorPhoneLiveCheck
                      ? donorPhoneLiveCheck.valid
                        ? 'text-[#0B2545]'
                        : 'text-[#F42E79]'
                      : 'text-[#4A6587]'
                  }`}
                >
                  {donorPhoneLiveCheck
                    ? donorPhoneLiveCheck.valid
                      ? `Valid ${activeDonorCountry.name} number: ${donorPhoneLiveCheck.formatted}`
                      : donorPhoneLiveCheck.error
                    : `${activeDonorCountry.name} (${activeDonorCountry.dialCode}): ${
                        activeDonorCountry.minDigits === activeDonorCountry.maxDigits
                          ? `${activeDonorCountry.minDigits} digits`
                          : `${activeDonorCountry.minDigits}–${activeDonorCountry.maxDigits} digits`
                      }, digits only (e.g. ${activeDonorCountry.example})`}
                </p>
                {(firebaseUser?.phoneNumber || (profile?.phoneVerified && profile?.verifiedPhone)) && (
                  <p className="text-xs font-semibold text-[#0B2545] flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    Login Verified Mobile (shown to receivers):{' '}
                    {firebaseUser?.phoneNumber || profile?.verifiedPhone}
                  </p>
                )}
              </div>
            </div>
          </section>

          {/* Food Info */}
          <section className="bg-white border border-[#B9D0EC] rounded-xl p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <h2 className="text-lg font-semibold text-[#0B2545]">Food Information</h2>
              <span className="text-xs font-medium text-[#F42E79]">Expiry date and time required</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-[#0B2545]">Food Category *</span>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as FoodCategory)}
                  className="w-full rounded-lg border border-[#B9D0EC] bg-white px-3.5 py-2.5 text-sm text-[#0B2545]"
                >
                  <option>Cooked Meals</option>
                  <option>Rice and Grains</option>
                  <option>Fruits</option>
                  <option>Vegetables</option>
                  <option>Bakery Items</option>
                  <option>Packaged Food</option>
                  <option>Other</option>
                </select>
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-[#0B2545]">Food Name / Description *</span>
                <input
                  type="text"
                  required
                  placeholder="e.g. Veg Pulao, Dal Tadka & Chapati"
                  value={foodName}
                  onChange={(e) => setFoodName(e.target.value)}
                  className="w-full rounded-lg border border-[#B9D0EC] bg-white px-3.5 py-2.5 text-sm text-[#0B2545]"
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold text-[#0B2545]">Quantity *</span>
                  <input
                    type="number"
                    min="1"
                    required
                    placeholder="80"
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    className="w-full rounded-lg border border-[#B9D0EC] bg-white px-3.5 py-2.5 text-sm text-[#0B2545] tabular-nums"
                  />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold text-[#0B2545]">Unit *</span>
                  <select
                    value={unit}
                    onChange={(e) => setUnit(e.target.value as FoodUnit)}
                    className="w-full rounded-lg border border-[#B9D0EC] bg-white px-3.5 py-2.5 text-sm text-[#0B2545]"
                  >
                    <option>Meals / Servings</option>
                    <option>Kilograms (kg)</option>
                    <option>Packets</option>
                    <option>Boxes</option>
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold text-[#0B2545]">Diet Type *</span>
                  <select
                    value={dietType}
                    onChange={(e) => setDietType(e.target.value as DietType)}
                    className="w-full rounded-lg border border-[#B9D0EC] bg-white px-3.5 py-2.5 text-sm text-[#0B2545]"
                  >
                    <option>Vegetarian</option>
                    <option>Non-Vegetarian</option>
                    <option>Vegan</option>
                  </select>
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold text-[#0B2545]">Food Condition *</span>
                  <select
                    value={condition}
                    onChange={(e) => setCondition(e.target.value as FoodCondition)}
                    className="w-full rounded-lg border border-[#B9D0EC] bg-white px-3.5 py-2.5 text-sm text-[#0B2545]"
                  >
                    <option>Freshly Prepared</option>
                    <option>Refrigerated</option>
                    <option>Sealed / Packaged</option>
                  </select>
                </label>
              </div>

              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-[#0B2545]">Preparation Date &amp; Time *</span>
                <input
                  type="datetime-local"
                  value={preparedAt}
                  onChange={(e) => setPreparedAt(e.target.value)}
                  className="w-full rounded-lg border border-[#B9D0EC] bg-white px-3.5 py-2.5 text-sm text-[#0B2545] tabular-nums"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-[#F42E79]">Food Expiry Date &amp; Time *</span>
                <input
                  type="datetime-local"
                  required
                  value={expiryAt}
                  onChange={(e) => setExpiryAt(e.target.value)}
                  className="w-full rounded-lg border border-[#F42E79]/50 bg-[#F0F7FF]/30 px-3.5 py-2.5 text-sm text-[#0B2545] tabular-nums"
                />
              </label>
            </div>
            <label className="flex flex-col gap-1.5 mt-4">
              <span className="text-xs font-semibold text-[#0B2545]">Additional Details (Optional)</span>
              <textarea
                rows={2}
                placeholder="Allergen info, container return instructions, or gate entry notes..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full rounded-lg border border-[#B9D0EC] bg-white px-3.5 py-2.5 text-sm text-[#0B2545]"
              />
            </label>
          </section>

          {/* Food Image Upload */}
          <section className="bg-white border border-[#B9D0EC] rounded-xl p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="text-lg font-semibold text-[#0B2545]">Food Image *</h2>
                <p className="text-xs text-[#4A6587] mt-0.5">
                  Upload a clear photo of the food so NGOs can quickly assess quantity and packaging.
                </p>
              </div>
              <span className="text-xs font-medium text-[#4A6587]">JPG, PNG, or WebP</span>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/*"
              onChange={handleFileChange}
              className="sr-only"
              aria-label="Upload food image"
            />

            {!foodImageDataUrl ? (
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    fileInputRef.current?.click();
                  }
                }}
                className={`rounded-xl border-2 border-dashed p-8 flex flex-col items-center justify-center gap-3 text-center cursor-pointer transition-colors ${
                  dragActive
                    ? 'border-[#0F62FE] bg-[#F0F7FF]/60'
                    : 'border-[#8FC0FA] bg-[#F0F7FF] hover:border-[#0F62FE] hover:bg-[#ECF4FF]/30'
                }`}
              >
                <div className="w-12 h-12 rounded-full bg-[#F0F7FF] text-[#0B2545] flex items-center justify-center">
                  <ImagePlus className="w-6 h-6" aria-hidden="true" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-[#0B2545]">
                    {imageBusy ? 'Processing image...' : 'Click to upload food photo or drag & drop'}
                  </p>
                  <p className="text-xs text-[#4A6587] mt-1">
                    Images are automatically optimized for fast loading (up to 10 MB source).
                  </p>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-[#B9D0EC] bg-[#F0F7FF] p-4 flex flex-col sm:flex-row items-start sm:items-center gap-4">
                <img
                  src={foodImageDataUrl}
                  alt="Uploaded food preview"
                  className="w-full sm:w-44 h-36 object-cover rounded-lg border border-[#B9D0EC] shrink-0"
                />
                <div className="flex-1 min-w-0 flex flex-col gap-1.5">
                  <p className="text-sm font-semibold text-[#0B2545] truncate">{foodImageName}</p>
                  <p className="text-xs text-[#0B2545] font-medium tabular-nums">
                    Ready to publish · Optimized size ~{foodImageKB} KB
                  </p>
                  <div className="flex flex-wrap gap-2.5 mt-2">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#B9D0EC] bg-white text-xs font-semibold text-[#0B2545] hover:bg-[#ECF4FF] cursor-pointer whitespace-nowrap"
                    >
                      <ImagePlus className="w-3.5 h-3.5" aria-hidden="true" />
                      Replace Image
                    </button>
                    <button
                      type="button"
                      onClick={handleClearImage}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#FBCFE8] bg-white text-xs font-semibold text-[#F42E79] hover:bg-[#ECF4FF] cursor-pointer whitespace-nowrap"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      Remove
                    </button>
                  </div>
                </div>
              </div>
            )}

            {imageError && (
              <p role="alert" className="text-xs font-medium text-[#F42E79] mt-2.5">
                {imageError}
              </p>
            )}
          </section>

          {/* Location Info: Village, Mandal, District & PIN Code */}
          <section className="bg-white border border-[#B9D0EC] rounded-xl p-6">
            <h2 className="text-lg font-semibold text-[#0B2545] mb-4">Pickup Location</h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-4">
              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-[#0B2545]">Country *</span>
                <div
                  className="w-full rounded-lg border border-[#B9D0EC] bg-[#F0F7FF] px-3.5 py-2.5 text-sm text-[#0B2545] flex items-center justify-between gap-2"
                  aria-label="Locked pickup country"
                >
                  <span className="font-medium truncate">
                    {selectedCountryName || countryIso} ({countryIso})
                  </span>
                  <Lock className="w-3.5 h-3.5 text-[#4A6587] shrink-0" aria-hidden="true" />
                </div>
                <span className="text-xs text-[#4A6587]">
                  Scoped to your profile country so donations remain within your region.
                </span>
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-[#0B2545]">State / Province *</span>
                {stateOptions.length > 0 ? (
                  <SearchableSelect
                    options={stateOptions}
                    value={stateIso}
                    onChange={(nextStateIso) => {
                      setStateIso(nextStateIso);
                      setDistrict('');
                    }}
                    placeholder={`Select state in ${selectedCountryName || 'country'}...`}
                    searchPlaceholder={`Search states in ${selectedCountryName || 'country'}...`}
                    ariaLabel="Pickup state or province"
                    emptyText={`No matching states in ${selectedCountryName || 'country'}`}
                  />
                ) : (
                  <input
                    type="text"
                    required
                    placeholder="Enter region or state"
                    value={stateManual}
                    onChange={(e) => setStateManual(e.target.value)}
                    className="w-full rounded-lg border border-[#B9D0EC] bg-white px-3.5 py-2.5 text-sm text-[#0B2545]"
                  />
                )}
                {stateOptions.length > 0 && (
                  <span className="text-xs text-[#4A6587] tabular-nums">
                    {stateOptions.length} states &amp; territories in {selectedCountryName}
                  </span>
                )}
              </div>

              <div className="flex flex-col gap-1.5 sm:col-span-2 lg:col-span-1">
                <span className="text-xs font-semibold text-[#0B2545]">District *</span>
                {stateOptions.length > 0 && !stateIso ? (
                  <SearchableSelect
                    options={[]}
                    value=""
                    onChange={() => {}}
                    disabled
                    placeholder="Select a state first..."
                    ariaLabel="Pickup district"
                  />
                ) : districtOptions.length > 0 ? (
                  <SearchableSelect
                    options={districtOptions}
                    value={district}
                    onChange={setDistrict}
                    placeholder={`Select district in ${selectedStateName}...`}
                    searchPlaceholder={`Search districts in ${selectedStateName}...`}
                    ariaLabel="Pickup district"
                    emptyText={`No matching districts in ${selectedStateName}`}
                  />
                ) : (
                  <input
                    type="text"
                    required
                    placeholder="Enter district name"
                    value={district}
                    onChange={(e) => setDistrict(e.target.value)}
                    className="w-full rounded-lg border border-[#B9D0EC] bg-white px-3.5 py-2.5 text-sm text-[#0B2545]"
                  />
                )}
                {districtOptions.length > 0 && (
                  <span className="text-xs text-[#4A6587] tabular-nums">
                    {districtOptions.length}{' '}
                    {countryIso === 'IN' ? 'districts' : 'districts / cities'} in {selectedStateName}
                  </span>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-4">
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-[#0B2545]">Village *</span>
                <input
                  type="text"
                  required
                  placeholder="e.g. Madhapur"
                  value={village}
                  onChange={(e) => setVillage(e.target.value)}
                  className="w-full rounded-lg border border-[#B9D0EC] bg-white px-3.5 py-2.5 text-sm text-[#0B2545]"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-[#0B2545]">Mandal *</span>
                <input
                  type="text"
                  required
                  placeholder="e.g. Serilingampally"
                  value={mandal}
                  onChange={(e) => setMandal(e.target.value)}
                  className="w-full rounded-lg border border-[#B9D0EC] bg-white px-3.5 py-2.5 text-sm text-[#0B2545]"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-[#0B2545]">PIN Code *</span>
                <input
                  type="text"
                  inputMode="numeric"
                  required
                  maxLength={10}
                  placeholder="e.g. 500081"
                  value={pincode}
                  onChange={(e) => setPincode(e.target.value.replace(/\D/g, '').slice(0, 10))}
                  className="w-full rounded-lg border border-[#B9D0EC] bg-white px-3.5 py-2.5 text-sm text-[#0B2545] tabular-nums"
                />
              </label>
            </div>
          </section>

          {/* Guidelines & Submit */}
          <div className="bg-[#F0F7FF] border border-[#B9D0EC] rounded-xl p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <ShieldCheck className="w-5 h-5 text-[#0B2545] shrink-0 mt-0.5" aria-hidden="true" />
              <p className="text-xs text-[#0B2545] leading-relaxed">
                Food Donation Guidelines: Ensure food is hygienically packed, unspoiled, and safe for consumption before the listed expiry time. Full contact details stay private until an NGO requests pickup.
              </p>
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="px-6 py-3 rounded-lg bg-[#0F62FE] text-white text-sm font-semibold hover:bg-[#0A4EC4] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              {submitting ? 'Publishing...' : 'Submit Donation'}
            </button>
          </div>

          {errorMsg && (
            <p role="alert" className="text-sm text-[#F42E79] font-medium">
              {errorMsg}
            </p>
          )}
        </form>
      </main>
    </div>
  );
}
