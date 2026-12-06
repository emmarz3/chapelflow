import { describe, expect, it } from "vitest";
import { buildDemoUser } from "../lib/permissions";
import {
  onboardingTours,
  selectOnboardingTour,
  isOnboardingTarget,
} from "../features/onboarding/onboarding-config";
import {
  contextualTaskGuides,
  selectContextualTaskGuides,
} from "../features/onboarding/task-guides";

const registeredAppRoutes = new Set([
  "/app",
  "/app/account",
  "/app/giving",
  "/app/announcements",
  "/app/upper-room",
  "/app/notifications",
  "/app/notification-settings",
  "/app/community-oversight",
  "/app/leadership-notices",
  "/app/operations",
  "/app/members",
  "/app/attendance",
  "/app/chapel-pass",
  "/app/my-attendance",
  "/app/join-community",
  "/app/profile/edit",
  "/app/events",
  "/app/communities",
  "/app/care",
  "/app/admin/control-room",
  "/app/media",
]);

describe("guided onboarding manifests", () => {
  it("uses only registered routes and stable target contracts", () => {
    const stepIds = new Set<string>();
    for (const tour of Object.values(onboardingTours)) {
      for (const step of tour.steps) {
        const pathname = new URL(step.route, "https://chapelflow.test")
          .pathname;
        expect(
          registeredAppRoutes.has(pathname),
          `${tour.key}:${step.id} route`,
        ).toBe(true);
        expect(
          isOnboardingTarget(step.target),
          `${tour.key}:${step.id} target`,
        ).toBe(true);
        if (step.mobileTarget) {
          expect(
            isOnboardingTarget(step.mobileTarget),
            `${tour.key}:${step.id} mobile target`,
          ).toBe(true);
        }
        expect(stepIds.has(`${tour.key}:${step.id}`)).toBe(false);
        stepIds.add(`${tour.key}:${step.id}`);
      }
    }
  });

  it("selects student, staff and guest member content separately", () => {
    const member = buildDemoUser("member");
    expect(selectOnboardingTour(member)?.key).toBe("student_member");
    expect(selectOnboardingTour({ ...member, community: "staff" })?.key).toBe(
      "staff_member",
    );
    expect(selectOnboardingTour({ ...member, community: "guest" })?.key).toBe(
      "guest_member",
    );
    expect(
      selectOnboardingTour({ ...member, community: "guest" })?.steps.map(
        ({ id }) => id,
      ),
    ).not.toContain("chapel_pass");
  });

  it("keeps the five supported role experiences distinct and excludes other roles", () => {
    expect(selectOnboardingTour(buildDemoUser("unit_leader"))?.key).toBe(
      "unit_leader",
    );
    expect(selectOnboardingTour(buildDemoUser("fellowship_leader"))?.key).toBe(
      "fellowship_leader",
    );
    expect(selectOnboardingTour(buildDemoUser("chaplain"))?.key).toBe(
      "chaplain",
    );
    expect(selectOnboardingTour(buildDemoUser("student_chaplain"))?.key).toBe(
      "student_chaplain",
    );
    expect(selectOnboardingTour(buildDemoUser("super_admin"))).toBeNull();
    expect(selectOnboardingTour(buildDemoUser("treasurer"))).toBeNull();
  });

  it("filters permission-gated pages using the authenticated permission set", () => {
    const chaplain = buildDemoUser("chaplain");
    const restricted = selectOnboardingTour({
      ...chaplain,
      permissions: chaplain.permissions.filter(
        (permission) =>
          permission !== "media:write" && permission !== "attendance:write",
      ),
    });
    expect(restricted?.steps.map(({ id }) => id)).not.toContain(
      "sermons_gallery",
    );
    expect(restricted?.steps.map(({ id }) => id)).not.toContain("control_room");
    expect(restricted?.steps.map(({ id }) => id)).toContain("attendance");
  });

  it("covers the distinct workflows without crossing role scopes", () => {
    const stepIds = (role: Parameters<typeof buildDemoUser>[0]) =>
      selectOnboardingTour(buildDemoUser(role))?.steps.map(({ id }) => id) ??
      [];

    for (const role of ["unit_leader", "fellowship_leader"] as const) {
      expect(stepIds(role)).toEqual(
        expect.arrayContaining([
          "leadership_notices",
          "operations",
          "community",
          "members",
          "events",
        ]),
      );
    }

    expect(stepIds("member")).toEqual(
      expect.arrayContaining([
        "chapel_pass",
        "attendance_history",
        "giving",
        "announcements",
        "join_community",
      ]),
    );
    for (const community of ["staff", "guest"] as const) {
      const user = { ...buildDemoUser("member"), community };
      const ids = selectOnboardingTour(user)?.steps.map(({ id }) => id) ?? [];
      expect(ids).toEqual(expect.arrayContaining(["giving", "announcements"]));
      expect(ids).not.toContain("chapel_pass");
      expect(ids).not.toContain("attendance_history");
      expect(ids).not.toContain("join_community");
    }

    expect(stepIds("chaplain")).toEqual(
      expect.arrayContaining([
        "attendance",
        "community_oversight",
        "leadership_notices",
        "sermons_gallery",
        "gallery",
      ]),
    );
    const chaplain = buildDemoUser("chaplain");
    expect(
      selectOnboardingTour({
        ...chaplain,
        permissions: [...chaplain.permissions, "attendance:write"],
      })?.steps.map(({ id }) => id),
    ).toContain("control_room");
    expect(stepIds("student_chaplain")).toEqual(
      expect.arrayContaining([
        "community_oversight",
        "leadership_notices",
        "gallery",
      ]),
    );
    expect(
      onboardingTours.chaplain.steps.find(({ id }) => id === "community_oversight")
        ?.description,
    ).toContain("read-only");
    expect(
      onboardingTours.student_chaplain.steps.find(({ id }) => id === "community_oversight")
        ?.description,
    ).toContain("student oversight scope");
  });

  it("keeps contextual guides on verified routes and gates sensitive workflows", () => {
    for (const guide of contextualTaskGuides) {
      expect(registeredAppRoutes.has(guide.route), `${guide.id} route`).toBe(true);
    }

    const student = buildDemoUser("member");
    expect(
      selectContextualTaskGuides(student, "/app/join-community", "")[0]?.title,
    ).toContain("Unit or Fellowship");
    expect(
      selectContextualTaskGuides(
        { ...student, community: "guest" },
        "/app/join-community",
        "",
      ),
    ).toHaveLength(0);

    const chaplain = buildDemoUser("chaplain");
    expect(
      selectContextualTaskGuides(
        chaplain,
        "/app/media",
        "?content_type=SERMON",
      )[0]?.id,
    ).toBe("chaplain_publish_sermon");
    expect(
      selectContextualTaskGuides(
        {
          ...chaplain,
          permissions: chaplain.permissions.filter(
            (permission) => permission !== "media:write",
          ),
        },
        "/app/media",
        "?content_type=SERMON",
      ),
    ).toHaveLength(0);
  });
});
