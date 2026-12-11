import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from "react-router-dom";
import { useEffect, useState, lazy, Suspense } from "react";
import { ImagePreviewProvider } from "./context/ImagePreviewContext";
import { LoadingProvider } from "./context/LoadingContext";
import { WfcPageLoader } from "./components/WfcLoader";

// Pages (lazy loaded for route-level branded loading transitions)
const Login = lazy(() => import("./pages/Login"));
const UserRegister = lazy(() => import("./pages/Register"));
const AdminRegister = lazy(() => import("./compontes/Register"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const Members = lazy(() => import("./pages/Members"));
const AddMember = lazy(() => import("./pages/AddMember"));
const MemberProfile = lazy(() => import("./pages/MemberProfile"));
const Payments = lazy(() => import("./pages/Payments"));
const AddPayment = lazy(() => import("./pages/AddPayment"));
const Attendance = lazy(() => import("./pages/Attendance"));
const DietPlans = lazy(() => import("./pages/DietPlans"));
const AddDietPlan = lazy(() => import("./pages/AddDietPlan"));

const RecycleBin = lazy(() => import("./pages/RecycleBin"));
const Training = lazy(() => import("./pages/Training"));
const AddTrainer = lazy(() => import("./pages/AddTrainer"));
const Reports = lazy(() => import("./pages/Reports"));
const Expenses = lazy(() => import("./pages/Expenses"));
const Cafeteria = lazy(() => import("./pages/Cafeteria"));
const About = lazy(() => import("./pages/About"));
const Leads = lazy(() => import("./pages/Leads"));
const ForgotPassword = lazy(() => import("./pages/ForgotPassword"));
const DietLog = lazy(() => import("./pages/DietLog"));
const Profile = lazy(() => import("./pages/Profile"));

// Resets scroll position on every route change so navigating never
// leaves the new page mid-scroll under the fixed navbar.
const ScrollToTop = () => {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
};

// Role-aware Protected Route
const ProtectedRoute = ({ children, allowedRoles }) => {
  const token = localStorage.getItem("token");
  const user  = JSON.parse(localStorage.getItem("user") || "{}");
  if (!token) return <Navigate to="/login" />;
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to="/unauthorized" />;
  }
  return children;
};

const Unauthorized = () => (
  <div className="min-h-screen bg-slate-200 flex items-center justify-center">
    <div className="text-center text-slate-800">
      <div className="text-8xl font-bold text-red-500 mb-4">403</div>
      <h1 className="text-2xl font-bold mb-2">Access Denied</h1>
      <p className="text-slate-500 mb-8">You don't have permission to view this page.</p>
      <button 
        onClick={() => {
          localStorage.removeItem("token");
          localStorage.removeItem("user");
          window.location.href = "/login";
        }}
        className="bg-red-600 px-6 py-2.5 rounded-lg hover:bg-red-700 transition font-semibold text-white"
      >
        Back to Login
      </button>
    </div>
  </div>
);

function App() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);

  useEffect(() => {
    const token = localStorage.getItem("token");
    setIsAuthenticated(!!token);
  }, []);

  return (
    <Router>
      <LoadingProvider>
        <ImagePreviewProvider>
          <ScrollToTop />
          <Suspense fallback={<WfcPageLoader />}>
            <Routes>
        {/* Auth Routes */}
        <Route path="/login"           element={<Login />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />

        {/* Admin-only: create member / trainer accounts */}
        <Route path="/signup" element={
          <ProtectedRoute allowedRoles={["admin"]}>
            <UserRegister />
          </ProtectedRoute>
        } />

        {/* Unauthorized */}
        <Route path="/unauthorized" element={<Unauthorized />} />

        {/* Protected Routes */}
        <Route path="/dashboard" element={<ProtectedRoute allowedRoles={["admin","trainer","member"]}><Dashboard /></ProtectedRoute>} />
        <Route path="/profile" element={<ProtectedRoute allowedRoles={["admin","trainer","member"]}><Profile /></ProtectedRoute>} />

        {/* Members */}
        <Route path="/register"      element={<ProtectedRoute allowedRoles={["admin","trainer"]}><AdminRegister /></ProtectedRoute>} />
        <Route path="/members"       element={<ProtectedRoute allowedRoles={["admin","trainer"]}><Members /></ProtectedRoute>} />
        <Route path="/members/new"   element={<ProtectedRoute allowedRoles={["admin","trainer"]}><AddMember /></ProtectedRoute>} />
        <Route path="/members/:id"   element={<ProtectedRoute allowedRoles={["admin","trainer","member"]}><MemberProfile /></ProtectedRoute>} />

        {/* Payments */}
        <Route path="/payments"      element={<ProtectedRoute allowedRoles={["admin","trainer"]}><Payments /></ProtectedRoute>} />
        <Route path="/payments/new"  element={<ProtectedRoute allowedRoles={["admin","trainer"]}><AddPayment /></ProtectedRoute>} />

        {/* Attendance */}
        <Route path="/attendance"    element={<ProtectedRoute allowedRoles={["admin","trainer","member"]}><Attendance /></ProtectedRoute>} />

        {/* Diet Plans */}
        <Route path="/diet-plans"    element={<ProtectedRoute allowedRoles={["admin","trainer","member"]}><DietPlans /></ProtectedRoute>} />
        <Route path="/diet-plans/new" element={<ProtectedRoute allowedRoles={["admin","trainer"]}><AddDietPlan /></ProtectedRoute>} />
        <Route path="/diet-log"      element={<ProtectedRoute allowedRoles={["member"]}><DietLog /></ProtectedRoute>} />

        {/* Training */}
        <Route path="/training"      element={<ProtectedRoute allowedRoles={["admin","trainer"]}><Training /></ProtectedRoute>} />
        <Route path="/training/new"  element={<ProtectedRoute allowedRoles={["admin","trainer"]}><AddTrainer /></ProtectedRoute>} />

        {/* Leads */}
        <Route path="/leads"         element={<ProtectedRoute allowedRoles={["admin","trainer"]}><Leads /></ProtectedRoute>} />

        {/* Reports, Expenses & About */}
        <Route path="/recycle-bin"   element={<ProtectedRoute allowedRoles={["admin"]}><RecycleBin /></ProtectedRoute>} />
        <Route path="/reports"       element={<ProtectedRoute allowedRoles={["admin"]}><Reports /></ProtectedRoute>} />
        <Route path="/expenses"      element={<ProtectedRoute allowedRoles={["admin"]}><Expenses /></ProtectedRoute>} />
        <Route path="/cafeteria"     element={<ProtectedRoute allowedRoles={["admin","trainer"]}><Cafeteria /></ProtectedRoute>} />
        <Route path="/about"         element={<ProtectedRoute allowedRoles={["admin","trainer","member"]}><About /></ProtectedRoute>} />

        {/* Default Route */}
        <Route path="/" element={<Navigate to={isAuthenticated ? "/dashboard" : "/login"} />} />
        <Route path="*" element={<Navigate to={isAuthenticated ? "/dashboard" : "/login"} />} />
            </Routes>
          </Suspense>
        </ImagePreviewProvider>
      </LoadingProvider>
    </Router>
  );
}

export default App;