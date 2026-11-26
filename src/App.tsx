import React, { lazy, Suspense } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { StoreProvider } from './contexts/StoreContext';
import Sidebar from './components/layout/Sidebar';
import { Toaster } from 'sonner';
import type { User } from './types/types';

// Loading Component
const PageLoader = () => (
  <div className="h-full w-full flex items-center justify-center bg-slate-50">
    <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-quantum-600"></div>
  </div>
);

// Lazy Loaded Pages
const Home = lazy(() => import('./pages/Home'));
const Library = lazy(() => import('./pages/Library'));
const Studio = lazy(() => import('./pages/Studio'));
const MintBookStudio = lazy(() => import('./pages/MintBookStudio'));
const Reader = lazy(() => import('./pages/Reader'));
const ChapterSyncDemo = lazy(() => import('./pages/ChapterSyncDemo'));
const BookDetail = lazy(() => import('./pages/BookDetail').then(m => ({ default: m.BookDetail })));
const Login = lazy(() => import('./pages/Login'));
const MapsAgent = lazy(() => import('./pages/MapsAgent'));
const VisionAgent = lazy(() => import('./pages/VisionAgent'));
const Checkout = lazy(() => import('./pages/Checkout'));
const Wallet = lazy(() => import('./pages/Wallet'));
const Subscriptions = lazy(() => import('./pages/Subscriptions'));
const SellerPortal = lazy(() => import('./pages/SellerPortal'));
const SellerOnboarding = lazy(() => import('./pages/SellerOnboarding'));
const SellerRegistration = lazy(() => import('./pages/SellerRegistration'));
const SellerRequest = lazy(() => import('./pages/SellerRequest'));
const Register = lazy(() => import('./pages/Register'));
const Referrals = lazy(() => import('./pages/Referrals'));
const ReadingAnalytics = lazy(() => import('./pages/ReadingAnalytics'));
const LearnerDashboard = lazy(() => import('./pages/LearnerDashboard'));
const NotFound = lazy(() => import('./pages/NotFound'));
const AdminDashboard = lazy(() => import('./pages/AdminDashboard'));
const AdminBookManagement = lazy(() => import('./pages/AdminBookManagement'));
const AdminSellerManagement = lazy(() => import('./pages/AdminSellerManagement'));
const AdminWalletManagement = lazy(() => import('./pages/AdminWalletManagement'));
const AdminPayoutManagement = lazy(() => import('./pages/AdminPayoutManagement'));
const AdminRefundManagement = lazy(() => import('./pages/AdminRefundManagement'));
const AdminPromotions = lazy(() => import('./pages/AdminPromotions'));
const SRSReview = lazy(() => import('./pages/SRSReview'));
const PrivacyPolicy = lazy(() => import('./pages/PrivacyPolicy'));
const TermsOfService = lazy(() => import('./pages/TermsOfService'));
const AboutUs = lazy(() => import('./pages/AboutUs'));
const Contact = lazy(() => import('./pages/Contact'));
const FAQ = lazy(() => import('./pages/FAQ'));
const Support = lazy(() => import('./pages/Support'));
const SupportChat = lazy(() => import('./pages/SupportChat'));
const SupportDashboard = lazy(() => import('./pages/SupportDashboard'));
const Settings = lazy(() => import('./pages/Settings'));
const BookEditor = lazy(() => import('./pages/BookEditor'));
const BatchSubscription = lazy(() => import('./pages/BatchSubscription'));
const AdminGroups = lazy(() => import('./pages/AdminGroups'));
const PayGODashboard = lazy(() => import('./pages/PayGODashboard').then(m => ({ default: m.PayGODashboard })));
const Gifts = lazy(() => import('./pages/Gifts').then(m => ({ default: m.Gifts })));
const Discover = lazy(() => import('./pages/Discover').then(m => ({ default: m.Discover })));
const PricingPage = lazy(() => import('./pages/PricingPage').then(m => ({ default: m.PricingPage })));
const Notifications = lazy(() => import('./pages/Notifications').then(m => ({ default: m.Notifications })));
const Profile = lazy(() => import('./pages/Profile').then(m => ({ default: m.Profile })));
const VideoBooks = lazy(() => import('./pages/VideoBooks').then(m => ({ default: m.VideoBooks })));
const EducationalReader = lazy(() => import('./pages/EducationalReader').then(m => ({ default: m.EducationalReader })));
const SmartTools = lazy(() => import('./pages/SmartTools').then(m => ({ default: m.SmartTools })));
const ManageUsers = lazy(() => import('./pages/ManageUsers').then(m => ({ default: m.ManageUsers })));
const SystemSettings = lazy(() => import('./pages/SystemSettings').then(m => ({ default: m.SystemSettings })));

import { ShoppingBag, Map, Wallet as WalletIcon, LogOut, BookOpen } from 'lucide-react';

const ProtectedRoute = ({ children, roles }: { children: React.ReactNode, roles?: User['role'][] }) => {
  const { user, isAuthenticated, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return <div className="h-screen flex items-center justify-center bg-slate-50"><div className="animate-spin rounded-full h-12 w-12 border-b-2 border-quantum-600"></div></div>;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (roles && user && !roles.includes(user.role)) {
    return <Navigate to="/" replace />;
  }

  return children;
};

const AppContent: React.FC = () => {
  const { user, logout, isAuthenticated } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const handleStudioPreview = (book: import('./types').Book) => {
    try {
      sessionStorage.setItem('qm_preview_book', JSON.stringify(book));
    } catch {
      // ignore storage quota issues
    }
    navigate(`/read/${book.id}`);
  };

  // Pages that should NOT show the sidebar (Landing, Auth)
  const isAuthPage = ['/login', '/register'].includes(location.pathname);
  const isLandingPage = location.pathname === '/';
  const showSidebar = isAuthenticated && !isAuthPage && !isLandingPage;

  return (
    <div className="flex h-dvh bg-slate-50 font-sans text-slate-900">
      {showSidebar && <Sidebar />}

      {/* Mobile Header - only show when sidebar is active */}
      {showSidebar && (
        <div className="md:hidden fixed top-0 left-0 right-0 h-16 bg-white border-b border-slate-200 z-40 flex items-center justify-between px-4">
          <span className="font-bold text-lg text-slate-800">QuantumMint</span>
          <div className="flex gap-4">
            <a href="/library" aria-label="Library" className="text-slate-500"><BookOpen /></a>
            <a href="/maps" aria-label="Maps" className="text-slate-500"><Map /></a>
            <a href="/wallet" aria-label="Wallet" className="text-slate-500"><WalletIcon /></a>
            <button onClick={logout} aria-label="Logout" className="text-slate-500"><LogOut /></button>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <main className={`flex-1 overflow-auto scroll-smooth ${showSidebar ? 'pt-16 md:pt-0' : ''}`}>
        <Suspense fallback={<PageLoader />}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/marketplace" element={<Library />} />
            <Route path="/library" element={<Library />} />
            <Route path="/discover" element={<Discover />} />
            <Route path="/pricing" element={<PricingPage />} />
            <Route path="/video-books" element={<VideoBooks />} />
            <Route path="/dashboard" element={<ProtectedRoute><LearnerDashboard /></ProtectedRoute>} />

            <Route path="/analytics" element={<ProtectedRoute><ReadingAnalytics /></ProtectedRoute>} />
            <Route path="/wallet" element={<ProtectedRoute><Wallet /></ProtectedRoute>} />
            <Route path="/paygo" element={<ProtectedRoute><PayGODashboard /></ProtectedRoute>} />
            <Route path="/gifts" element={<ProtectedRoute><Gifts /></ProtectedRoute>} />
            <Route path="/notifications" element={<ProtectedRoute><Notifications /></ProtectedRoute>} />
            <Route path="/profile" element={<ProtectedRoute><Profile /></ProtectedRoute>} />
            <Route path="/subscriptions" element={<ProtectedRoute><Subscriptions /></ProtectedRoute>} />
            <Route path="/subscription" element={<Navigate to="/subscriptions" replace />} />
            <Route path="/subscriptions/batch" element={<ProtectedRoute><BatchSubscription /></ProtectedRoute>} />
            <Route path="/referrals" element={<ProtectedRoute><Referrals /></ProtectedRoute>} />
            <Route path="/checkout" element={<ProtectedRoute><Checkout /></ProtectedRoute>} />
            <Route path="/checkout/:bookId" element={<ProtectedRoute><Checkout /></ProtectedRoute>} />
            <Route path="/settings" element={<ProtectedRoute><Settings /></ProtectedRoute>} />
            <Route path="/review" element={<ProtectedRoute><SRSReview /></ProtectedRoute>} />

            <Route path="/maps" element={<ProtectedRoute><MapsAgent /></ProtectedRoute>} />
            <Route path="/vision" element={<ProtectedRoute><VisionAgent /></ProtectedRoute>} />
            <Route path="/tools" element={<ProtectedRoute><SmartTools /></ProtectedRoute>} />

            {/* Seller Routes */}
            <Route path="/studio" element={<ProtectedRoute roles={['seller']}><Studio onPreview={handleStudioPreview} /></ProtectedRoute>} />
            <Route path="/studio/mint" element={<ProtectedRoute roles={['seller']}><MintBookStudio /></ProtectedRoute>} />
            <Route path="/seller/dashboard" element={<ProtectedRoute roles={['seller']}><SellerPortal /></ProtectedRoute>} />
            <Route path="/seller-dashboard" element={<Navigate to="/seller/dashboard" replace />} />
            <Route path="/seller/onboarding" element={<ProtectedRoute roles={['seller']}><SellerOnboarding /></ProtectedRoute>} />
            <Route path="/seller/registration" element={<ProtectedRoute roles={['seller']}><SellerRegistration /></ProtectedRoute>} />
            <Route path="/seller/request" element={<ProtectedRoute><SellerRequest /></ProtectedRoute>} />

            {/* Admin Routes */}
            <Route path="/admin" element={<ProtectedRoute roles={['admin']}><AdminDashboard /></ProtectedRoute>} />
            <Route path="/admin/users" element={<ProtectedRoute roles={['admin']}><ManageUsers /></ProtectedRoute>} />
            <Route path="/admin/settings" element={<ProtectedRoute roles={['admin']}><SystemSettings /></ProtectedRoute>} />
            <Route path="/admin/books" element={<ProtectedRoute roles={['admin']}><AdminBookManagement /></ProtectedRoute>} />
            <Route path="/admin/sellers" element={<ProtectedRoute roles={['admin']}><AdminSellerManagement /></ProtectedRoute>} />
            <Route path="/admin/wallet" element={<ProtectedRoute roles={['admin']}><AdminWalletManagement /></ProtectedRoute>} />
            <Route path="/admin/payouts" element={<ProtectedRoute roles={['admin']}><AdminPayoutManagement /></ProtectedRoute>} />
            <Route path="/admin/refunds" element={<ProtectedRoute roles={['admin']}><AdminRefundManagement /></ProtectedRoute>} />
            <Route path="/admin/groups" element={<ProtectedRoute roles={['admin']}><AdminGroups /></ProtectedRoute>} />
            <Route path="/admin/promotions" element={<ProtectedRoute roles={['admin']}><AdminPromotions /></ProtectedRoute>} />

            {/* Public Pages */}
            <Route path="/privacy" element={<PrivacyPolicy />} />
            <Route path="/terms" element={<TermsOfService />} />
            <Route path="/about" element={<AboutUs />} />
            <Route path="/contact" element={<Contact />} />
            <Route path="/faq" element={<FAQ />} />
            <Route path="/support" element={<Support />} />
            <Route path="/suzpport" element={<Navigate to="/support" replace />} />
            <Route path="/support/tickets/:ticketId" element={<ProtectedRoute><SupportChat /></ProtectedRoute>} />
            <Route path="/support/dashboard" element={<ProtectedRoute roles={['support', 'admin']}><SupportDashboard /></ProtectedRoute>} />

            {/* Reader/Editor */}
            <Route path="/book/:id" element={<BookDetail />} />
            <Route path="/chapter-player" element={<ChapterSyncDemo />} />
            <Route path="/educational-reader/:bookId" element={<ProtectedRoute><EducationalReader /></ProtectedRoute>} />
            <Route path="/player/:bookId" element={<ProtectedRoute><Reader /></ProtectedRoute>} />
            <Route path="/read/:bookId" element={<ProtectedRoute><Reader /></ProtectedRoute>} />
            <Route path="/edit/:bookId" element={<ProtectedRoute roles={['seller']}><BookEditor /></ProtectedRoute>} />

            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </main>
    </div>
  );
};

const App: React.FC = () => {
  return (
    <Router>
      <AuthProvider>
        <StoreProvider>
          <Toaster position="top-right" expand={false} richColors />
          <AppContent />
        </StoreProvider>
      </AuthProvider>
    </Router>
  );
};

export default App;

