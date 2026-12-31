import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FoodShareProvider, useFoodShare } from './context/FoodShareContext';
import { LandingPage } from './pages/LandingPage';
import type { RoutePath } from './types';

// Retry transient dynamic import failures (e.g. during dev server restarts)
function isChunkLoadError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  return /failed to fetch dynamically imported module|importing a module script failed|loading chunk|loading css chunk/i.test(
    err.message
  );
}

const CHUNK_RELOAD_KEY = 'ff_chunk_reload_once';

function retryImport<T>(loader: () => Promise<T>, retries = 2): Promise<T> {
  return loader()
    .then((mod) => {
      try {
        sessionStorage.removeItem(CHUNK_RELOAD_KEY);
      } catch {
        // Ignore storage restrictions
      }
      return mod;
    })
    .catch((err) => {
      if (retries > 0 && isChunkLoadError(err)) {
        return new Promise<T>((resolve, reject) => {
          window.setTimeout(() => {
            retryImport(loader, retries - 1).then(resolve, reject);
          }, 300);
        });
      }
      if (isChunkLoadError(err)) {
        try {
          if (!sessionStorage.getItem(CHUNK_RELOAD_KEY)) {
            sessionStorage.setItem(CHUNK_RELOAD_KEY, '1');
            window.location.reload();
            return new Promise<T>(() => {
              // Keep pending while browser reloads to fetch fresh modules
            });
          }
        } catch {
          // Fall through and rethrow
        }
      }
      throw err;
    });
}

// Lazy-load secondary routes so initial refresh skips heavy page modules
const loadHomePage = () => import('./pages/HomePage');
const loadLoginPage = () => import('./pages/LoginPage');
const loadDonateFoodPage = () => import('./pages/DonateFoodPage');
const loadAvailableFoodPage = () => import('./pages/AvailableFoodPage');
const loadFundDashboardPage = () => import('./pages/FundDashboardPage');
const loadDonationsDonePage = () => import('./pages/DonationsDonePage');
const loadQRDonationPage = () => import('./pages/QRDonationPage');
const loadRequestFundPage = () => import('./pages/RequestFundPage');
const loadActivitiesPage = () => import('./pages/ActivitiesPage');
const loadAdminVerificationPage = () => import('./pages/AdminVerificationPage');

const HomePage = lazy(() => retryImport(loadHomePage).then((m) => ({ default: m.HomePage })));
const LoginPage = lazy(() => retryImport(loadLoginPage).then((m) => ({ default: m.LoginPage })));
const DonateFoodPage = lazy(() =>
  retryImport(loadDonateFoodPage).then((m) => ({ default: m.DonateFoodPage }))
);
const AvailableFoodPage = lazy(() =>
  retryImport(loadAvailableFoodPage).then((m) => ({ default: m.AvailableFoodPage }))
);
const FundDashboardPage = lazy(() =>
  retryImport(loadFundDashboardPage).then((m) => ({ default: m.FundDashboardPage }))
);
const DonationsDonePage = lazy(() =>
  retryImport(loadDonationsDonePage).then((m) => ({ default: m.DonationsDonePage }))
);
const QRDonationPage = lazy(() =>
  retryImport(loadQRDonationPage).then((m) => ({ default: m.QRDonationPage }))
);
const RequestFundPage = lazy(() =>
  retryImport(loadRequestFundPage).then((m) => ({ default: m.RequestFundPage }))
);
const ActivitiesPage = lazy(() =>
  retryImport(loadActivitiesPage).then((m) => ({ default: m.ActivitiesPage }))
);
const AdminVerificationPage = lazy(() =>
  retryImport(loadAdminVerificationPage).then((m) => ({ default: m.AdminVerificationPage }))
);

function RouteLoadingFallback() {
  return (
    <div className="min-h-screen bg-[#F0F7FF] text-[#0B2545] flex items-center justify-center p-6">
      <div className="w-6 h-6 rounded-full border-2 border-[#BFDBFE] border-t-[#0F62FE] animate-spin" />
    </div>
  );
}

type Destination = { route: RoutePath; param?: string };

const PROTECTED_ROUTES: ReadonlySet<RoutePath> = new Set([
  'donate-food',
  'available-food',
  'fund-dashboard',
  'donations-done',
  'qr-donation',
  'request-fund',
  'activities',
]);

const REDIRECT_MESSAGES: Partial<Record<RoutePath, string>> = {
  'donate-food': 'Please sign in before donating surplus food.',
  'available-food': 'Please sign in before browsing or claiming food donations.',
  'fund-dashboard': 'Please sign in before viewing medical cases or donating funds.',
  'donations-done': 'Please sign in before viewing completed or expired donations.',
  'qr-donation': 'Please sign in before making a medical fund donation.',
  'request-fund': 'Please sign in before requesting medical financial assistance.',
  activities: 'Please sign in to view your donation and request activities.',
};

const PENDING_DEST_KEY = 'ff_pending_destination';

function savePendingDestination(dest: Destination | null) {
  try {
    if (dest) {
      sessionStorage.setItem(PENDING_DEST_KEY, JSON.stringify(dest));
    } else {
      sessionStorage.removeItem(PENDING_DEST_KEY);
    }
  } catch {
    // Ignore storage access errors in restricted browsers
  }
}

function loadPendingDestination(): Destination | null {
  try {
    const raw = sessionStorage.getItem(PENDING_DEST_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<Destination>;
    if (parsed && typeof parsed.route === 'string' && PROTECTED_ROUTES.has(parsed.route as RoutePath)) {
      return {
        route: parsed.route as RoutePath,
        param: typeof parsed.param === 'string' ? parsed.param : undefined,
      };
    }
  } catch {
    // Ignore invalid session data
  }
  return null;
}

function buildHash(route: RoutePath, param?: string): string {
  if (route === 'home') return '#/';
  return param ? `#/${route}/${encodeURIComponent(param)}` : `#/${route}`;
}

function parseHash(): Destination {
  const raw = window.location.hash.replace(/^#\/?/, '').trim();
  if (!raw || raw === '/') return { route: 'home' };
  const [segment, param] = raw.split('/');
  switch (segment) {
    case 'dashboard':
      return { route: 'dashboard' };
    case 'donate-food':
      return { route: 'donate-food' };
    case 'available-food':
      return { route: 'available-food' };
    case 'fund-dashboard':
      return { route: 'fund-dashboard' };
    case 'donations-done':
      return { route: 'donations-done' };
    case 'qr-donation':
      return { route: 'qr-donation', param: param ? decodeURIComponent(param) : undefined };
    case 'request-fund':
      return { route: 'request-fund' };
    case 'activities':
      return { route: 'activities' };
    case 'login':
      return { route: 'login' };
    case 'admin':
      return { route: 'admin' };
    default:
      return { route: 'home' };
  }
}

function FoodShareRouter() {
  const { authReady, firebaseUser } = useFoodShare();
  const [current, setCurrent] = useState<Destination>(() => parseHash());
  const [pendingDest, setPendingDest] = useState<Destination | null>(() => {
    const initial = parseHash();
    if (PROTECTED_ROUTES.has(initial.route)) {
      return initial;
    }
    return loadPendingDestination();
  });

  // Prefetch the Home page and Login page during idle time so clicking from LandingPage is instantaneous
  useEffect(() => {
    const prefetch = () => {
      void loadHomePage().catch(() => {});
      void loadLoginPage().catch(() => {});
    };
    const w = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof w.requestIdleCallback === 'function') {
      const id = w.requestIdleCallback(prefetch, { timeout: 1200 });
      return () => w.cancelIdleCallback?.(id);
    }
    const timer = window.setTimeout(prefetch, 300);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    const onHashChange = () => {
      const next = parseHash();
      setCurrent(next);
      window.scrollTo({ top: 0 });
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const isFullyAuthorized = Boolean(firebaseUser);

  const navigate = useCallback(
    (route: RoutePath, param?: string) => {
      if (PROTECTED_ROUTES.has(route) && authReady && !isFullyAuthorized) {
        const dest: Destination = { route, param };
        setPendingDest(dest);
        savePendingDestination(dest);
        const loginHash = buildHash('login');
        if (window.location.hash !== loginHash) {
          window.location.hash = loginHash;
        } else {
          window.scrollTo({ top: 0 });
        }
        setCurrent({ route: 'login' });
        return;
      }

      if (route === 'home' || route === 'dashboard') {
        setPendingDest(null);
        savePendingDestination(null);
      }

      const nextHash = buildHash(route, param);
      if (window.location.hash !== nextHash) {
        window.location.hash = nextHash;
      } else {
        window.scrollTo({ top: 0 });
      }
      setCurrent({ route, param });
    },
    [authReady, isFullyAuthorized]
  );

  // Sync URL hash to login whenever an unauthenticated/unverified user lands on a protected URL directly
  useEffect(() => {
    if (!authReady) return;
    if (PROTECTED_ROUTES.has(current.route) && !isFullyAuthorized) {
      const dest: Destination = { route: current.route, param: current.param };
      setPendingDest(dest);
      savePendingDestination(dest);
      const loginHash = buildHash('login');
      if (window.location.hash !== loginHash) {
        window.location.hash = loginHash;
      }
      setCurrent({ route: 'login' });
    }
  }, [authReady, current.route, current.param, isFullyAuthorized]);

  const handleAuthComplete = useCallback(() => {
    const target = pendingDest || loadPendingDestination() || { route: 'dashboard' as RoutePath };
    setPendingDest(null);
    savePendingDestination(null);
    const nextHash = buildHash(target.route, target.param);
    if (window.location.hash !== nextHash) {
      window.location.hash = nextHash;
    } else {
      window.scrollTo({ top: 0 });
    }
    setCurrent(target);
  }, [pendingDest]);

  const requiresAuthGate =
    PROTECTED_ROUTES.has(current.route) && (!authReady || !isFullyAuthorized);

  const loginRedirectNotice =
    pendingDest && REDIRECT_MESSAGES[pendingDest.route]
      ? REDIRECT_MESSAGES[pendingDest.route]
      : undefined;

  if (!authReady && PROTECTED_ROUTES.has(current.route)) {
    return (
      <div className="min-h-screen bg-[#F0F7FF] text-[#0B2545] flex items-center justify-center p-6">
        <p className="text-sm font-medium text-[#28466E]">Checking account access...</p>
      </div>
    );
  }

  const renderPage = () => {
    if (requiresAuthGate) {
      return (
        <LoginPage
          onNavigate={navigate}
          onAuthComplete={handleAuthComplete}
          redirectNotice={
            REDIRECT_MESSAGES[current.route] || loginRedirectNotice
          }
        />
      );
    }

    switch (current.route) {
      case 'dashboard':
        return <HomePage onNavigate={navigate} />;
      case 'donate-food':
        return <DonateFoodPage onNavigate={navigate} />;
      case 'available-food':
        return <AvailableFoodPage onNavigate={navigate} />;
      case 'fund-dashboard':
        return <FundDashboardPage onNavigate={navigate} />;
      case 'donations-done':
        return <DonationsDonePage onNavigate={navigate} />;
      case 'qr-donation':
        return <QRDonationPage caseId={current.param} onNavigate={navigate} />;
      case 'request-fund':
        return <RequestFundPage onNavigate={navigate} />;
      case 'activities':
        return <ActivitiesPage onNavigate={navigate} />;
      case 'login':
        return (
          <LoginPage
            onNavigate={navigate}
            onAuthComplete={handleAuthComplete}
            redirectNotice={loginRedirectNotice}
          />
        );
      case 'admin':
        return <AdminVerificationPage onNavigate={navigate} />;
      default:
        return <LandingPage onNavigate={navigate} />;
    }
  };

  return (
    <div
      key={requiresAuthGate ? 'auth-gate' : `${current.route}:${current.param || ''}`}
      className="ff-page-enter min-h-screen"
    >
      <Suspense fallback={<RouteLoadingFallback />}>{renderPage()}</Suspense>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <FoodShareProvider>
        <FoodShareRouter />
      </FoodShareProvider>
    </ErrorBoundary>
  );
}
