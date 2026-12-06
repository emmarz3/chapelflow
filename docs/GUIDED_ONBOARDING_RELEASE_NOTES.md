# Guided Onboarding Release Notes

## Frontend

- Adds permission-aware welcome, resume, replay, and dashboard tours for student,
  staff, guest, Unit Leader, Fellowship Leader, Chaplain, and Student Chaplain
  accounts.
- Adds route-specific, read-only task guides for supported workflows.
- No frontend environment variables or API origin/rewrite settings were added
  or changed.

## Backend

- Adds `apps.onboarding` and the authenticated
  `/api/v1/onboarding/progress/` GET/PATCH endpoint.
- Migration `apps.onboarding.0001_initial` creates the per-user progress table
  and unique tour/version constraint. It does not rewrite or delete existing
  application data.
- Progress writes derive account role and permissions on the server and retain
  the existing cookie JWT, CSRF, and MFA boundaries.

## Deployment order

1. Review the generated migration and capture the normal pre-release database
   backup.
2. Deploy the backend migration and API first.
3. Smoke-test progress reads and writes with supported roles in staging.
4. Deploy the frontend and verify its existing API routing.
5. Keep production rollout pending explicit authorization.

## Current platform status (2026-12-06)

- Railway project `elegant-nurturing` has a `production` environment only.
  API, Postgres, Redis, and both Celery services report `SUCCESS`; live
  `/health/` and `/readiness/` returned HTTP 200, with database, Redis, and
  Celery broker checks true.
- Railway's current API deployment is commit `a9420d8` on `main` (WhatsApp
  support links). The local onboarding changes have not been pushed or
  deployed; this checkout has no Git metadata.
- No Railway staging environment is configured. The Vercel project is not
  linked in this checkout, and the Vercel CLI has no authenticated account, so
  no Vercel preview or production deployment could be inspected.
- No production migration, deployment, or database change was run for this
  onboarding release.

## Manual smoke checklist

- Sign in as each supported role and confirm the correct welcome content.
- Start a tour, follow at least one route transition, use Previous, then exit.
- Sign out and back in; confirm the saved step resumes for the same account.
- Skip and complete tours; confirm automatic welcome stays suppressed while
  manual replay remains available.
- Confirm guests, unsupported roles, and users without required permissions do
  not see out-of-scope steps or guides.
- Open a page guide and confirm it explains the workflow without submitting any
  action.
- Check desktop and mobile navigation, light and dark themes, keyboard focus,
  screen-reader announcements, and reduced-motion behavior.
- Verify login, logout, attendance, giving, media, membership, and existing
  permission guards.

## Rollback

- Roll back the frontend release first if it causes a regression. The backend
  progress endpoint and table are additive, so they can remain deployed while
  the frontend is reverted.
- Roll back the backend API only if required; keep the progress table and data
  unless an approved recovery plan confirms no user progress must be retained.
- Do not reverse `0001_initial` after progress has been written: dropping the
  table would delete that data. Take a backup and obtain explicit approval
  before any destructive migration rollback.

## Release gate status

- Local production build, typecheck, lint, focused frontend tests, backend
  onboarding tests, and migration consistency check passed.
- Railway production dependencies are healthy, but no staging environment is
  available and Vercel preview status remains unverified pending account access.
  Physical-device/authenticated-cookie journeys remain unverified. Production
  migration and deployment are pending explicit authorization.
