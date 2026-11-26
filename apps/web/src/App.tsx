import React, { Suspense, lazy, startTransition, useEffect } from 'react';
import { MotionConfig } from 'framer-motion';
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useLocation,
  useSearchParams,
} from 'react-router-dom';
import { ObsidianBackdrop } from './components/ui/ObsidianBackdrop';
import { Skeleton, TooltipProvider } from './components/ui/Primitives';
import { applyDocumentSeo, normalizePublicPath } from './lib/seo';
import { AboutPage } from './pages/AboutPage';
import { AuthPage } from './pages/AuthPage';
import { DocsPage } from './pages/DocsPage';
import { LandingPage } from './pages/LandingPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { useAuthStore } from './stores/authStore';
import { useChatStore } from './stores/chatStore';
import { useUiStore } from './stores/uiStore';

const AppShell = lazy(() =>
  import('./components/layout/AppShell').then((m) => ({ default: m.AppShell }))
);
const ChatPage = lazy(() =>
  import('./pages/ChatPage').then((m) => ({ default: m.ChatPage }))
);
const WelcomePage = lazy(() => import('./pages/WelcomePage'));
const CheckInboxPage = lazy(() =>
  import('./pages/CheckInboxPage').then((m) => ({ default: m.CheckInboxPage }))
);
const VerifyEmailPage = lazy(() =>
  import('./pages/VerifyEmailPage').then((m) => ({ default: m.VerifyEmailPage }))
);
const FirstRunSetupModal = lazy(() =>
  import('./components/onboarding/FirstRunSetupModal').then((m) => ({
    default: m.FirstRunSetupModal,
  }))
);

const PromptsPage = lazy(() =>
  import('./pages/PromptsPage').then((m) => ({ default: m.PromptsPage }))
);
const ModelsPage = lazy(() =>
  import('./pages/ModelsPage').then((m) => ({ default: m.ModelsPage }))
);
const ComparePage = lazy(() =>
  import('./pages/ComparePage').then((m) => ({ default: m.ComparePage }))
);
const SharePage = lazy(() =>
  import('./pages/SharePage').then((m) => ({ default: m.SharePage }))
);

const PageFallback: React.FC = () => (
  <div className="flex-1 p-6 md:p-10 max-w-4xl mx-auto w-full space-y-4">
    <Skeleton className="h-8 w-48" />
    <Skeleton className="h-32 w-full rounded-[var(--radius-lg)]" />
    <Skeleton className="h-24 w-full rounded-[var(--radius-lg)]" />
  </div>
);

const DeepLinkRedirect: React.FC = () => {
  const location = useLocation();
  const returnTo = location.pathname + location.search;
  return <Navigate to={`/login?returnTo=${encodeURIComponent(returnTo)}`} replace />;
};

const AuthenticatedWelcome: React.FC = () => {
  const user = useAuthStore((s) => s.user);
  const [searchParams] = useSearchParams();
  const isPreview = searchParams.get('preview') === 'true';

  if (user?.role === 'admin' && isPreview) {
    return <WelcomePage />;
  }
  return <Navigate to="/" replace />;
};

const PRERENDERED_PUBLIC_PATHS = new Set(['/', '/about', '/docs', '/login', '/register']);

const SeoHeadSync: React.FC<{ isAuthenticated: boolean }> = ({ isAuthenticated }) => {
  const location = useLocation();
  const brand = useUiStore((s) => s.homepageConfig.brand);
  const activeChatTitle = useUiStore((s) => s.activeChatTitle);

  useEffect(() => {
    applyDocumentSeo(location.pathname, isAuthenticated, {
      appName: brand.appName,
      tagline: brand.tagline,
      metaDescription: brand.metaDescription,
      activeChatTitle,
    });
  }, [
    location.pathname,
    isAuthenticated,
    brand.appName,
    brand.tagline,
    brand.metaDescription,
    activeChatTitle,
  ]);
  return null;
};

export const AppRoutes: React.FC<{ forcePublic?: boolean }> = ({ forcePublic = false }) => {
  const { user, initialized, brandingLoaded, completeOnboarding } = {
    user: useAuthStore((s) => (forcePublic ? null : s.user)),
    initialized: useAuthStore((s) => (forcePublic ? true : s.initialized)),
    brandingLoaded: useUiStore((s) => (forcePublic ? true : s.brandingLoaded)),
    completeOnboarding: useAuthStore((s) => s.completeOnboarding),
  };
  const location = useLocation();
  const normalizedPath = normalizePublicPath(location.pathname);

  if (!forcePublic && (!initialized || !brandingLoaded) && !PRERENDERED_PUBLIC_PATHS.has(normalizedPath)) {
    return (
      <div className="relative h-dvh w-full flex items-center justify-center bg-[var(--bg)] text-[var(--text-muted)]">
        <ObsidianBackdrop />
        <div className="relative z-10 w-64 space-y-3 p-5 rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-raised)]">
          <div className="h-4 w-28 rounded-full volq-skeleton" />
          <div className="h-3 w-full rounded-full volq-skeleton" />
          <div className="h-3 w-3/4 rounded-full volq-skeleton" />
        </div>
      </div>
    );
  }

  return (
    <>
      <SeoHeadSync isAuthenticated={Boolean(user)} />
      {!user ? (
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="/docs" element={<DocsPage />} />
          <Route
            path="/welcome"
            element={
              <Suspense fallback={<PageFallback />}>
                <WelcomePage />
              </Suspense>
            }
          />
          <Route path="/login" element={<AuthPage />} />
          <Route path="/register" element={<AuthPage />} />
          <Route
            path="/check-inbox"
            element={
              <Suspense fallback={<PageFallback />}>
                <CheckInboxPage />
              </Suspense>
            }
          />
          <Route
            path="/verify-email"
            element={
              <Suspense fallback={<PageFallback />}>
                <VerifyEmailPage />
              </Suspense>
            }
          />
          <Route
            path="/share/:token"
            element={
              <Suspense fallback={<PageFallback />}>
                <SharePage />
              </Suspense>
            }
          />
          <Route path="/chat" element={<DeepLinkRedirect />} />
          <Route path="/compare" element={<DeepLinkRedirect />} />
          <Route path="/prompts" element={<DeepLinkRedirect />} />
          <Route path="/models" element={<DeepLinkRedirect />} />
          <Route path="/settings" element={<DeepLinkRedirect />} />
          <Route path="/admin/*" element={<DeepLinkRedirect />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      ) : (
        <Routes>
          <Route
            path="/share/:token"
            element={
              <Suspense fallback={<PageFallback />}>
                <SharePage />
              </Suspense>
            }
          />
          <Route path="/about" element={<AboutPage />} />
          <Route path="/docs" element={<DocsPage />} />
          <Route
            path="*"
            element={
              <Suspense fallback={<PageFallback />}>
                <AppShell>
                  {user.onboardingCompletedAt === null && (
                    <Suspense fallback={null}>
                      <FirstRunSetupModal open onComplete={completeOnboarding} />
                    </Suspense>
                  )}
                  <Routes>
                    <Route path="/" element={<ChatPage />} />
                    <Route path="/chat" element={<ChatPage />} />
                    <Route path="/compare" element={<ComparePage />} />
                    <Route path="/verify-email" element={<VerifyEmailPage />} />
                    <Route path="/check-inbox" element={<CheckInboxPage />} />
                    <Route path="/welcome" element={<AuthenticatedWelcome />} />
                    <Route path="/prompts" element={<PromptsPage />} />
                    <Route path="/models" element={<ModelsPage />} />
                    <Route path="/settings" element={<Navigate to="/?settings=account" replace />} />
                    <Route
                      path="/admin/knowledge"
                      element={
                        user.role === 'admin' ? (
                          <Navigate to="/?settings=admin-knowledge" replace />
                        ) : (
                          <Navigate to="/" replace />
                        )
                      }
                    />
                    <Route
                      path="/admin/models"
                      element={
                        user.role === 'admin' ? (
                          <Navigate to="/?settings=admin-models" replace />
                        ) : (
                          <Navigate to="/" replace />
                        )
                      }
                    />
                    <Route
                      path="/admin/*"
                      element={
                        user.role === 'admin' ? (
                          <Navigate to="/?settings=admin-general" replace />
                        ) : (
                          <Navigate to="/" replace />
                        )
                      }
                    />
                    <Route path="*" element={<Navigate to="/" replace />} />
                  </Routes>
                </AppShell>
              </Suspense>
            }
          />
        </Routes>
      )}
    </>
  );
};

export const App: React.FC = () => {
  const { user, bootstrap } = useAuthStore();
  const loadInitialData = useChatStore((s) => s.loadInitialData);
  const reduceMotion = useUiStore((s) => s.reduceMotion);

  useEffect(() => {
    void bootstrap().then(() => {
      // keep transition non-blocking when switching hydrated public routes -> lazy AppShell
    });
  }, [bootstrap]);

  useEffect(() => {
    if (user) {
      startTransition(() => {
        void loadInitialData(user.preferences.defaultModel).catch((err) => {
          console.warn('[App] Failed to load initial chat data:', err);
        });
      });
    }
  }, [user, loadInitialData]);

  return (
    <MotionConfig reducedMotion={reduceMotion ? 'always' : 'user'}>
      <TooltipProvider delayDuration={300}>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </TooltipProvider>
    </MotionConfig>
  );
};

export default App;
