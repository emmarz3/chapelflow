import type { CommunitySummary, EventSummary, Member, Permission, Role, User } from "../types/domain";
import { buildDemoUser } from "./permissions";

type Row = Record<string, unknown>;
type Envelope = {
  data: unknown;
  pagination?: { current_page: number; page_size: number; count: number; num_pages?: number; next?: string | null };
};
export type DjangoTransport = (
  path: string,
  init?: RequestInit,
) => Promise<unknown>;

const row = (value: unknown): Row =>
  value && typeof value === "object" ? (value as Row) : {};
const str = (value: unknown) => (value == null ? "" : String(value));
const list = (value: unknown): Row[] =>
  Array.isArray(value) ? value.map(row) : [];
const adminCommunity = (value: Row): CommunitySummary => ({
  id: str(value.id),
  slug: str(value.id),
  name: str(value.name),
  type: str(value.group_type) === "UNIT" ? "unit" : "campus_fellowship",
  description: str(value.description),
  status: value.is_active === false ? "inactive" : "active",
  requires_approval: true,
  members_can_post: true,
  chat_enabled: true,
  member_count: Number(value.member_count || 0),
  pending_count: Number(value.pending_count || 0),
});
const json = (method: string, body: unknown): RequestInit => ({
  method,
  body: JSON.stringify(body),
});

export class UnsupportedDjangoOperation extends Error {}
function unsupported(message: string): never {
  throw new UnsupportedDjangoOperation(message);
}

function role(value: unknown): Role {
  const roles: Record<string, Role> = {
    SUPER_ADMIN: "super_admin",
    CHAPEL_ADMIN: "chapel_admin",
    CHAPLAIN: "chaplain",
    STUDENT_CHAPLAIN: "student_chaplain",
    ASSISTANT_STUDENT_CHAPLAIN: "assistant_student_chaplain",
    HOSTEL_COORDINATOR: "hostel_coordinator",
    UNIT_HEAD: "unit_leader",
    UNIT_LEADER: "unit_leader",
    FELLOWSHIP_LEADER: "fellowship_leader",
    MINISTRY_GROUP_LEADER: "unit_leader",
    ATTENDANCE_USHER: "attendance_usher",
    PASTOR: "pastor",
    VOLUNTEER: "worker",
    MEMBER: "member",
  };
  return roles[str(value).toUpperCase()] ?? "member";
}

function user(value: Row): User {
  const isTreasurerAssignment =
    str(value.role).toUpperCase() === "UNIT_HEAD" &&
    str(value.institutional_office).toUpperCase() === "TREASURER" &&
    str(value.institutional_group_name).trim().toLowerCase() === "treasurer";
  const mappedRole = isTreasurerAssignment ? "treasurer" : role(value.role);
  const communityValue = str(value.community).toUpperCase();
  const community = communityValue === "STAFF"
    ? "staff"
    : communityValue === "GUEST"
      ? "guest"
      : "student";
  const fallback = buildDemoUser(mappedRole);
  const grantMap: Record<string, Permission[]> = {
    "members.view": ["members:read"],
    "members.create": ["members:write"],
    "members.update": ["members:write"],
    "members.delete": ["members:write"],
    "attendance.view": ["attendance:read"],
    "attendance.create": ["attendance:write"],
    "attendance.manage_devices": ["attendance:manual"],
    "events.view": ["events:read"],
    "events.create": ["events:write"],
    "events.update": ["events:write"],
    "events.delete": ["events:write"],
    "finance.view": ["finance:read"],
    "finance.create": ["finance:write"],
    "finance.update": ["finance:write"],
    "communications.create": ["communication:write"],
    "communications.update": ["communication:write"],
    "communications.send": ["communication:write", "chapel:announce"],
    "audit.view": ["audit:read"],
    "reports.view": ["analytics:read"],
    "reports.export": ["reports:export"],
    "groups.view": ["community:view"],
    "groups.create": ["community:manage"],
    "groups.update": ["community:manage"],
    "groups.manage_members": ["community:manage"],
    "volunteers.view": ["workers:read"],
    "volunteers.create": ["workers:write"],
    "volunteers.assign": ["workers:write"],
  };
  const grants = Array.isArray(value.effective_permissions)
    ? value.effective_permissions.map(str)
    : [];
  const basePermissions = grants.includes("*")
    ? fallback.permissions
    : Array.from(new Set(["dashboard:view" as Permission, ...grants.flatMap((grant) => grantMap[grant] ?? [])]));
  const permissions = Array.from(new Set([
    ...basePermissions,
    ...(isTreasurerAssignment ? ["finance:read" as Permission, "finance:write" as Permission] : []),
    ...(value.inventory_access === true ? ["assets:read" as Permission, "assets:write" as Permission] : []),
    ...(value.media_access === true ? ["media:write" as Permission] : []),
  ]));
  const name =
    str(value.full_name) ||
    `${str(value.first_name)} ${str(value.last_name)}`.trim();
  return {
    ...fallback,
    id: str(value.id),
    name: name || fallback.name,
    email: str(value.email),
    photoUrl: str(value.photo_url),
    role: mappedRole,
    roles: [mappedRole],
    permissions,
    branchId: str(value.branch),
    branchName: "",
    initials: (name || fallback.name)
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0])
      .join(""),
    mfaRequired: value.mfa_required === true,
    passwordChangeRequired: Boolean(value.password_change_required),
    community,
  };
}

function upperRoomPost(value: Row) {
  return {
    id: str(value.id),
    caption: str(value.caption),
    createdAt: str(value.created_at),
    updatedAt: str(value.updated_at),
    authorName: str(value.author_name),
    branchName: str(value.branch_name),
    media: list(value.media).map((media) => ({
      id: str(media.id),
      url: str(media.url),
      mediaType: str(media.media_type).toUpperCase() === "VIDEO" ? "VIDEO" as const : "IMAGE" as const,
      position: Number(media.position || 0),
    })),
    likeCount: Number(value.like_count || 0),
    commentCount: Number(value.comment_count || 0),
    isLiked: Boolean(value.is_liked),
    isStory: Boolean(value.is_story),
    expiresAt: str(value.expires_at),
  };
}

function upperRoomComment(value: Row) {
  return {
    id: str(value.id),
    body: str(value.body),
    createdAt: str(value.created_at),
    authorName: str(value.author_name),
    isAuthor: Boolean(value.is_author),
  };
}

function member(value: Row): Member {
  return {
    id: str(value.id),
    name: str(value.full_name),
    identifier: str(value.matric_no || value.user_matric_no),
    email: str(value.email),
    programme: str(value.department_name),
    level: str(value.academic_level),
    department: str(value.department_name),
    status:
      value.membership_status === "ACTIVE"
        ? "active"
        : value.membership_status === "PENDING"
          ? "pending"
          : "inactive",
    attendanceRate: null,
    lastSeen: "",
  };
}

function event(value: Row): EventSummary {
  const start = new Date(str(value.start_time));
  const schedules = list(value.schedules);
  const nextSchedule = schedules.find((schedule) => schedule.is_cancelled !== true) ?? null;
  return {
    id: str(value.id),
    scheduleId: nextSchedule ? str(nextSchedule.id) : null,
    title: str(value.title),
    date: str(value.start_time).slice(0, 10),
    time: Number.isNaN(start.getTime())
      ? ""
      : start.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    venue: str(value.location_name || "Venue to be confirmed"),
    registered: Number(value.registration_count ?? 0),
    capacity: value.capacity == null ? null : Number(value.capacity),
    visibility: value.is_public ? "public" : "private",
    attendance_requirement: value.attendance_requirement === "OPTIONAL" ? "OPTIONAL" : "REQUIRED",
    requiresRegistration: value.requires_registration === true,
    registrationOpen: value.registration_open === true,
    registrationDeadline: value.registration_deadline ? str(value.registration_deadline) : null,
    myRegistration: value.my_registration ? {
      id: str(row(value.my_registration).id),
      status: str(row(value.my_registration).status) as "CONFIRMED" | "WAITLISTED" | "CANCELLED",
      registeredAt: str(row(value.my_registration).registered_at),
    } : null,
  };
}

function paged(response: Envelope, transform: (value: Row) => unknown) {
  return {
    data: list(response.data).map(transform),
    page: response.pagination?.current_page ?? 1,
    pageSize: response.pagination?.page_size ?? 25,
    total: response.pagination?.count ?? list(response.data).length,
  };
}

function operationRow(value: Row) {
  return {
    id: str(value.id),
    primary: str(value.primary || value.name || value.title || value.description),
    secondary: str(value.secondary || value.category || value.branch),
    detail: str(value.detail || value.details || value.amount),
    status: str(value.status),
    contentType: str(value.content_type),
    slug: str(value.slug),
    mediaUrl: str(value.media_url),
    coverImageUrl: str(value.cover_image_url),
    authorName: str(value.author_name),
    publishAt: value.publish_at ? str(value.publish_at) : null,
    publishedAt: value.published_at ? str(value.published_at) : null,
    rejectionReason: str(value.rejection_reason),
    categoryName: str(value.category_name),
    locationName: str(value.location_name),
    assetTag: str(value.asset_tag),
    serialNumber: str(value.serial_number),
    trackingMode: str(value.tracking_mode),
    quantityOnHand: Number(value.quantity_on_hand ?? 0),
    reorderLevel: Number(value.reorder_level ?? 0),
    unitOfMeasure: str(value.unit_of_measure),
    condition: str(value.condition),
    custodianName: str(value.custodian_name),
    nextMaintenanceAt: value.next_maintenance_at ? str(value.next_maintenance_at) : null,
    lowStock: Boolean(value.low_stock),
  };
}

function givingEntry(value: Row) {
  return {
    id: str(value.id),
    categoryName: str(value.category_name || value.category),
    amount: str(value.amount),
    currency: str(value.currency || "NGN"),
    source: str(value.source),
    status: str(value.status),
    givenAt: str(value.given_at),
    note: str(value.note),
  };
}

function volunteerProfile(value: Row) {
  return {
    id: str(value.id),
    memberId: str(value.member),
    memberName: str(value.member_name || value.member),
    skills: str(value.skills),
    status: str(value.status),
    isActive: Boolean(value.is_active),
  };
}

function volunteerAssignment(value: Row) {
  return {
    id: str(value.id),
    volunteerName: str(value.volunteer_name || value.volunteer),
    eventTitle: str(value.event_title),
    groupName: str(value.group_name),
    role: str(value.role),
    status: str(value.status),
    notes: str(value.notes),
    hoursLogged: str(value.hours_logged),
    shiftStartsAt: value.shift_starts_at ? str(value.shift_starts_at) : null,
    shiftEndsAt: value.shift_ends_at ? str(value.shift_ends_at) : null,
  };
}

function prayerEntry(value: Row) {
  return {
    id: str(value.id),
    category: str(value.category),
    details: str(value.details),
    privacyLevel: str(value.privacy_level),
    status: str(value.status),
    createdAt: str(value.created_at),
  };
}

function pastoralCaseEntry(value: Row) {
  return {
    id: str(value.id),
    category: str(value.category),
    summary: str(value.summary),
    priority: str(value.priority),
    status: str(value.status),
    nextFollowUpDate: value.next_follow_up_date ? str(value.next_follow_up_date) : null,
    createdAt: str(value.created_at),
  };
}

function testimonyEntry(value: Row) {
  return {
    id: str(value.id),
    title: str(value.title),
    details: str(value.details),
    consentToPublish: Boolean(value.consent_to_publish),
    status: str(value.status),
    rejectionReason: str(value.rejection_reason),
    createdAt: str(value.created_at),
  };
}

export async function djangoRequest(
  path: string,
  init: RequestInit,
  request: DjangoTransport,
): Promise<unknown> {
  const url = new URL(path, "http://chapelflow.local");
  let route = url.pathname;
  while (route.length > 1 && route.endsWith("/")) route = route.slice(0, -1);
  // These product-specific Django resources use the canonical REST API
  // directly; they are not legacy resources that need shape translation.
  if (["/carol-programmes", "/carol-sections", "/carol-items", "/carol-announcements", "/christmas-resources", "/christmas-prayers", "/christmas-prayer-reports", "/christmas-outreach"].some((prefix) => route === prefix || route.startsWith(prefix + "/")) || route === "/christmas/settings")
    return request(route + "/" + url.search, init);
  if (route.startsWith("/ads/")) return request(route + url.search, init);
  if (route.startsWith("/leadership-channel/")) return request("/communications/" + (route.startsWith("/leadership-channel/oversight/") ? "community-oversight/" + route.slice("/leadership-channel/oversight/".length) : "leadership/notices/" + route.slice("/leadership-channel/notices/".length)) + url.search, init);
  const method = init.method ?? "GET";
  const body = typeof init.body === "string" ? row(JSON.parse(init.body)) : {};
  const call = async (target: string, options = init) =>
    (await request(target, options)) as Envelope;
  const callAllPages = async (path: string) => {
    const results: Row[] = [];
    let page = 1;
    while (true) {
      const separator = path.includes("?") ? "&" : "?";
      const response = await call(`${path}${separator}page=${page}&page_size=200`);
      results.push(...list(response.data));
      const pagination = response.pagination;
      const pageCount = Number(pagination?.num_pages);
      if (!pagination?.next || (pageCount > 0 && page >= pageCount)) break;
      page += 1;
    }
    return results;
  };
  const query = new URLSearchParams(url.search);
  if (query.has("pageSize")) {
    query.set("page_size", query.get("pageSize")!);
    query.delete("pageSize");
  }
  if (route === "/members" && query.has("status")) {
    query.set("membership_status", query.get("status")!.toUpperCase());
    query.delete("status");
  }
  if (route === "/members" && query.has("branchId")) {
    query.set("branch", query.get("branchId")!);
    query.delete("branchId");
  }
  const suffix = query.size ? `?${query}` : "";

  if (route === "/auth/csrf") return call("/auth/csrf/");
  if (route === "/auth/me")
    return { data: user(row((await call("/auth/me/")).data)) };
  if (route === "/auth/login") {
    const identifier = str(body.identifier).trim();
    const response = await call(
      "/auth/login/",
      json("POST", {
        [identifier.includes("@") ? "email" : "matric_no"]: identifier,
        password: body.password,
        ...(body.otp ? { otp: body.otp } : {}),
      }),
    );
    return { data: user(row(row(response.data).user)) };
  }
  if (route === "/auth/logout") return call("/auth/logout/", json("POST", {}));
  if (route === "/auth/register") {
    if (!body.acceptedPolicies)
      unsupported("Accept the privacy policy and terms before registering.");
    const registrationType = str(body.memberType || "Student");
    const community = registrationType === "Staff"
      ? "STAFF"
      : registrationType === "Guest"
        ? "GUEST"
        : "STUDENT";
    const registration = await call(
      "/auth/register/",
      json("POST", {
        email: body.email,
        password: body.password,
        first_name: body.firstName,
        last_name: body.lastName,
        phone_number: body.phone,
        community,
        ...(community === "STUDENT"
          ? { matric_no: body.identifier, academic_level: body.level, programme: body.programme }
          : {}),
      }),
    );
    const result = row(registration.data);
    return { data: { verificationRequired: Boolean(result.verification_required), approvalRequired: Boolean(result.approval_required) } };
  }
  if (route === "/auth/verify-email" && method === "POST")
    return call("/auth/verify-email/", json("POST", { token: body.token }));
  if (route === "/auth/resend-verification" && method === "POST")
    return call("/auth/resend-verification/", json("POST", { email: body.email }));
  if (route === "/auth/setup/super-admin")
    return call("/auth/setup/super-admin/", json("POST", body));
  if (route === "/auth/change-password")
    return call(
      "/auth/change-password/",
      json("POST", {
        old_password: body.currentPassword,
        new_password: body.password,
      }),
    );
  if (route === "/account/profile/photo" && method === "POST")
    return call("/auth/profile/photo/", init);
  if (route === "/account/profile/bio")
    return call("/auth/profile/bio/", method === "PATCH" ? json("PATCH", body) : init);
  if (route === "/account/profile")
    return call("/auth/profile/", method === "PATCH" ? json("PATCH", body) : undefined);
  if (route === "/uploads" && method === "POST")
    return call("/uploads/upload/", init);
  if (route === "/uploads" && method === "GET")
    return call(`/uploads/${url.search}`);
  if (route === "/site/homepage" && method === "GET")
    return call("/site/homepage/");
  if (route === "/site/homepage/requests" && method === "POST")
    return call("/site/homepage/requests/", json("POST", body));
  if (route === "/operations/homepage")
    return call("/operations/homepage/", init);
  if (route === "/operations/homepage/requests" && method === "GET")
    return call(`/operations/homepage/requests/${suffix}`);
  const homepageRequest = route.match(/^\/operations\/homepage\/requests\/([^/]+)$/);
  if (homepageRequest && (method === "PATCH" || method === "DELETE"))
    return call(`/operations/homepage/requests/${encodeURIComponent(homepageRequest[1]!)}/`, init);
  if (route === "/social/posts") {
    const response = await call("/social/posts/", init);
    if (method === "POST") return { data: upperRoomPost(row(response.data)) };
    const feed = row(response.data);
    return {
      data: {
        items: list(feed.items).map(upperRoomPost),
        page: Number(feed.page || 1),
        hasMore: Boolean(feed.has_more),
        branches: list(feed.branches).map((branch) => ({ id: str(branch.id), name: str(branch.name) })),
      },
    };
  }
  if (route === "/social/stories") {
    const response = await call("/social/stories/", init);
    if (method === "POST") return { data: upperRoomPost(row(response.data)) };
    return { data: { items: list(response.data).map(upperRoomPost) } };
  }
  const socialPost = route.match(/^\/social\/posts\/([^/]+)$/);
  if (socialPost && method === "GET") {
    const response = await call(`/social/posts/${encodeURIComponent(socialPost[1]!)}/`);
    return { data: upperRoomPost(row(response.data)) };
  }
  if (socialPost && method === "DELETE")
    return call(`/social/posts/${encodeURIComponent(socialPost[1]!)}/`, { method: "DELETE" });
  const socialLike = route.match(/^\/social\/posts\/([^/]+)\/like$/);
  if (socialLike && method === "POST") {
    const response = await call(`/social/posts/${encodeURIComponent(socialLike[1]!)}/like/`, json("POST", {}));
    const liked = row(response.data);
    return { data: { liked: Boolean(liked.liked), likeCount: Number(liked.like_count || 0) } };
  }
  const socialComments = route.match(/^\/social\/posts\/([^/]+)\/comments$/);
  if (socialComments) {
    const response = await call(
      `/social/posts/${encodeURIComponent(socialComments[1]!)}/comments/`,
      method === "POST" ? json("POST", { body: body.body }) : init,
    );
    if (method === "POST") return { data: upperRoomComment(row(response.data)) };
    return { data: list(response.data).map(upperRoomComment) };
  }
  const socialComment = route.match(/^\/social\/posts\/([^/]+)\/comments\/([^/]+)$/);
  if (socialComment && method === "DELETE")
    return call(`/social/posts/${encodeURIComponent(socialComment[1]!)}/comments/${encodeURIComponent(socialComment[2]!)}/`, { method: "DELETE" });
  if (route === "/moderation/reports")
    return call("/moderation/reports/", method === "POST" ? json("POST", {
      target_kind: body.targetKind, target_id: body.targetId, reason: body.reason, explanation: body.explanation,
    }) : init);
  if (route === "/moderation/queue")
    return call(`/moderation/queue/${suffix}`);
  const moderationCase = route.match(/^\/moderation\/queue\/([^/]+)$/);
  if (moderationCase)
    return call(`/moderation/queue/${encodeURIComponent(moderationCase[1]!)}/`, method === "POST" ? json("POST", {
      action: body.action, note: body.note, assigned_to_id: body.assignedToId,
    }) : init);
  if (route === "/student/announcements")
    return call("/communications/announcements/me/");
  if (route === "/student/join-requests")
    return call("/group-join-requests/me/", method === "POST" ? json("POST", body) : init);
  if (route === "/auth/forgot-password")
    return call(
      "/auth/password-reset/",
      json("POST", { email: body.identifier }),
    );
  if (route === "/auth/reset-password")
    return call(
      "/auth/password-reset/confirm/",
      json("POST", {
        uid: body.uid,
        token: body.token,
        new_password: body.password,
      }),
    );
  if (route.startsWith("/auth/mfa/")) return call(`${route}/`, init);

  if (/^\/public\/content\/[^/]+$/.test(route)) return call(`${route}/${suffix}`);
  if (/^\/public\/(events|sermons|news|gallery)\/[^/]+$/.test(route))
    return call(`${route}/${suffix}`);

  if (route === "/branches" && method === "GET") {
    return paged(await call(`/operations/branches/${suffix}`), operationRow);
  }
  if (route === "/members" && method === "GET")
    return paged(await call(`/members/${suffix}`), member);
  if (/^\/members\/[^/]+$/.test(route) && method === "PATCH") {
    const payload: Row = {
      ...(body.email === undefined ? {} : { email: body.email }),
    };
    if (body.name !== undefined) {
      const [first, ...rest] = str(body.name).trim().split(/\s+/);
      payload.first_name = first;
      payload.last_name = rest.join(" ");
    }
    return {
      data: member(row((await call(`${route}/`, json("PATCH", payload))).data)),
    };
  }
  if (route === "/events/public" && method === "GET")
    return paged(await call(`/events/public/${suffix}`), event);
  if (route === "/events" && method === "GET")
    return paged(await call(`/events/${suffix}`), event);
  const eventDetail = route.match(/^\/events\/([^/]+)$/);
  if (eventDetail && method === "PATCH") {
    const response = await call(
      `/events/${encodeURIComponent(eventDetail[1]!)}/`,
      json("PATCH", body),
    );
    return { data: event(row(response.data)) };
  }
  if (route === "/events" && method === "POST") {
    const start = new Date(str(body.start_time || `${str(body.date)}T${str(body.time)}`));
    const end = new Date(str(body.end_time || `${str(body.date)}T${str(body.endTime || body.time)}`));
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()))
      unsupported("Enter a valid event date and time.");
    const response = await call(
      "/events/",
      json("POST", {
        title: body.title,
        description: body.description || "",
        start_time: start.toISOString(),
        end_time: end.toISOString(),
        venue_name: body.venue_name || body.venue,
        is_public: body.is_public ?? body.visibility !== "private",
        requires_registration: body.requires_registration ?? true,
        registration_deadline: body.registration_deadline || null,
        capacity: body.capacity ? Number(body.capacity) : null,
        attendance_requirement: body.attendance_requirement === "OPTIONAL" ? "OPTIONAL" : "REQUIRED",
      }),
    );
    return { data: event(row(response.data)) };
  }
  const eventRegistration = route.match(/^\/events\/([^/]+)\/register$/);
  if (eventRegistration && method === "POST")
    return call(`/events/${encodeURIComponent(eventRegistration[1]!)}/register/`, json("POST", body));
  const eventCancellation = route.match(/^\/events\/([^/]+)\/registration$/);
  if (eventCancellation && method === "DELETE")
    return call(`/events/${encodeURIComponent(eventCancellation[1]!)}/registration/`, { method: "DELETE" });
  const eventRoster = route.match(/^\/events\/([^/]+)\/registrations$/);
  if (eventRoster && method === "GET")
    return call(`/events/${encodeURIComponent(eventRoster[1]!)}/registrations/${suffix}`);
  if (route === "/giving/checkout" && method === "POST") {
    const response = await call("/giving/checkout/", json("POST", {
      giving_type: body.givingType,
      amount: body.amount,
      note: body.note || "",
      terms_accepted: body.termsAccepted === true,
    }));
    const checkout = row(response.data);
    return {
      data: {
        authorizationUrl: str(checkout.authorization_url),
        reference: str(checkout.reference),
      },
    };
  }
  if (route === "/giving/checkout/verify" && method === "POST") {
    const response = await call("/giving/checkout/verify/", json("POST", { reference: body.reference }));
    const verification = row(response.data);
    return {
      data: {
        reference: str(verification.reference),
        status: str(verification.status) as "PENDING" | "SUCCESSFUL" | "FAILED" | "REFUNDED",
        amount: str(verification.amount),
        currency: str(verification.currency),
        givingRecorded: Boolean(verification.giving_recorded),
      },
    };
  }
  if (route === "/finance/dashboard" && method === "GET") {
    const dashboard = row((await call("/dashboard/")).data);
    const pledge = row(dashboard.pledge_summary);
    return {
      data: {
        totalGiving: str(dashboard.total_giving),
        givingCount: Number(dashboard.giving_count ?? 0),
        uniqueContributors: Number(dashboard.unique_contributors ?? 0),
        paymentPending: Number(dashboard.payment_pending ?? 0),
        paymentFailed: Number(dashboard.payment_failed ?? 0),
        byCategory: list(dashboard.by_category).map((category) => ({
          name: str(category.category__name || "Uncategorised"),
          total: str(category.total),
        })),
        pledgeSummary: {
          totalPledged: str(pledge.total_pledged),
          totalFulfilled: str(pledge.total_fulfilled),
          totalRemaining: str(pledge.total_remaining),
        },
      },
    };
  }
  if (route === "/finance/giving") {
    const response = await call("/giving/", method === "POST" ? json("POST", body) : init);
    if (method === "GET") return paged(response, givingEntry);
    return { data: givingEntry(row(response.data)) };
  }
  if (route === "/finance/categories" && method === "GET") {
    const response = await call("/giving-categories/");
    return { data: list(response.data).map((category) => ({ id: str(category.id), name: str(category.name) })) };
  }
  if (route === "/volunteers/profiles" && method === "GET")
    return paged(await call(`/volunteers/profiles/${suffix}`), volunteerProfile);
  if (route === "/volunteers/profiles" && method === "POST") {
    const response = await call("/volunteers/profiles/", json("POST", {
      member: body.member,
      skills: typeof body.skills === "string"
        ? body.skills.split(",").map((skill) => skill.trim()).filter(Boolean)
        : body.skills ?? [],
      availability_notes: body.availabilityNotes ?? "",
    }));
    return { data: volunteerProfile(row(response.data)) };
  }
  if (route === "/volunteers/assignments" && method === "GET")
    return paged(await call("/volunteers/assignments/"), volunteerAssignment);
  if (route === "/volunteers/assignments" && method === "POST") {
    const response = await call("/volunteers/assignments/", json("POST", body));
    return { data: volunteerAssignment(row(response.data)) };
  }
  const volunteerAction = route.match(/^\/volunteers\/assignments\/([^/]+)\/(confirm|complete)$/);
  if (volunteerAction && method === "POST") {
    const response = await call(
      `/volunteers/assignments/${encodeURIComponent(volunteerAction[1]!)}/${volunteerAction[2]!}/`,
      json("POST", body),
    );
    return { data: volunteerAssignment(row(response.data)) };
  }
  if (route === "/care/prayers") {
    const response = await call("/prayer/requests/", method === "POST" ? json("POST", {
      category: body.category,
      details: body.details,
      privacy_level: body.privacyLevel,
      consent_to_share: body.consentToShare,
    }) : init);
    if (method === "GET") return paged(response, prayerEntry);
    return { data: prayerEntry(row(response.data)) };
  }
  if (route === "/care/pastoral-cases" && method === "GET")
    return paged(await call("/pastoral/cases/"), pastoralCaseEntry);
  const pastoralCaseUpdate = route.match(/^\/care\/pastoral-cases\/([^/]+)$/);
  if (pastoralCaseUpdate && method === "PATCH") {
    const response = await call(`/pastoral/cases/${encodeURIComponent(pastoralCaseUpdate[1]!)}/`, json("PATCH", {
      status: body.status,
      closure_reason: body.closureReason || "",
    }));
    return { data: pastoralCaseEntry(row(response.data)) };
  }
  if (route === "/care/counselling-requests" && method === "POST") {
    const response = await call("/pastoral/counselling-requests/", json("POST", {
      summary: body.summary,
      preferred_date: body.preferredDate || null,
    }));
    return { data: pastoralCaseEntry(row(response.data)) };
  }
  if (route === "/care/testimonies") {
    const response = await call("/prayer/testimonies/", method === "POST" ? json("POST", {
      title: body.title,
      details: body.details,
      consent_to_publish: Boolean(body.consentToPublish),
    }) : init);
    if (method === "GET") return paged(response, testimonyEntry);
    return { data: testimonyEntry(row(response.data)) };
  }
  const testimonyReview = route.match(/^\/care\/testimonies\/([^/]+)\/(approve|reject)$/);
  if (testimonyReview && method === "POST") {
    const response = await call(
      `/prayer/testimonies/${encodeURIComponent(testimonyReview[1]!)}/${testimonyReview[2]!}/`,
      json("POST", testimonyReview[2] === "reject" ? { reason: body.reason } : {}),
    );
    return { data: testimonyEntry(row(response.data)) };
  }
  if (route === "/attendance/pass") return call("/attendance/pass/");
  if (route === "/attendance/identity-pass")
    return call("/attendance/identity-pass/");
  if (route === "/attendance/history/me")
    return call("/attendance/history/me/");
  if (route === "/attendance/checkpoint/token")
    return call(`/attendance/checkpoint/token/${url.search}`);
  if (route === "/attendance/student-scan" && method === "POST")
    return call(
      "/attendance/student-scan/",
      json("POST", { token: body.token }),
    );
  if (
    (route === "/attendance/student-code" || route === "/attendance/student-code/") &&
    method === "POST"
  ) {
    const sessionId = str(body.sessionId ?? body.session_id).trim();
    const code = str(body.code ?? body.token).replace(/\s/g, "");
    return call(
      "/attendance/student-code/",
      json("POST", { session_id: sessionId, code }),
    );
  }
  if (route === "/attendance/qr-check-in" && method === "POST")
    return call(
      "/attendance/qr-check-in/",
      json("POST", { token: body.token, session_id: body.sessionId }),
    );
  const attendanceSessions = async (branchId: string) => {
    const response = await callAllPages(`/attendance/sessions/?branch=${encodeURIComponent(branchId)}`);
    return response.map((session) => {
      const opensAt = str(session.window_opens_at || session.opened_at);
      const closesAt = session.window_closes_at ? str(session.window_closes_at) : null;
      const startsInFuture = Boolean(opensAt && new Date(opensAt).getTime() > Date.now());
      const closed = session.is_open !== true || str(session.state).toUpperCase() === "CLOSED";
      const status = closed ? "closed" : str(session.state).toUpperCase() === "PAUSED" ? "paused" : startsInFuture ? "scheduled" : "active";
      return {
        id: str(session.id),
        title: str(session.label || "Chapel service"),
        venue: str(session.venue),
        startsAt: opensAt,
        endsAt: closesAt,
        status,
        isOpen: session.is_open === true,
        attendanceRequirement: session.attendance_requirement === "OPTIONAL" ? "OPTIONAL" : "REQUIRED",
        createdAt: str(session.opened_at),
        recordCount: Number(session.record_count || 0),
        raw: session,
      };
    });
  };
  if (route === "/attendance/sessions" && method === "GET") {
    const branchId = query.get("branch") || "";
    if (!branchId) unsupported("Assign a chapel branch to this account before viewing attendance sessions.");
    const sessions = await attendanceSessions(branchId);
    return { data: sessions.map((session) => ({
      id: session.id, title: session.title, venue: session.venue, startsAt: session.startsAt,
      endsAt: session.endsAt, status: session.status, isOpen: session.isOpen,
      attendanceRequirement: session.attendanceRequirement,
      createdAt: session.createdAt,
    })) };
  }
  if (route === "/attendance/sessions/current" && method === "GET") {
    const branchId = query.get("branch") || "";
    if (!branchId) unsupported("Assign a chapel branch to this account before viewing attendance sessions.");
    const sessions = await attendanceSessions(branchId);
    const now = Date.now();
    const current = sessions.find((session) => {
      if (!session.isOpen || str(session.raw.state).toUpperCase() !== "OPEN") return false;
      const opensAt = session.startsAt ? new Date(session.startsAt).getTime() : 0;
      const closesAt = session.endsAt ? new Date(session.endsAt).getTime() : Number.POSITIVE_INFINITY;
      return opensAt <= now && now <= closesAt;
    });
    const summaries = sessions.map((session) => ({
      id: session.id, title: session.title, venue: session.venue, startsAt: session.startsAt,
      endsAt: session.endsAt, status: session.status, isOpen: session.isOpen,
      attendanceRequirement: session.attendanceRequirement,
      createdAt: session.createdAt,
    }));
    if (!current) return { data: { session: null, records: [], sessions: summaries } };
    const branchMembers = await call(`/members/?branch=${encodeURIComponent(branchId)}&page_size=100`);
    const members = new Map(list(branchMembers.data).map((item) => [str(item.id), member(item)]));
    const recordsResponse = await call(`/attendance/records/?session=${encodeURIComponent(current.id)}&page_size=100`);
    const records = list(recordsResponse.data).map((record) => {
      const person = members.get(str(record.member));
      const method = str(record.method).toUpperCase();
      return {
        id: str(record.id),
        memberName: person?.name || (record.visitor ? "Visitor" : "Member"),
        identifier: person?.identifier || str(record.member || record.visitor),
        level: person?.level || null,
        isVisitor: Boolean(record.visitor),
        time: record.checked_in_at ? new Date(str(record.checked_in_at)).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "",
        method: method === "QR_CODE" ? "qr" : method === "KIOSK" ? "kiosk" : "manual",
        status: str(record.status).toLowerCase(),
      };
    });
    const raw = current.raw;
    return {
      data: {
        session: {
          id: current.id,
          title: current.title,
          venue: current.venue,
          status: "open",
          opensAt: current.startsAt,
          closesAt: current.endsAt,
          attendanceRequirement: current.attendanceRequirement,
          count: Number(raw.record_count || records.length),
          lateCount: records.filter((record) => record.status === "late").length,
          manualCount: records.filter((record) => record.method === "manual").length,
        },
        records,
        sessions: summaries,
      },
    };
  }
  if (route === "/attendance/sessions" && method === "POST") {
    const branchId = str(body.branchId || body.branch);
    if (!branchId) unsupported("Assign a chapel branch to this account before creating an attendance session.");
    const opensAt = new Date(`${str(body.date)}T${str(body.opensAt)}`);
    const closesAt = new Date(`${str(body.date)}T${str(body.closesAt)}`);
    if (Number.isNaN(opensAt.getTime()) || Number.isNaN(closesAt.getTime())) unsupported("Enter a valid attendance date and time.");
    return call("/attendance/sessions/", json("POST", {
      branch: branchId,
      label: body.title,
      venue: body.venue,
      window_opens_at: opensAt.toISOString(),
      window_closes_at: closesAt.toISOString(),
      attendance_requirement: body.attendance_requirement === "OPTIONAL" ? "OPTIONAL" : "REQUIRED",
    }));
  }
  const attendanceSessionDetail = route.match(/^\/attendance\/sessions\/([^/]+)$/);
  if (attendanceSessionDetail && method === "PATCH") {
    const opensAt = new Date(`${str(body.date)}T${str(body.opensAt)}`);
    const closesAt = new Date(`${str(body.date)}T${str(body.closesAt)}`);
    if (Number.isNaN(opensAt.getTime()) || Number.isNaN(closesAt.getTime())) unsupported("Enter a valid attendance date and time.");
    return call(`/attendance/sessions/${encodeURIComponent(attendanceSessionDetail[1]!)}/`, json("PATCH", {
      label: body.title,
      venue: body.venue,
      window_opens_at: opensAt.toISOString(),
      window_closes_at: closesAt.toISOString(),
    }));
  }
  if (attendanceSessionDetail && method === "DELETE")
    return call(`/attendance/sessions/${encodeURIComponent(attendanceSessionDetail[1]!)}/`, { method: "DELETE" });
  if (route === "/attendance/records" && method === "GET") {
    const sessionId = query.get("session") || "";
    const branchId = query.get("branch") || "";
    if (!sessionId || !branchId) unsupported("A session and chapel branch are required to load attendance records.");
    const [records, memberRows] = await Promise.all([
      callAllPages(`/attendance/records/?session=${encodeURIComponent(sessionId)}`),
      callAllPages(`/members/?branch=${encodeURIComponent(branchId)}`),
    ]);
    const members = new Map(memberRows.map((item) => [str(item.id), member(item)]));
    return { data: records.map((record) => {
      const person = members.get(str(record.member));
      const method = str(record.method).toUpperCase();
      return {
        id: str(record.id),
        memberName: person?.name || (record.visitor ? "Visitor" : "Member"),
        identifier: person?.identifier || str(record.visitor || record.member),
        level: person?.level || null,
        isVisitor: Boolean(record.visitor),
        time: record.checked_in_at ? new Date(str(record.checked_in_at)).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "",
        method: method === "QR_CODE" ? "qr" : method === "KIOSK" ? "kiosk" : "manual",
        status: str(record.status).toLowerCase(),
      };
    }) };
  }
  if (route === "/attendance/monthly-report" && method === "GET") {
    const branchId = query.get("branch") || "";
    const month = query.get("month") || "";
    if (!branchId || !month) unsupported("A chapel branch and reporting month are required.");
    return call(`/attendance/sessions/monthly-report/?branch=${encodeURIComponent(branchId)}&month=${encodeURIComponent(month)}`);
  }
  if (route === "/attendance/sync-record" && method === "POST") {
    const branchId = str(body.branchId);
    const offlineRecord = row(body.record);
    const memberIdentifier = str(offlineRecord.memberIdentifier).trim();
    const checkedInAt = str(offlineRecord.checkedInAt);
    if (!branchId || !memberIdentifier || !checkedInAt)
      unsupported("An offline check-in needs its chapel branch, member identifier, and original time.");

    let sessionId = str(offlineRecord.sessionId);
    if (!sessionId || sessionId === "current") {
      // Older queued rows used the synthetic "current" value. Resolve them
      // by the original check-in time, never by whichever session is open now.
      const sessionsResponse = await call(
        `/attendance/sessions/?branch=${encodeURIComponent(branchId)}&page_size=100`,
      );
      const checkInTime = new Date(checkedInAt).getTime();
      const matchingSessions = list(sessionsResponse.data).filter((session) => {
        const opensAt = new Date(str(session.window_opens_at || session.opened_at)).getTime();
        const closesAt = session.window_closes_at
          ? new Date(str(session.window_closes_at)).getTime()
          : Number.POSITIVE_INFINITY;
        return Number.isFinite(checkInTime) && opensAt <= checkInTime && checkInTime <= closesAt;
      });
      if (matchingSessions.length !== 1)
        throw new Error("Could not safely match this queued check-in to one attendance session. Keep it queued for review.");
      sessionId = str(matchingSessions[0]!.id);
    }

    const membersResponse = await call(
      `/members/?branch=${encodeURIComponent(branchId)}&search=${encodeURIComponent(memberIdentifier)}&page_size=100`,
    );
    const normalizedIdentifier = memberIdentifier.toLocaleLowerCase();
    const matchedMember = list(membersResponse.data).find((candidate) =>
      str(candidate.id) === memberIdentifier ||
      str(candidate.matric_no).trim().toLocaleLowerCase() === normalizedIdentifier ||
      str(candidate.email).trim().toLocaleLowerCase() === normalizedIdentifier,
    );
    if (!matchedMember)
      throw new Error("Could not match this queued check-in to a member in the selected branch. Keep it queued for review.");

    const syncResponse = await call(
      "/attendance/sync/",
      json("POST", {
        records: [{
          client_record_id: str(offlineRecord.clientRecordId),
          member_id: str(matchedMember.id),
          session_id: sessionId,
          checked_in_at: checkedInAt,
          method: str(offlineRecord.method).toUpperCase() === "KIOSK" ? "KIOSK" : "MANUAL",
        }],
      }),
    );
    const syncResult = list(row(syncResponse.data).results)[0];
    if (!syncResult || syncResult.status === "failed")
      throw new Error(str(syncResult?.error || "The backend did not confirm this offline check-in."));
    return { data: syncResult };
  }
  if (route === "/attendance/offline-usher-scan" && method === "POST") {
    return call("/attendance/offline-usher-scan/", json("POST", {
      client_record_id: str(body.clientRecordId), session_id: str(body.sessionId),
      token: str(body.token), grant: str(body.grant), checked_in_at: str(body.checkedInAt),
    }));
  }
  if (route === "/attendance/manual" && method === "POST") {
    const branchId = str(body.branchId);
    const memberResponse = await call(`/members/?branch=${encodeURIComponent(branchId)}&search=${encodeURIComponent(str(body.identifier))}&page_size=100`);
    const identifier = str(body.identifier).trim().toLowerCase();
    const match = list(memberResponse.data).find((candidate) =>
      str(candidate.matric_no).toLowerCase() === identifier || str(candidate.email).toLowerCase() === identifier,
    );
    if (!match) unsupported("No member with that email or matriculation number was found in your branch.");
    return call("/attendance/manual/", json("POST", { member_id: match.id, session_id: body.sessionId }));
  }
  const attendanceClose = route.match(/^\/attendance\/sessions\/([^/]+)\/close$/);
  if (attendanceClose && (method === "POST" || method === "PATCH"))
    return call(`/attendance/sessions/${encodeURIComponent(attendanceClose[1]!)}/close/`, json("POST", {}));
  const attendanceCorrection = route.match(/^\/attendance\/records\/([^/]+)$/);
  if (attendanceCorrection && method === "PATCH")
    return call(`/attendance/records/${encodeURIComponent(attendanceCorrection[1]!)}/correct/`, json("POST", {
      status: str(body.status).toUpperCase(),
      reason: body.reason,
    }));
  if (route === "/institutional-accounts" && method === "GET")
    return call("/auth/institutional-accounts/");
  if (route === "/institutional-accounts" && method === "POST")
    return call("/auth/institutional-accounts/", json("POST", body));
  if (route === "/admin/accounts" && method === "GET")
    return call(`/auth/admin/accounts/${suffix}`);
  if (/^\/admin\/accounts\/[^/]+\/password-reset$/.test(route) && method === "POST")
    return call(`/auth${route}/`, json("POST", {}));
  if (/^\/admin\/accounts\/[^/]+\/erase$/.test(route) && method === "POST")
    return call(`/auth${route}/`, json("POST", body));
  if (route === "/admin/data-reset" && method === "GET")
    return call("/auth/admin/data-reset/");
  if (route === "/admin/data-reset" && method === "POST")
    return call("/auth/admin/data-reset/", json("POST", body));
  if (route === "/chapel-groups" && method === "GET")
    return call(`/groups-catalog/${suffix}`);
  if (route === "/chapel-groups/bootstrap-groups" && method === "POST")
    return call("/groups-catalog/bootstrap-chapel-groups/", json("POST", {}));
  if (route === "/admin/communities" && method === "GET") {
    const groups = await callAllPages("/groups-catalog/?scope=institutional-assignment");
    return { data: groups
      .filter((group) => ["UNIT", "FELLOWSHIP"].includes(str(group.group_type)))
      .map(adminCommunity) };
  }
  if (route === "/admin/communities" && method === "POST") {
    const type = str(body.type);
    if (!["unit", "campus_fellowship"].includes(type))
      throw new Error("Create a Chapel Unit or Campus Fellowship with this form.");
    const branches = await callAllPages("/branches/?search=Chrisland%20University%20Chapel&is_active=true");
    const branch = branches.find((item) => str(item.name).toLowerCase() === "chrisland university chapel");
    if (!branch) throw new Error("The active Chrisland University Chapel branch was not found.");
    const response = await call("/groups-catalog/", json("POST", {
      branch: branch.id,
      name: body.name,
      group_type: type === "unit" ? "UNIT" : "FELLOWSHIP",
      description: body.description || "",
      is_active: true,
    }));
    return { data: adminCommunity(row(response.data)) };
  }
  const adminCommunityUpdate = route.match(/^\/admin\/communities\/([^/]+)$/);
  if (adminCommunityUpdate && method === "PATCH") {
    if (!["active", "inactive"].includes(str(body.status)))
      throw new Error("Choose an active or inactive community status.");
    const response = await call(
      `/groups-catalog/${encodeURIComponent(adminCommunityUpdate[1]!)}/`,
      json("PATCH", { is_active: body.status === "active" }),
    );
    return { data: adminCommunity(row(response.data)) };
  }
  if (/^\/institutional-accounts\/[^/]+$/.test(route) && method === "PATCH")
    return call(`/auth${route}/`, json("PATCH", body));
  if (/^\/institutional-accounts\/[^/]+$/.test(route) && method === "DELETE")
    return call(`/auth${route}/`, { method: "DELETE" });
  if (
    /^\/institutional-accounts\/[^/]+\/password-reset$/.test(route) &&
    method === "POST"
  )
    return call(`/auth${route}/`, json("POST", {}));
  if (route === "/admin/attendance/sessions" && method === "GET") {
    // Django paginates sessions by default (25 rows). Without walking pages,
    // an older open session can disappear from the Super Admin stop controls.
    const sessions: Row[] = [];
    let page = 1;
    while (true) {
      const response = await call(`/attendance/sessions/?page=${page}&page_size=200`);
      sessions.push(...list(response.data));
      const pagination = response.pagination;
      if (!pagination?.next || page >= Number(pagination.num_pages || 1)) break;
      page += 1;
    }
    sessions.sort((a, b) =>
      Number(b.is_open === true) - Number(a.is_open === true) ||
      new Date(str(b.opened_at)).getTime() - new Date(str(a.opened_at)).getTime(),
    );
    return { data: sessions };
  }
  if (route === "/admin/attendance/sessions" && method === "POST")
    return call("/attendance/sessions/", json("POST", body));
  if (
    /^\/admin\/attendance\/sessions\/[^/]+\/(pause|resume|close)$/.test(
      route,
    ) &&
    method === "POST"
  ) {
    const [, id, action] = route.match(
      /^\/admin\/attendance\/sessions\/([^/]+)\/(pause|resume|close)$/,
    )!;
    return call(
      `/attendance/sessions/${encodeURIComponent(id!)}/${action!}/`,
      json("POST", body),
    );
  }
  const memberStatsExclusion = route.match(
    /^\/admin\/attendance\/sessions\/([^/]+)\/member-stats-exclusion$/,
  );
  if (memberStatsExclusion && method === "POST") {
    return call(
      `/attendance/sessions/${encodeURIComponent(memberStatsExclusion[1]!)}/member-stats-exclusion/`,
      json("POST", body),
    );
  }
  if (route === "/admin/attendance/records")
    return call("/attendance/records/");
  if (
    /^\/admin\/attendance\/records\/[^/]+\/correct$/.test(route) &&
    method === "POST"
  ) {
    const id = route.split("/")[4];
    return call(
      `/attendance/records/${encodeURIComponent(id!)}/correct/`,
      json("POST", body),
    );
  }
  if (route === "/admin/attendance/scan-attempts")
    return call("/attendance/scan-attempts/");
  if (route === "/admin/audit-logs") return call("/audit/logs/");
  if (route === "/auth/sessions") {
    const response = await call("/auth/sessions/");
    return {
      data: list(response.data).map((session) => ({
        id: str(session.jti),
        device: "Signed-in device",
        lastActiveAt: str(session.created_at),
        current: session.is_current === true,
      })),
    };
  }
  const revokeSession = route.match(/^\/auth\/sessions\/([^/]+)$/);
  if (revokeSession && method === "DELETE")
    return call("/auth/sessions/revoke/", json("POST", { jti: decodeURIComponent(revokeSession[1]!) }));
  if (route === "/auth/sessions/revoke" && method === "POST")
    return call("/auth/sessions/revoke/", json("POST", body));
  if (route === "/auth/sessions/revoke-all" && method === "POST")
    return call("/auth/sessions/revoke-all/", json("POST", body));
  if (route === "/communities") return call("/community-memberships/");
  if (route === "/communities/leadership/directory")
    return call("/community-memberships/leadership-directory/");
  const communityMessages = route.match(/^\/communities\/([^/]+)\/messages$/);
  if (communityMessages)
    return call(
      `/community-memberships/${encodeURIComponent(communityMessages[1]!)}/messages/${suffix}`,
      method === "POST" ? json("POST", { body: body.body }) : init,
    );
  const communityResources = route.match(/^\/communities\/([^/]+)\/resources$/);
  if (communityResources)
    return call(
      `/community-memberships/${encodeURIComponent(communityResources[1]!)}/resources/${suffix}`,
      method === "POST" ? json("POST", body) : init,
    );
  const communityAnnouncements = route.match(/^\/communities\/([^/]+)\/announcements$/);
  if (communityAnnouncements)
    return call(
      `/community-memberships/${encodeURIComponent(communityAnnouncements[1]!)}/announcements/${suffix}`,
      method === "POST" ? json("POST", body) : init,
    );
  const communityEvents = route.match(/^\/communities\/([^/]+)\/events$/);
  if (communityEvents)
    return call(
      `/community-memberships/${encodeURIComponent(communityEvents[1]!)}/meetings/${suffix}`,
      method === "POST" ? json("POST", {
        title: body.title, description: body.description, venue: body.venue,
        starts_at: body.startsAt, ends_at: body.endsAt,
      }) : init,
    );
  const communityMemberUpdate = route.match(/^\/communities\/([^/]+)\/members\/([^/]+)$/);
  if (communityMemberUpdate && method === "PATCH")
    return call(
      `/community-memberships/${encodeURIComponent(communityMemberUpdate[1]!)}/members/${encodeURIComponent(communityMemberUpdate[2]!)}/`,
      json("PATCH", body),
    );
  const communityMembers = route.match(/^\/communities\/([^/]+)\/members$/);
  if (communityMembers)
    return call(`/community-memberships/${encodeURIComponent(communityMembers[1]!)}/members/${suffix}`);
  if (/^\/communities\/[^/]+\/read$/.test(route) && method === "POST")
    return { data: null };
  if (/^\/communities\/[^/]+$/.test(route))
    return call(
      `/community-memberships/${encodeURIComponent(route.split("/").at(-1)!)}/`,
    );
  if (route === "/notifications" && method === "GET") {
    const response = await call(`/notifications/${suffix}`);
    return {
      data: { items: list(response.data).map((notification) => ({
        id: str(notification.id),
        title: str(notification.title),
        body: str(notification.body),
        read_at: notification.read_at ?? null,
        created_at: str(notification.created_at),
        community_id: null,
        type: str(notification.channel),
        category: str(notification.category || "OTHER"),
        href: str(notification.href || "/app/notifications"),
      })), hasMore: Boolean(response.pagination && response.pagination.current_page * response.pagination.page_size < response.pagination.count) },
    };
  }
  if (route === "/notifications/unread-count" && method === "GET")
    return call("/notifications/unread-count/");
  if (route === "/notifications/push-subscription" && method === "GET")
    return call("/notifications/push-subscription/");
  if (route === "/notifications/push-subscription" && method === "POST")
    return call("/notifications/push-subscription/", json("POST", body));
  if (route === "/notifications/push-subscription" && method === "DELETE")
    return call(`/notifications/push-subscription/?endpoint=${encodeURIComponent(query.get("endpoint") || "")}`, { method: "DELETE" });
  if (/^\/notifications\/[^/]+\/read$/.test(route))
    return call(
      `/notifications/${encodeURIComponent(route.split("/")[2]!)}/mark-read/`,
      json("POST", {}),
    );
  if (route === "/notifications/preferences") {
    const response = await call(
      "/communications/preferences/me/",
      method === "PATCH" ? json("PATCH", {
        master_enabled: body.masterEnabled,
        email_enabled: body.emailEnabled,
        sms_enabled: body.smsEnabled,
        in_app_enabled: body.inAppEnabled,
        push_enabled: body.pushEnabled,
        announcements_enabled: body.announcementsEnabled,
        events_enabled: body.eventsEnabled,
        service_reminders_enabled: body.serviceRemindersEnabled,
        devotional_enabled: body.devotionalEnabled,
        fellowship_enabled: body.fellowshipEnabled,
        prayer_updates_enabled: body.prayerUpdatesEnabled,
        prayer_notifications_enabled: body.publicPrayerEnabled,
        live_service_enabled: body.liveServiceEnabled,
        admin_alerts_enabled: body.adminAlertsEnabled,
        birthday_enabled: body.birthdayEnabled,
        quiet_hours_enabled: body.quietHoursEnabled,
        quiet_hours_start: body.quietHoursStart || null,
        quiet_hours_end: body.quietHoursEnd || null,
        timezone_name: body.timezoneName,
      }) : init,
    );
    const preference = row(response.data);
    return { data: {
      masterEnabled: Boolean(preference.master_enabled),
      emailEnabled: Boolean(preference.email_enabled),
      smsEnabled: Boolean(preference.sms_enabled),
      inAppEnabled: Boolean(preference.in_app_enabled),
      pushEnabled: Boolean(preference.push_enabled),
      announcementsEnabled: Boolean(preference.announcements_enabled),
      eventsEnabled: Boolean(preference.events_enabled),
      serviceRemindersEnabled: Boolean(preference.service_reminders_enabled),
      devotionalEnabled: Boolean(preference.devotional_enabled),
      fellowshipEnabled: Boolean(preference.fellowship_enabled),
      prayerUpdatesEnabled: Boolean(preference.prayer_updates_enabled),
      publicPrayerEnabled: Boolean(preference.prayer_notifications_enabled),
      liveServiceEnabled: Boolean(preference.live_service_enabled),
      adminAlertsEnabled: Boolean(preference.admin_alerts_enabled),
      birthdayEnabled: Boolean(preference.birthday_enabled),
      quietHoursEnabled: Boolean(preference.quiet_hours_enabled),
      quietHoursStart: str(preference.quiet_hours_start).slice(0, 5),
      quietHoursEnd: str(preference.quiet_hours_end).slice(0, 5),
      timezoneName: str(preference.timezone_name || "Africa/Lagos"),
    } };
  }
  if (route === "/account/privacy-preferences" && method === "GET") {
    const response = await call("/communications/preferences/me/");
    const preference = row(response.data);
    return {
      data: {
        email: Boolean(preference.email_enabled),
        sms: Boolean(preference.sms_enabled),
        push: Boolean(preference.push_enabled),
        prayer: Boolean(preference.prayer_notifications_enabled),
        analytics: false,
      },
    };
  }
  if (route === "/account/privacy-preferences" && method === "PATCH")
    return call(
      "/communications/preferences/me/",
      json("PATCH", {
        email_enabled: body.email,
        sms_enabled: body.sms,
        push_enabled: body.push,
        prayer_notifications_enabled: body.prayer,
      }),
    );
  if (route === "/dashboard") {
    const dashboardRole = query.get("role");
    const endpoint = ["super_admin", "chapel_admin"].includes(dashboardRole ?? "")
      ? "/dashboard/admin/"
      : dashboardRole === "pastor"
        ? "/dashboard/pastor/"
        : dashboardRole === "treasurer"
          ? "/dashboard/finance/"
          : "/dashboard/member/";
    const dashboard = row((await call(endpoint)).data);
    const metrics = Object.entries(dashboard)
      .flatMap(([section, value]) => {
        if (typeof value === "number") return [[section, value] as const];
        return Object.entries(row(value))
          .filter((entry): entry is [string, number] => typeof entry[1] === "number")
          .map(([label, metric]) => [`${section} ${label}`, metric] as const);
      })
      .slice(0, 8)
      .map(([label, value]) => ({
        label: label.replaceAll("_", " "),
        value: Number(value).toLocaleString(),
        change: "",
        trend: "neutral" as const,
      }));
    return { data: { metrics, attendanceTrend: [] } };
  }
  if (route === "/role-workspace") return call("/dashboard/operations/");
  if (route === "/role/memberships" && method === "GET")
    return call(`/community-memberships/${suffix}`);
  if (/^\/role\/memberships\/[^/]+$/.test(route) && method === "PATCH")
    return call(`/community-memberships/${encodeURIComponent(route.split("/").at(-1)!)}/`, json("PATCH", body));
  if (route === "/role/announcements")
    return call("/communications/announcements/", method === "POST" ? json("POST", body) : init);
  if (route === "/role/reports") {
    const response = await call("/reports/jobs/", method === "POST" ? json("POST", body) : init);
    return method === "GET" ? { data: list(response.data) } : response;
  }
  if (route === "/role/assignments") return call("/volunteers/assignments/");
  if (route === "/role/follow-ups") return call("/pastoral/cases/");
  if (route === "/role/join-requests") return call("/group-join-requests/", init);
  if (/^\/role\/join-requests\/[^/]+\/(approve|reject)$/.test(route) && method === "POST") {
    const [, id, action] = route.match(/^\/role\/join-requests\/([^/]+)\/(approve|reject)$/)!;
    return call(`/group-join-requests/${encodeURIComponent(id!)}/${action!}/`, json("POST", {}));
  }
  if (route === "/role/tasks") return call("/group-tasks/", method === "POST" ? json("POST", body) : init);
  if (/^\/role\/tasks\/[^/]+$/.test(route) && method === "PATCH")
    return call(`/group-tasks/${encodeURIComponent(route.split("/").at(-1)!)}/`, json("PATCH", body));
  if (route === "/role/meetings") return call("/group-meetings/", method === "POST" ? json("POST", body) : init);
  if (/^\/role\/meetings\/[^/]+\/attendance$/.test(route)) {
    const id = route.split("/")[3]!;
    return call(`/group-meetings/${encodeURIComponent(id)}/attendance/`, method === "POST" ? json("POST", body) : init);
  }
  if (route === "/assets/alerts" && method === "GET") {
    const response = await call("/operations/assets/alerts/");
    const alerts = row(response.data);
    return {
      data: {
        lowStock: list(alerts.low_stock).map(operationRow),
        maintenanceDue: list(alerts.maintenance_due).map((entry) => {
          const maintenance = row(entry);
          return {
            id: str(maintenance.id),
            assetId: str(maintenance.asset),
            title: str(maintenance.title),
            details: str(maintenance.details),
            dueAt: str(maintenance.due_at),
            status: str(maintenance.status),
          };
        }),
      },
    };
  }

  const operationRoutes: Record<string, string> = {
    "/worker-assignments": "/operations/workers/",
    "/rosters": "/operations/workers/",
    "/finance/transactions": "/operations/finance/",
    "/communications/broadcasts": "/operations/communication/",
    "/assets": "/operations/assets/",
    "/media": "/operations/media/",
    "/cms/content": "/operations/cms/",
    "/branches": "/operations/branches/",
  };
  const operationTarget = operationRoutes[route];
  if (operationTarget) {
    const response = await call(
      `${operationTarget}${method === "GET" ? suffix : ""}`,
      method === "POST" ? json("POST", body) : init,
    );
    if (method === "GET") return paged(response, operationRow);
    return { data: operationRow(row(response.data)) };
  }
  const workerAcknowledge = route.match(/^\/worker-assignments\/([^/]+)\/acknowledge$/);
  if (workerAcknowledge && method === "POST")
    return call(`/operations/workers/${encodeURIComponent(workerAcknowledge[1]!)}/acknowledge/`, json("POST", {}));
  if (route === "/worker-leave-requests" && method === "POST")
    return call("/operations/worker-leave-requests/", json("POST", body));
  const broadcastSend = route.match(/^\/communications\/broadcasts\/([^/]+)\/send$/);
  if (broadcastSend && method === "POST")
    return call(`/operations/communication/${encodeURIComponent(broadcastSend[1]!)}/send/`, json("POST", {}));
  const assetMovement = route.match(/^\/assets\/([^/]+)\/movements$/);
  if (assetMovement && method === "POST")
    return call(`/operations/assets/${encodeURIComponent(assetMovement[1]!)}/movement/`, json("POST", body));
  const assetHistory = route.match(/^\/assets\/([^/]+)\/history$/);
  if (assetHistory && method === "GET") {
    const response = row((await call(
      `/operations/assets/${encodeURIComponent(assetHistory[1]!)}/history/`,
    )).data);
    return {
      data: {
        movements: list(response.movements).map((movement) => ({
          id: str(movement.id),
          type: str(movement.movement_type),
          quantityChange: Number(movement.quantity_change ?? 0),
          quantityAfter: Number(movement.quantity_after ?? 0),
          reason: str(movement.reason),
          createdAt: str(movement.created_at),
        })),
        maintenance: list(response.maintenance).map((maintenance) => ({
          id: str(maintenance.id),
          title: str(maintenance.title),
          dueAt: str(maintenance.due_at),
          status: str(maintenance.status),
          completedAt: maintenance.completed_at ? str(maintenance.completed_at) : null,
        })),
      },
    };
  }
  const contentPublish = route.match(/^\/cms\/content\/([^/]+)\/publish$/);
  if (contentPublish && method === "POST")
    return call(`/operations/cms/${encodeURIComponent(contentPublish[1]!)}/publish/`, json("POST", {}));
  const contentWorkflow = route.match(
    /^\/cms\/content\/([^/]+)\/(submit|approve|reject|publish|archive)$/,
  );
  if (contentWorkflow && method === "POST") {
    const response = await call(
      `/operations/cms/${encodeURIComponent(contentWorkflow[1]!)}/${contentWorkflow[2]}/`,
      json("POST", body),
    );
    return { data: operationRow(row(response.data)) };
  }
  if (route === "/audit-events" && method === "GET") {
    const response = await call(`/audit/logs/${suffix}`);
    return paged(response, (entry) => ({
      id: str(entry.id),
      primary: str(entry.action).replaceAll("_", " "),
      secondary: str(entry.resource_type),
      detail: str(entry.resource_id || entry.created_at),
      status: "RECORDED",
    }));
  }
  if (route === "/analytics/overview" && method === "GET")
    return call(`/analytics/overview/${suffix}`);
  if (route === "/account/data-export-requests" && method === "POST")
    return call("/account/data-export-requests/", json("POST", body));
  if (route === "/account/deletion-requests" && method === "POST")
    return call("/account/deletion-requests/", json("POST", body));
  if (route === "/account/deletion-requests" && method === "GET")
    return call("/account/deletion-requests/", init);
  unsupported(
    "This feature is not available in the connected Django backend yet.",
  );
}
