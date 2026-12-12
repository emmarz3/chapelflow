import { API_BASE_URL, api, downloadAuthenticatedPdf } from "../lib/api";
import type {
  OnboardingProgress,
  OnboardingProgressResponse,
  OnboardingProgressUpdate,
} from "../features/onboarding/onboarding-types";
import { isDemoMode } from "../lib/fixtures";
import type {
  AttendanceRecord,
  AttendancePass,
  EventSummary,
  Member,
  PagedResponse,
  CommunitySummary,
  CommunityDetail,
  CommunityMessage,
  CommunityAnnouncement,
  CommunityEvent,
  CommunityResource,
  CommunityMember,
  LeadershipDirectoryEntry,
  Role,
} from "../types/domain";
import type { HomepageContent, HomepageResponse } from "../lib/homepage-content";

export type QueryParams = Record<string, string | number | boolean | undefined>;
export interface ListRow {
  id: string;
  primary: string;
  secondary: string;
  detail: string;
  status: string;
  contentType?: string;
  slug?: string;
  mediaUrl?: string;
  coverImageUrl?: string;
  authorName?: string;
  publishAt?: string | null;
  publishedAt?: string | null;
  rejectionReason?: string;
  categoryName?: string;
  locationName?: string;
  assetTag?: string;
  serialNumber?: string;
  trackingMode?: string;
  quantityOnHand?: number;
  reorderLevel?: number;
  unitOfMeasure?: string;
  condition?: string;
  custodianName?: string;
  nextMaintenanceAt?: string | null;
  lowStock?: boolean;
}
export interface AssetHistoryPayload {
  movements: {
    id: string;
    type: string;
    quantityChange: number;
    quantityAfter: number;
    reason: string;
    createdAt: string;
  }[];
  maintenance: {
    id: string;
    title: string;
    dueAt: string;
    status: string;
    completedAt: string | null;
  }[];
}
export interface DashboardPayload {
  metrics: {
    label: string;
    value: string;
    change: string;
    trend: "up" | "down" | "neutral";
  }[];
  attendanceTrend: { week: string; attendance: number }[];
}
export interface AttendanceMonthlyReport {
  month: string;
  branch_id: string;
  services: { id: string; date: string; title: string; is_sunday: boolean; attendance_requirement: "REQUIRED" | "OPTIONAL" }[];
  students: {
    id: string; name: string; identifier: string; email: string; phone: string;
    programme: string; department: string; level: string; status: string; attendance_percentage: number | null;
    attended_services: number; total_services: number; last_seen: string;
    voluntary_sessions_attended: number; total_recorded_participation: number;
    missed_sunday_services: string[]; service_attendance: Record<string, string>;
  }[];
  sunday_absentees: AttendanceMonthlyReport["students"];
  compulsory_session_count: number;
  voluntary_session_count: number;
  voluntary_check_ins: number;
  voluntary_events: {
    id: string; date: string; title: string; check_ins: number;
    attendees: { id: string; name: string; identifier: string; department: string; level: string; status: string }[];
  }[];
  voluntary_participation_trend: { date: string; check_ins: number }[];
}
export interface RoleWorkspacePayload {
  role: string;
  branch_id: string | null;
  groups: { id: string; name: string; type: string; active_members: number }[];
  metrics: {
    active_students: number;
    groups: number;
    open_sessions: number;
    attendance_today: number;
    compulsory_attendance_today?: number;
    voluntary_participation_today?: number;
    pending_reports: number;
  };
  live_sessions: { id: string; label: string; state: string; opens_at: string; closes_at: string | null; attendance_requirement?: "REQUIRED" | "OPTIONAL"; check_ins: number }[];
}
export interface InventoryAlertsPayload {
  lowStock: ListRow[];
  maintenanceDue: {
    id: string;
    assetId: string;
    title: string;
    details: string;
    dueAt: string;
    status: string;
  }[];
}
export interface FinanceDashboardPayload {
  totalGiving: string;
  givingCount: number;
  uniqueContributors: number;
  paymentPending: number;
  paymentFailed: number;
  byCategory: { name: string; total: string }[];
  pledgeSummary: { totalPledged: string; totalFulfilled: string; totalRemaining: string };
}
export interface GivingEntry {
  id: string;
  categoryName: string;
  amount: string;
  currency: string;
  source: string;
  status: string;
  givenAt: string;
  note: string;
}
export interface VolunteerProfileEntry {
  id: string;
  memberId: string;
  memberName: string;
  skills: string;
  status: string;
  isActive: boolean;
}
export function isAssignableVolunteer(profile: VolunteerProfileEntry) {
  return profile.isActive && profile.status === "ACTIVE";
}
export interface VolunteerAssignmentEntry {
  id: string;
  volunteerName: string;
  eventTitle: string;
  groupName: string;
  role: string;
  status: string;
  notes: string;
  hoursLogged: string;
  shiftStartsAt?: string | null;
  shiftEndsAt?: string | null;
}
export interface PrayerEntry {
  id: string;
  category: string;
  details: string;
  privacyLevel: string;
  status: string;
  createdAt: string;
}
export interface PastoralCaseEntry {
  id: string;
  category: string;
  summary: string;
  priority: string;
  status: string;
  nextFollowUpDate: string | null;
  createdAt: string;
}
export interface TestimonyEntry {
  id: string;
  title: string;
  details: string;
  consentToPublish: boolean;
  status: string;
  rejectionReason: string;
  createdAt: string;
}
export interface AttendancePayload {
  session: null | {
    id: string;
    title: string;
    venue: string;
    status: "scheduled" | "open" | "closed";
    opensAt: string;
    closesAt: string | null;
    attendanceRequirement?: "REQUIRED" | "OPTIONAL";
    count: number;
    lateCount: number;
    manualCount: number;
  };
  records: AttendanceRecord[];
  sessions: AttendanceSessionSummary[];
}
export interface AttendanceSessionSummary {
  id: string;
  title: string;
  venue: string;
  startsAt: string;
  endsAt: string | null;
  status: "scheduled" | "active" | "paused" | "closed";
  attendanceRequirement?: "REQUIRED" | "OPTIONAL";
  isOpen: boolean;
  createdAt: string;
}
export interface AnalyticsPayload {
  metrics: { label: string; value: string; note: string }[];
  attendanceTrend: { week: string; attendance: number }[];
  byLevel: { name: string; value: number }[];
}
export interface PublicContentPayload {
  slug: string;
  eyebrow?: string;
  title: string;
  description?: string;
  sections: {
    id: string;
    heading?: string;
    body: string;
    imageUrl?: string;
    imageAlt?: string;
    mediaUrl?: string;
    authorName?: string;
    mediaType?: "image" | "video" | "audio" | "file" | "pdf";
    itemCount?: number;
    photoCount?: number;
    videoCount?: number;
    fileCount?: number;
    action?: { label: string; href: string };
  }[];
  updatedAt: string;
}

const demoAttendancePass: AttendancePass = {
  student: {
    name: "Favour Okafor",
    identifier: "CU/24/CSC/108",
    programme: "Computer Science",
    level: "200",
    photoUrl: null,
  },
  passStatus: "active",
  session: null,
  token: null,
  imageDataUrl: null,
  expiresAt: null,
};

const demoAttendanceHistory = [
  {
    title: "Sunday Worship Service",
    date: "2026-08-23T09:00:00.000Z",
    recorded_at: "2026-08-23T09:06:00.000Z",
    status: "present",
    attendance_requirement: "REQUIRED" as const,
  },
];
export type OperationsModule =
  | "workers"
  | "finance"
  | "communication"
  | "assets"
  | "media"
  | "cms"
  | "branches"
  | "audit"
  | "settings";

function queryString(params: QueryParams = {}) {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== "") search.set(key, String(value));
  });
  const result = search.toString();
  return result ? `?${result}` : "";
}

function unavailable<T>(capability: string): Promise<T> {
  return Promise.reject(
    new Error(
      `${capability} is not available until its backend contract is configured.`,
    ),
  );
}

export const queryKeys = {
  dashboard: (branchId: string) => ["dashboard", branchId] as const,
  members: (params: QueryParams) => ["members", params] as const,
  attendance: (sessionId: string, branchId?: string) => ["attendance", sessionId, branchId] as const,
  events: (params: QueryParams) => ["events", params] as const,
  operations: (module: OperationsModule, params: QueryParams) =>
    [module, params] as const,
  inventoryAlerts: () => ["inventory-alerts"] as const,
  financeDashboard: () => ["finance-dashboard"] as const,
  volunteerAssignments: () => ["volunteer-assignments"] as const,
  care: () => ["care"] as const,
  analytics: (params: QueryParams) => ["analytics", params] as const,
  communities: () => ["communities"] as const,
  community: (slug: string) => ["communities", slug] as const,
};

export const authService = {
  register: (payload: Record<string, unknown>) =>
    api.post<{
      data: { verificationRequired: boolean; approvalRequired?: boolean };
    }>("/auth/register", payload),
  verifyEmail: (token: string) =>
    api.post<{ data: { verified: boolean } }>("/auth/verify-email", { token }),
  resendVerification: (email: string) =>
    api.post<void>("/auth/resend-verification", { email }),
  verifyOtp: (identifier: string, code: string) =>
    api.post<{ data: { verified: boolean } }>("/auth/verify-otp", {
      identifier,
      code,
    }),
  forgotPassword: (identifier: string) =>
    api.post<void>("/auth/forgot-password", { identifier }),
  resetPassword: (token: string, password: string, uid?: string) =>
    api.post<void>("/auth/reset-password", {
      token,
      password,
      ...(uid ? { uid } : {}),
    }),
  changePassword: (currentPassword: string, password: string) =>
    api.post<void>("/auth/change-password", { currentPassword, password }),
  sessions: () =>
    api.get<{
      data: {
        id: string;
        device: string;
        location?: string;
        lastActiveAt: string;
        current: boolean;
      }[];
    }>("/auth/sessions"),
  revokeSession: (sessionId: string) =>
    api.delete<void>(`/auth/sessions/${encodeURIComponent(sessionId)}`),
  setupPassword: (token: string, password: string) =>
    api.post<void>("/auth/setup-password", { token, password }),
  studentProfile: () =>
    api.get<{ data: StudentProfile }>("/account/profile"),
  updateStudentProfile: (payload: Partial<StudentProfile>) =>
    api.patch<{ data: StudentProfile }>("/account/profile", payload),
  uploadProfilePhoto: (file: File) => {
    const body = new FormData();
    body.set("file", file);
    return api.postForm<{ data: { photo_url: string } }>("/account/profile/photo", body);
  },
  profileBio: () => api.get<{ data: { bio: string } }>("/account/profile/bio"),
  updateProfileBio: (bio: string) => api.patch<{ data: { bio: string } }>("/account/profile/bio", { bio }),
};

export const onboardingService = {
  progress: () => api.get<OnboardingProgressResponse>("/onboarding/progress/"),
  save: (update: OnboardingProgressUpdate) =>
    api.patch<{ data: OnboardingProgress }>("/onboarding/progress/", update),
};

export interface StudentProfile {
  email: string;
  phone_number: string;
  address: string;
  photo_url: string;
  date_of_birth: string | null;
  emergency_contact_name: string;
  emergency_contact_phone: string;
  matric_no: string;
  department: string | null;
  role: string;
}

export interface UploadResult {
  id: string;
  file_url: string;
  content_type: string;
  size_bytes: number;
}

export interface HomepageRequestRow {
  id: string;
  kind: "EVENT" | "UNIT";
  itemId: string;
  itemTitle: string;
  name: string;
  email: string;
  matricNo: string;
  status: "NEW" | "CONTACTED" | "CLOSED";
  createdAt: string;
}

export const homepageService = {
  get: () => api.get<{ data: HomepageResponse }>("/site/homepage"),
  adminGet: () => api.get<{ data: HomepageResponse }>("/operations/homepage"),
  save: (content: HomepageContent, version: number) =>
    api.put<{ data: HomepageResponse }>("/operations/homepage", { content, version }),
  reset: () => api.delete<{ data: HomepageResponse }>("/operations/homepage"),
  submitRequest: (payload: {
    kind: "event" | "unit";
    itemId: string;
    itemTitle: string;
    name: string;
    email: string;
    matricNo: string;
    consent: boolean;
    website: string;
  }) => api.post<{ data: { received: boolean } }>("/site/homepage/requests", payload),
  requests: (params: QueryParams = {}) =>
    api.get<{ data: { total: number; results: HomepageRequestRow[] } }>(`/operations/homepage/requests${queryString(params)}`),
  updateRequest: (id: string, status: HomepageRequestRow["status"]) =>
    api.patch<{ data: HomepageRequestRow }>(`/operations/homepage/requests/${encodeURIComponent(id)}`, { status }),
  deleteRequest: (id: string) =>
    api.delete<void>(`/operations/homepage/requests/${encodeURIComponent(id)}`),
};

export interface UpperRoomMedia {
  id: string;
  url: string;
  mediaType: "IMAGE" | "VIDEO";
  position: number;
}

export interface UpperRoomPost {
  id: string;
  caption: string;
  createdAt: string;
  updatedAt: string;
  authorName: string;
  branchName: string;
  media: UpperRoomMedia[];
  likeCount: number;
  commentCount: number;
  isLiked: boolean;
  isStory?: boolean;
  expiresAt?: string;
}

export interface UpperRoomComment {
  id: string;
  body: string;
  createdAt: string;
  authorName: string;
  isAuthor: boolean;
}

export const uploadService = {
  upload: (file: File, category: "MEDIA_CONTENT" | "EVENT_IMAGE") => {
    const body = new FormData();
    body.set("file", file);
    body.set("category", category);
    return api.postForm<{ data: UploadResult }>("/uploads", body);
  },
};

export const upperRoomService = {
  feed: (page = 1) => api.get<{ data: { items: UpperRoomPost[]; page: number; hasMore: boolean; branches: { id: string; name: string }[] } }>(`/social/posts${queryString({ page, pageSize: 15 })}`),
  stories: () => api.get<{ data: { items: UpperRoomPost[] } }>("/social/stories"),
  post: (id: string) => api.get<{ data: UpperRoomPost }>(`/social/posts/${encodeURIComponent(id)}`),
  createStory: (file: File, caption: string, branchId?: string) => {
    const body = new FormData();
    body.set("caption", caption);
    body.set("files", file);
    if (branchId) body.set("branch", branchId);
    return api.postForm<{ data: UpperRoomPost }>("/social/stories", body);
  },
  createPost: (caption: string, files: File[], branchId?: string) => {
    const body = new FormData();
    body.set("caption", caption);
    if (branchId) body.set("branch", branchId);
    files.forEach((file) => body.append("files", file));
    return api.postForm<{ data: UpperRoomPost }>("/social/posts", body);
  },
  deletePost: (postId: string) => api.delete<void>(`/social/posts/${encodeURIComponent(postId)}`),
  toggleLike: (postId: string) => api.post<{ data: { liked: boolean; likeCount: number } }>(`/social/posts/${encodeURIComponent(postId)}/like`),
  comments: (postId: string) => api.get<{ data: UpperRoomComment[] }>(`/social/posts/${encodeURIComponent(postId)}/comments`),
  createComment: (postId: string, body: string) => api.post<{ data: UpperRoomComment }>(`/social/posts/${encodeURIComponent(postId)}/comments`, { body }),
  deleteComment: (postId: string, commentId: string) => api.delete<void>(`/social/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(commentId)}`),
};

export type ModerationTarget = "POST" | "COMMENT" | "GROUP_MESSAGE" | "GROUP_RESOURCE" | "GROUP_ANNOUNCEMENT" | "PRAYER" | "TESTIMONY";
export type ModerationReason = "HARASSMENT" | "BULLYING" | "SPAM" | "IMPERSONATION" | "HATE_SPEECH" | "INAPPROPRIATE" | "PRIVACY" | "OTHER";
export type ModerationStatus = "PENDING" | "REVIEWED" | "DISMISSED" | "ESCALATED";

export interface ModerationReport {
  id: string;
  target_kind: ModerationTarget;
  target_id: string;
  reason: ModerationReason;
  explanation: string;
  status: ModerationStatus;
  created_at: string;
  reviewed_at: string | null;
  content_snapshot?: string;
  branch_id?: string;
  reporter_id?: string | null;
  assigned_to_id?: string | null;
  restriction?: "HIDDEN" | "REMOVED" | null;
  events?: { action: string; note: string; actor_id: string | null; created_at: string }[];
}

export const moderationService = {
  report: (targetKind: ModerationTarget, targetId: string, reason: ModerationReason, explanation: string) =>
    api.post<{ data: ModerationReport }>("/moderation/reports", { targetKind, targetId, reason, explanation }),
  mine: () => api.get<{ data: ModerationReport[] }>("/moderation/reports"),
  queue: (status: ModerationStatus | "ALL" = "PENDING") =>
    api.get<{ data: ModerationReport[] }>(`/moderation/queue${queryString({ status })}`),
  act: (id: string, action: string, note: string, assignedToId?: string) =>
    api.post<{ data: ModerationReport }>(`/moderation/queue/${encodeURIComponent(id)}`, { action, note, assignedToId }),
};

const demoCommunities: CommunitySummary[] = [
  {
    id: "11111111-1111-4111-a111-111111111111",
    name: "Music",
    slug: "music",
    type: "unit",
    description: "Worship, rehearsal, and music ministry coordination.",
    status: "active",
    requires_approval: true,
    members_can_post: true,
    chat_enabled: true,
    membership_status: "active",
    unreadCount: 4,
    member_count: 84,
    pending_count: 6,
  },
  {
    id: "22222222-2222-4222-a222-222222222222",
    name: "Love Campus Fellowship",
    slug: "love-campus-fellowship",
    type: "campus_fellowship",
    description:
      "A private fellowship workspace for meetings, care, and campus discipleship.",
    status: "active",
    requires_approval: true,
    members_can_post: true,
    chat_enabled: true,
    membership_status: "active",
    unreadCount: 2,
    member_count: 112,
    pending_count: 0,
  },
];

export const communityService = {
  publicList: (type?: CommunitySummary["type"]) =>
    isDemoMode
      ? Promise.resolve({
          data: demoCommunities.filter(
            (community) => !type || community.type === type,
          ),
        })
      : api.get<{ data: CommunitySummary[] }>(
          `/public/communities${queryString({ type })}`,
        ),
  mine: () =>
    isDemoMode
      ? Promise.resolve({ data: demoCommunities })
      : api.get<{ data: CommunitySummary[] }>("/communities"),
  get: (slug: string) =>
    isDemoMode
      ? Promise.resolve({
          data: {
            ...demoCommunities.find((community) => community.slug === slug)!,
            membershipStatus: "active" as const,
            memberCount: slug === "music" ? 84 : 112,
            access: { isLeader: false, canPost: true, canManage: false },
            leaders: [
              {
                position:
                  slug === "music" ? "Head of Music" : "Fellowship Leader",
                name: "Community leader",
              },
            ],
            pinnedAnnouncement: null,
            nextEvent: null,
          } as CommunityDetail,
        })
      : api.get<{ data: CommunityDetail }>(
          `/communities/${encodeURIComponent(slug)}`,
        ),
  messages: (slug: string, search = "") =>
    isDemoMode
      ? Promise.resolve({ data: [] as CommunityMessage[] })
      : api.get<{ data: CommunityMessage[] }>(
          `/communities/${encodeURIComponent(slug)}/messages${queryString({ search })}`,
        ),
  sendMessage: (slug: string, body: string, replyToId?: string) =>
    api.post<{ data: CommunityMessage }>(
      `/communities/${encodeURIComponent(slug)}/messages`,
      { body, reply_to_id: replyToId },
    ),
  announcements: (slug: string) =>
    api.get<{ data: CommunityAnnouncement[] }>(
      `/communities/${encodeURIComponent(slug)}/announcements`,
    ),
  createAnnouncement: (slug: string, payload: Record<string, unknown>) =>
    api.post<{ data: { id: string } }>(
      `/communities/${encodeURIComponent(slug)}/announcements`,
      payload,
    ),
  events: (slug: string) =>
    api.get<{ data: CommunityEvent[] }>(
      `/communities/${encodeURIComponent(slug)}/events`,
    ),
  createEvent: (slug: string, payload: Record<string, unknown>) =>
    api.post<{ data: { id: string } }>(
      `/communities/${encodeURIComponent(slug)}/events`,
      payload,
    ),
  resources: (slug: string) =>
    api.get<{ data: CommunityResource[] }>(
      `/communities/${encodeURIComponent(slug)}/resources`,
    ),
  addResource: (slug: string, payload: { title: string; url: string; description?: string }) =>
    api.post<{ data: CommunityResource }>(
      `/communities/${encodeURIComponent(slug)}/resources`, payload,
    ),
  members: (slug: string, status?: string) =>
    api.get<{ data: CommunityMember[] }>(
      `/communities/${encodeURIComponent(slug)}/members${queryString({ status })}`,
    ),
  updateMembership: (slug: string, membershipId: string, status: string) =>
    api.patch<{ data: { id: string; status: string } }>(
      `/communities/${encodeURIComponent(slug)}/members/${encodeURIComponent(membershipId)}`,
      { status },
    ),
  leadership: () =>
    api.get<{ data: LeadershipDirectoryEntry[] }>(
      "/communities/leadership/directory",
    ),
  streamUrl: (slug: string) =>
    `${API_BASE_URL}/communities/${encodeURIComponent(slug)}/stream`,
};

export const communityAdminService = {
  list: () => api.get<{ data: CommunitySummary[] }>("/admin/communities"),
  create: (payload: Record<string, unknown>) =>
    api.post<{ data: CommunitySummary }>("/admin/communities", payload),
  update: (id: string, payload: Record<string, unknown>) =>
    api.patch<{ data: CommunitySummary }>(
      `/admin/communities/${encodeURIComponent(id)}`,
      payload,
    ),
  leadership: () =>
    api.get<{ data: Record<string, unknown>[] }>("/admin/leadership"),
  positions: () =>
    api.get<{
      data: { id: string; name: string; scope_type: "global" | "community" }[];
    }>("/admin/leadership/positions"),
  assignLeader: (payload: Record<string, unknown>) =>
    api.post<{ data: { id: string } }>("/admin/leadership/assign", payload),
  provisionAccount: (payload: Record<string, unknown>) =>
    api.post<{
      data: { userId: string; setupPath: string; expiresInHours: number };
    }>("/admin/accounts", payload),
};

export interface NotificationItem {
  id: string;
  community_id: string | null;
  type: string;
  category: string;
  title: string;
  body: string;
  href: string | null;
  read_at: string | null;
  created_at: string;
}

export const notificationService = {
  pushConfig: () => api.get<{ data: { enabled: boolean; public_key: string } }>("/notifications/push-subscription"),
  subscribePush: (subscription: PushSubscriptionJSON) => api.post<void>("/notifications/push-subscription", subscription),
  unsubscribePush: (endpoint: string) => api.delete<void>(`/notifications/push-subscription?endpoint=${encodeURIComponent(endpoint)}`),
  list: (page = 1) =>
    isDemoMode
      ? Promise.resolve({
          data: { items: page === 1 ? [
            {
              id: "demo-community-notification",
              community_id: demoCommunities[0]!.id,
              type: "community.announcement",
              title: "Music",
              body: "Friday rehearsal begins at 5:00 PM.",
              href: "/app/communities/music?tab=announcements",
              category: "FELLOWSHIP",
              read_at: null,
              created_at: new Date().toISOString(),
            },
          ] : [], hasMore: false },
        })
      : api.get<{ data: { items: NotificationItem[]; hasMore: boolean } }>(`/notifications${queryString({ page, pageSize: 25 })}`),
  markRead: (id: string) =>
    api.patch<void>(`/notifications/${encodeURIComponent(id)}/read`, {}),
  unreadCount: () => isDemoMode
    ? Promise.resolve({ data: { count: 1 } })
    : api.get<{ data: { count: number } }>("/notifications/unread-count"),
  preferences: () => api.get<{ data: NotificationPreferences }>("/notifications/preferences"),
  savePreferences: (values: NotificationPreferences) => api.patch<{ data: NotificationPreferences }>("/notifications/preferences", values),
};

export interface NotificationPreferences {
  masterEnabled: boolean;
  emailEnabled: boolean;
  smsEnabled: boolean;
  inAppEnabled: boolean;
  pushEnabled: boolean;
  announcementsEnabled: boolean;
  eventsEnabled: boolean;
  serviceRemindersEnabled: boolean;
  devotionalEnabled: boolean;
  fellowshipEnabled: boolean;
  prayerUpdatesEnabled: boolean;
  publicPrayerEnabled: boolean;
  liveServiceEnabled: boolean;
  adminAlertsEnabled: boolean;
  birthdayEnabled: boolean;
  quietHoursEnabled: boolean;
  quietHoursStart: string;
  quietHoursEnd: string;
  timezoneName: string;
}

export const dashboardService = {
  get: (branchId: string, role: Role) =>
    api.get<{ data: DashboardPayload }>(
      `/dashboard${queryString({ branchId, role })}`,
    ),
};

/** Role-scoped operational endpoints. Django applies scope again server-side. */
export const roleWorkspaceService = {
  summary: () => api.get<{ data: RoleWorkspacePayload }>("/role-workspace"),
  memberships: () => api.get<{ data: Record<string, unknown>[] }>("/role/memberships"),
  updateMembership: (id: string, is_active: boolean) =>
    api.patch<{ data: Record<string, unknown> }>(`/role/memberships/${encodeURIComponent(id)}`, { is_active }),
  announcements: () => api.get<{ data: Record<string, unknown>[] }>("/role/announcements"),
  createAnnouncement: (payload: Record<string, unknown>) =>
    api.post<{ data: Record<string, unknown> }>("/role/announcements", payload),
  reports: () => api.get<{ data: Record<string, unknown>[] }>("/role/reports"),
  createReport: (payload: Record<string, unknown>) =>
    api.post<{ data: Record<string, unknown> }>("/role/reports", payload),
  assignments: () => api.get<{ data: Record<string, unknown>[] }>("/role/assignments"),
  followUps: () => api.get<{ data: Record<string, unknown>[] }>("/role/follow-ups"),
  joinRequests: () => api.get<{ data: Record<string, unknown>[] }>("/role/join-requests"),
  resolveJoinRequest: (id: string, action: "approve" | "reject") => api.post<{ data: Record<string, unknown> }>(`/role/join-requests/${encodeURIComponent(id)}/${action}`, {}),
  tasks: () => api.get<{ data: Record<string, unknown>[] }>("/role/tasks"),
  createTask: (payload: Record<string, unknown>) => api.post<{ data: Record<string, unknown> }>("/role/tasks", payload),
  updateTask: (id: string, payload: Record<string, unknown>) => api.patch<{ data: Record<string, unknown> }>(`/role/tasks/${encodeURIComponent(id)}`, payload),
  meetings: () => api.get<{ data: Record<string, unknown>[] }>("/role/meetings"),
  createMeeting: (payload: Record<string, unknown>) => api.post<{ data: Record<string, unknown> }>("/role/meetings", payload),
  meetingAttendance: (id: string) => api.get<{ data: Record<string, unknown>[] }>(`/role/meetings/${encodeURIComponent(id)}/attendance`),
  markMeetingAttendance: (id: string, member: string, present = true) => api.post<{ data: Record<string, unknown> }>(`/role/meetings/${encodeURIComponent(id)}/attendance`, { member, present }),
};

/** Inventory exceptions are available only to Chapel Protocol and Chapel leadership. */
export const inventoryService = {
  alerts: () => api.get<{ data: InventoryAlertsPayload }>("/assets/alerts"),
};
export const financeService = {
  dashboard: () => api.get<{ data: FinanceDashboardPayload }>("/finance/dashboard"),
  giving: () => api.get<PagedResponse<GivingEntry>>("/finance/giving"),
  categories: () => api.get<{ data: { id: string; name: string }[] }>("/finance/categories"),
  recordGiving: (payload: { category: string; amount: number; source: string; note?: string }) =>
    api.post<{ data: GivingEntry }>("/finance/giving", payload),
};

export type PersonalGivingType = "OFFERING" | "TITHE";

export interface PaystackCheckout {
  authorizationUrl: string;
  reference: string;
}

export interface PaystackVerification {
  reference: string;
  status: "PENDING" | "SUCCESSFUL" | "FAILED" | "REFUNDED";
  amount: string;
  currency: string;
  givingRecorded: boolean;
}

/** Personal giving is available to signed-in ChapelFlow accounts only. */
export const givingService = {
  beginPaystackCheckout: (payload: {
    givingType: PersonalGivingType;
    amount: string;
    note?: string;
    termsAccepted: boolean;
  }) => api.post<{ data: PaystackCheckout }>("/giving/checkout", payload),
  verifyPaystackCheckout: (reference: string) =>
    api.post<{ data: PaystackVerification }>("/giving/checkout/verify", { reference }),
};
export const volunteerService = {
  profiles: (params: QueryParams = {}) => api.get<PagedResponse<VolunteerProfileEntry>>(`/volunteers/profiles${queryString(params)}`),
  createProfile: (payload: { member: string; skills: string; availabilityNotes?: string }) =>
    api.post<{ data: VolunteerProfileEntry }>("/volunteers/profiles", payload),
  assignments: () => api.get<PagedResponse<VolunteerAssignmentEntry>>("/volunteers/assignments"),
  createAssignment: (payload: {
    volunteer: string;
    role: string;
    notes?: string;
    shift_starts_at?: string;
    shift_ends_at?: string;
  }) =>
    api.post<{ data: VolunteerAssignmentEntry }>("/volunteers/assignments", payload),
  confirm: (id: string) => api.post<{ data: VolunteerAssignmentEntry }>(`/volunteers/assignments/${encodeURIComponent(id)}/confirm`),
  complete: (id: string, hoursLogged: number) => api.post<{ data: VolunteerAssignmentEntry }>(`/volunteers/assignments/${encodeURIComponent(id)}/complete`, { hours_logged: hoursLogged }),
};
export const careService = {
  prayers: () => api.get<PagedResponse<PrayerEntry>>("/care/prayers"),
  submitPrayer: (payload: { category: string; details: string; privacyLevel: "PRIVATE" | "PASTORAL"; consentToShare: boolean }) =>
    api.post<{ data: PrayerEntry }>("/care/prayers", payload),
  counsellingRequests: () => api.get<PagedResponse<PastoralCaseEntry>>("/care/pastoral-cases"),
  updateCounsellingCase: (id: string, payload: { status: string; closureReason?: string }) =>
    api.patch<{ data: PastoralCaseEntry }>(`/care/pastoral-cases/${encodeURIComponent(id)}`, payload),
  requestCounselling: (payload: { summary: string; preferredDate?: string }) =>
    api.post<{ data: PastoralCaseEntry }>("/care/counselling-requests", payload),
  testimonies: () => api.get<PagedResponse<TestimonyEntry>>("/care/testimonies"),
  submitTestimony: (payload: { title: string; details: string; consentToPublish: boolean }) =>
    api.post<{ data: TestimonyEntry }>("/care/testimonies", payload),
  approveTestimony: (id: string) =>
    api.post<{ data: TestimonyEntry }>(`/care/testimonies/${encodeURIComponent(id)}/approve`),
  rejectTestimony: (id: string, reason: string) =>
    api.post<{ data: TestimonyEntry }>(`/care/testimonies/${encodeURIComponent(id)}/reject`, { reason }),
};
export const memberService = {
  list: (params: QueryParams) =>
    api.get<PagedResponse<Member>>(`/members${queryString(params)}`),
  exportPdf: (params: { search?: string; status?: string; academic_level?: string }) => {
    const search = new URLSearchParams();
    if (params.search) search.set("search", params.search);
    if (params.status) search.set("membership_status", params.status.toUpperCase());
    if (params.academic_level) search.set("academic_level", params.academic_level);
    return downloadAuthenticatedPdf(`/members/export-pdf/${search.size ? `?${search}` : ""}`, "chapelflow-members.pdf");
  },
  create: (payload: Partial<Member>) =>
    api.post<{ data: Member }>("/members", payload),
  update: (id: string, payload: Partial<Member>) =>
    api.patch<{ data: Member }>(`/members/${encodeURIComponent(id)}`, payload),
  archive: (id: string) =>
    api.post<void>(`/members/${encodeURIComponent(id)}/archive`),
  restore: (id: string) =>
    api.post<void>(`/members/${encodeURIComponent(id)}/restore`),
  approve: (id: string) =>
    api.post<{ data: { id: string; status: "active" } }>(
      `/members/${encodeURIComponent(id)}/approve`,
    ),
};
export const attendanceService = {
  monthlyReport: (branchId: string, month: string) =>
    api.get<{ data: AttendanceMonthlyReport }>(
      `/attendance/monthly-report?branch=${encodeURIComponent(branchId)}&month=${encodeURIComponent(month)}`,
    ),
  current: (branchId: string) =>
    api.get<{ data: AttendancePayload }>(`/attendance/sessions/current?branch=${encodeURIComponent(branchId)}`),
  createSession: (payload: Record<string, unknown>) =>
    api.post<{ data: AttendancePayload["session"] }>(
      "/attendance/sessions",
      payload,
    ),
  updateSession: (sessionId: string, payload: Record<string, unknown>) =>
    api.patch<{ data: AttendancePayload["session"] }>(
      `/attendance/sessions/${encodeURIComponent(sessionId)}`,
      payload,
    ),
  deleteSession: (sessionId: string) =>
    api.delete<void>(`/attendance/sessions/${encodeURIComponent(sessionId)}`),
  records: (sessionId: string, branchId: string) =>
    api.get<{ data: AttendanceRecord[] }>(
      `/attendance/records?session=${encodeURIComponent(sessionId)}&branch=${encodeURIComponent(branchId)}`,
    ),
  syncOffline: (
    item: {
      id: string;
      sessionId: string;
      memberIdentifier: string;
      method: "manual" | "kiosk";
      createdAt: string;
    },
    branchId: string,
  ) =>
    api.post<{ data: { status: string } }>("/attendance/sync-record", {
      branchId,
      record: {
        clientRecordId: item.id,
        sessionId: item.sessionId,
        memberIdentifier: item.memberIdentifier,
        method: item.method,
        checkedInAt: item.createdAt,
      },
    }),
  syncOfflineQr: (item: { id: string; sessionId: string; memberIdentifier: string; grant: string; createdAt: string }) =>
    api.post<{ data: { result: string } }>("/attendance/offline-usher-scan", {
      clientRecordId: item.id, sessionId: item.sessionId,
      token: item.memberIdentifier, grant: item.grant, checkedInAt: item.createdAt,
    }),
  correct: (recordId: string, payload: { status: string; reason: string }) =>
    api.patch<{ data: AttendanceRecord }>(
      `/attendance/records/${encodeURIComponent(recordId)}`,
      payload,
    ),
  pass: () =>
    isDemoMode
      ? Promise.resolve({ data: demoAttendancePass })
      : api.get<{ data: AttendancePass }>("/attendance/pass"),
  identityPass: () =>
    api.get<{ data: { token: string; issued_at: string } }>(
      "/attendance/identity-pass",
    ),
  history: () =>
    isDemoMode
      ? Promise.resolve({ data: demoAttendanceHistory })
      : api.get<{
          data: {
            session_id?: string;
            title: string;
            date: string;
            recorded_at: string;
            status: string;
            attendance_requirement?: "REQUIRED" | "OPTIONAL";
          }[];
        }>("/attendance/history/me"),
  sessions: (branchId: string) =>
    api.get<{ data: AttendanceSessionSummary[] }>(
      `/attendance/sessions?branch=${encodeURIComponent(branchId)}`,
    ),
  usherCheckpoint: (sessionId?: string) =>
    api.get<{
      data: {
        checkpoint_id: string;
        checkpoint_name: string;
        successful_scans: number;
        token: string;
        code: string;
        expires_at: string;
        rotation_seconds: number;
        offline_grant: string;
        session: { id: string; label: string; state: string; attendance_requirement?: "REQUIRED" | "OPTIONAL"; window_opens_at?: string | null; window_closes_at?: string | null };
      };
    }>(`/attendance/checkpoint/token${sessionId ? `?session_id=${encodeURIComponent(sessionId)}` : ""}`),
  studentScan: (token: string) =>
    api.post<{
      data: { result: "recorded" | "duplicate"; record: AttendanceRecord };
      message?: string;
    }>("/attendance/student-scan", { token }),
  studentCode: (sessionId: string, code: string) => {
    const normalizedCode = code.replace(/\D/g, "").slice(0, 6);
    if (!sessionId || !/^\d{6}$/.test(normalizedCode)) {
      throw new Error("Enter the current 6-digit attendance code shown by your usher.");
    }
    return api.post<{ data: { result: "recorded" | "duplicate"; record: AttendanceRecord }; message?: string }>(
      "/attendance/student-code",
      { sessionId, code: normalizedCode },
    );
  },
  qrCheckIn: (payload: { token: string; sessionId: string }) =>
    api.post<{
      data: AttendanceRecord;
      message?: string;
    }>("/attendance/qr-check-in", payload),
  manual: (payload: {
    identifier: string;
    sessionId: string;
    branchId: string;
  }) => api.post<{ data: AttendanceRecord }>("/attendance/manual", payload),
  closeSession: (sessionId: string) =>
    api.patch<{ data: { id: string; status: "closed" } }>(
      `/attendance/sessions/${encodeURIComponent(sessionId)}/close`,
      {},
    ),
};
export const institutionalAccountService = {
  list: () =>
    api.get<{ data: InstitutionalAccount[] }>("/institutional-accounts"),
  create: (
    payload: Omit<InstitutionalAccount, "id" | "is_active"> & {
      password: string;
    },
  ) =>
    api.post<{ data: InstitutionalAccount }>(
      "/institutional-accounts",
      payload,
    ),
  update: (id: string, payload: Partial<InstitutionalAccount>) =>
    api.patch<{ data: InstitutionalAccount }>(
      `/institutional-accounts/${encodeURIComponent(id)}`,
      payload,
    ),
  resetPassword: (id: string) =>
    api.post<{
      data: {
        temporary_password: string;
        password_change_required: boolean;
      };
    }>(
      `/institutional-accounts/${encodeURIComponent(id)}/password-reset`,
    ),
  remove: (id: string) =>
    api.delete<void>(`/institutional-accounts/${encodeURIComponent(id)}`),
};

export interface AdminAccountSummary {
  id: string;
  name: string;
  email: string;
  matric_no: string;
  role: string;
  branch_name: string;
  is_active: boolean;
  deleted_at: string | null;
  date_joined: string;
  can_reset: boolean;
}

export const adminAccountService = {
  list: (page = 1, search = "") => api.get<{ data: { items: AdminAccountSummary[]; page: number; page_size: number; count: number } }>(
    `/admin/accounts${queryString({ page, search })}`,
  ),
  resetPassword: (id: string) => api.post<{ data: { temporary_password: string; password_change_required: boolean } }>(
    `/admin/accounts/${encodeURIComponent(id)}/password-reset`,
  ),
  erase: (id: string, confirmation: string, password: string, otp: string) =>
    api.post<void>(`/admin/accounts/${encodeURIComponent(id)}/erase`, { confirmation, password, otp }),
  resetPreview: () => api.get<{ data: {
    accounts_to_remove: number; database_rows: number; counts: Record<string, number>;
    confirmation: string; token: string;
  } }>("/admin/data-reset"),
  resetDatabase: (token: string, confirmation: string, password: string, otp: string) =>
    api.post<void>("/admin/data-reset", { token, confirmation, password, otp, backup_acknowledged: true }),
};

export const chapelGroupService = {
  list: (options?: { accountAssignment?: boolean }) =>
    api.get<{
      data: Array<{
        id: string;
        name: string;
        group_type: string;
        is_active: boolean;
      }>;
    }>(`/chapel-groups${options?.accountAssignment ? "?scope=institutional-assignment" : ""}`),
  bootstrapChapelGroups: () =>
    api.post<{ data: { created: Array<{ id: string; name: string }>; count: number } }>(
      "/chapel-groups/bootstrap-groups",
      {},
    ),
};

export interface InstitutionalAccount {
  id: string;
  first_name: string;
  last_name: string;
  email: string;
  phone_number?: string;
  role:
    | "CHAPLAIN"
    | "STUDENT_CHAPLAIN"
    | "ASSISTANT_STUDENT_CHAPLAIN"
    | "HOSTEL_COORDINATOR"
    | "UNIT_HEAD"
    | "FELLOWSHIP_LEADER"
    | "ATTENDANCE_USHER";
  branch?: string | null;
  institutional_group?: string | null;
  institutional_office?: string;
  is_active: boolean;
  password_change_required?: boolean;
}

export interface AdminAttendanceSession {
  id: string;
  label: string;
  venue: string;
  state: "OPEN" | "PAUSED" | "CLOSED";
  is_open: boolean;
  opened_at: string;
  window_opens_at: string | null;
  window_closes_at: string | null;
  attendance_requirement: "REQUIRED" | "OPTIONAL";
  record_count: number;
  exclude_from_member_stats: boolean;
  member_stats_excluded_at: string | null;
  member_stats_exclusion_reason: string;
}

export interface AdminAuditLog {
  id: string;
  action: string;
  resource_type: string;
  resource_id: string;
  created_at: string;
  metadata: Record<string, unknown>;
}

export interface AdminAttendanceRecord {
  id: string;
  member: string | null;
  member_name?: string | null;
  matric_no?: string | null;
  status: string;
  checked_in_at: string;
}

export const adminAttendanceService = {
  sessions: () =>
    api.get<{ data: AdminAttendanceSession[] }>("/admin/attendance/sessions"),
  createSession: (
    payload: Pick<
      AdminAttendanceSession,
      "label" | "window_opens_at" | "window_closes_at" | "attendance_requirement"
    > & { branch: string },
  ) =>
    api.post<{ data: AdminAttendanceSession }>(
      "/admin/attendance/sessions",
      payload,
    ),
  transition: (id: string, action: "pause" | "resume" | "close") =>
    api.post<{ data: AdminAttendanceSession }>(
      `/admin/attendance/sessions/${encodeURIComponent(id)}/${action}`,
    ),
  setMemberStatsExclusion: (id: string, excluded: boolean, reason: string) =>
    api.post<{ data: AdminAttendanceSession }>(
      `/admin/attendance/sessions/${encodeURIComponent(id)}/member-stats-exclusion`,
      { excluded, reason },
    ),
  records: () =>
    api.get<{ data: AdminAttendanceRecord[] }>("/admin/attendance/records"),
  correct: (id: string, status: string, reason: string) =>
    api.post<{ data: AdminAttendanceRecord }>(
      `/admin/attendance/records/${encodeURIComponent(id)}/correct`,
      { status, reason },
    ),
  scanAttempts: () =>
    api.get<{
      data: Array<{
        id: string;
        result: string;
        created_at: string;
        session: string | null;
        student: string | null;
        student_name: string | null;
        matric_no: string | null;
      }>;
    }>("/admin/attendance/scan-attempts"),
};

export const securityService = {
  auditLogs: () => api.get<{ data: AdminAuditLog[] }>("/admin/audit-logs"),
  exportAuditPdf: (params: { search?: string } = {}) => {
    const search = new URLSearchParams();
    if (params.search) search.set("search", params.search);
    const query = search.toString();
    return downloadAuthenticatedPdf(
      `/audit/logs/export-pdf/${query ? `?${query}` : ""}`,
      "chapelflow-audit.pdf",
    );
  },
  sessions: () =>
    api.get<{
      data: Array<{ id: string; device: string; lastActiveAt: string; current: boolean }>;
    }>("/auth/sessions"),
  revokeSession: (jti: string) =>
    api.post<void>("/auth/sessions/revoke", { jti }),
  revokeAllSessions: (keepCurrent: boolean) =>
    api.post<void>("/auth/sessions/revoke-all", { keep_current: keepCurrent }),
};
export const eventService = {
  list: async (params: QueryParams) => {
    const { visibility, ...rest } = params;
    const apiParams = {
      ...rest,
      is_public: visibility ? visibility === "public" : undefined,
    };
    const response = await api.get<PagedResponse<EventApiItem>>(`/events/${queryString(apiParams)}`);
    return { ...response, data: response.data.map(mapEventApiItem) };
  },
  create: async (payload: Partial<EventSummary>) => {
    const startTime = new Date(`${payload.date}T${payload.time}`).toISOString();
    const endTime = new Date(`${payload.date}T${payload.endTime || payload.time}`).toISOString();
    const registrationDeadline = payload.registrationDeadline
      ? new Date(payload.registrationDeadline).toISOString()
      : null;
    const response = await api.post<{ data: EventApiItem }>("/events/", {
      title: payload.title,
      start_time: startTime,
      end_time: endTime,
      venue_name: payload.venue,
      capacity: payload.capacity,
      is_public: payload.visibility === "public",
      requires_registration: payload.requiresRegistration ?? true,
      attendance_requirement: payload.attendance_requirement,
      registration_deadline: registrationDeadline,
    });
    return { ...response, data: mapEventApiItem(response.data) };
  },
  updateAttendanceRequirement: async (eventId: string, attendance_requirement: "REQUIRED" | "OPTIONAL") => {
    const response = await api.patch<{ data: EventApiItem }>(`/events/${encodeURIComponent(eventId)}/`, { attendance_requirement });
    return { ...response, data: mapEventApiItem(response.data) };
  },
  register: (eventId: string, answers: Record<string, unknown> = {}) =>
    api.post<{ data: { id: string; status: "CONFIRMED" | "WAITLISTED" | "CANCELLED" } }>(
      `/events/${encodeURIComponent(eventId)}/register/`,
      answers,
    ),
  cancelRegistration: (eventId: string) =>
    api.delete<void>(`/events/${encodeURIComponent(eventId)}/registration/`),
  registrations: (eventId: string) =>
    api.get<{ data: EventRegistrationSummary[] }>(
      `/events/${encodeURIComponent(eventId)}/registrations/`,
    ),
};

interface EventApiItem {
  id: string;
  title: string;
  start_time?: string;
  end_time?: string;
  date?: string;
  time?: string;
  endTime?: string;
  venue?: string;
  registered?: number;
  visibility?: "public" | "private";
  requiresRegistration?: boolean;
  registrationOpen?: boolean;
  registrationDeadline?: string | null;
  myRegistration?: EventSummary["myRegistration"];
  location_name?: string | null;
  venue_name?: string | null;
  is_public: boolean;
  requires_registration: boolean;
  registration_deadline?: string | null;
  registration_open: boolean;
  registration_count: number;
  capacity: number | null;
  attendance_requirement?: "REQUIRED" | "OPTIONAL";
  my_registration?: {
    id: string;
    status: "CONFIRMED" | "WAITLISTED" | "CANCELLED";
    registered_at: string;
  } | null;
}

export interface EventRegistrationSummary {
  id: string;
  name: string;
  status: "CONFIRMED" | "WAITLISTED";
  registered_at: string;
}

function eventDate(value: string) {
  const date = new Date(value);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function eventTime(value: string) {
  return new Date(value).toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
}

function mapEventApiItem(event: EventApiItem): EventSummary {
  if (event.date) return event as EventSummary;
  const startTime = event.start_time || "";
  const endTime = event.end_time || startTime;
  return {
    id: event.id,
    title: event.title,
    date: eventDate(startTime),
    time: eventTime(startTime),
    endTime: eventTime(endTime),
    venue: event.location_name || event.venue_name || "Location to be announced",
    registered: event.registration_count ?? event.registered ?? 0,
    capacity: event.capacity ?? null,
    visibility: event.is_public === undefined ? event.visibility ?? "private" : event.is_public ? "public" : "private",
    attendance_requirement: event.attendance_requirement,
    requiresRegistration: event.requires_registration ?? event.requiresRegistration ?? false,
    registrationOpen: event.registration_open ?? event.registrationOpen ?? false,
    registrationDeadline: event.registration_deadline ?? event.registrationDeadline,
    myRegistration: event.my_registration
      ? {
          id: event.my_registration.id,
          status: event.my_registration.status,
          registeredAt: event.my_registration.registered_at,
        }
      : event.myRegistration ?? null,
  };
}
export const accountContentService = {
  announcements: () => api.get<{ data: { id: string; title: string; body: string; published_at: string }[] }>("/student/announcements"),
};
export const studentContentService = {
  announcements: accountContentService.announcements,
  joinRequests: () => api.get<{ data: {
    groups: { id: string; name: string; type: "FELLOWSHIP" | "UNIT"; description: string }[];
    memberships: { id: string; name: string; type: "FELLOWSHIP" | "UNIT" }[];
    current_fellowship: { id: string; name: string } | null;
    requests: { id: string; group_id: string; group: string; type: "FELLOWSHIP" | "UNIT"; status: "PENDING" | "APPROVED" | "REJECTED"; message: string; requested_at: string }[];
  } }>("/student/join-requests"),
  requestJoin: (group: string, message: string) => api.post<{ data: { id: string; status: string } }>("/student/join-requests", { group, message }),
};

const modulePaths: Record<OperationsModule, string> = {
  workers: "/worker-assignments",
  finance: "/finance/transactions",
  communication: "/communications/broadcasts",
  assets: "/assets",
  media: "/media",
  cms: "/cms/content",
  branches: "/branches",
  audit: "/audit-events",
  settings: "/settings",
};
const moduleCreatePaths: Record<OperationsModule, string> = {
  ...modulePaths,
  workers: "/rosters",
};
export const operationsService = {
  list: (module: OperationsModule, params: QueryParams) =>
    api.get<PagedResponse<ListRow>>(
      `${modulePaths[module]}${queryString(params)}`,
    ),
  create: <T extends Record<string, unknown>>(
    module: OperationsModule,
    payload: T,
  ) => api.post<{ data: ListRow }>(moduleCreatePaths[module], payload),
  workerAcknowledge: (assignmentId: string) =>
    api.post<void>(
      `/worker-assignments/${encodeURIComponent(assignmentId)}/acknowledge`,
    ),
  workerLeave: (payload: Record<string, unknown>) =>
    api.post<void>("/worker-leave-requests", payload),
  sendBroadcast: (broadcastId: string) =>
    api.post<void>(
      `/communications/broadcasts/${encodeURIComponent(broadcastId)}/send`,
    ),
  assetMovement: (assetId: string, payload: Record<string, unknown>) =>
    api.post<void>(`/assets/${encodeURIComponent(assetId)}/movements`, payload),
  assetHistory: (assetId: string) =>
    api.get<{ data: AssetHistoryPayload }>(
      `/assets/${encodeURIComponent(assetId)}/history`,
    ),
  publishContent: (contentId: string) =>
    api.post<void>(`/cms/content/${encodeURIComponent(contentId)}/publish`),
  contentWorkflow: (
    contentId: string,
    action: "submit" | "approve" | "reject" | "publish" | "archive",
    payload: Record<string, unknown> = {},
  ) =>
    api.post<{ data: ListRow }>(
      `/cms/content/${encodeURIComponent(contentId)}/${action}`,
      payload,
    ),
};
export const analyticsService = {
  get: (params: QueryParams) =>
    api.get<{ data: AnalyticsPayload }>(
      `/analytics/overview${queryString(params)}`,
    ),
  exportPdf: (params: { range: "semester" | "previous_semester" | "year" }) => {
    const search = new URLSearchParams({ export: "pdf", range: params.range });
    return downloadAuthenticatedPdf(
      `/analytics/overview/?${search.toString()}`,
      "chapelflow-analytics.pdf",
    );
  },
};
export const publicService = {
  events: (params: QueryParams = {}) =>
    api.get<PagedResponse<EventSummary>>(`/events/public${queryString(params)}`),
  content: (slug: string, search = "") =>
    api.get<{ data: PublicContentPayload }>(
      `/public/content/${encodeURIComponent(slug)}${queryString({ search })}`,
    ),
  detail: (kind: "events" | "sermons" | "news" | "gallery", id: string) =>
    api.get<{ data: PublicContentPayload }>(
      `/public/${kind}/${encodeURIComponent(id)}`,
    ),
};
export const privacyService = {
  preferences: () =>
    api.get<{
      data: { email: boolean; sms: boolean; push: boolean; prayer: boolean; analytics: boolean };
    }>("/account/privacy-preferences"),
  updatePreferences: (payload: Record<string, boolean>) =>
    api.patch<void>("/account/privacy-preferences", payload),
  requestExport: () =>
    api.post<{ data: { requestId: string } }>("/account/data-export-requests"),
  requestDeletion: () =>
    api.post<{ data: { requestId: string } }>("/account/deletion-requests"),
  requests: () =>
    api.get<{ data: Array<{ id: string; request_type: string; status: string; created_at: string; completed_at: string | null; deletion_due_at: string | null }> }>("/account/deletion-requests"),
};

export function requireApiMode<T>(
  capability: string,
  action: () => Promise<T>,
  demoResult?: T,
): Promise<T> {
  if (!isDemoMode) return action();
  if (demoResult !== undefined) return Promise.resolve(demoResult);
  return unavailable<T>(capability);
}
