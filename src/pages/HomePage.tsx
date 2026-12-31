import { useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  Leaf,
  Menu,
  SquarePlus,
  User,
  Utensils,
  X,
} from 'lucide-react';
import { useFoodShare } from '../context/FoodShareContext';
import { SafeImage } from '../components/SafeImage';
import { BrandLogo } from '../components/BrandLogo';
import { SkyWaveBackdrop } from '../components/SkyWaveBackdrop';
import { NotificationBell } from '../components/NotificationBell';
import foodBoxImg from '../assets/images/food_module_box_1798454983741.jpg';
import fundClipboardImg from '../assets/images/fund_module_clipboard_1798454983376.jpg';
import { FOOD_IMAGE_MAP, HERO_IMAGE } from '../data/seedData';
import {
  compareFoodByExpiryPriority,
  formatTimeRemainingShort,
  isNearExpiry,
  NEAR_EXPIRY_HOURS,
} from '../lib/format';
import type { RoutePath } from '../types';

interface HomePageProps {
  onNavigate: (route: RoutePath, param?: string) => void;
}

const FOOD_STEPS = [
  {
    num: '01',
    title: 'Log Excess Food',
    desc: 'Donor enters food category, quantity, preparation time, and expiry window.',
  },
  {
    num: '02',
    title: 'Pin Pickup Location',
    desc: 'Food-Fund Donation maps geodata so nearby NGOs can calculate distance and travel time.',
  },
  {
    num: '03',
    title: 'NGO Requests Pickup',
    desc: 'Verified orphanages and NGOs claim available food and unlock verified pickup contacts.',
  },
  {
    num: '04',
    title: 'Collect & Distribute',
    desc: 'Food is collected before expiry and distributed safely to local communities.',
  },
];

const FUND_STEPS = [
  {
    num: '01',
    title: 'Submit Medical Request',
    desc: 'Applicant provides diagnosis, hospital estimate, and viewable medical certificate images.',
  },
  {
    num: '02',
    title: 'Admin Verification',
    desc: 'Administrators inspect uploaded document images and QR details before approval.',
  },
  {
    num: '03',
    title: 'Public Dashboard',
    desc: 'Only approved cases appear on the donor dashboard with viewable proof and progress bars.',
  },
  {
    num: '04',
    title: 'Direct QR Donation',
    desc: 'Donors scan the verified UPI QR code and submit their transaction reference.',
  },
];

const FAQS = [
  {
    q: 'How are medical fund requests verified before appearing publicly?',
    a: 'Every applicant must upload a medical certificate, hospital estimate, and payment QR code or UPI ID. An administrator reviews all document images before approving the case for public visibility.',
  },
  {
    q: 'How quickly are food donations collected?',
    a: 'Each food listing highlights its preparation time and expiry window so nearby NGOs and orphanages can prioritize urgent pickups within hours.',
  },
];

export function HomePage({ onNavigate }: HomePageProps) {
  const { profile, isAdmin, foodDonations, approvedMedicalRequests, currency, formatAmount } = useFoodShare();
  const [flowTab, setFlowTab] = useState<'food' | 'fund'>('food');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [openFaq, setOpenFaq] = useState<number>(0);

  const featuredFoods = foodDonations
    .filter((f) => f.status === 'available' && f.quantity >= 5)
    .sort((a, b) => compareFoodByExpiryPriority(a, b, 'expiring'))
    .slice(0, 2);
  const featuredCases = approvedMedicalRequests.slice(0, 2);

  const totalFoodDonations = foodDonations.length;
  const totalMealsDistributed = foodDonations.reduce((sum, f) => {
    if (f.status === 'claimed' || f.status === 'collected') {
      return sum + (f.originalQuantity ?? f.quantity);
    }
    if (typeof f.originalQuantity === 'number' && f.originalQuantity > f.quantity) {
      return sum + (f.originalQuantity - f.quantity);
    }
    return sum;
  }, 0);
  const totalMedicalCases = approvedMedicalRequests.length;
  const totalFundsContributed = approvedMedicalRequests.reduce(
    (sum, med) => sum + Math.max(0, med.raisedAmount || 0),
    0
  );

  const scrollToSection = (id: string) => {
    setMobileMenuOpen(false);
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F0F7FF] text-[#0B2545]">
      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-30 bg-white/90 border-b border-[#D6E4F5] backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6">
          <div className="flex items-center gap-6 min-w-0">
            <button
              type="button"
              onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
              className="inline-flex items-center gap-2.5 text-lg font-bold tracking-tight text-[#0B2545] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <BrandLogo className="w-9 h-9" />
              <span>Food-Fund Donation</span>
            </button>
            <span className="hidden md:block h-6 w-px bg-[#D6E4F5] shrink-0" aria-hidden="true" />
          </div>

          <nav
            className="hidden md:flex items-center gap-6 text-sm font-medium text-[#0B2545]"
            aria-label="Primary Navigation"
          >
            <button
              type="button"
              onClick={() => scrollToSection('mission')}
              className="ff-nav-link hover:text-[#0B2545] whitespace-nowrap shrink-0 cursor-pointer"
            >
              About
            </button>
            <button
              type="button"
              onClick={() => onNavigate('available-food')}
              className="ff-nav-link hover:text-[#0B2545] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Food Donation
            </button>
            <button
              type="button"
              onClick={() => onNavigate('fund-dashboard')}
              className="ff-nav-link hover:text-[#D11D64] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Fund Donation
            </button>
            <button
              type="button"
              onClick={() => onNavigate('donations-done')}
              className="ff-nav-link hover:text-[#0B2545] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Donations Done
            </button>
            <button
              type="button"
              onClick={() => onNavigate('activities')}
              className="ff-nav-link hover:text-[#0B2545] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Activities
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('how-it-works')}
              className="ff-nav-link hover:text-[#0B2545] whitespace-nowrap shrink-0 cursor-pointer"
            >
              How It Works
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={() => onNavigate('admin')}
                className="ff-nav-link text-[#F42E79] font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                Verify Requests
              </button>
            )}
          </nav>

          <div className="hidden md:flex items-center gap-2.5 shrink-0">
            <NotificationBell onNavigate={onNavigate} />
            <button
              type="button"
              onClick={() => onNavigate('login')}
              className="ff-btn inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#0B357A] text-white text-sm font-semibold hover:bg-[#0B2545] whitespace-nowrap shrink-0 cursor-pointer shadow-sm"
            >
              <span className="w-5 h-5 rounded-full bg-white text-[#0B357A] flex items-center justify-center shrink-0">
                <User className="w-3.5 h-3.5" aria-hidden="true" />
              </span>
              {profile ? profile.name.split(' ')[0] : 'Sign In'}
            </button>
          </div>

          <div className="md:hidden flex items-center gap-2 shrink-0">
            <NotificationBell onNavigate={onNavigate} />
            <button
              type="button"
              aria-label="Toggle navigation menu"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="inline-flex items-center justify-center w-10 h-10 rounded-lg border border-[#D6E4F5] bg-white text-[#0B2545] cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Menu */}
        {mobileMenuOpen && (
          <div className="ff-page-enter md:hidden border-t border-[#D6E4F5] bg-white px-4 py-4 flex flex-col gap-1.5">
            <button
              type="button"
              onClick={() => scrollToSection('mission')}
              className="py-2 text-left text-sm font-medium text-[#0B2545]"
            >
              About
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onNavigate('available-food');
              }}
              className="py-2 text-left text-sm font-medium text-[#0B2545]"
            >
              Food Donation
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onNavigate('fund-dashboard');
              }}
              className="py-2 text-left text-sm font-medium text-[#0B2545]"
            >
              Fund Donation
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onNavigate('donations-done');
              }}
              className="py-2 text-left text-sm font-medium text-[#0B2545]"
            >
              Donations Done
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onNavigate('activities');
              }}
              className="py-2 text-left text-sm font-medium text-[#0B2545]"
            >
              Activities
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('how-it-works')}
              className="py-2 text-left text-sm font-medium text-[#0B2545]"
            >
              How It Works
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onNavigate('admin');
                }}
                className="py-2 text-left text-sm font-semibold text-[#F42E79]"
              >
                Verify Requests
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onNavigate('login');
              }}
              className="ff-btn mt-2 px-4 py-2.5 rounded-lg bg-[#0B357A] text-white text-sm font-semibold text-center"
            >
              {profile ? profile.name : 'Sign In / Register'}
            </button>
          </div>
        )}
      </header>

      <main className="flex-1">
        {/* Hero Split Section with Sky Wave Pattern & Floating KPI Bar */}
        <section
          id="mission"
          className="relative overflow-hidden bg-gradient-to-br from-[#F4F9FF] via-[#EFF6FF] to-[#DFEFFD] border-b border-[#D6E4F5] pt-8 pb-10 lg:pt-12 lg:pb-12"
        >
          <SkyWaveBackdrop variant="hero" />

          <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col gap-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
              <div className="lg:col-span-6 flex ff-reveal">
                <div className="group w-full rounded-3xl overflow-hidden border border-white/80 bg-[#ECF4FF] shadow-[0_18px_40px_-20px_rgba(11,37,69,0.22)]">
                  <SafeImage
                    src={HERO_IMAGE}
                    alt="Community volunteers packing fresh nutritious meals and produce boxes"
                    className="w-full h-72 sm:h-96 lg:h-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.02]"
                    fallbackLabel="Food-Fund Donation Community Rescue"
                  />
                </div>
              </div>

              <div className="lg:col-span-6 flex flex-col justify-between gap-6">
                <div className="ff-reveal-1">
                  <div className="flex items-center gap-3 mb-2">
                    <p className="text-xs sm:text-sm font-semibold text-[#0F62FE] tracking-wide whitespace-nowrap">
                      Civic food rescue &amp; verified medical aid
                    </p>
                    <span className="h-[1.5px] flex-1 max-w-[140px] bg-[#0F62FE]/45 rounded-full" aria-hidden="true" />
                  </div>
                  <h1
                    className="text-3xl sm:text-4xl lg:text-[2.85rem] font-bold tracking-tight text-[#0B2545] leading-[1.12]"
                    style={{ textWrap: 'balance' }}
                  >
                    Connecting communities. Eliminating waste.{' '}
                    <span className="relative inline-block text-[#0F62FE]">
                      Funding hope.
                      <svg
                        viewBox="0 0 220 14"
                        fill="none"
                        className="absolute left-0 -bottom-2 w-full h-3 pointer-events-none"
                        preserveAspectRatio="none"
                        aria-hidden="true"
                      >
                        <path
                          d="M3 10C58 2 142 1 217 7"
                          stroke="#0F62FE"
                          strokeWidth="3.5"
                          strokeLinecap="round"
                        />
                      </svg>
                    </span>
                  </h1>
                  <p className="text-[15px] text-[#28466E] mt-4 leading-relaxed max-w-xl">
                    Two dedicated pipelines built for rapid surplus food collection and administrator-verified medical assistance via direct UPI QR transfers.
                  </p>
                </div>

                <div className="flex flex-col gap-4">
                  {/* Food Module Card */}
                  <div className="ff-reveal-2 ff-card relative overflow-hidden bg-[#ECF4FF] border border-[#BFDBFE] rounded-2xl p-5 sm:p-6 flex items-center justify-between gap-4 shadow-[0_10px_28px_-18px_rgba(15,98,254,0.28)]">
                    <div className="flex flex-col gap-4 flex-1 min-w-0">
                      <div className="flex items-start gap-3.5">
                        <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-[#2580FF] to-[#0F62FE] text-white flex items-center justify-center shrink-0 shadow-[0_8px_18px_-8px_rgba(15,98,254,0.65)]">
                          <Leaf className="w-6 h-6" aria-hidden="true" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <h2 className="text-lg font-bold text-[#0B2545]">Food Module</h2>
                          <p className="text-sm text-[#28466E] mt-0.5 leading-relaxed">
                            Connects donors with nearby NGOs and orphanages for live expiry-prioritized pickups.
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2.5">
                        <button
                          type="button"
                          onClick={() => onNavigate('donate-food')}
                          className="ff-btn inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#0F62FE] text-white text-sm font-semibold hover:bg-[#0A4EC4] whitespace-nowrap shrink-0 cursor-pointer shadow-sm"
                        >
                          Donate Excess Food
                          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onNavigate('available-food')}
                          className="ff-btn px-4 py-2 rounded-full bg-white border border-[#8FC0FA] text-[#0B2545] text-sm font-semibold hover:bg-[#ECF4FF] whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          Browse Listings
                        </button>
                      </div>
                    </div>
                    <img
                      src={foodBoxImg}
                      alt=""
                      aria-hidden="true"
                      className="hidden sm:block w-24 h-24 md:w-28 md:h-28 object-contain shrink-0 rounded-xl mix-blend-multiply select-none pointer-events-none"
                    />
                  </div>

                  {/* Fund Module Card */}
                  <div className="ff-reveal-3 ff-card relative overflow-hidden bg-[#FFF0F6] border border-[#FBCFE8] rounded-2xl p-5 sm:p-6 flex items-center justify-between gap-4 shadow-[0_10px_28px_-18px_rgba(244,46,121,0.28)]">
                    <div className="flex flex-col gap-4 flex-1 min-w-0">
                      <div className="flex items-start gap-3.5">
                        <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-[#FF4F93] to-[#F42E79] text-white flex items-center justify-center shrink-0 shadow-[0_8px_18px_-8px_rgba(244,46,121,0.65)]">
                          <svg viewBox="0 0 24 24" fill="none" className="w-6 h-6" aria-hidden="true">
                            <path
                              d="M12 20.3c-.4 0-.8-.14-1.1-.4C5.4 15.2 2.5 12.2 2.5 8.6 2.5 5.9 4.6 3.8 7.3 3.8c1.6 0 3.1.8 4 2 .9-1.2 2.4-2 4-2 2.7 0 4.8 2.1 4.8 4.8 0 3.6-2.9 6.6-8.4 11.3-.3.26-.7.4-1.1.4Z"
                              stroke="#FFFFFF"
                              strokeWidth="2"
                              strokeLinejoin="round"
                            />
                            <path d="M12 8.8v4.4M9.8 11h4.4" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" />
                          </svg>
                        </div>
                        <div className="flex-1 min-w-0">
                          <h2 className="text-lg font-bold text-[#0B2545]">Fund Module</h2>
                          <p className="text-sm text-[#28466E] mt-0.5 leading-relaxed">
                            Support verified medical requests with viewable hospital proof and direct UPI QR giving.
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2.5">
                        <button
                          type="button"
                          onClick={() => onNavigate('fund-dashboard')}
                          className="ff-btn inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#F42E79] text-white text-sm font-semibold hover:bg-[#D11D64] whitespace-nowrap shrink-0 cursor-pointer shadow-sm"
                        >
                          View Verified Cases
                          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onNavigate('request-fund')}
                          className="ff-btn px-4 py-2 rounded-full bg-white border border-[#F9A8D4] text-[#0B2545] text-sm font-semibold hover:bg-[#FFF0F6] whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          Request Medical Aid
                        </button>
                      </div>
                    </div>
                    <img
                      src={fundClipboardImg}
                      alt=""
                      aria-hidden="true"
                      className="hidden sm:block w-24 h-24 md:w-28 md:h-28 object-contain shrink-0 rounded-xl mix-blend-multiply select-none pointer-events-none"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Floating White KPI Strip with Matching Blue & Navy Icons */}
            <div className="bg-white/95 backdrop-blur-sm border border-white rounded-2xl px-6 py-5 lg:py-6 shadow-[0_14px_36px_-14px_rgba(11,37,69,0.18)] grid grid-cols-2 lg:grid-cols-4 gap-6 lg:gap-0 lg:divide-x lg:divide-[#D6E4F5]">
              <div className="ff-reveal flex items-center gap-3.5 lg:pr-6">
                <span className="w-10 h-10 rounded-xl bg-[#ECF4FF] text-[#0F62FE] flex items-center justify-center shrink-0">
                  <Leaf className="w-5 h-5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-medium text-[#28466E]">Total food donations</p>
                  <p className="text-2xl sm:text-3xl font-bold text-[#0B2545] tabular-nums leading-tight mt-0.5">
                    {totalFoodDonations.toLocaleString(currency.locale)}
                  </p>
                </div>
              </div>
              <div className="ff-reveal-1 flex items-center gap-3.5 lg:px-6">
                <span className="w-10 h-10 rounded-xl bg-[#ECF4FF] text-[#0F62FE] flex items-center justify-center shrink-0">
                  <Utensils className="w-5 h-5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-medium text-[#28466E]">Meals distributed</p>
                  <p className="text-2xl sm:text-3xl font-bold text-[#0B2545] tabular-nums leading-tight mt-0.5">
                    {totalMealsDistributed.toLocaleString(currency.locale)}
                  </p>
                </div>
              </div>
              <div className="ff-reveal-2 flex items-center gap-3.5 lg:px-6">
                <span className="w-10 h-10 rounded-xl bg-[#ECF4FF] text-[#0F62FE] flex items-center justify-center shrink-0">
                  <SquarePlus className="w-5 h-5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-medium text-[#28466E]">Medical cases supported</p>
                  <p className="text-2xl sm:text-3xl font-bold text-[#0B2545] tabular-nums leading-tight mt-0.5">
                    {totalMedicalCases.toLocaleString(currency.locale)}
                  </p>
                </div>
              </div>
              <div className="ff-reveal-3 flex items-center gap-3.5 lg:pl-6">
                <span className="w-10 h-10 rounded-xl bg-[#ECF4FF] text-[#0B2545] flex items-center justify-center shrink-0 text-2xl font-bold">
                  {currency.symbol}
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-medium text-[#28466E]">Total funds contributed</p>
                  <p className="text-2xl sm:text-3xl font-bold text-[#0B2545] tabular-nums leading-tight mt-0.5">
                    {formatAmount(totalFundsContributed)}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* How Food-Fund Donation Works */}
        <section id="how-it-works" className="py-14 lg:py-20 bg-[#F0F7FF] border-b border-[#D6E4F5]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex flex-wrap items-end justify-between gap-4 mb-10">
              <div>
                <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0B2545]">
                  How it works
                </h2>
                <p className="text-sm text-[#28466E] mt-1.5">
                  Clear steps designed for fast food rescue and transparent medical funding.
                </p>
              </div>
              <div
                className="inline-flex rounded-lg bg-[#F0F7FF] border border-[#D6E4F5] p-1 gap-1"
                role="tablist"
                aria-label="Workflow steps"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={flowTab === 'food'}
                  onClick={() => setFlowTab('food')}
                  className={`ff-btn px-4 py-2 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                    flowTab === 'food'
                      ? 'bg-[#0F62FE] text-white'
                      : 'text-[#28466E] hover:text-[#0B2545]'
                  }`}
                >
                  Food Donation
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={flowTab === 'fund'}
                  onClick={() => setFlowTab('fund')}
                  className={`ff-btn px-4 py-2 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                    flowTab === 'fund'
                      ? 'bg-[#F42E79] text-white'
                      : 'text-[#28466E] hover:text-[#0B2545]'
                  }`}
                >
                  Fund Donation
                </button>
              </div>
            </div>

            <div
              key={flowTab}
              className="ff-page-enter grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8"
            >
              {(flowTab === 'food' ? FOOD_STEPS : FUND_STEPS).map((item, idx) => (
                <div
                  key={item.num}
                  className="pt-5 border-t border-[#F42E79] flex flex-col gap-2 ff-reveal"
                  style={{ animationDelay: `${idx * 45}ms` }}
                >
                  <span
                    className={`text-xs font-bold tabular-nums ${
                      flowTab === 'food' ? 'text-[#0B2545]' : 'text-[#F42E79]'
                    }`}
                  >
                    {item.num}
                  </span>
                  <h3 className="text-base font-semibold text-[#0B2545]">{item.title}</h3>
                  <p className="text-sm text-[#28466E] leading-relaxed">{item.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Featured Food Donations & Verified Medical Requests */}
        <section className="py-14 lg:py-20 bg-white border-b border-[#D6E4F5]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-2 gap-12">
            {/* Featured Food */}
            <div className="flex flex-col gap-5">
              <div className="flex items-center justify-between border-b border-[#D6E4F5] pb-3">
                <h2 className="text-xl sm:text-2xl font-bold text-[#0B2545]">
                  Featured food donations
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate('available-food')}
                  className="ff-nav-link text-sm font-semibold text-[#0B2545] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  View all
                </button>
              </div>
              {featuredFoods.length === 0 ? (
                <div className="bg-[#F0F7FF] border border-dashed border-[#F42E79] rounded-2xl p-6 text-sm text-[#28466E] flex flex-col items-start gap-3">
                  <p>No active food donations yet. Start by sharing surplus food for nearby pickup.</p>
                  <button
                    type="button"
                    onClick={() => onNavigate('donate-food')}
                    className="ff-btn px-4 py-2 rounded-lg bg-[#0F62FE] text-white text-xs font-semibold hover:bg-[#0A4EC4] cursor-pointer"
                  >
                    Donate Excess Food
                  </button>
                </div>
              ) : (
                featuredFoods.map((food) => (
                <article
                  key={food.id}
                  className="ff-card bg-[#F0F7FF] border border-[#D6E4F5] rounded-2xl overflow-hidden flex flex-col sm:flex-row"
                >
                  <SafeImage
                    src={food.imageDataUrl || FOOD_IMAGE_MAP[food.imageKey]}
                    alt={food.foodName}
                    className="w-full sm:w-44 h-44 sm:h-auto object-cover shrink-0"
                    fallbackLabel={food.category}
                  />
                  <div className="p-5 flex flex-col justify-between gap-4 flex-1">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#28466E]">
                        <span className="font-semibold text-[#0B2545]">{food.category}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-medium text-[#F42E79] tabular-nums">
                          {isNearExpiry(food.expiryAt, NEAR_EXPIRY_HOURS)
                            ? `Priority · ${formatTimeRemainingShort(food.expiryAt) || food.expiryLabel}`
                            : food.expiryLabel}
                        </span>
                      </div>
                      <h3 className="text-base font-semibold text-[#0B2545] mt-1.5">
                        {food.foodName} ({food.quantity}{' '}
                        {food.unit === 'Meals / Servings'
                          ? 'Meals'
                          : food.unit === 'Kilograms (kg)'
                          ? 'kg'
                          : food.unit}
                        )
                      </h3>
                      <p className="text-xs text-[#28466E] mt-1 tabular-nums">
                        {food.village || food.mandal || food.district || food.state || food.country
                          ? [food.village, food.mandal, food.district, food.state, food.country]
                              .filter(Boolean)
                              .join(', ')
                          : food.locality}
                        {food.pincode ? ` · PIN ${food.pincode}` : ''} · {food.distanceKm} km away
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigate('available-food')}
                      className="ff-btn w-full sm:w-fit px-4 py-2 rounded-lg bg-[#0F62FE] text-white text-xs font-semibold hover:bg-[#0A4EC4] whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Request Collection
                    </button>
                  </div>
                </article>
                ))
              )}
            </div>

            {/* Verified Medical Requests */}
            <div className="flex flex-col gap-5">
              <div className="flex items-center justify-between border-b border-[#D6E4F5] pb-3">
                <h2 className="text-xl sm:text-2xl font-bold text-[#0B2545]">
                  Verified medical requests
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate('fund-dashboard')}
                  className="ff-nav-link text-sm font-semibold text-[#F42E79] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  View all
                </button>
              </div>
              {featuredCases.length === 0 ? (
                <div className="bg-[#F0F7FF] border border-dashed border-[#F42E79] rounded-2xl p-6 text-sm text-[#28466E] flex flex-col items-start gap-3">
                  <p>No verified medical fund requests yet. Approved cases will appear here.</p>
                  <button
                    type="button"
                    onClick={() => onNavigate('request-fund')}
                    className="ff-btn px-4 py-2 rounded-lg bg-[#F42E79] text-white text-xs font-semibold hover:bg-[#D11D64] cursor-pointer"
                  >
                    Request Medical Aid
                  </button>
                </div>
              ) : (
                featuredCases.map((med) => {
                const pct = Math.min(
                  100,
                  Math.round((med.raisedAmount / Math.max(1, med.requestedAmount)) * 100)
                );
                return (
                  <article
                    key={med.id}
                    className="ff-card bg-[#F0F7FF] border border-[#D6E4F5] rounded-2xl p-6 flex flex-col gap-4"
                  >
                    <div>
                      <p className="text-xs text-[#F42E79] font-semibold">
                        Verified · {med.caseCode}
                      </p>
                      <h3 className="text-base font-semibold text-[#0B2545] mt-1">
                        {med.patientName} — {med.condition}
                      </h3>
                      <p className="text-xs text-[#28466E] mt-1">{med.hospitalName}</p>
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <div className="w-full h-2 rounded-full bg-[#F0F7FF] overflow-hidden">
                        <div
                          className="h-full bg-[#F42E79] rounded-full ff-progress-fill"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-xs tabular-nums">
                        <span className="text-[#0B2545] font-semibold">
                          {formatAmount(med.raisedAmount)} raised
                        </span>
                        <span className="text-[#28466E]">
                          Goal {formatAmount(med.requestedAmount)}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => onNavigate('qr-donation', med.id)}
                        className="ff-btn flex-1 px-4 py-2.5 rounded-lg bg-[#F42E79] text-white text-sm font-semibold hover:bg-[#D11D64] whitespace-nowrap cursor-pointer"
                      >
                        Donate Now
                      </button>
                      <button
                        type="button"
                        onClick={() => onNavigate('fund-dashboard')}
                        className="ff-btn px-4 py-2.5 rounded-lg bg-white border border-[#D6E4F5] text-[#0B2545] text-sm font-semibold hover:bg-[#ECF4FF] whitespace-nowrap cursor-pointer"
                      >
                        Details
                      </button>
                    </div>
                  </article>
                );
                })
              )}
            </div>
          </div>
        </section>

        {/* Minimal Hairline FAQ */}
        <section className="py-14 bg-[#F0F7FF] border-b border-[#D6E4F5]">
          <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
            <h2 className="text-2xl font-bold text-[#0B2545] mb-6">Frequently asked questions</h2>
            <div className="divide-y divide-[#D6E4F5] border-t border-b border-[#D6E4F5]">
              {FAQS.map((item, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div key={item.q}>
                    <button
                      type="button"
                      onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                      className="w-full py-4 flex items-center justify-between gap-4 text-left cursor-pointer group"
                    >
                      <span className="text-sm sm:text-base font-semibold text-[#0B2545] group-hover:text-[#0B2545] transition-colors">
                        {item.q}
                      </span>
                      <ChevronDown
                        className={`w-4 h-4 text-[#28466E] shrink-0 transition-transform duration-200 ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                    {isOpen && (
                      <p className="ff-page-enter pb-5 text-sm text-[#28466E] leading-relaxed">
                        {item.a}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Editorial Footer */}
      <footer id="footer" className="bg-white py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 md:grid-cols-4 gap-8">
          <div>
            <div className="inline-flex items-center gap-2">
              <BrandLogo className="w-7 h-7" />
              <span className="text-base font-bold text-[#0B2545]">Food-Fund Donation</span>
            </div>
            <p className="text-xs text-[#28466E] mt-2 leading-relaxed">
              Connecting communities. Eliminating waste. Funding hope.
            </p>
          </div>
          <div>
            <h3 className="text-xs font-semibold text-[#0B2545] mb-3">Food Module</h3>
            <ul className="flex flex-col gap-2 text-xs text-[#28466E]">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('donate-food')}
                  className="hover:text-[#0B2545] transition-colors cursor-pointer"
                >
                  Donate Excess Food
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('available-food')}
                  className="hover:text-[#0B2545] transition-colors cursor-pointer"
                >
                  NGO Available Food
                </button>
              </li>
            </ul>
          </div>
          <div>
            <h3 className="text-xs font-semibold text-[#0B2545] mb-3">Medical Fund Module</h3>
            <ul className="flex flex-col gap-2 text-xs text-[#28466E]">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('fund-dashboard')}
                  className="hover:text-[#D11D64] transition-colors cursor-pointer"
                >
                  Verified Medical Cases
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('request-fund')}
                  className="hover:text-[#D11D64] transition-colors cursor-pointer"
                >
                  Request Assistance
                </button>
              </li>
            </ul>
          </div>
          <div>
            <h3 className="text-xs font-semibold text-[#0B2545] mb-3">Governance &amp; Contact</h3>
            <ul className="flex flex-col gap-2 text-xs text-[#28466E]">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('admin')}
                  className="hover:text-[#0B2545] transition-colors cursor-pointer"
                >
                  Admin Verification Portal
                </button>
              </li>
              <li>support@foodfunddonation.org.in</li>
            </ul>
          </div>
        </div>
      </footer>
    </div>
  );
}
