import { useEffect, useState, type FormEvent } from 'react';
import { ArrowLeft, CheckCircle2, Lock, ShieldCheck, X } from 'lucide-react';
import { useFoodShare } from '../context/FoodShareContext';
import { getInitials } from '../lib/format';
import { CountryCodeSelect } from '../components/CountryCodeSelect';
import { NotificationBell } from '../components/NotificationBell';
import { BrandLogo } from '../components/BrandLogo';
import {
  COUNTRY_DIAL_OPTIONS,
  handlePhoneKeyDown,
  sanitizeDigits,
  splitFormattedPhone,
  validateEmailAddress,
  validatePhoneForCountry,
} from '../lib/phone';
import type { RoutePath, UserType } from '../types';

interface LoginPageProps {
  onNavigate: (route: RoutePath) => void;
  onAuthComplete?: () => void;
  redirectNotice?: string;
}

function GoogleIcon() {
  return (
    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#FFFFFF"
        d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81Z"
      />
    </svg>
  );
}

export function LoginPage({ onNavigate, onAuthComplete, redirectNotice }: LoginPageProps) {
  const {
    firebaseUser,
    profile,
    adminLock,
    isAdmin,
    isPhoneVerified,
    signInWithGoogle,
    updateMemberProfile,
    claimFirstAdmin,
    signOutUser,
    countryCode: appCountryCode,
    currency: appCurrency,
    setCountryCode: setAppCountryCode,
  } = useFoodShare();

  // Community Member form state
  const [userName, setUserName] = useState('');
  const [countryCode, setCountryCode] = useState(() => appCountryCode || 'IN');
  const [mobileNumber, setMobileNumber] = useState('');
  const [emailId, setEmailId] = useState('');
  const [selectedType, setSelectedType] = useState<UserType>('Food Donor');
  const [memberError, setMemberError] = useState('');
  const [memberBusy, setMemberBusy] = useState(false);

  // Profile edit state
  const [editName, setEditName] = useState('');
  const [editCountryCode, setEditCountryCode] = useState('IN');
  const [editMobile, setEditMobile] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editType, setEditType] = useState<UserType>('Food Donor');
  const [profileError, setProfileError] = useState('');
  const [savedNotice, setSavedNotice] = useState('');
  const [profileBusy, setProfileBusy] = useState(false);

  // Administrator bottom-link modal state
  const [adminModalOpen, setAdminModalOpen] = useState(false);
  const [adminName, setAdminName] = useState('');
  const [adminCountryCode, setAdminCountryCode] = useState(() => appCountryCode || 'IN');
  const [adminMobile, setAdminMobile] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminError, setAdminError] = useState('');
  const [adminBusy, setAdminBusy] = useState(false);

  const activeCountry =
    COUNTRY_DIAL_OPTIONS.find((c) => c.code === countryCode) || COUNTRY_DIAL_OPTIONS[0];
  const activeEditCountry =
    COUNTRY_DIAL_OPTIONS.find((c) => c.code === editCountryCode) || COUNTRY_DIAL_OPTIONS[0];
  const activeAdminCountry =
    COUNTRY_DIAL_OPTIONS.find((c) => c.code === adminCountryCode) || COUNTRY_DIAL_OPTIONS[0];

  useEffect(() => {
    if (!profile) return;
    setEditName(profile.name || '');
    setEditEmail(profile.email || '');
    setEditType(profile.userType || 'Food Donor');
    const parsed = splitFormattedPhone(profile.phone, appCountryCode);
    setEditCountryCode(parsed.countryCode);
    setEditMobile(parsed.localNumber);
  }, [profile, appCountryCode]);

  const phoneLiveCheck = mobileNumber.trim()
    ? validatePhoneForCountry(countryCode, mobileNumber)
    : null;

  const editPhoneLiveCheck = editMobile.trim()
    ? validatePhoneForCountry(editCountryCode, editMobile)
    : null;

  const adminPhoneLiveCheck = adminMobile.trim()
    ? validatePhoneForCountry(adminCountryCode, adminMobile)
    : null;

  const handleMemberContinueWithGoogle = async (e: FormEvent) => {
    e.preventDefault();
    setMemberError('');

    const cleanName = userName.trim();
    if (cleanName.length < 2) {
      setMemberError('Please enter your User Name (at least 2 characters).');
      return;
    }

    const phoneResult = validatePhoneForCountry(countryCode, mobileNumber);
    if (!phoneResult.valid) {
      setMemberError(phoneResult.error || 'Please enter a valid mobile number for your country.');
      return;
    }

    const cleanEmail = emailId.trim();
    if (!validateEmailAddress(cleanEmail)) {
      setMemberError('Please enter a valid Email ID.');
      return;
    }

    setMemberBusy(true);
    try {
      setAppCountryCode(countryCode);
      await signInWithGoogle(selectedType, {
        name: cleanName,
        phone: phoneResult.formatted,
        email: cleanEmail,
        countryCode,
      });
      if (onAuthComplete) {
        onAuthComplete();
      } else {
        onNavigate('dashboard');
      }
    } catch (err) {
      setMemberError(err instanceof Error ? err.message : 'Unable to continue with Google.');
    } finally {
      setMemberBusy(false);
    }
  };

  const handleAdminSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAdminError('');

    const cleanAdminName = adminName.trim();
    if (cleanAdminName.length < 2) {
      setAdminError('Please enter your Administrator Name (at least 2 characters).');
      return;
    }

    const adminPhoneResult = validatePhoneForCountry(adminCountryCode, adminMobile);
    if (!adminPhoneResult.valid) {
      setAdminError(
        adminPhoneResult.error || 'Please enter a valid mobile number for the selected country.'
      );
      return;
    }

    const cleanAdminEmail = adminEmail.trim();
    if (!validateEmailAddress(cleanAdminEmail)) {
      setAdminError('Please enter a valid Administrator Email ID.');
      return;
    }

    setAdminBusy(true);
    try {
      setAppCountryCode(adminCountryCode);
      await claimFirstAdmin({
        name: cleanAdminName,
        phone: adminPhoneResult.formatted,
        email: cleanAdminEmail,
        countryCode: adminCountryCode,
      });
      setAdminModalOpen(false);
      setAdminName('');
      setAdminMobile('');
      setAdminEmail('');
      if (onAuthComplete) {
        onAuthComplete();
      } else {
        onNavigate('admin');
      }
    } catch (err) {
      setAdminError(
        err instanceof Error
          ? err.message
          : 'Access denied. Only the registered administrator Google account can sign in.'
      );
    } finally {
      setAdminBusy(false);
    }
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setSavedNotice('');
    setProfileError('');

    const cleanName = editName.trim();
    if (cleanName.length < 2) {
      setProfileError('User Name must be at least 2 characters.');
      return;
    }

    let formattedPhone: string | undefined;
    if (editMobile.trim()) {
      const phoneResult = validatePhoneForCountry(editCountryCode, editMobile);
      if (!phoneResult.valid) {
        setProfileError(
          phoneResult.error || 'Please enter a valid mobile number for the selected country.'
        );
        return;
      }
      formattedPhone = phoneResult.formatted;
    }

    const cleanEmail = editEmail.trim();
    if (!validateEmailAddress(cleanEmail)) {
      setProfileError('Please enter a valid Email ID.');
      return;
    }

    setProfileBusy(true);
    try {
      await updateMemberProfile(cleanName, editType, {
        phone: formattedPhone,
        email: cleanEmail,
        countryCode: editCountryCode,
      });
      setAppCountryCode(editCountryCode);
      setSavedNotice(`Profile updated. Active currency: ${appCurrency.code}.`);
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : 'Could not update profile.');
    } finally {
      setProfileBusy(false);
    }
  };

  const openAdminModal = () => {
    setAdminError('');
    setAdminModalOpen(true);
  };

  return (
    <div className="min-h-screen flex flex-col text-[#0B2545]">
      {/* Header */}
      <header className="sticky top-0 z-30 bg-white border-b border-[#B9D0EC]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => onNavigate('dashboard')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#B9D0EC] bg-white text-[#0B2545] text-xs font-semibold hover:bg-[#ECF4FF] cursor-pointer whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              Back
            </button>
            <button
              type="button"
              onClick={() => onNavigate('dashboard')}
              className="text-lg font-bold tracking-tight text-[#0B2545] cursor-pointer whitespace-nowrap shrink-0"
            >
              <span className="inline-flex items-center gap-2"><BrandLogo className="w-7 h-7" /><span>Food-Fund Donation</span></span>
            </button>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <NotificationBell onNavigate={onNavigate} />
            <button
              type="button"
              onClick={() => onNavigate('dashboard')}
              className="text-sm font-semibold text-[#0B2545] hover:text-[#0B2545] cursor-pointer whitespace-nowrap shrink-0"
            >
              Home
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      {!firebaseUser ? (
        <main className="flex-1 w-full flex flex-col justify-center px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
          {/* Full-screen centered Community Member Side */}
          <section className="ff-reveal w-full max-w-2xl mx-auto bg-white border border-[#D6E4F5] rounded-2xl p-6 sm:p-10 flex flex-col gap-7">
            {redirectNotice && (
              <div
                role="status"
                className="rounded-xl border border-[#FBCFE8] bg-[#F0F7FF] px-4 py-3 flex items-start gap-2.5 text-sm text-[#0B2545]"
              >
                <Lock className="w-4 h-4 shrink-0 mt-0.5 text-[#F42E79]" aria-hidden="true" />
                <span className="leading-relaxed font-medium">{redirectNotice}</span>
              </div>
            )}
            <div className="border-b border-[#D6E4F5] pb-5">
              <p className="text-xs font-semibold text-[#0B2545] tracking-wide">
                Account Sign In
              </p>
              <h1 className="text-3xl font-bold tracking-tight text-[#0B2545] mt-1.5">
                Welcome to Food-Fund Donation
              </h1>
              <p className="text-sm text-[#28466E] mt-1.5 leading-relaxed">
                Enter your details below and continue with Google to donate surplus food, claim listings, or request medical aid.
              </p>
            </div>

            <form onSubmit={handleMemberContinueWithGoogle} className="flex flex-col gap-5" noValidate>
              {/* User Name */}
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-[#0B2545]">User Name</span>
                <input
                  type="text"
                  autoComplete="name"
                  required
                  placeholder="Enter your full name"
                  value={userName}
                  onChange={(e) => {
                    setUserName(e.target.value);
                    if (memberError) setMemberError('');
                  }}
                  className="w-full rounded-lg border border-[#B9D0EC] bg-white px-3.5 py-2.5 text-sm text-[#0B2545] focus:outline-none focus:border-[#0F62FE]"
                />
              </label>

              {/* Mobile Number with Country Selector */}
              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-[#0B2545]">
                  Mobile Number
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                  <CountryCodeSelect
                    value={countryCode}
                    onChange={(code) => {
                      setCountryCode(code);
                      if (memberError) setMemberError('');
                    }}
                    ariaLabel="Country code"
                    accent="green"
                    className="sm:col-span-5"
                  />
                  <input
                    type="tel"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    autoComplete="tel-national"
                    aria-label="Mobile number"
                    required
                    maxLength={activeCountry.maxDigits}
                    placeholder={activeCountry.example}
                    value={mobileNumber}
                    onKeyDown={handlePhoneKeyDown}
                    onChange={(e) => {
                      const digits = sanitizeDigits(e.target.value).slice(0, activeCountry.maxDigits);
                      setMobileNumber(digits);
                      if (memberError) setMemberError('');
                    }}
                    className="sm:col-span-7 rounded-lg border border-[#B9D0EC] bg-white px-3.5 py-2.5 text-sm text-[#0B2545] tabular-nums focus:outline-none focus:border-[#0F62FE]"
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
                      ? `Valid ${activeCountry.name} number: ${phoneLiveCheck.formatted}`
                      : phoneLiveCheck.error
                    : `${activeCountry.name} (${activeCountry.dialCode}): ${
                        activeCountry.minDigits === activeCountry.maxDigits
                          ? `${activeCountry.minDigits} digits`
                          : `${activeCountry.minDigits}–${activeCountry.maxDigits} digits`
                      }, e.g. ${activeCountry.example}`}
                </p>
              </div>

              {/* Email ID & Account Type */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold text-[#0B2545]">Email ID</span>
                  <input
                    type="email"
                    autoComplete="email"
                    required
                    placeholder="you@example.com"
                    value={emailId}
                    onChange={(e) => {
                      setEmailId(e.target.value);
                      if (memberError) setMemberError('');
                    }}
                    className="w-full rounded-lg border border-[#B9D0EC] bg-white px-3.5 py-2.5 text-sm text-[#0B2545] focus:outline-none focus:border-[#0F62FE]"
                  />
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold text-[#0B2545]">Account Type</span>
                  <select
                    value={selectedType}
                    onChange={(e) => setSelectedType(e.target.value as UserType)}
                    className="w-full rounded-lg border border-[#B9D0EC] bg-white px-3.5 py-2.5 text-sm text-[#0B2545] focus:outline-none focus:border-[#0F62FE]"
                  >
                    <option value="Food Donor">Food Donor</option>
                    <option value="NGO / Orphanage">NGO / Orphanage</option>
                    <option value="Medical Aid Applicant">Medical Aid Applicant</option>
                    <option value="Financial Donor">Financial Donor</option>
                    <option value="Fund / Fund User">Fund / Fund User</option>
                  </select>
                </label>
              </div>

              {memberError && (
                <p role="alert" className="text-xs font-medium text-[#F42E79]">
                  {memberError}
                </p>
              )}

              <button
                type="submit"
                disabled={memberBusy}
                className="w-full inline-flex items-center justify-center gap-2.5 px-5 py-3.5 rounded-lg bg-[#0F62FE] text-white text-sm font-semibold hover:bg-[#0A4EC4] transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap mt-1"
              >
                <GoogleIcon />
                {memberBusy ? 'Connecting to Google...' : 'Continue with Google'}
              </button>

              <p className="text-xs text-[#28466E] text-center leading-relaxed">
                Verified Google Sign-In protects donor pickup contacts and medical documents.
              </p>
            </form>
          </section>
        </main>
      ) : (
        /* Signed-In Profile View */
        <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-10">
          <section className="flex flex-col gap-8">
            <div className="bg-white border border-[#B9D0EC] rounded-xl p-6 lg:p-8 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-full bg-[#F0F7FF] text-[#0B2545] flex items-center justify-center text-sm font-bold shrink-0">
                  {getInitials(profile?.name || 'FS')}
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                    <h1 className="text-2xl font-bold text-[#0B2545] mr-1">
                      {profile?.name || 'Community Member'}
                    </h1>
                    <span className={isAdmin ? 'text-[#F42E79]' : 'text-[#0B2545]'}>
                      {isAdmin ? 'Administrator' : profile?.userType || 'Community Member'}
                    </span>
                  </div>
                  <p className="text-sm text-[#4A6587] mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span>{profile?.email}</span>
                    {(firebaseUser.phoneNumber || profile?.phone) && (
                      <span className="tabular-nums text-[#0B2545]">
                        {firebaseUser.phoneNumber || profile?.phone}
                      </span>
                    )}
                    {(profile?.phoneVerified || isPhoneVerified) && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#0B2545]">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        Mobile OTP Verified
                      </span>
                    )}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => onNavigate('dashboard')}
                  className="px-4 py-2 rounded-lg border border-[#B9D0EC] bg-white text-[#0B2545] text-xs font-semibold hover:bg-[#ECF4FF] cursor-pointer whitespace-nowrap"
                >
                  Go to Home
                </button>
                <button
                  type="button"
                  onClick={() => void signOutUser()}
                  className="px-4 py-2 rounded-lg bg-[#F42E79] text-white text-xs font-semibold hover:opacity-90 cursor-pointer whitespace-nowrap"
                >
                  Sign Out
                </button>
              </div>
            </div>

            {/* Admin-Only Banner */}
            {isAdmin && (
              <div className="bg-[#0B2545] text-white rounded-xl p-6 lg:p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
                <div className="flex flex-col gap-1.5">
                  <p className="text-xs font-semibold text-[#F42E79]">
                    Claimed as Administrator
                  </p>
                  <h2 className="text-2xl font-bold text-white">Verify Fund Request Page</h2>
                  <p className="text-sm text-[#BFDBFE] max-w-2xl leading-relaxed">
                    Inspect submitted medical certificates, hospital estimates, and UPI QR codes, then approve or reject requests before they appear publicly.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('admin')}
                  className="px-5 py-3 rounded-lg bg-[#F42E79] text-white text-sm font-semibold hover:bg-[#D11D64] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Verify Fund Request
                </button>
              </div>
            )}

            {/* Update Member Profile Form */}
            <form
              onSubmit={handleSaveProfile}
              className="bg-white border border-[#B9D0EC] rounded-xl p-6 flex flex-col gap-5"
              noValidate
            >
              <h2 className="text-base font-bold text-[#0B2545]">Profile &amp; Contact Details</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold text-[#0B2545]">User Name</span>
                  <input
                    type="text"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full rounded-lg border border-[#B9D0EC] bg-white px-3.5 py-2 text-sm text-[#0B2545]"
                  />
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold text-[#0B2545]">Primary Account Type</span>
                  <select
                    value={editType}
                    onChange={(e) => setEditType(e.target.value as UserType)}
                    className="w-full rounded-lg border border-[#B9D0EC] bg-white px-3.5 py-2 text-sm text-[#0B2545]"
                  >
                    <option value="Food Donor">Food Donor</option>
                    <option value="NGO / Orphanage">NGO / Orphanage</option>
                    <option value="Medical Aid Applicant">Medical Aid Applicant</option>
                    <option value="Financial Donor">Financial Donor</option>
                    <option value="Fund / Fund User">Fund / Fund User</option>
                  </select>
                </label>

                <div className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold text-[#0B2545]">Mobile Number</span>
                  <div className="grid grid-cols-12 gap-2">
                    <CountryCodeSelect
                      value={editCountryCode}
                      onChange={setEditCountryCode}
                      ariaLabel="Edit country code"
                      accent="green"
                      compact
                      className="col-span-5"
                    />
                    <input
                      type="tel"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      aria-label="Edit mobile number"
                      maxLength={activeEditCountry.maxDigits}
                      placeholder={activeEditCountry.example}
                      value={editMobile}
                      onKeyDown={handlePhoneKeyDown}
                      onChange={(e) =>
                        setEditMobile(sanitizeDigits(e.target.value).slice(0, activeEditCountry.maxDigits))
                      }
                      className="col-span-7 rounded-lg border border-[#B9D0EC] bg-white px-3.5 py-2 text-sm text-[#0B2545] tabular-nums"
                    />
                  </div>
                  {editPhoneLiveCheck && !editPhoneLiveCheck.valid && (
                    <span className="text-xs text-[#F42E79]">{editPhoneLiveCheck.error}</span>
                  )}
                </div>

                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold text-[#0B2545]">Email ID</span>
                  <input
                    type="email"
                    value={editEmail}
                    onChange={(e) => setEditEmail(e.target.value)}
                    className="w-full rounded-lg border border-[#B9D0EC] bg-white px-3.5 py-2 text-sm text-[#0B2545]"
                  />
                </label>
              </div>

              {profileError && (
                <p role="alert" className="text-xs font-medium text-[#F42E79]">
                  {profileError}
                </p>
              )}

              <div className="flex items-center gap-3">
                <button
                  type="submit"
                  disabled={profileBusy}
                  className="px-4 py-2 rounded-lg bg-[#0F62FE] text-white text-xs font-semibold hover:bg-[#0A4EC4] cursor-pointer whitespace-nowrap disabled:opacity-60"
                >
                  {profileBusy ? 'Saving...' : 'Save Profile'}
                </button>
                {savedNotice && <span className="text-xs font-semibold text-[#0B2545]">{savedNotice}</span>}
              </div>
            </form>

            {/* Quick Modules */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="bg-[#F0F7FF] border border-[#B9D0EC] rounded-xl p-6 flex flex-col justify-between gap-4">
                <div>
                  <h2 className="text-lg font-bold text-[#0B2545]">Food Module</h2>
                  <p className="text-sm text-[#0B2545]/90 mt-1">
                    Donate surplus food or browse available food listings nearby.
                  </p>
                </div>
                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => onNavigate('donate-food')}
                    className="px-4 py-2 rounded-lg bg-[#0F62FE] text-white text-xs font-semibold hover:bg-[#0A4EC4] cursor-pointer whitespace-nowrap"
                  >
                    Donate Excess Food
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('available-food')}
                    className="px-4 py-2 rounded-lg bg-white border border-[#B9D0EC] text-[#0B2545] text-xs font-semibold hover:bg-[#ECF4FF] cursor-pointer whitespace-nowrap"
                  >
                    Browse Food Module
                  </button>
                </div>
              </div>

              <div className="bg-[#F0F7FF] border border-[#F9A8D4] rounded-xl p-6 flex flex-col justify-between gap-4">
                <div>
                  <h2 className="text-lg font-bold text-[#0B2545]">Fund Module</h2>
                  <p className="text-sm text-[#0B2545]/90 mt-1">
                    Contribute to verified medical cases or submit a new fund request.
                  </p>
                </div>
                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => onNavigate('fund-dashboard')}
                    className="px-4 py-2 rounded-lg bg-[#F42E79] text-white text-xs font-semibold hover:bg-[#D11D64] hover:text-white cursor-pointer whitespace-nowrap"
                  >
                    View Verified Cases
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('request-fund')}
                    className="px-4 py-2 rounded-lg bg-white border border-[#B9D0EC] text-[#0B2545] text-xs font-semibold hover:bg-[#ECF4FF] cursor-pointer whitespace-nowrap"
                  >
                    Request Medical Aid
                  </button>
                </div>
              </div>
            </div>
          </section>
        </main>
      )}

      {/* Subtle Bottom Administrator Access Link */}
      <footer className="bg-white border-t border-[#B9D0EC] py-4 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs">
          <button
            type="button"
            onClick={openAdminModal}
            className="inline-flex items-center gap-1.5 font-semibold text-[#0B2545] hover:text-[#0B2545] underline underline-offset-4 cursor-pointer whitespace-nowrap"
          >
            {adminLock ? (
              <Lock className="w-3.5 h-3.5 text-[#F42E79]" aria-hidden="true" />
            ) : (
              <ShieldCheck className="w-3.5 h-3.5 text-[#0B2545]" aria-hidden="true" />
            )}
            Administrator Access
          </button>
          <span className="text-[#647C99]" aria-hidden="true">
            |
          </span>
          {adminLock ? (
            <span className="text-[#0B2545]">
              <strong className="font-semibold text-[#F42E79]">Claimed as Administrator</strong>
              {' · '}
              {adminLock.adminName}
            </span>
          ) : (
            <span className="font-semibold text-[#F42E79]">Unclaimed</span>
          )}
        </div>
      </footer>

      {/* Administrator Claim / Same-Account Sign-In Modal */}
      {adminModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B2545]/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="admin-modal-title"
          onClick={() => setAdminModalOpen(false)}
        >
          <div
            className="w-full max-w-md bg-white border border-[#B9D0EC] rounded-2xl p-6 sm:p-7 flex flex-col gap-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-[#0F62FE] text-white flex items-center justify-center shrink-0">
                  {adminLock ? (
                    <Lock className="w-5 h-5" aria-hidden="true" />
                  ) : (
                    <ShieldCheck className="w-5 h-5" aria-hidden="true" />
                  )}
                </div>
                <div>
                  <h2 id="admin-modal-title" className="text-lg font-bold text-[#0B2545]">
                    {adminLock ? 'Administrator Sign In' : 'Claim First Admin Account'}
                  </h2>
                  <p
                    className={`text-xs font-semibold ${
                      adminLock ? 'text-[#F42E79]' : 'text-[#F42E79]'
                    }`}
                  >
                    {adminLock ? 'Claimed as Administrator' : 'Currently Unclaimed'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close administrator modal"
                onClick={() => setAdminModalOpen(false)}
                className="p-1.5 rounded-lg text-[#4A6587] hover:bg-[#ECF4FF] hover:text-[#0B2545] cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <p className="text-xs text-[#0B2545] leading-relaxed bg-[#F0F7FF] rounded-lg p-3.5">
              {adminLock
                ? `Claimed as Administrator by ${adminLock.adminName}. Even when signed off, this portal stays claimed. To log back in as Administrator, you must use the exact same Google account used during the first administrator login.`
                : 'The first Google account to sign in here will be permanently marked as Claimed as Administrator for Food-Fund Donation.'}
            </p>

            <form onSubmit={handleAdminSubmit} className="flex flex-col gap-4" noValidate>
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-[#0B2545]">
                  Administrator Name
                </span>
                <input
                  type="text"
                  autoComplete="name"
                  required
                  placeholder="Enter administrator name"
                  value={adminName}
                  onChange={(e) => {
                    setAdminName(e.target.value);
                    if (adminError) setAdminError('');
                  }}
                  className="w-full rounded-lg border border-[#B9D0EC] bg-white px-3.5 py-2.5 text-sm text-[#0B2545] focus:outline-none focus:border-[#0F62FE]"
                />
              </label>

              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-[#0B2545]">
                  Mobile Number
                </span>
                <div className="grid grid-cols-12 gap-2">
                  <CountryCodeSelect
                    value={adminCountryCode}
                    onChange={(code) => {
                      setAdminCountryCode(code);
                      if (adminError) setAdminError('');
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
                    maxLength={activeAdminCountry.maxDigits}
                    placeholder={activeAdminCountry.example}
                    value={adminMobile}
                    onKeyDown={handlePhoneKeyDown}
                    onChange={(e) => {
                      const digits = sanitizeDigits(e.target.value).slice(
                        0,
                        activeAdminCountry.maxDigits
                      );
                      setAdminMobile(digits);
                      if (adminError) setAdminError('');
                    }}
                    className="col-span-7 rounded-lg border border-[#B9D0EC] bg-white px-3.5 py-2.5 text-sm text-[#0B2545] tabular-nums focus:outline-none focus:border-[#0F62FE]"
                  />
                </div>
                <p
                  className={`text-xs ${
                    adminPhoneLiveCheck
                      ? adminPhoneLiveCheck.valid
                        ? 'text-[#0B2545]'
                        : 'text-[#F42E79]'
                      : 'text-[#4A6587]'
                  }`}
                >
                  {adminPhoneLiveCheck
                    ? adminPhoneLiveCheck.valid
                      ? `Valid ${activeAdminCountry.name} number: ${adminPhoneLiveCheck.formatted}`
                      : adminPhoneLiveCheck.error
                    : `${activeAdminCountry.name} (${activeAdminCountry.dialCode}): ${
                        activeAdminCountry.minDigits === activeAdminCountry.maxDigits
                          ? `${activeAdminCountry.minDigits} digits`
                          : `${activeAdminCountry.minDigits}–${activeAdminCountry.maxDigits} digits`
                      }, e.g. ${activeAdminCountry.example}`}
                </p>
              </div>

              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-[#0B2545]">
                  Email ID
                </span>
                <input
                  type="email"
                  autoComplete="email"
                  required
                  placeholder="admin@example.com"
                  value={adminEmail}
                  onChange={(e) => {
                    setAdminEmail(e.target.value);
                    if (adminError) setAdminError('');
                  }}
                  className="w-full rounded-lg border border-[#B9D0EC] bg-white px-3.5 py-2.5 text-sm text-[#0B2545] focus:outline-none focus:border-[#0F62FE]"
                />
              </label>

              {adminError && (
                <p role="alert" className="text-xs font-medium text-[#F42E79]">
                  {adminError}
                </p>
              )}

              <button
                type="submit"
                disabled={adminBusy}
                className="w-full inline-flex items-center justify-center gap-2.5 px-5 py-3 rounded-lg bg-[#0B357A] text-white text-sm font-semibold hover:bg-[#0B2545] transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
              >
                <GoogleIcon />
                {adminBusy
                  ? 'Verifying Google account...'
                  : adminLock
                  ? 'Continue with Google as Admin'
                  : 'Claim & Continue with Google'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
