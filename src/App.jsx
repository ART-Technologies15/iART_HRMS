import React, { useEffect } from "react";
import { Route, Routes, Navigate, useLocation } from "react-router-dom";
import Login from "./pages/Login";
import AttendanceReport from "./pages/AttendanceReport";
import AdminAttendance from "./pages/AdminAttendance";
import Account from "./pages/Account";
import Layout from "./pages/Layout";
import LeavesPage from "./pages/LeaveManagement";
import AdminUsersPage from "./pages/AdminUsersPage";
import AdminAttendanceReport from "./pages/AdminAttendanceReport";
import PhoneBookPage from "./pages/PhoneBookPage";
import { ToastContainer } from "react-toastify";

import { PublicRoute, PrivateRoute } from "./routes/RouteGuard";
import { AdminHrRoute, AdminRoute, EmployeeRoute, HrRoute } from "./routes/RoleRoute";
import YearCalendar from "./pages/Calendar";
import DashboardRouter from "./routes/DashboardRouter";
import AdminMonthlyAttendance from "./pages/AdminMonthlyAttendance";
import Notification from "./pages/Notification";
import Regularization from "./pages/Regularization";
import AdminAssestsPage from "./pages/AdminAssestsPage";
import MyAssetsPage from "./pages/MyAssetsPage";
import PublicAssetPage from "./pages/PublicAssetPage";
import AdminPendingVerificationRequest from "./pages/AdminPendingVerificationRequest";
import { ClientInvoice } from "./pages/ClientInvoice";
import WebsiteContactUs from "./pages/WebsiteContactUs";
import { CareerAndTraining } from "./pages/CareerAndTraining";
import { JobDetails } from "./pages/JobDetails";
import { AdminHrLetters } from "./pages/AdminHrLetters";
import ProjectsPage from "./pages/ProjectsPage";
import ProjectDetailPage from "./pages/ProjectDetailPage";
import MyTasksPage from "./pages/MyTasksPage";
import MyLettersPage from "./pages/MyLettersPage";
import { useTheme } from "./context/ThemeContext";
import TodoBoard from "./pages/TodoBoard";
import ClientAddressBookPage from "./pages/ClientAddressBookPage";
import FeedbackPage from "./pages/FeedbackPage";

const App = () => {
  const { resolvedTheme } = useTheme();
  const { pathname } = useLocation();

  useEffect(() => {
    const scrollContainer = document.getElementById("app-scroll-container");
    const scrollTarget = scrollContainer || window;

    scrollTarget.scrollTo({ top: 0, behavior: "smooth" });
  }, [pathname]);

  return (
    <>
      <ToastContainer position="top-center" autoClose={3000} theme={resolvedTheme} />

      <Routes>
        {/* Public Asset QR Route */}
        <Route path="/asset/:assetId" element={<PublicAssetPage />} />

        {/* Public (Login only when logged out) */}
        <Route
          path="/"
          element={
            <PublicRoute>
              <Login />
            </PublicRoute>
          }
        />

        {/* Protected Layout */}
        <Route
          element={
            <PrivateRoute>
              <Layout />
            </PrivateRoute>
          }
        >
          {/* Everyone */}
          <Route path="/dashboard" element={<DashboardRouter />} />
          <Route path="/leave" element={<LeavesPage />} />
          <Route path="/account" element={<Account />} />
          <Route path="/feedback" element={<FeedbackPage />} />
          <Route
            path="/attendance"
            element={
              <EmployeeRoute>
                <AttendanceReport />
              </EmployeeRoute>
            }
          />
          <Route
            path="/my-assets"
            element={
              <EmployeeRoute>
                <MyAssetsPage />
              </EmployeeRoute>
            }
          />
          <Route
            path="/my-assets"
            element={
              <HrRoute>
                <MyAssetsPage />
              </HrRoute>
            }
          />
          <Route path="/phone-book" element={<PhoneBookPage />} />
          <Route path="/calendar" element={<YearCalendar />} />
          <Route path="/projects" element={<ProjectsPage />} />
          <Route path="/projects/:projectId" element={<ProjectDetailPage />} />
          <Route path="/my-letters" element={<MyLettersPage />} />
          <Route
            path="/todo"
            element={<TodoBoard />}
          />
          <Route
            path="/my-tasks"
            element={
              <EmployeeRoute>
                <MyTasksPage />
              </EmployeeRoute>
            }
          />
          {/* Admin and HR only */}
          <Route
            path="/users"
            element={
              <AdminHrRoute>
                <AdminUsersPage />
              </AdminHrRoute>
            }
          />
          <Route
            path="/document-kyc"
            element={
              <AdminHrRoute>
                <AdminPendingVerificationRequest />
              </AdminHrRoute>
            }
          />
          <Route
            path="/today-attendance"
            element={
              <AdminRoute>
                <AdminAttendance />
              </AdminRoute>
            }
          />
          <Route
            path="/client-address-book"
            element={
              <AdminRoute>
                <ClientAddressBookPage />
              </AdminRoute>
            }
          />
          <Route
            path="/monthly-attendance"
            element={
              <AdminRoute>
                <AdminMonthlyAttendance />
              </AdminRoute>
            }
          />
          <Route
            path="/user-attendance"
            element={
              <AdminHrRoute>
                <AdminAttendanceReport />
              </AdminHrRoute>
            }
          />
          <Route
            path="/notification"
            element={
              <AdminRoute>
                <Notification />
              </AdminRoute>
            }
          />
          <Route
            path="/Invoice"
            element={
              <AdminRoute>
                <ClientInvoice />
              </AdminRoute>
            }
          />

          {/* Admin and HR only */}
          <Route
            path="/regularization"
            element={
              <AdminHrRoute>
                <Regularization />
              </AdminHrRoute>
            }
          />
          <Route
            path="/assets"
            element={
              <AdminHrRoute>
                <AdminAssestsPage />
              </AdminHrRoute>
            }
          />
          <Route
            path="/website-contact-us"
            element={
              <AdminRoute>
                <WebsiteContactUs />
              </AdminRoute>
            }
          />
          <Route
            path="/career"
            element={
              <AdminHrRoute>
                <CareerAndTraining />
              </AdminHrRoute>
            }
          />
          <Route
            path="/job-details/:id"
            element={
              <AdminHrRoute>
                <JobDetails />
              </AdminHrRoute>
            }
          />
          <Route
            path="/create-letters"
            element={
              <AdminHrRoute>
                <AdminHrLetters />
              </AdminHrRoute>
            }
          />
        </Route>
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
        <Route
          path="/admin-dashboard"
          element={<Navigate to="/dashboard" replace />}
        />
      </Routes>
    </>
  );
};

export default App;
