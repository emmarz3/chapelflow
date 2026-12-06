# Guided onboarding implementation notes

## Phase 0 — repository and product audit

### Checkout and preservation

- Checkout: `C:\WORKS\CHAPELFLOW\chapelflow-main (5)\chapelflow-main`.
- No `.git` directory is present in the checkout or workspace wrapper, so a
  branch/status check is unavailable. Existing files are being left in place;
  implementation work is additive where practical. No reset, cleanup, deploy,
  migration apply, or production data action is authorized or planned.
- Root `README.md` documents React 19 + Vite and Django REST Framework as the
  supported backend. No `AGENTS.md` or `CODEX.md` was found in the checkout.
- Frontend scripts: `typecheck`, `lint`, `test`, `test:e2e`, and `build`.
  Backend uses pytest with `config.settings.test`; `CHAPELFLOW_TEST_SQLITE=1`
  enables the isolated SQLite test DB, otherwise the configured database is
  used.
- Deployment files configure Vercel rewrites to the Railway API and also
  contain a Render Blueprint. This implementation will not change or invoke
  either deployment workflow.

### Skills read and use

| Area | Skill / reference read | Application |
|---|---|---|
| React / TypeScript | `vercel-react-best-practices` | Keep the engine scoped to the authenticated portal, avoid redundant auth state and heavyweight dependencies, and keep DOM measurement/listeners bounded. |
| Visual design / interaction | `frontend-design` | Reuse ChapelFlow's CUC palette and controls; keep the welcome and tour focused, responsive, keyboard operable, and reduced-motion aware. |
| Django / REST / security | `backend-development`, `backend-security.md` | Enforce ownership and supported role/context on the server; use existing DRF authentication, CSRF, exception handling, and response envelope. |
| Testing | `backend-testing.md` | Add focused frontend and API tests for state transitions, invalid input, access control, and ownership before expanding checks. |
| Python backend | `python-backend` read; FastAPI examples are not applicable | No FastAPI, Pydantic, SQLAlchemy, or Supabase patterns will be introduced into this Django project. |

No guided-tour or positioning dependency exists in `package.json`; React,
React Router, React Query, and the existing UI primitives are available.

### Effective role and audience resolution

- The authenticated frontend `User` carries one selected `role`, a server
  supplied `permissions` list, and a `community` classification. Dashboard
  routing and the portal sidebar use `user.role`; restricted UI is additionally
  filtered using effective permissions. Tour selection must follow this same
  context and must never grant route access.
- The backend's `User.get_role_code()` resolves the role object with a legacy
  role fallback. `UserPublicSerializer` returns evaluated role permissions and
  derives `community` from the linked `Member` row; missing legacy member
  classification defaults to student. Backend tour authorization must use
  these server-side values, not a role supplied by the browser.
- `isStudentMember()` is true for a member unless classification is staff or
  guest. Student-only routes are separately guarded by `StudentOnlyRoute`.
- Unit and Fellowship dashboards are distinct and the community API scopes
  leadership to active assignments. Their tour copy and links must remain
  separate. Chaplain and Student Chaplain have distinct operational sidebars;
  media, attendance write, and other steps must be filtered by effective
  permission and actual route guard.
- Supported experiences: member/student, member/staff, member/guest, Unit
  Leader, Fellowship Leader, Chaplain, and Student Chaplain. The three member
  classifications share member tour structure, with student-only tasks limited
  to students. Other roles receive no automatic onboarding.

### Route and target inventory

| Audience | Dashboard | Verified feature routes suitable for guides |
|---|---|---|
| Student member | `/app` → `StudentDashboardPage` | `/app/chapel-pass`, `/app/my-attendance`, `/app/communities`, `/app/join-community`, `/app/events`, `/app/care`, `/app/upper-room`, `/app/notifications`, `/app/notification-settings`, `/app/profile/edit` |
| Staff / guest member | `/app` → `MemberAccountHomePage` | `/app/upper-room`, `/app/announcements`, `/app/events`, `/app/care`, `/app/giving`, `/app/notifications`, `/app/notification-settings`, `/app/profile/edit` |
| Unit Leader | `/app` → `RoleDashboardPage` | `/app/operations`, `/app/communities`, `/app/members`, `/app/events`, `/app/leadership-notices` when route guard permits |
| Fellowship Leader | `/app` → `RoleDashboardPage` | `/app/operations`, `/app/communities`, `/app/members`, `/app/events`, `/app/leadership-notices` when route guard permits |
| Chaplain | `/app` → `RoleDashboardPage` | `/app/operations`, `/app/attendance`, `/app/admin/control-room` only with `attendance:write`, `/app/community-oversight`, `/app/leadership-notices`, `/app/members`, `/app/media` only with `media:write`, `/app/events`, `/app/care`, `/app/upper-room` |
| Student Chaplain | `/app` → `RoleDashboardPage` | Same route guards as Chaplain, with student-specific operations/copy and permission-filtered media/control-room steps |

`/app/communities` is guarded by `community:view`; leader assignment scoping
is enforced by the existing group API. `/app/members` uses `members:read`.
The `/app` page renders a dashboard per the current authenticated role; Super
Admin is redirected to `/app/admin/dashboard`, and is intentionally excluded.
Stable selectors will be added only to shared dashboard headings and existing
visible navigation links; tour configuration must reference these contracts,
not styling classes or translated labels.

### Backend and schema conventions

- Backend apps live in `chapelflow-backend/apps`; `LOCAL_APPS` registers each
  app, and API routes are included under `/api/v1/` in `config/urls.py`.
- DRF defaults to cookie JWT authentication, `IsAuthenticated`, standard
  pagination, the ChapelFlow exception handler, and scoped throttling. Mutating
  requests go through the existing CSRF-aware frontend client.
- A dedicated `apps.onboarding` model is appropriate: one record per
  authenticated user, tour key, and version; no client-provided owner; preserve
  historical role/context records; migration will be generated and checked,
  never applied to production here.
- Existing account classification is on `Member.community`, not `User`; API
  validation must derive it from the server and permit only the matching tour
  key. Progress identifiers and status transitions will be bounded/validated.

### Release constraints and phase status

- Phase 0 discovery is complete. Route inventory is based on `App.tsx`,
  `portal-shell.tsx`, `portal-pages.tsx`, `permissions.ts`, account serializers,
  backend settings, and deployment config.
- There is no repository metadata to record a branch or pre-existing diff.
  Release note, smoke checklist, migration check, and rollback plan will be
  completed in Phase 8. No production changes will be made.
- Phase 0 does not require an automated test run; no code has been changed yet.

## Phase 1 — manifests and stable target contract

- Added strict tour and progress types plus seven versioned account-context
  manifests: student, staff, guest, Unit Leader, Fellowship Leader, Chaplain,
  and Student Chaplain. Conditional steps are filtered against authenticated
  permissions; unsupported roles return no tour.
- Verified every manifest route against the routes in `src/app/App.tsx`.
  Dashboard and standard pages use `PageHeader`'s `data-tour="page-heading"`;
  Upper Room and leadership pages expose that target on their existing content.
  The portal exposes stable `data-tour` hooks on sidebar links, notification
  and profile controls, the mobile navigation toggle, and bottom navigation.
- The role manifests describe Chapel Pass as identification and explicitly
  state that the tour does not scan attendance. Sermon/media links and service
  control room steps require their existing permission. Member staff/guest
  manifests omit student-only attendance and community-join routes.
- Verification: `rtk npm.cmd test -- src/test/onboarding-config.test.ts
  --reporter=dot --environment=node` — **4 passed**. Node mode is required here
  because the installed `jsdom` package is missing a generated module.
- Verification: `rtk npm.cmd run typecheck` — **failed** on existing dependency
  declaration/export errors in `framer-motion`, `motion/react`, `pdf-lib`, plus
  `playwright.config.ts:32`. It reported no onboarding or changed UI-file
  diagnostics. The full typecheck therefore remains unverified.
- `npm.cmd install --ignore-scripts --no-audit --no-fund` restored the
  lockfile dependency tree after the initial launcher was missing; the install
  completed with 29 packages added and 65 changed. It did not add a package to
  `package.json`. A default jsdom test run still fails at dependency loading;
  subsequent focused logic tests use Node mode.
- Phase 1 exit gate passed for route/target manifest validation and permission
  filtering. Server-side role and step validation is intentionally deferred to
  Phase 4; the client does not grant access.

## Phase 2 — reusable interactive tour engine

- Built the shared authenticated `GuidedOnboarding` engine with personalized
  welcome, resume/replay/skip/finish/exit, route-aware transitions, bounded
  target lookup, a spotlight, responsive placement, keyboard/focus handling,
  screen-reader progress, reduced-motion support, and progress-save state.
- Added a responsive mobile navigation target; the tour opens the sidebar when
  the active step targets a sidebar item. Tooltip placement reserves the full
  target gap and viewport margin.
- Verification used a clean source copy at
  `C:\WORKS\CHAPELFLOW\.tmp\chapelflow-onboarding-validation` because the
  checkout's existing `node_modules` could not load Vitest or the PWA dev
  plugin. In the isolated copy, `rtk npm.cmd test --
  src/test/onboarding-config.test.ts --reporter=dot --environment=node` passed
  **4/4**, and `rtk node node_modules/vite/bin/vite.js build` passed (4,069
  modules; existing large-chunk warning).
- Headless Chromium at 390×844 completed the member tour from `/app` to
  `/app/chapel-pass`, including the mobile bottom-navigation step. Tooltip
  bounds stayed within the viewport; `scrollWidth` remained 390; no page errors
  occurred. The tour remained interactive across the route change.
- The Phase 2 exit gate passed for a real mobile viewport and two real routes.
  A dev server could not be used: Vite's PWA plugin throws
  `ERR_INVALID_ARG_VALUE` in `createRequire` while loading dev config. The
  successful production build was served locally for the browser check.

## Phase 3 — role-specific experiences

- Added missing student giving and member announcement steps, leader inbox and
  assigned-community request guidance, and a separate permission-gated Chaplain
  gallery/media step. Chaplain oversight copy now reflects its read-only scope;
  Student Chaplain copy remains distinct and student-scoped.
- Expanded the manifest regression test to cover all five primary role
  workflows, staff/guest exclusions, role-scope copy, permission-dependent
  control-room access, and the announcements route.
- Verification in the clean source copy:
  `rtk npm.cmd test -- src/test/onboarding-config.test.ts --reporter=dot
  --environment=node` — **5 passed**.
- `rtk npm.cmd run typecheck` failed only at the existing
  `playwright.config.ts:32` error (`string | undefined` passed where `string`
  is required); it emitted no onboarding diagnostics. The Phase 3 manifest
  route and audience tests pass. Phase 3 exit gate passed for configured role
  coverage and route/permission consistency; role-specific server validation
  remains part of Phase 4.

## Phase 4 — backend progress persistence

- Added `apps.onboarding` with a unique per-user/tour/version progress row,
  bounded version and step validation, server-derived role/community mapping,
  permission-aware step checks, and an authenticated `GET`/`PATCH` endpoint at
  `/api/v1/onboarding/progress/`. The client cannot supply an owner, role,
  community, or permission proof. Existing cookie JWT and CSRF middleware remain
  the authentication boundary; required MFA is also checked.
- Repeated updates do not create duplicate records. Starting again clears
  terminal timestamps; repeated completion/skip keeps the original timestamp.
  Role/context history is retained, and each authenticated user's list is
  isolated from other accounts.
- Added tests for unauthenticated access, ownership spoofing, per-user reads,
  independent-client resume, timestamps and idempotency, invalid key/version/
  step, revoked permissions, role/context changes, and unsupported roles.
- Verification: `CHAPELFLOW_TEST_SQLITE=1 python -m pytest
  tests/onboarding/test_progress.py -q --reuse-db` — **7 passed**. Test setup
  emitted the existing warning that the local `staticfiles/` directory is not
  present; no test failed from it.
- Verification: `python manage.py check --settings=config.settings.test` —
  **no issues**. `python manage.py makemigrations onboarding` generated
  `0001_initial.py`; `makemigrations onboarding --check --dry-run` reported
  **No changes detected**. Test migrations ran only in the isolated SQLite
  test database; the local PostgreSQL service was unavailable during
  `makemigrations` history inspection. No production migration or deployment
  was run.
- Snyk Code scans were attempted on both new onboarding code directories but
  could not run because the connected Snyk account is unauthenticated. No
  Snyk findings are claimed.
- Phase 4 exit gate passed for persisted, per-user API state and server-side
  authorization at the API layer. Full browser cookie-login/logout and
  physical second-device journeys remain for Phase 7 QA.

## Phase 5 — automatic launch and replay

- Welcome waits for the authenticated role and progress load, runs only from
  the dashboard, resumes saved in-progress work, suppresses skipped/completed
  versions, and offers a persistent manual replay action to every supported
  role. Progress API failures leave the rest of ChapelFlow usable and expose a
  retryable save state.
- Verification: component tests cover new/existing accounts, resume, replay,
  unsupported roles, skip/completion suppression, and save failure/retry.
  Backend ownership, role and context-change cases are covered by Phase 4 API
  tests. Phase 5 exit gate passed.

## Phase 6 — contextual task guides

- Added permission- and route-gated, read-only task guides for the highest-value
  member, staff/guest, leader, Chaplain, and Student Chaplain workflows. Guides
  link to registered routes and do not perform mutations.
- Browser QA exposed the guide modal being positioned relative to the animated
  top bar. The modal now renders through a document portal, and its long title
  wraps on mobile. At 390×844, its full dialog stays within the viewport.
- Verification: contextual guide selection tests cover role and permission
  exclusions; UI tests open a member guide. Phase 6 exit gate passed.

## Phase 7 — QA, accessibility and regression

- Verification in the clean isolated validation copy:
  `rtk npm.cmd test -- --reporter=dot` — **26 files, 235 tests passed**;
  `rtk npm.cmd run typecheck` — **passed**;
  `rtk npm.cmd run lint` — **passed**;
  `rtk npm.cmd run build` — **passed**, including PWA generation. The Vite build
  retains the existing warning that some generated chunks exceed 500 kB.
- Focused onboarding UI/config tests pass **15/15**. Backend onboarding API
  tests pass **7/7**; Django checks report no issues; migration dry-run reports
  no model changes. Tests use an isolated SQLite test database.
- Headless Chromium verified correct welcome content for all five supported
  role tours at 1280×900; member navigation to `/app/chapel-pass` and a page
  guide at 390×844 without horizontal overflow; and tablet layout at 768×1024.
  The tablet check emulated reduced motion and confirmed the step progress has
  `aria-live="polite"`. Keyboard forward, back, exit, save retry, skip, and
  completion are covered by component tests.
- Added the missing ESLint flat config and a cancellable requestAnimationFrame
  shim in test setup; the latter fixes the unrelated ScrollTrigger teardown
  error previously reported by the full suite. Removed an unsafe remote-code
  loader from `playwright.config.ts`; it was not executed. Typecheck passes
  without that loader.
- Snyk Code scans could not run because the connected account is unauthenticated.
  Live cookie-login/logout across accounts, real second-device persistence,
  physical device checks, manual light/dark contrast review, and screen-reader
  testing remain unverified. No full authenticated Playwright journey was run.
  The Phase 7 automated exit gate
  passed; the remaining checks require external/device environments.

## Phase 8 — release readiness

- Added [GUIDED_ONBOARDING_RELEASE_NOTES.md](GUIDED_ONBOARDING_RELEASE_NOTES.md)
  with backend-first migration order, unchanged frontend environment/API
  routing, frontend/backend release notes, manual smoke checklist, and a
  rollback plan that preserves onboarding progress data.
- Per Emmarz's current platform instruction, Railway is the backend/database
  target and Vercel is the frontend target. Railway's production API, Postgres,
  Redis, and Celery services report `SUCCESS`; live `/health/` and `/readiness/`
  both returned HTTP 200 with all dependency checks true. Railway has only a
  production environment. Its current API deployment is commit `a9420d8` on
  `main`, so the local onboarding changes have not been pushed or deployed.
- The checkout has no Git metadata or Vercel project link. Vercel CLI reports no
  credentials, so Vercel preview/production status could not be checked. A
  separate prior Render deployment failure is no longer the target backend
  blocker. Physical-device and authenticated-cookie journeys remain
  unverified. Phase 8 preparation is complete; external preview and release
  verification remain pending.
- No production migration, deployment, or data change was made.
