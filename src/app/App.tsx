import { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { PwaPrompt } from "../components/pwa-prompt";
import { OfflineAttendanceSync } from "../components/offline-attendance-sync";
import { ChapelFlowIntroGate } from "../components/intro/chapelflow-intro-gate";
import { RouteScrollManager } from "../components/route-scroll";
import { ToastProvider } from "../components/toast-provider";
import { CookieConsent } from "../features/cookie-consent";
import {
  ErrorBoundary,
  ErrorIndexPage,
  ErrorPage,
  ErrorRoutePage,
  ERROR_REGISTRY,
} from "../features/error-pages";

// Route modules stay outside the initial application bundle. Every page still
// renders under the shared Suspense boundary below and preserves its existing
// route-level guards and layouts.
const AccountProfilePage = lazy(() => import("../features/profile-photo").then((m) => ({ default: m.AccountProfilePage })));
const AuthLayout = lazy(() => import("../features/auth-pages").then((m) => ({ default: m.AuthLayout })));
const AuthNoticePage = lazy(() => import("../features/auth-pages").then((m) => ({ default: m.AuthNoticePage })));
const ForgotPasswordPage = lazy(() => import("../features/auth-pages").then((m) => ({ default: m.ForgotPasswordPage })));
const LoginPage = lazy(() => import("../features/auth-pages").then((m) => ({ default: m.LoginPage })));
const OtpPage = lazy(() => import("../features/auth-pages").then((m) => ({ default: m.OtpPage })));
const RequiredPasswordChangePage = lazy(() => import("../features/auth-pages").then((m) => ({ default: m.RequiredPasswordChangePage })));
const RegisterPage = lazy(() => import("../features/auth-pages").then((m) => ({ default: m.RegisterPage })));
const ResetPasswordPage = lazy(() => import("../features/auth-pages").then((m) => ({ default: m.ResetPasswordPage })));
const SuperAdminSetupPage = lazy(() => import("../features/auth-pages").then((m) => ({ default: m.SuperAdminSetupPage })));
const VerifyEmailPage = lazy(() => import("../features/auth-pages").then((m) => ({ default: m.VerifyEmailPage })));

const AttendanceKioskPage = lazy(() => import("../features/attendance-kiosk").then((m) => ({ default: m.AttendanceKioskPage })));
const StudentAttendancePassPage = lazy(() => import("../features/student-attendance-pass").then((m) => ({ default: m.StudentAttendancePassPage })));
const UsherAttendancePage = lazy(() => import("../features/usher-attendance").then((m) => ({ default: m.UsherAttendancePage })));
const UsherPortalShell = lazy(() => import("../features/usher-portal-shell").then((m) => ({ default: m.UsherPortalShell })));
const InstitutionalAccountsPage = lazy(() => import("../features/institutional-accounts").then((m) => ({ default: m.InstitutionalAccountsPage })));
const LaunchResetPage = lazy(() => import("../features/launch-reset").then((m) => ({ default: m.LaunchResetPage })));
const AdminOperationsPage = lazy(() => import("../features/admin-operations").then((m) => ({ default: m.AdminOperationsPage })));
const RoleOperationsPage = lazy(() => import("../features/role-operations").then((m) => ({ default: m.RoleOperationsPage })));
const GivingPage = lazy(() => import("../features/giving-page").then((m) => ({ default: m.GivingPage })));
const UpperRoomPage = lazy(() => import("../features/upper-room").then((m) => ({ default: m.UpperRoomPage })));
const CommunitySafetyPage = lazy(() => import("../features/moderation").then((m) => ({ default: m.CommunitySafetyPage })));
const NotificationSettingsPage = lazy(() => import("../features/notification-settings").then((m) => ({ default: m.NotificationSettingsPage })));
const GalleryPage = lazy(() => import("../features/gallery-page").then((m) => ({ default: m.GalleryPage })));
const CarolProgrammePage = lazy(() => import("../features/christmas-carol").then((m) => ({ default: m.CarolProgrammePage })));

const AdvertisePage = lazy(() => import("../features/advertising").then((m) => ({ default: m.AdvertisePage })));
const AdvertisingAdminPage = lazy(() => import("../features/advertising").then((m) => ({ default: m.AdvertisingAdminPage })));
const AdsDirectoryPage = lazy(() => import("../features/advertising").then((m) => ({ default: m.AdsDirectoryPage })));
const CommunityOversightPage = lazy(() => import("../features/leadership-channel").then((m) => ({ default: m.CommunityOversightPage })));
const LeadershipNoticesPage = lazy(() => import("../features/leadership-channel").then((m) => ({ default: m.LeadershipNoticesPage })));
const LeadershipNoticePage = lazy(() => import("../features/leadership-channel").then((m) => ({ default: m.LeadershipNoticePage })));

const StudentAttendanceHistoryPage = lazy(() => import("../features/student-portal").then((m) => ({ default: m.StudentAttendanceHistoryPage })));
const StudentAnnouncementsPage = lazy(() => import("../features/student-portal").then((m) => ({ default: m.StudentAnnouncementsPage })));
const StudentIdentityPassPage = lazy(() => import("../features/student-portal").then((m) => ({ default: m.StudentIdentityPassPage })));
const StudentJoinCommunityPage = lazy(() => import("../features/student-portal").then((m) => ({ default: m.StudentJoinCommunityPage })));
const StudentNotificationsPage = lazy(() => import("../features/student-portal").then((m) => ({ default: m.StudentNotificationsPage })));
const StudentProfilePage = lazy(() => import("../features/student-portal").then((m) => ({ default: m.StudentProfilePage })));
const StudentProfileEditorPage = lazy(() => import("../features/student-profile-editor").then((m) => ({ default: m.StudentProfileEditorPage })));

const AccessDeniedPage = lazy(() => import("../features/portal-shell").then((m) => ({ default: m.AccessDeniedPage })));
const NotFoundPage = lazy(() => import("../features/portal-shell").then((m) => ({ default: m.NotFoundPage })));
const PortalShell = lazy(() => import("../features/portal-shell").then((m) => ({ default: m.PortalShell })));
const ProtectedRoute = lazy(() => import("../features/portal-shell").then((m) => ({ default: m.ProtectedRoute })));
const StudentOnlyRoute = lazy(() => import("../features/portal-shell").then((m) => ({ default: m.StudentOnlyRoute })));

const AboutPage = lazy(() => import("../features/public-site").then((m) => ({ default: m.AboutPage })));
const FellowshipPage = lazy(() => import("../features/public-site").then((m) => ({ default: m.FellowshipPage })));
const UnitsPage = lazy(() => import("../features/public-site").then((m) => ({ default: m.UnitsPage })));
const HomePage = lazy(() => import("../features/public-site").then((m) => ({ default: m.HomePage })));
const LegalPage = lazy(() => import("../features/public-site").then((m) => ({ default: m.LegalPage })));
const PublicContentPage = lazy(() => import("../features/public-site").then((m) => ({ default: m.PublicContentPage })));
const PublicDetailPage = lazy(() => import("../features/public-site").then((m) => ({ default: m.PublicDetailPage })));
const PublicInfoPage = lazy(() => import("../features/public-site").then((m) => ({ default: m.PublicInfoPage })));
const PublicLayout = lazy(() => import("../features/public-site").then((m) => ({ default: m.PublicLayout })));
const StudentLeadersPage = lazy(() => import("../features/public-site").then((m) => ({ default: m.StudentLeadersPage })));

const DashboardPage = lazy(() => import("../features/portal-pages").then((m) => ({ default: m.DashboardPage })));
const MembersPage = lazy(() => import("../features/portal-pages").then((m) => ({ default: m.MembersPage })));
const AttendancePage = lazy(() => import("../features/portal-pages").then((m) => ({ default: m.AttendancePage })));
const EventsPage = lazy(() => import("../features/portal-pages").then((m) => ({ default: m.EventsPage })));
const OperationsPage = lazy(() => import("../features/portal-pages").then((m) => ({ default: m.OperationsPage })));
const AnalyticsPage = lazy(() => import("../features/portal-pages").then((m) => ({ default: m.AnalyticsPage })));

const CommunitiesPage = lazy(() => import("../features/community-pages").then((m) => ({ default: m.CommunitiesPage })));
const CommunityWorkspacePage = lazy(() => import("../features/community-pages").then((m) => ({ default: m.CommunityWorkspacePage })));
const LeadershipDirectoryPage = lazy(() => import("../features/community-pages").then((m) => ({ default: m.LeadershipDirectoryPage })));
const CommunityAdminPage = lazy(() => import("../features/community-pages").then((m) => ({ default: m.CommunityAdminPage })));
const LeadershipAdminPage = lazy(() => import("../features/community-pages").then((m) => ({ default: m.LeadershipAdminPage })));

const FinanceWorkspacePage = lazy(() => import("../features/ministry-workspaces").then((m) => ({ default: m.FinanceWorkspacePage })));
const VolunteerWorkspacePage = lazy(() => import("../features/ministry-workspaces").then((m) => ({ default: m.VolunteerWorkspacePage })));
const CareWorkspacePage = lazy(() => import("../features/ministry-workspaces").then((m) => ({ default: m.CareWorkspacePage })));

function RouteLoader() {
  return (
    <div className="route-loader" role="status">
      <span />
      <p>Loading page…</p>
    </div>
  );
}

export function App() {
  return (
    <>
      <ChapelFlowIntroGate />
      <RouteScrollManager />
      <ToastProvider>
        <ErrorBoundary>
          <Suspense fallback={<RouteLoader />}>
            <Routes>
            <Route element={<PublicLayout />}>
              <Route path="/" element={<HomePage />} />
              <Route path="/christmas/carol" element={<CarolProgrammePage />} />
              <Route
                path="/about"
                element={<AboutPage />}
              />
              <Route path="/fellowship" element={<FellowshipPage />} />
              <Route path="/units" element={<UnitsPage />} />
              <Route path="/student-leaders" element={<StudentLeadersPage />} />
              <Route
                path="/mission"
                element={<PublicInfoPage page="mission" />}
              />
              <Route
                path="/leadership"
                element={<PublicInfoPage page="leadership" />}
              />
              <Route
                path="/service-times"
                element={<PublicInfoPage page="services" />}
              />
              <Route
                path="/events"
                element={<PublicContentPage page="events" />}
              />
              <Route
                path="/events/:eventId"
                element={<PublicDetailPage kind="event" />}
              />
              <Route
                path="/sermons"
                element={<PublicContentPage page="sermons" />}
              />
              <Route
                path="/sermons/:sermonId"
                element={<PublicDetailPage kind="sermon" />}
              />
              <Route
                path="/livestream"
                element={<PublicContentPage page="livestream" />}
              />
              <Route
                path="/giving"
                element={<PublicContentPage page="giving" />}
              />
              <Route
                path="/gallery"
                element={<GalleryPage />}
              />
              <Route
                path="/gallery/:galleryId"
                element={<PublicDetailPage kind="gallery" />}
              />
              <Route path="/news" element={<PublicInfoPage page="news" />} />
              <Route
                path="/news/:articleId"
                element={<PublicDetailPage kind="article" />}
              />
              <Route
                path="/contact"
                element={<PublicInfoPage page="contact" />}
              />
              <Route path="/faq" element={<PublicInfoPage page="faq" />} />
              <Route path="/privacy" element={<LegalPage type="privacy" />} />
              <Route path="/terms" element={<LegalPage type="terms" />} />
              <Route path="/cookies" element={<LegalPage type="cookies" />} />
              <Route path="/community-standards" element={<LegalPage type="community" />} />
              <Route
                path="/accessibility"
                element={<LegalPage type="accessibility" />}
              />
            </Route>

            <Route
              path="/login"
              element={
                <AuthLayout>
                  <LoginPage />
                </AuthLayout>
              }
            />
            <Route
              path="/register"
              element={
                <AuthLayout>
                  <RegisterPage />
                </AuthLayout>
              }
            />
            <Route
              path="/setup/admin"
              element={
                <AuthLayout>
                  <SuperAdminSetupPage />
                </AuthLayout>
              }
            />
            <Route
              path="/forgot-password"
              element={
                <AuthLayout>
                  <ForgotPasswordPage />
                </AuthLayout>
              }
            />
            <Route
              path="/change-password-required"
              element={
                <AuthLayout>
                  <RequiredPasswordChangePage />
                </AuthLayout>
              }
            />
            <Route
              path="/reset-password"
              element={
                <AuthLayout>
                  <ResetPasswordPage />
                </AuthLayout>
              }
            />
            <Route
              path="/verify-email"
              element={
                <AuthLayout>
                  <VerifyEmailPage />
                </AuthLayout>
              }
            />
            <Route
              path="/verify-otp"
              element={
                <AuthLayout>
                  <OtpPage />
                </AuthLayout>
              }
            />
            <Route
              path="/account-locked"
              element={
                <AuthLayout>
                  <AuthNoticePage type="locked" />
                </AuthLayout>
              }
            />
            <Route
              path="/session-expired"
              element={
                <AuthLayout>
                  <AuthNoticePage type="expired" />
                </AuthLayout>
              }
            />

            <Route element={<ProtectedRoute />}>
              <Route element={<PortalShell />}>
                <Route path="/app" element={<DashboardPage />} />
                <Route path="/app/account" element={<AccountProfilePage />} />
                <Route path="/app/giving" element={<GivingPage />} />
                <Route path="/app/upper-room" element={<UpperRoomPage />} />
                <Route path="/app/ads" element={<AdsDirectoryPage />} />
                <Route element={<ProtectedRoute roles={["member"]} />}>
                  <Route path="/app/advertise" element={<AdvertisePage />} />
                </Route>
                <Route path="/app/community-safety" element={<CommunitySafetyPage />} />
                <Route path="/app/notifications" element={<StudentNotificationsPage />} />
                <Route path="/app/notification-settings" element={<NotificationSettingsPage />} />
                <Route element={<ProtectedRoute roles={["super_admin", "chaplain", "student_chaplain"]} />}>
                  <Route path="/app/community-oversight" element={<CommunityOversightPage />} />
                  <Route path="/app/community-oversight/:groupId" element={<CommunityOversightPage />} />
                </Route>
                <Route element={<ProtectedRoute roles={["super_admin", "chaplain", "student_chaplain", "unit_leader", "fellowship_leader", "member"]} />}>
                  <Route path="/app/leadership-notices" element={<LeadershipNoticesPage />} />
                  <Route path="/app/leadership-notices/:noticeId" element={<LeadershipNoticePage />} />
                </Route>
                <Route element={<ProtectedRoute roles={["chaplain", "student_chaplain", "unit_leader", "fellowship_leader"]} />}>
                  <Route path="/app/operations" element={<RoleOperationsPage />} />
                </Route>
                <Route element={<ProtectedRoute permission="members:read" />}>
                  <Route path="/app/members" element={<MembersPage />} />
                </Route>
                <Route
                  element={
                    <ProtectedRoute
                      permission="attendance:read"
                      roles={["super_admin", "chapel_admin", "chaplain", "student_chaplain"]}
                    />
                  }
                >
                  <Route path="/app/attendance" element={<AttendancePage />} />
                </Route>
                <Route element={<StudentOnlyRoute />}>
                  <Route
                    path="/app/chapel-pass"
                    element={<StudentAttendancePassPage />}
                  />
                  <Route
                    path="/app/my-attendance"
                    element={<StudentAttendanceHistoryPage />}
                  />
                  <Route
                    path="/app/identity-pass"
                    element={<StudentIdentityPassPage />}
                  />
                  <Route path="/app/profile" element={<StudentProfilePage />} />
                  <Route path="/app/join-community" element={<StudentJoinCommunityPage />} />
                </Route>
                <Route element={<ProtectedRoute roles={["member"]} />}>
                  <Route path="/app/profile/edit" element={<StudentProfileEditorPage />} />
                  <Route path="/app/announcements" element={<StudentAnnouncementsPage />} />
                </Route>
                <Route element={<ProtectedRoute permission="events:read" />}>
                  <Route path="/app/events" element={<EventsPage />} />
                </Route>
                <Route element={<ProtectedRoute permission="community:view" />}>
                  <Route
                    path="/app/communities"
                    element={<CommunitiesPage />}
                  />
                  <Route
                    path="/app/communities/:slug"
                    element={<CommunityWorkspacePage />}
                  />
                </Route>
                <Route path="/app/care" element={<CareWorkspacePage />} />
                <Route
                  element={<ProtectedRoute permission="leadership:view" />}
                >
                  <Route
                    path="/app/leadership"
                    element={<LeadershipDirectoryPage />}
                  />
                </Route>
                <Route
                  element={<ProtectedRoute permission="community:manage" />}
                >
                  <Route
                    path="/app/admin/communities"
                    element={<CommunityAdminPage />}
                  />
                </Route>
                <Route
                  element={<ProtectedRoute permission="leadership:manage" />}
                >
                  <Route
                    path="/app/admin/leadership"
                    element={<LeadershipAdminPage />}
                  />
                </Route>
                <Route element={<ProtectedRoute roles={["super_admin"]} />}>
                  <Route
                    path="/app/admin/dashboard"
                    element={<DashboardPage />}
                  />
                  <Route
                    path="/app/admin/accounts"
                    element={<InstitutionalAccountsPage />}
                  />
                  <Route path="/app/admin/advertising" element={<AdvertisingAdminPage />} />
                  <Route
                    path="/app/admin/launch-reset"
                    element={<LaunchResetPage />}
                  />
                </Route>
                <Route element={<ProtectedRoute permission="attendance:write" />}>
                  <Route
                    path="/app/admin/control-room"
                    element={<AdminOperationsPage />}
                  />
                </Route>
                <Route element={<ProtectedRoute permission="workers:read" />}>
                  <Route
                    path="/app/workers"
                    element={<VolunteerWorkspacePage />}
                  />
                </Route>
                <Route
                  element={<ProtectedRoute permission="communication:write" />}
                >
                  <Route
                    path="/app/communication"
                    element={<OperationsPage module="communication" />}
                  />
                </Route>
                <Route element={<ProtectedRoute permission="media:write" />}>
                  <Route
                    path="/app/media"
                    element={<OperationsPage module="media" />}
                  />
                </Route>
                <Route element={<ProtectedRoute permission="finance:read" />}>
                  <Route
                    path="/app/finance"
                    element={<FinanceWorkspacePage />}
                  />
                </Route>
                <Route element={<ProtectedRoute permission="assets:read" />}>
                  <Route
                    path="/app/assets"
                    element={<OperationsPage module="assets" />}
                  />
                </Route>
                <Route element={<ProtectedRoute permission="analytics:read" />}>
                  <Route path="/app/analytics" element={<AnalyticsPage />} />
                </Route>
                <Route element={<ProtectedRoute permission="cms:write" />}>
                  <Route
                    path="/app/cms"
                    element={<OperationsPage module="cms" />}
                  />
                </Route>
                <Route
                  element={<ProtectedRoute permission="branches:manage" />}
                >
                  <Route
                    path="/app/branches"
                    element={<OperationsPage module="branches" />}
                  />
                </Route>
                <Route element={<ProtectedRoute permission="audit:read" />}>
                  <Route
                    path="/app/audit"
                    element={<OperationsPage module="audit" />}
                  />
                </Route>
                <Route element={<ProtectedRoute roles={["super_admin", "chapel_admin"]} />}>
                  <Route
                    path="/app/settings"
                    element={<OperationsPage module="settings" />}
                  />
                </Route>
              </Route>
            </Route>

            <Route
              element={
                <ProtectedRoute
                  permission="attendance:write"
                  roles={["super_admin", "chapel_admin"]}
                />
              }
            >
              <Route
                path="/kiosk/attendance"
                element={<AttendanceKioskPage />}
              />
            </Route>
            <Route element={<ProtectedRoute roles={["attendance_usher"]} />}>
              <Route path="/usher" element={<UsherPortalShell />}>
                <Route index element={<Navigate to="/usher/attendance" replace />} />
                <Route path="attendance" element={<UsherAttendancePage />} />
              </Route>
            </Route>

            <Route path="/access-denied" element={<AccessDeniedPage />} />
            <Route
              path="/offline"
              element={<ErrorPage code="CF-NET-003" />}
            />
            <Route path="/404" element={<NotFoundPage />} />

            {/* Dedicated error page for every live error, each with its code */}
            <Route path="/error" element={<ErrorIndexPage />} />
            {Object.keys(ERROR_REGISTRY).map((code) => (
              <Route
                key={code}
                path={`/error/${code.toLowerCase()}`}
                element={<ErrorPage code={code} />}
              />
            ))}
            <Route path="/error/:code" element={<ErrorRoutePage />} />

            <Route path="*" element={<Navigate to="/404" replace />} />
          </Routes>
        </Suspense>
        </ErrorBoundary>
        <CookieConsent />
        <OfflineAttendanceSync />
        <PwaPrompt />
      </ToastProvider>
    </>
  );
}
