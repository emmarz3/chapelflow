import type { Permission, User } from "../../types/domain";
import type {
  OnboardingAudience,
  OnboardingStep,
  OnboardingTour,
} from "./onboarding-types";

const dashboard = (title: string, description: string): OnboardingStep => ({
  id: "dashboard",
  route: "/app",
  target: "page-heading",
  title,
  description,
});

const page = (
  id: string,
  route: string,
  title: string,
  description: string,
  requires?: Permission[],
  action?: string,
): OnboardingStep => ({
  id,
  route,
  target: "page-heading",
  title,
  description,
  ...(requires ? { requires } : {}),
  ...(action ? { action } : {}),
});

const portalSteps: OnboardingStep[] = [
  {
    id: "profile_menu",
    route: "/app",
    target: "profile-menu-toggle",
    title: "Your account menu",
    description:
      "Open this menu for your account details and the dashboard tour replay option.",
  },
  {
    id: "notification_control",
    route: "/app",
    target: "notification-toggle",
    title: "Notifications",
    description:
      "Open recent updates here. Notification preferences are available from the navigation menu.",
  },
  {
    id: "portal_navigation",
    route: "/app",
    target: "navigation:/app/upper-room",
    mobileTarget: "mobile-bottom-navigation",
    title: "Move around ChapelFlow",
    description:
      "Use the side menu to open tools available to your account. On a phone, the bottom bar offers common destinations and More opens the full menu.",
  },
];

const tours: Record<OnboardingAudience, OnboardingTour> = {
  student_member: {
    key: "student_member",
    audience: "student_member",
    version: 1,
    title: "Welcome to ChapelFlow",
    description:
      "A quick look at the chapel tools available to you as a student.",
    steps: [
      dashboard(
        "Your chapel dashboard",
        "Your dashboard brings together your pass, attendance summary, upcoming chapel activity, and communities.",
      ),
      ...portalSteps,
      page(
        "chapel_pass",
        "/app/chapel-pass",
        "Your Chapel Pass",
        "Open your personal pass when an usher asks you to scan their attendance QR code.",
        undefined,
        "The pass is for identification at a service. This guide will not scan or change attendance.",
      ),
      page(
        "attendance_history",
        "/app/my-attendance",
        "Your attendance history",
        "Review your recorded compulsory services and voluntary chapel participation.",
      ),
      page(
        "communities",
        "/app/communities",
        "Your communities",
        "See the Fellowships and Units you belong to, with their own leaders and activities.",
        ["community:view"],
      ),
      page(
        "join_community",
        "/app/join-community",
        "Request to join a community",
        "Choose a Fellowship or Unit and send a request through its own membership workflow.",
      ),
      page(
        "events",
        "/app/events",
        "Chapel events",
        "Find upcoming services, programmes, and events open to your account.",
        ["events:read"],
      ),
      page(
        "giving",
        "/app/giving",
        "Offerings and tithes",
        "Review the giving options available to your account. Starting a payment is always your choice.",
      ),
      page(
        "announcements",
        "/app/announcements",
        "Chapel announcements",
        "Read chapel announcements and updates shared with your account.",
      ),
      page(
        "prayer_care",
        "/app/care",
        "Prayer and care",
        "Find the chapel's care options and choose the request that fits your need.",
      ),
      page(
        "upper_room",
        "/app/upper-room",
        "The Upper Room",
        "Read and share chapel community updates in the social space.",
      ),
      page(
        "notifications",
        "/app/notification-settings",
        "Your notifications",
        "Choose which ChapelFlow updates you receive and how they reach you.",
      ),
      page(
        "profile",
        "/app/profile/edit",
        "Your profile and security",
        "Review your account details and security settings.",
      ),
    ],
  },
  staff_member: {
    key: "staff_member",
    audience: "staff_member",
    version: 1,
    title: "Welcome to ChapelFlow",
    description:
      "A quick look at the chapel tools available to your staff account.",
    steps: [
      dashboard(
        "Your chapel account",
        "Your dashboard gives you a starting point for chapel updates and services.",
      ),
      ...portalSteps,
      page(
        "events",
        "/app/events",
        "Chapel events",
        "Find upcoming chapel services, programmes, and events.",
        ["events:read"],
      ),
      page(
        "announcements",
        "/app/announcements",
        "Chapel announcements",
        "Read chapel announcements and updates shared with your account.",
      ),
      page(
        "prayer_care",
        "/app/care",
        "Prayer and care",
        "Find the chapel's care options and choose the request that fits your need.",
      ),
      page(
        "upper_room",
        "/app/upper-room",
        "The Upper Room",
        "Read and share chapel community updates in the social space.",
      ),
      page(
        "giving",
        "/app/giving",
        "Offerings and tithes",
        "View the giving options available to your account. Starting a payment is always your choice.",
      ),
      page(
        "notifications",
        "/app/notification-settings",
        "Your notifications",
        "Choose which ChapelFlow updates you receive and how they reach you.",
      ),
      page(
        "profile",
        "/app/profile/edit",
        "Your profile and security",
        "Review your account details and security settings.",
      ),
    ],
  },
  guest_member: {
    key: "guest_member",
    audience: "guest_member",
    version: 1,
    title: "Welcome to ChapelFlow",
    description:
      "A quick look at the chapel tools available to your guest account.",
    steps: [
      dashboard(
        "Your chapel account",
        "Your dashboard gives you a starting point for chapel updates and services.",
      ),
      ...portalSteps,
      page(
        "events",
        "/app/events",
        "Chapel events",
        "Find upcoming chapel services, programmes, and events.",
        ["events:read"],
      ),
      page(
        "announcements",
        "/app/announcements",
        "Chapel announcements",
        "Read chapel announcements and updates shared with your account.",
      ),
      page(
        "prayer_care",
        "/app/care",
        "Prayer and care",
        "Find the chapel's care options and choose the request that fits your need.",
      ),
      page(
        "upper_room",
        "/app/upper-room",
        "The Upper Room",
        "Read and share chapel community updates in the social space.",
      ),
      page(
        "giving",
        "/app/giving",
        "Offerings and tithes",
        "View the giving options available to your account. Starting a payment is always your choice.",
      ),
      page(
        "notifications",
        "/app/notification-settings",
        "Your notifications",
        "Choose which ChapelFlow updates you receive and how they reach you.",
      ),
      page(
        "profile",
        "/app/profile/edit",
        "Your profile and security",
        "Review your account details and security settings.",
      ),
    ],
  },
  unit_leader: {
    key: "unit_leader",
    audience: "unit_leader",
    version: 1,
    title: "Welcome to your Unit workspace",
    description:
      "A quick guide to the Unit tools available within your assigned community.",
    steps: [
      dashboard(
        "Your Unit dashboard",
        "Use this page to reach the Unit operations assigned to your account.",
      ),
      ...portalSteps,
      page(
        "leadership_notices",
        "/app/leadership-notices",
        "Leadership inbox",
        "Read announcements shared with chapel leaders and open the details relevant to your assigned Unit.",
      ),
      page(
        "operations",
        "/app/operations",
        "Unit operations",
        "Review the operational workspace available to your Unit role.",
      ),
      page(
        "community",
        "/app/communities",
        "Your assigned Unit community",
        "Review your Unit community and pending join requests. Use its existing controls when you choose to approve or reject a request; this guide never changes membership.",
        ["community:view"],
      ),
      page(
        "members",
        "/app/members",
        "Member directory",
        "Find member information available to this leadership role.",
        ["members:read"],
      ),
      page(
        "events",
        "/app/events",
        "Meetings and programmes",
        "Review the events and programmes visible to your account.",
        ["events:read"],
      ),
      page(
        "prayer_care",
        "/app/care",
        "Prayer and care",
        "Find the chapel's care options and the information available to your role.",
      ),
      page(
        "upper_room",
        "/app/upper-room",
        "The Upper Room",
        "Read chapel community updates and conversations.",
      ),
      page(
        "notifications",
        "/app/notification-settings",
        "Your notifications",
        "Choose which ChapelFlow updates you receive and how they reach you.",
      ),
      page(
        "profile",
        "/app/account",
        "Your account",
        "Review your profile and account details.",
      ),
    ],
  },
  fellowship_leader: {
    key: "fellowship_leader",
    audience: "fellowship_leader",
    version: 1,
    title: "Welcome to your Fellowship workspace",
    description:
      "A quick guide to the Fellowship tools available within your assigned community.",
    steps: [
      dashboard(
        "Your Fellowship dashboard",
        "Use this page to reach the Fellowship operations assigned to your account.",
      ),
      ...portalSteps,
      page(
        "leadership_notices",
        "/app/leadership-notices",
        "Leadership inbox",
        "Read announcements shared with chapel leaders and open the details relevant to your assigned Fellowship.",
      ),
      page(
        "operations",
        "/app/operations",
        "Fellowship operations",
        "Review the operational workspace available to your Fellowship role.",
      ),
      page(
        "community",
        "/app/communities",
        "Your assigned Fellowship",
        "Review your Fellowship community and pending join requests. Use its existing controls when you choose to approve or reject a request; this guide never changes membership.",
        ["community:view"],
      ),
      page(
        "members",
        "/app/members",
        "Member directory",
        "Find member information available to this leadership role.",
        ["members:read"],
      ),
      page(
        "events",
        "/app/events",
        "Meetings and programmes",
        "Review the events and programmes visible to your account.",
        ["events:read"],
      ),
      page(
        "prayer_care",
        "/app/care",
        "Prayer and care",
        "Find the chapel's care options and the information available to your role.",
      ),
      page(
        "upper_room",
        "/app/upper-room",
        "The Upper Room",
        "Read chapel community updates and conversations.",
      ),
      page(
        "notifications",
        "/app/notification-settings",
        "Your notifications",
        "Choose which ChapelFlow updates you receive and how they reach you.",
      ),
      page(
        "profile",
        "/app/account",
        "Your account",
        "Review your profile and account details.",
      ),
    ],
  },
  chaplain: {
    key: "chaplain",
    audience: "chaplain",
    version: 1,
    title: "Welcome to your Chaplain workspace",
    description:
      "A guide to Chapel oversight and the tools enabled for your account.",
    steps: [
      dashboard(
        "Your Chaplain dashboard",
        "Your dashboard brings together the chapel operations and community tools assigned to your role.",
      ),
      ...portalSteps,
      page(
        "operations",
        "/app/operations",
        "Chapel operations",
        "Review the operational workspace for chapel services and programmes.",
      ),
      page(
        "attendance",
        "/app/attendance",
        "Attendance and follow-up",
        "Review attendance information available to your role.",
        ["attendance:read"],
      ),
      page(
        "control_room",
        "/app/admin/control-room",
        "Service control room",
        "Open the attendance control room when your effective permissions allow it.",
        ["attendance:write"],
      ),
      page(
        "community_oversight",
        "/app/community-oversight",
        "Community oversight",
        "Review read-only community activity within your assigned chapel oversight scope. Community leaders retain their membership and posting controls.",
      ),
      page(
        "leadership_notices",
        "/app/leadership-notices",
        "Leadership announcements",
        "Read announcements shared with chapel leaders.",
      ),
      page(
        "members",
        "/app/members",
        "Student directory",
        "Find student records available to your account.",
        ["members:read"],
      ),
      page(
        "sermons_gallery",
        "/app/media?content_type=SERMON",
        "Sermon publishing",
        "Use the media workspace to publish sermons your account is permitted to manage.",
        ["media:write"],
        "Publishing happens only when you choose the existing publish action.",
      ),
      page(
        "gallery",
        "/app/media?content_type=GALLERY",
        "Gallery and media management",
        "Use the media workspace to manage chapel gallery content your account is permitted to manage.",
        ["media:write"],
        "Uploads and publishing happen only when you choose an existing media action.",
      ),
      page(
        "events",
        "/app/events",
        "Events and programmes",
        "Review chapel services, events, and programmes.",
        ["events:read"],
      ),
      page(
        "prayer_care",
        "/app/care",
        "Prayer and care",
        "Find the chapel's care workflows. Private care details are not included in this tour.",
      ),
      page(
        "upper_room",
        "/app/upper-room",
        "The Upper Room",
        "Read chapel community updates and conversations.",
      ),
      page(
        "notifications",
        "/app/notification-settings",
        "Your notifications",
        "Choose which ChapelFlow updates you receive and how they reach you.",
      ),
      page(
        "profile",
        "/app/account",
        "Your account",
        "Review your profile and account details.",
      ),
    ],
  },
  student_chaplain: {
    key: "student_chaplain",
    audience: "student_chaplain",
    version: 1,
    title: "Welcome to your Student Chaplain workspace",
    description:
      "A guide to student chapel coordination and the tools enabled for your account.",
    steps: [
      dashboard(
        "Your Student Chaplain dashboard",
        "Your dashboard brings together student chapel operations and community tools assigned to your role.",
      ),
      ...portalSteps,
      page(
        "operations",
        "/app/operations",
        "Student operations",
        "Review the operations workspace for student chapel activity.",
      ),
      page(
        "attendance",
        "/app/attendance",
        "Student participation and attendance",
        "Review attendance information available to your role.",
        ["attendance:read"],
      ),
      page(
        "control_room",
        "/app/admin/control-room",
        "Service control room",
        "Open the attendance control room only when your effective permissions allow it.",
        ["attendance:write"],
      ),
      page(
        "community_oversight",
        "/app/community-oversight",
        "Student community oversight",
        "Review community information within the student oversight scope assigned to your account.",
      ),
      page(
        "leadership_notices",
        "/app/leadership-notices",
        "Leadership announcements",
        "Read announcements shared with chapel leaders.",
      ),
      page(
        "members",
        "/app/members",
        "Student directory",
        "Find student records available to your account.",
        ["members:read"],
      ),
      page(
        "gallery",
        "/app/media",
        "Gallery uploads",
        "Use the media workspace for content your account is permitted to manage.",
        ["media:write"],
        "Uploads happen only when you choose an existing media action.",
      ),
      page(
        "events",
        "/app/events",
        "Events and programmes",
        "Review chapel services, events, and programmes.",
        ["events:read"],
      ),
      page(
        "prayer_care",
        "/app/care",
        "Prayer and care",
        "Find the chapel's care workflows. Private care details are not included in this tour.",
      ),
      page(
        "upper_room",
        "/app/upper-room",
        "The Upper Room",
        "Read chapel community updates and conversations.",
      ),
      page(
        "notifications",
        "/app/notification-settings",
        "Your notifications",
        "Choose which ChapelFlow updates you receive and how they reach you.",
      ),
      page(
        "profile",
        "/app/account",
        "Your account",
        "Review your profile and account details.",
      ),
    ],
  },
};

export function selectOnboardingTour(
  user: User | null | undefined,
): OnboardingTour | null {
  if (!user) return null;
  let audience: OnboardingAudience;
  if (user.role === "member") {
    audience =
      user.community === "staff"
        ? "staff_member"
        : user.community === "guest"
          ? "guest_member"
          : "student_member";
  } else if (
    user.role === "unit_leader" ||
    user.role === "fellowship_leader" ||
    user.role === "chaplain" ||
    user.role === "student_chaplain"
  ) {
    audience = user.role;
  } else {
    return null;
  }

  const tour = tours[audience];
  const permissions = new Set(user.permissions);
  return {
    ...tour,
    steps: tour.steps.filter(
      (step) =>
        !step.requires ||
        step.requires.every((permission) => permissions.has(permission)),
    ),
  };
}

export const onboardingTours = tours;

export function isOnboardingTarget(target: string): boolean {
  return (
    target === "page-heading" ||
    /^navigation:\/app\//.test(target) ||
    target === "profile-menu-toggle" ||
    target === "notification-toggle" ||
    target === "mobile-bottom-navigation"
  );
}
