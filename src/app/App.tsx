import { AccountProfilePage } from "../features/profile-photo";
import { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { PwaPrompt } from "../components/pwa-prompt";
import { OfflineAttendanceSync } from "../components/offline-attendance-sync";
import { ChapelFlowIntro } from "../components/intro/chapelflow-intro";
import { RouteScrollManager } from "../components/route-scroll";
import { ToastProvider } from "../components/ui";
import {
  AuthLayout,
  AuthNoticePage,
  ForgotPasswordPage,
  LoginPage,
  OtpPage,
  RequiredPasswordChangePage,
  RegisterPage,
  ResetPasswordPage,
  SuperAdminSetupPage,
  VerifyEmailPage,
} from "../features/auth-pages";
import { AttendanceKioskPage } from "../features/attendance-kiosk";
import { StudentAttendancePassPage } from "../features/student-attendance-pass";
import { UsherAttendancePage } from "../features/usher-attendance";
import { UsherPortalShell } from "../features/usher-portal-shell";
import { UsherWebsiteQrPage } from "../features/usher-website-qr";
import { InstitutionalAccountsPage } from "../features/institutional-accounts";
import { LaunchResetPage } from "../features/launch-reset";
import { AdminOperationsPage } from "../features/admin-operations";
import { RoleOperationsPage } from "../features/role-operations";
import { GivingPage } from "../features/giving-page";
import { UpperRoomPage } from "../features/upper-room";
import { CommunitySafetyPage } from "../features/moderation";
import { NotificationSettingsPage } from "../features/notification-settings";
import { GalleryPage } from "../features/gallery-page";
import { AdvertisePage, AdvertisingAdminPage, AdsDirectoryPage } from "../features/advertising";
import { CommunityOversightPage, LeadershipNoticesPage, LeadershipNoticePage } from "../features/leadership-channel";
import {
  StudentAttendanceHistoryPage,
  StudentAnnouncementsPage,
  StudentIdentityPassPage,
  StudentJoinCommunityPage,
  StudentNotificationsPage,
  StudentProfilePage,
} from "../features/student-portal";
import { StudentProfileEditorPage } from "../features/student-profile-editor";
import {
  AccessDeniedPage,
  NotFoundPage,
  PortalShell,
  ProtectedRoute,
  StudentOnlyRoute,
} from "../features/portal-shell";
import {
  AboutPage,
  FellowshipPage,
  UnitsPage,
  CookieConsent,
  HomePage,
  LegalPage,
  PublicContentPage,
  PublicDetailPage,
  PublicInfoPage,
  PublicLayout,
  StudentLeadersPage,
} from "../features/public-site";
import {
  ErrorBoundary,
  ErrorIndexPage,
  ErrorPage,
  ErrorRoutePage,
  ERROR_REGISTRY,
} from "../features/error-pages";

const DashboardPage = lazy(() =>
  import("../features/portal-pages").then((module) => ({
    default: module.DashboardPage,
  })),
);
const MembersPage = lazy(() =>
  import("../features/portal-pages").then((module) => ({
    default: module.MembersPage,
  })),
);
const AttendancePage = lazy(() =>
  import("../features/portal-pages").then((module) => ({
    default: module.AttendancePage,
  })),
);
const EventsPage = lazy(() =>
  import("../features/portal-pages").then((module) => ({
    default: module.EventsPage,
  })),
);
const OperationsPage = lazy(() =>
  import("../features/portal-pages").then((module) => ({
    default: module.OperationsPage,
  })),
);
const AnalyticsPage = lazy(() =>
  import("../features/portal-pages").then((module) => ({
    default: module.AnalyticsPage,
  })),
);
const CommunitiesPage = lazy(() =>
  import("../features/community-pages").then((module) => ({
    default: module.CommunitiesPage,
  })),
);
const CommunityWorkspacePage = lazy(() =>
  import("../features/community-pages").then((module) => ({
    default: module.CommunityWorkspacePage,
  })),
);
const LeadershipDirectoryPage = lazy(() =>
  import("../features/community-pages").then((module) => ({
    default: module.LeadershipDirectoryPage,
  })),
);
const CommunityAdminPage = lazy(() =>
  import("../features/community-pages").then((module) => ({
    default: module.CommunityAdminPage,
  })),
);
const LeadershipAdminPage = lazy(() =>
  import("../features/community-pages").then((module) => ({
    default: module.LeadershipAdminPage,
  })),
);
const FinanceWorkspacePage = lazy(() =>
  import("../features/ministry-workspaces").then((module) => ({
    default: module.FinanceWorkspacePage,
  })),
);
const VolunteerWorkspacePage = lazy(() =>
  import("../features/ministry-workspaces").then((module) => ({
    default: module.VolunteerWorkspacePage,
  })),
);
const CareWorkspacePage = lazy(() =>
  import("../features/ministry-workspaces").then((module) => ({
    default: module.CareWorkspacePage,
  })),
);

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
      <ChapelFlowIntro />
      <RouteScrollManager />
      <ToastProvider>
        <ErrorBoundary>
          <Suspense fallback={<RouteLoader />}>
            <Routes>
            <Route element={<PublicLayout />}>
              <Route path="/" element={<HomePage />} />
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
                <Route path="website-qr" element={<UsherWebsiteQrPage />} />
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
