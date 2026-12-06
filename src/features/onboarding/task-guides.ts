import type { Permission, User } from "../../types/domain";
import { selectOnboardingTour } from "./onboarding-config";
import type { OnboardingAudience } from "./onboarding-types";

export interface ContextualTaskGuide {
  id: string;
  audience: OnboardingAudience;
  route: string;
  query?: string;
  requires?: Permission[];
  title: string;
  description: string;
  steps: string[];
  destination?: { label: string; route: string };
}

export const contextualTaskGuides: ContextualTaskGuide[] = [
  {
    id: "chapel_pass",
    audience: "student_member",
    route: "/app/chapel-pass",
    title: "Use your Chapel Pass",
    description: "Your pass identifies you when an usher records attendance.",
    steps: [
      "Open the pass when an usher asks you to identify yourself.",
      "Let the usher scan the service QR code with the attendance kiosk.",
      "This guide never scans the code or changes an attendance record.",
    ],
  },
  {
    id: "attendance_history",
    audience: "student_member",
    route: "/app/my-attendance",
    title: "Review attendance history",
    description: "Check the attendance recorded for your account.",
    steps: [
      "Review your recorded compulsory services and voluntary participation.",
      "If a record looks wrong, contact chapel staff using the existing support route.",
    ],
  },
  {
    id: "join_community",
    audience: "student_member",
    route: "/app/join-community",
    title: "Request to join a Unit or Fellowship",
    description: "Use the existing membership request workflow to connect with a community.",
    steps: [
      "Choose the Unit or Fellowship that fits your interests.",
      "Review the community details and submit a request only when you are ready.",
      "Check your membership status later; a leader reviews the request.",
    ],
  },
  {
    id: "prayer_care",
    audience: "student_member",
    route: "/app/care",
    title: "Send a Prayer and Care request",
    description: "Choose the care option that fits your need and share only what is needed.",
    steps: [
      "Read the request options and their privacy notes.",
      "Complete the existing form and submit it yourself when you are ready.",
      "This guide does not open, submit, or display private care details.",
    ],
  },
  {
    id: "find_sermons",
    audience: "student_member",
    route: "/app",
    title: "Find sermons and chapel content",
    description: "Published sermons are available from ChapelFlow's public content pages.",
    steps: [
      "Open Sermons to browse published messages and series.",
      "Use the Gallery for published chapel photos and videos.",
    ],
    destination: { label: "Open sermons", route: "/sermons" },
  },
  {
    id: "member_prayer_care",
    audience: "staff_member",
    route: "/app/care",
    title: "Send a Prayer and Care request",
    description: "Choose the care option that fits your need and share only what is needed.",
    steps: [
      "Read the request options and their privacy notes.",
      "Complete the existing form and submit it yourself when you are ready.",
      "This guide does not open, submit, or display private care details.",
    ],
  },
  {
    id: "student_events",
    audience: "student_member",
    route: "/app/events",
    title: "Find chapel events",
    description: "Check the details for upcoming services, programmes, and events.",
    steps: [
      "Open an event to review its date, time, venue, and other published details.",
      "Use a registration option only if the event page provides one and you choose to attend.",
    ],
  },
  {
    id: "staff_events",
    audience: "staff_member",
    route: "/app/events",
    title: "Find chapel events",
    description: "Check the details for upcoming services, programmes, and events.",
    steps: [
      "Open an event to review its date, time, venue, and other published details.",
      "Use a registration option only if the event page provides one and you choose to attend.",
    ],
  },
  {
    id: "guest_events",
    audience: "guest_member",
    route: "/app/events",
    title: "Find chapel events",
    description: "Check the details for upcoming services, programmes, and events.",
    steps: [
      "Open an event to review its date, time, venue, and other published details.",
      "Use a registration option only if the event page provides one and you choose to attend.",
    ],
  },
  {
    id: "guest_prayer_care",
    audience: "guest_member",
    route: "/app/care",
    title: "Send a Prayer and Care request",
    description: "Choose the care option that fits your need and share only what is needed.",
    steps: [
      "Read the request options and their privacy notes.",
      "Complete the existing form and submit it yourself when you are ready.",
      "This guide does not open, submit, or display private care details.",
    ],
  },
  {
    id: "unit_requests",
    audience: "unit_leader",
    route: "/app/communities",
    title: "Review Unit membership requests",
    description: "Work only with the Unit assigned to your leadership account.",
    steps: [
      "Open your assigned Unit community and review the pending requests.",
      "Open a request to review the details before you decide.",
      "Use the existing approve or reject control only when you intend to change membership.",
    ],
  },
  {
    id: "fellowship_requests",
    audience: "fellowship_leader",
    route: "/app/communities",
    title: "Review Fellowship membership requests",
    description: "Work only with the Fellowship assigned to your leadership account.",
    steps: [
      "Open your assigned Fellowship and review the pending requests.",
      "Open a request to review the details before you decide.",
      "Use the existing approve or reject control only when you intend to change membership.",
    ],
  },
  {
    id: "unit_programmes",
    audience: "unit_leader",
    route: "/app/events",
    title: "Find Unit meetings and programmes",
    description: "Review the chapel events visible to your account.",
    steps: [
      "Use Events and programmes to check dates, times, venues, and event details.",
      "Create or change an event only through the existing controls and permissions.",
    ],
  },
  {
    id: "fellowship_programmes",
    audience: "fellowship_leader",
    route: "/app/events",
    title: "Find Fellowship meetings and programmes",
    description: "Review the chapel events visible to your account.",
    steps: [
      "Use Events and programmes to check dates, times, venues, and event details.",
      "Create or change an event only through the existing controls and permissions.",
    ],
  },
  {
    id: "unit_operations",
    audience: "unit_leader",
    route: "/app/operations",
    title: "Use Unit operations",
    description: "Review the operations assigned to your Unit leadership account.",
    steps: [
      "Use the operations workspace to review the Unit activity available to your role.",
      "Community records remain limited to your assigned Unit.",
    ],
  },
  {
    id: "fellowship_operations",
    audience: "fellowship_leader",
    route: "/app/operations",
    title: "Use Fellowship operations",
    description: "Review the operations assigned to your Fellowship leadership account.",
    steps: [
      "Use the operations workspace to review the Fellowship activity available to your role.",
      "Community records remain limited to your assigned Fellowship.",
    ],
  },
  {
    id: "chaplain_publish_sermon",
    audience: "chaplain",
    route: "/app/media",
    query: "SERMON",
    requires: ["media:write"],
    title: "Publish a sermon",
    description: "Use the media workspace to prepare a sermon for publication.",
    steps: [
      "Choose the sermon content type and enter the message details.",
      "Review the selected media and publication details before submitting.",
      "The sermon is published only when you use the existing publish action.",
    ],
  },
  {
    id: "chaplain_gallery",
    audience: "chaplain",
    route: "/app/media",
    query: "GALLERY",
    requires: ["media:write"],
    title: "Manage the chapel gallery",
    description: "Use the media workspace to prepare approved chapel photos and videos.",
    steps: [
      "Choose the gallery content type and select the files you want to add.",
      "Review the preview, captions, and audience before submitting.",
      "Uploads happen only when you use the existing media action.",
    ],
  },
  {
    id: "chaplain_operations",
    audience: "chaplain",
    route: "/app/operations",
    title: "Review chapel operations",
    description: "Use the operations workspace for chapel services and programmes.",
    steps: [
      "Review the chapel operations and service information available to your account.",
      "Use existing controls only when you intend to make an operational change.",
    ],
  },
  {
    id: "chaplain_oversight",
    audience: "chaplain",
    route: "/app/community-oversight",
    title: "Review community oversight",
    description: "This page gives a read-only view within your chapel oversight scope.",
    steps: [
      "Open a community to review its activity, announcements, meetings, and pending-request counts.",
      "Community leaders keep their membership and posting controls.",
    ],
  },
  {
    id: "chaplain_programmes",
    audience: "chaplain",
    route: "/app/events",
    requires: ["events:read"],
    title: "Find chapel programmes",
    description: "Review services, events, and programmes available to your account.",
    steps: [
      "Open an event to review its schedule and published details.",
      "Use existing event controls only when you intend to change a programme.",
    ],
  },
  {
    id: "student_chaplain_attendance",
    audience: "student_chaplain",
    route: "/app/attendance",
    requires: ["attendance:read"],
    title: "Review student attendance",
    description: "Use the attendance workspace to review participation available to your role.",
    steps: [
      "Choose the relevant service or date and review the attendance summary.",
      "Use existing follow-up controls only when you intend to update a record.",
    ],
  },
  {
    id: "student_chaplain_gallery",
    audience: "student_chaplain",
    route: "/app/media",
    query: "GALLERY",
    requires: ["media:write"],
    title: "Upload gallery content",
    description: "Use the media workspace for content your account is permitted to manage.",
    steps: [
      "Select the gallery files and review the preview and caption.",
      "Submit through the existing upload action only when you intend to publish.",
    ],
  },
  {
    id: "student_chaplain_operations",
    audience: "student_chaplain",
    route: "/app/operations",
    title: "Review student operations",
    description: "Use the operations workspace for student chapel activity assigned to your role.",
    steps: [
      "Review student chapel operations and the service information available to your account.",
      "Use existing controls only when you intend to make an operational change.",
    ],
  },
  {
    id: "student_chaplain_oversight",
    audience: "student_chaplain",
    route: "/app/community-oversight",
    title: "Review student community activity",
    description: "This read-only page is limited to the community scope assigned to your account.",
    steps: [
      "Open a community to review its activity and published information.",
      "Community leaders retain their membership and posting controls.",
    ],
  },
  {
    id: "student_chaplain_programmes",
    audience: "student_chaplain",
    route: "/app/events",
    requires: ["events:read"],
    title: "Find student chapel programmes",
    description: "Review chapel services and programmes visible to your account.",
    steps: [
      "Open an event to review its schedule and published details.",
      "Use existing event controls only when you intend to change a programme.",
    ],
  },
];

export function selectContextualTaskGuides(
  user: User | null | undefined,
  pathname: string,
  search: string,
): ContextualTaskGuide[] {
  const tour = selectOnboardingTour(user);
  if (!tour) return [];
  const permissions = new Set(user?.permissions ?? []);
  const contentType = new URLSearchParams(search).get("content_type");
  return contextualTaskGuides.filter(
    (guide) =>
      guide.audience === tour.key &&
      guide.route === pathname &&
      (!guide.query || guide.query === contentType) &&
      (!guide.requires || guide.requires.every((permission) => permissions.has(permission))),
  );
}
