import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import QRCode from "qrcode";
import {
  ArrowRight, BookOpen, CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight,
  Clock3, Copy, Download, ExternalLink, Eye, Gift, Heart, MapPin, Megaphone,
  Pause, Play, Radio, Search, Share2, Snowflake, Sparkles, WifiOff, X,
} from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "../lib/api";
import { eventService } from "../services/chapelflow";
import { useAuth } from "./auth-context";
import { hasPermission } from "../lib/permissions";
import "./christmas-carol.css";

const CAROL_SLUG = "chrisland-university-carol-2026";
const CAROL_PATH = "/christmas/carol";
const FALLBACK_EVENT_DATE = "2026-12-17T00:00:00+01:00";
const CACHE_KEY = `chapelflow:carol-programme:${CAROL_SLUG}`;
const FAVOURITES_KEY = "chapelflow:carol-favourites";
type WakeLockHandle = { release: () => Promise<void> };

type CarolItem = {
  id: string;
  item_type: string;
  title: string;
  item_number?: string;
  performer?: string;
  scripture_reference?: string;
  lyrics?: string;
  chorus?: string;
  content?: string;
  audio_url?: string;
  publication_rights_confirmed?: boolean;
  duration_seconds?: number | null;
  sort_order?: number;
  is_published?: boolean;
};
type CarolSection = {
  id: string;
  title: string;
  description?: string;
  sort_order?: number;
  is_published?: boolean;
  items?: CarolItem[];
};
type CarolProgramme = {
  id: string;
  slug: string;
  title: string;
  subtitle?: string;
  introduction?: string;
  theme?: string;
  livestream_url?: string;
  is_published?: boolean;
  is_approved?: boolean;
  approved_at?: string | null;
  event?: string;
  event_title?: string;
  event_id?: string;
  event_start_time?: string;
  event_end_time?: string;
  event_branch_id?: string;
  event_schedules?: { id: string; occurrence_start: string; occurrence_end: string; is_cancelled: boolean }[];
  venue?: string;
  sections?: CarolSection[];
  announcements?: { id: string; title: string; body: string; priority: string; published_at?: string }[];
  live_state?: {
    is_live: boolean;
    is_paused: boolean;
    current_item: string | null;
    organiser_message: string;
    started_at?: string | null;
    ended_at?: string | null;
  };
};
type CarolAnnouncementItem = { id: string; title: string; body: string; priority: string; is_published: boolean; published_at?: string };
type CarolResource = { id: string; programme: string; resource_type: string; title: string; summary?: string; body?: string; scripture_reference?: string; media_url?: string; media_permission_confirmed?: boolean; published_on?: string; sort_order?: number; is_published: boolean };
type ChristmasOutreach = { id: string; branch: string; title: string; summary?: string; details?: string; location?: string; start_date?: string; end_date?: string; contact_name?: string; contact_email?: string; contact_phone?: string; participation_url?: string; is_published: boolean };
type ChristmasPrayer = { id: string; body: string; display_label?: string; display_name?: string; is_anonymous?: boolean; allow_public?: boolean; status?: string; created_at: string; report_count?: number };
type ChristmasPrayerReport = { id: string; prayer_id: string; prayer_body: string; reporter_name: string; reason: string; details: string; status: string; review_note: string; created_at: string };
type MediaUpload = { id: string; original_filename: string; file_url: string; content_type: string; size_bytes: number };
type CarolAttendanceReport = {
  event_id: string;
  event_title: string;
  total_check_ins: number;
  sessions: { id: string; label: string; attendance_requirement: string; is_open: boolean; state: string; record_count: number; opened_at: string; closed_at?: string | null }[];
  records: { id: string; member_name: string; matric_no: string; visitor_name: string; checked_in_at: string; status: string; method: string }[];
};
type ChristmasSettings = {
  enabled: boolean;
  countdown_enabled: boolean;
  event_visibility_enabled: boolean;
  active?: boolean;
  snow_enabled: boolean;
  decorations_enabled: boolean;
  homepage_banner_enabled: boolean;
  carol_hub_enabled: boolean;
  start_date?: string | null;
  end_date?: string | null;
};
type EventOption = {
  id: string;
  title: string;
  date?: string;
  time?: string;
  venue?: string;
  visibility?: string;
  attendance_requirement?: "REQUIRED" | "OPTIONAL";
};

function extractList<T>(response: unknown): T[] {
  if (!response || typeof response !== "object") return [];
  const data = (response as { data?: unknown }).data;
  if (Array.isArray(data)) return data as T[];
  if (data && typeof data === "object" && Array.isArray((data as { results?: unknown }).results)) {
    return (data as { results: T[] }).results;
  }
  if (Array.isArray((response as { results?: unknown }).results)) {
    return (response as { results: T[] }).results;
  }
  return [];
}

function readCachedProgramme(): CarolProgramme | undefined {
  try {
    const value = localStorage.getItem(CACHE_KEY);
    return value ? (JSON.parse(value) as CarolProgramme) : undefined;
  } catch {
    return undefined;
  }
}

function readFavourites(): string[] {
  try {
    const value = localStorage.getItem(FAVOURITES_KEY);
    return value ? (JSON.parse(value) as string[]) : [];
  } catch {
    return [];
  }
}

function formatEventDate(value?: string) {
  const date = value ? new Date(value) : new Date(FALLBACK_EVENT_DATE);
  if (Number.isNaN(date.getTime())) return "Thursday, 17 December 2026";
  return new Intl.DateTimeFormat("en-NG", {
    weekday: "long", day: "numeric", month: "long", year: "numeric",
    timeZone: "Africa/Lagos",
  }).format(date);
}

function formatEventDateTime(value?: string) {
  if (!value) return "Time to be announced";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Time to be announced";
  return new Intl.DateTimeFormat("en-NG", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Africa/Lagos",
  }).format(date);
}

function formatEventTime(value?: string) {
  if (!value) return "Time to be announced";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Time to be announced";
  return new Intl.DateTimeFormat("en-NG", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Africa/Lagos",
  }).format(date);
}

function useMinuteClock() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  return now;
}

function lagosDateKey(timestamp: number) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Lagos", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(new Date(timestamp));
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function calendarDaysBetween(fromKey: string, toKey: string) {
  const from = new Date(`${fromKey}T00:00:00+01:00`).getTime();
  const to = new Date(`${toKey}T00:00:00+01:00`).getTime();
  return Math.max(0, Math.round((to - from) / 86_400_000));
}

function countdownLabel(value?: string, now = Date.now()) {
  if (!value) {
    const today = lagosDateKey(now);
    if (today <= "2026-12-17") {
      const days = calendarDaysBetween(today, "2026-12-17");
      return days === 0 ? "Carol day" : `${days} ${days === 1 ? "day" : "days"} to go`;
    }
    if (today <= "2026-12-25") {
      const days = calendarDaysBetween(today, "2026-12-25");
      return days === 0 ? "Christmas Day" : `${days} ${days === 1 ? "day" : "days"} until Christmas`;
    }
    return "Merry Christmas";
  }
  const target = new Date(value).getTime();
  const remaining = target - now;
  if (Number.isNaN(target)) return "Event date to be confirmed";
  if (remaining <= 0) return "Start time reached";
  const days = Math.floor(remaining / 86_400_000);
  const hours = Math.floor((remaining % 86_400_000) / 3_600_000);
  const minutes = Math.floor((remaining % 3_600_000) / 60_000);
  return days > 0 ? `${days}d ${hours}h to go` : `${hours}h ${minutes}m to go`;
}

function safeEmbedUrl(value?: string) {
  if (!value) return "";
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    if (host === "youtu.be") {
      const id = url.pathname.replace(/^\//, "");
      return id ? `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}` : "";
    }
    if (host === "youtube.com" || host === "www.youtube.com" || host === "m.youtube.com") {
      const id = url.searchParams.get("v") || url.pathname.match(/\/embed\/([^/]+)/)?.[1];
      return id ? `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}` : "";
    }
    if (host === "vimeo.com" || host === "www.vimeo.com") {
      const id = url.pathname.split("/").filter(Boolean)[0];
      return id && /^\d+$/.test(id) ? `https://player.vimeo.com/video/${id}` : "";
    }
    if (host === "player.vimeo.com" && url.pathname.startsWith("/video/")) return url.toString();
    return "";
  } catch {
    return "";
  }
}


export function CarolDashboardCard() {
  const now = useMinuteClock();
  const settings = useQuery({
    queryKey: ["christmas-mode-settings"],
    queryFn: () => api.get<{ data: ChristmasSettings }>("/christmas/settings/"),
    staleTime: 60_000,
  });
  const programme = useQuery({
    queryKey: ["carol-programme-dashboard", CAROL_SLUG],
    queryFn: async () => (await api.get<{ data: CarolProgramme }>(`/carol-programmes/public/${CAROL_SLUG}/`)).data,
    staleTime: 60_000,
    refetchInterval: 60_000,
    retry: false,
  });
  const configuration = settings.data?.data;
  if (configuration?.carol_hub_enabled === false || configuration?.event_visibility_enabled === false) return null;
  const details = programme.data;
  const eventEnded = details?.event_end_time
    ? new Date(details.event_end_time).getTime() <= now
    : lagosDateKey(now) > "2026-12-17";
  const isLive = details?.live_state?.is_live && !details.live_state.is_paused;
  const isPaused = details?.live_state?.is_live && details.live_state.is_paused;
  const countdown = configuration?.countdown_enabled === false
    ? "Event date confirmed"
    : isLive ? "Live now"
      : isPaused ? "Live programme paused"
        : eventEnded ? countdownLabel(undefined, now)
          : countdownLabel(details?.event_start_time, now);
  return (
    <section className={"carol-dashboard-card" + (configuration?.active === false ? " carol-dashboard-card--neutral" : "")} aria-label="Chrisland University Carol">
      {configuration?.active !== false && configuration?.decorations_enabled !== false && <div className="carol-dashboard-card__ornament" aria-hidden="true"><Snowflake /><Sparkles /></div>}
      <div className="carol-dashboard-card__copy">
        <span className="carol-eyebrow">ChapelFlow Christmas Edition</span>
        <h2>{eventEnded ? "Carol memories & Christmas celebration" : "Chrisland University Carol"}</h2>
        <p>{eventEnded ? "Revisit the digital Carol programme, hymns and event memories, and celebrate the Christmas season." : "Your digital Carol programme, hymns, live updates and event information — all in one place."}</p>
        <div className="carol-dashboard-card__meta">
          <span><CalendarDays /> {formatEventDate(details?.event_start_time || FALLBACK_EVENT_DATE)}</span>
          <span><Clock3 /> {formatEventTime(details?.event_start_time)}</span><span>{countdown}</span>
        </div>
        <div className="carol-dashboard-card__actions">
          <Link to={CAROL_PATH} className="carol-button carol-button--light">
            {eventEnded ? "Open Carol archive" : "Open Carol programme"} <ArrowRight />
          </Link>
          <Link to={details?.event_id ? `/events/${details.event_id}` : "/events"} className="carol-dashboard-card__event-link">View event details</Link>
        </div>
      </div>
      {configuration?.active !== false && configuration?.decorations_enabled !== false && <div className="carol-dashboard-card__snow" aria-hidden="true">✦　❄　✧</div>}
    </section>
  );
}

export function ChristmasHomeBanner() {
  const settings = useQuery({
    queryKey: ["christmas-mode-settings"],
    queryFn: () => api.get<{ data: ChristmasSettings }>("/christmas/settings/"),
    staleTime: 60_000,
  });
  if (settings.data?.data?.active === false || settings.data?.data?.homepage_banner_enabled === false || settings.data?.data?.carol_hub_enabled === false || settings.data?.data?.event_visibility_enabled === false) return null;
  return (
    <section className="carol-home-banner">
      {settings.data?.data?.decorations_enabled !== false && <div className="carol-home-banner__decoration" aria-hidden="true"><Snowflake/><Sparkles/><Snowflake/></div>}
      <div>
        <span className="carol-eyebrow">Christmas at Chrisland University Chapel</span>
        <h2>Celebrate the University Carol with ChapelFlow</h2>
        <p>Read the digital hymnbook, follow the order of service and access official event updates from any device.</p>
        <span className="carol-home-banner__date"><CalendarDays/> Thursday, 17 December 2026</span>
      </div>
      <Link to={CAROL_PATH} className="carol-button carol-button--light">Open Carol Hub <ArrowRight/></Link>
    </section>
  );
}

export function ChristmasUpperRoomCollection() {
  const resources = useQuery({
    queryKey: ["christmas-upper-room-collection"],
    queryFn: async () => extractList<CarolResource>(await api.get("/christmas-resources/public/")),
    staleTime: 5 * 60_000,
    refetchInterval: 5 * 60_000,
  });
  const items = resources.data || [];
  if (!items.length) return null;
  return (
    <section className="carol-upper-room-collection" aria-label="Christmas Upper Room collection">
      <div className="carol-upper-room-collection__heading">
        <div><span>CHAPELFLOW CHRISTMAS EDITION</span><h2>Christmas worship & reflection</h2><p>Approved devotionals, scripture readings, sermons and Carol recordings, curated by the Chapel Media Unit.</p></div>
        <Link to="/christmas/carol" className="carol-text-link">Open Carol Hub <ArrowRight/></Link>
      </div>
      <div className="carol-upper-room-collection__grid">
        {items.slice(0, 6).map((resource) => (
          <article className="carol-upper-room-resource" key={resource.id}>
            <span>{resource.resource_type.replaceAll("_", " ")}</span>
            <strong>{resource.title}</strong>
            {resource.scripture_reference && <small>{resource.scripture_reference}</small>}
            {resource.summary && <p>{resource.summary}</p>}
            {resource.body && <details><summary>Read reflection</summary><p>{resource.body}</p></details>}
            {resource.media_url && resource.resource_type === "GALLERY" && <img className="carol-upper-room-resource__image" src={resource.media_url} alt={resource.title} loading="lazy" referrerPolicy="no-referrer"/>}
            {resource.media_url && ["AUDIO", "WORSHIP"].includes(resource.resource_type) && /\\.(mp3|m4a|wav|ogg)(?:$|\\?)/i.test(resource.media_url) && <audio controls preload="none" src={resource.media_url}/>}
            {resource.media_url && resource.resource_type === "VIDEO" && safeEmbedUrl(resource.media_url) && <iframe src={safeEmbedUrl(resource.media_url)} title={resource.title} loading="lazy" allowFullScreen/>}
            {resource.media_url && resource.resource_type === "VIDEO" && /\\.(mp4|webm|ogg)(?:$|\\?)/i.test(resource.media_url) && <video controls playsInline preload="none" src={resource.media_url}/>}
            {resource.media_url && <a href={resource.media_url} target="_blank" rel="noreferrer">Open resource <ExternalLink/></a>}
          </article>
        ))}
      </div>
    </section>
  );
}

export function CarolProgrammePage() {
  const { user } = useAuth();
  const now = useMinuteClock();
  const [searchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const canManage = Boolean(user && (user.role === "super_admin" || hasPermission(user, "events:write")));
  const canCreate = Boolean(user && (user.role === "super_admin" || hasPermission(user, "events:write")));
  const canViewAttendance = Boolean(user && (user.role === "super_admin" || hasPermission(user, "attendance:read")));
  const canManageMedia = Boolean(user && (
    ["super_admin", "chaplain", "student_chaplain"].includes(user.role)
    || hasPermission(user, "media:write")
  ));
  const [activeTab, setActiveTab] = useState<"programme" | "live" | "collection" | "community" | "share" | "memories">("programme");
  const [search, setSearch] = useState("");
  const [fontSize, setFontSize] = useState(18);
  const [followAlong, setFollowAlong] = useState(false);
  const [activeItemId, setActiveItemId] = useState("");
  const [favourites, setFavourites] = useState<string[]>(readFavourites);
  const [online, setOnline] = useState(typeof navigator === "undefined" ? true : navigator.onLine);
  const [qrImage, setQrImage] = useState("");
  const [copyState, setCopyState] = useState(false);
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const wakeLockRef = useRef<WakeLockHandle | null>(null);
  const [greeting, setGreeting] = useState("Wishing you a Christmas filled with the joy and peace of Christ.");
  const [greetingStyle, setGreetingStyle] = useState("purple");
  const [prayerSubmitted, setPrayerSubmitted] = useState(false);
  const [reportingPrayer, setReportingPrayer] = useState<ChristmasPrayer | null>(null);
  const [reportReason, setReportReason] = useState("Harmful or unsafe content");
  const [reportDetails, setReportDetails] = useState("");

  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  useEffect(() => {
    QRCode.toDataURL(`${window.location.origin}${CAROL_PATH}`, {
      width: 420, margin: 2, errorCorrectionLevel: "H",
      color: { dark: "#28183D", light: "#FFFFFF" },
    }).then(setQrImage).catch(() => setQrImage(""));
  }, []);

  useEffect(() => {
    try { localStorage.setItem(FAVOURITES_KEY, JSON.stringify(favourites)); } catch { /* Storage is optional. */ }
  }, [favourites]);

  useEffect(() => () => {
    void wakeLockRef.current?.release().catch(() => undefined);
  }, []);

  const settingsQuery = useQuery({
    queryKey: ["christmas-mode-settings"],
    queryFn: () => api.get<{ data: ChristmasSettings }>("/christmas/settings/"),
    staleTime: 60_000,
  });

  const programmeQuery = useQuery({
    queryKey: ["carol-programme-public", CAROL_SLUG],
    queryFn: async () => {
      try {
        const response = await api.get<{ data: CarolProgramme }>(`/carol-programmes/public/${CAROL_SLUG}/`);
        try { localStorage.setItem(CACHE_KEY, JSON.stringify(response.data)); } catch { /* Offline cache is best effort. */ }
        return response.data;
      } catch (error) {
        const cached = readCachedProgramme();
        if (!navigator.onLine && cached) return cached;
        throw error;
      }
    },
    refetchInterval: 15_000,
    refetchIntervalInBackground: false,
    retry: 1,
  });

  const adminProgrammesQuery = useQuery({
    queryKey: ["carol-programmes-admin"],
    queryFn: async () => extractList<CarolProgramme>(await api.get("/carol-programmes/?page=1&page_size=100")),
    enabled: canManage,
  });
  const adminProgramme = adminProgrammesQuery.data?.find((item) => item.slug === CAROL_SLUG) || null;
  const programme = programmeQuery.data || adminProgramme;
  const isDraftOnly = Boolean(adminProgramme && !programmeQuery.data);

  const eventsQuery = useQuery({
    queryKey: ["carol-event-options"],
    queryFn: async () => (await eventService.list({ page: 1, pageSize: 100, visibility: "public" })).data as EventOption[],
    enabled: canCreate && !adminProgramme,
  });

  const sectionsQuery = useQuery({
    queryKey: ["carol-sections-admin", programme?.id],
    queryFn: async () => extractList<CarolSection>(
      await api.get(`/carol-sections/?programme=${encodeURIComponent(programme!.id)}&page=1&page_size=100`),
    ),
    enabled: canManage && Boolean(programme?.id),
  });
  const announcementsQuery = useQuery({
    queryKey: ["carol-announcements-admin", programme?.id],
    queryFn: async () => extractList<CarolAnnouncementItem>(
      await api.get(`/carol-announcements/?programme=${encodeURIComponent(programme!.id)}&page=1&page_size=100`),
    ),
    enabled: canManage && Boolean(programme?.id),
  });
  const publicResourcesQuery = useQuery({
    queryKey: ["christmas-resources-public", programme?.id],
    queryFn: async () => extractList<CarolResource>(
      await api.get(`/christmas-resources/public/?programme=${encodeURIComponent(programme!.id)}`),
    ),
    enabled: Boolean(programme?.id && programme.is_published),
  });
  const adminResourcesQuery = useQuery({
    queryKey: ["christmas-resources-admin", programme?.id],
    queryFn: async () => extractList<CarolResource>(
      await api.get(`/christmas-resources/?programme=${encodeURIComponent(programme!.id)}&page=1&page_size=100`),
    ),
    enabled: canManage && Boolean(programme?.id),
  });
  const outreachPublicQuery = useQuery({
    queryKey: ["christmas-outreach-public"],
    queryFn: async () => extractList<ChristmasOutreach>(await api.get("/christmas-outreach/public/")),
  });
  const outreachAdminQuery = useQuery({
    queryKey: ["christmas-outreach-admin"],
    queryFn: async () => extractList<ChristmasOutreach>(await api.get("/christmas-outreach/?page=1&page_size=100")),
    enabled: canManage,
  });
  const prayerWallQuery = useQuery({
    queryKey: ["christmas-prayers-public"],
    queryFn: async () => extractList<ChristmasPrayer>(await api.get("/christmas-prayers/public/")),
  });
  const prayerSubmissionsQuery = useQuery({
    queryKey: ["christmas-prayers-pending"],
    queryFn: async () => extractList<ChristmasPrayer>(await api.get("/christmas-prayers/submissions/")),
    enabled: canManage,
  });
  const prayerReportsQuery = useQuery({
    queryKey: ["christmas-prayer-reports-open"],
    queryFn: async () => extractList<ChristmasPrayerReport>(await api.get("/christmas-prayer-reports/?status=OPEN&page=1&page_size=100")),
    enabled: canManage,
  });
  const mediaUploadsQuery = useQuery({
    queryKey: ["christmas-media-uploads"],
    queryFn: async () => extractList<MediaUpload>(await api.get("/uploads/?category=MEDIA_CONTENT&page=1&page_size=100")),
    enabled: canManageMedia,
  });
  const attendanceReportQuery = useQuery({
    queryKey: ["carol-attendance-report", programme?.id],
    queryFn: async () => (await api.get<{ data: CarolAttendanceReport }>(`/carol-programmes/${programme!.id}/attendance-report/`)).data,
    enabled: canViewAttendance && Boolean(programme?.id),
    refetchInterval: 30_000,
  });

  const createProgramme = useMutation({
    mutationFn: (payload: { event: string; slug: string; title: string; subtitle: string; theme: string }) =>
      api.post<{ data: CarolProgramme }>("/carol-programmes/", {
        ...payload,
        introduction: "Welcome to the Chrisland University Carol. Follow the official order of service and hymns here.",
        is_published: false,
      }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["carol-programmes-admin"] }),
        queryClient.invalidateQueries({ queryKey: ["carol-programme-public", CAROL_SLUG] }),
      ]);
    },
  });

  const saveProgramme = useMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      api.patch(`/carol-programmes/${programme!.id}/`, payload),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["carol-programmes-admin"] });
      await queryClient.invalidateQueries({ queryKey: ["carol-programme-public", CAROL_SLUG] });
    },
  });
  const approveProgramme = useMutation({
    mutationFn: () => api.post(`/carol-programmes/${programme!.id}/approve/`, {}),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["carol-programmes-admin"] });
      await queryClient.invalidateQueries({ queryKey: ["carol-programme-public", CAROL_SLUG] });
    },
  });

  const createSection = useMutation({
    mutationFn: (payload: Record<string, unknown>) => api.post("/carol-sections/", payload),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["carol-sections-admin", programme?.id] });
      await queryClient.invalidateQueries({ queryKey: ["carol-programmes-admin"] });
      await queryClient.invalidateQueries({ queryKey: ["carol-programme-public", CAROL_SLUG] });
    },
  });
  const updateSection = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Record<string, unknown> }) =>
      api.patch(`/carol-sections/${id}/`, payload),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["carol-sections-admin", programme?.id] });
      await queryClient.invalidateQueries({ queryKey: ["carol-programmes-admin"] });
      await queryClient.invalidateQueries({ queryKey: ["carol-programme-public", CAROL_SLUG] });
    },
  });
  const deleteSection = useMutation({
    mutationFn: (id: string) => api.delete(`/carol-sections/${id}/`),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["carol-sections-admin", programme?.id] });
      await queryClient.invalidateQueries({ queryKey: ["carol-programmes-admin"] });
      await queryClient.invalidateQueries({ queryKey: ["carol-programme-public", CAROL_SLUG] });
    },
  });
  const createItem = useMutation({
    mutationFn: (payload: Record<string, unknown>) => api.post("/carol-items/", payload),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["carol-sections-admin", programme?.id] });
      await queryClient.invalidateQueries({ queryKey: ["carol-programmes-admin"] });
      await queryClient.invalidateQueries({ queryKey: ["carol-programme-public", CAROL_SLUG] });
    },
  });
  const updateItem = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Record<string, unknown> }) =>
      api.patch(`/carol-items/${id}/`, payload),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["carol-sections-admin", programme?.id] });
      await queryClient.invalidateQueries({ queryKey: ["carol-programmes-admin"] });
      await queryClient.invalidateQueries({ queryKey: ["carol-programme-public", CAROL_SLUG] });
    },
  });
  const deleteItem = useMutation({
    mutationFn: (id: string) => api.delete(`/carol-items/${id}/`),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["carol-sections-admin", programme?.id] });
      await queryClient.invalidateQueries({ queryKey: ["carol-programmes-admin"] });
      await queryClient.invalidateQueries({ queryKey: ["carol-programme-public", CAROL_SLUG] });
    },
  });
  const createAnnouncement = useMutation({
    mutationFn: (payload: Record<string, unknown>) => api.post("/carol-announcements/", payload),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["carol-announcements-admin", programme?.id] });
      await queryClient.invalidateQueries({ queryKey: ["carol-programme-public", CAROL_SLUG] });
    },
  });
  const updateAnnouncement = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Record<string, unknown> }) =>
      api.patch(`/carol-announcements/${id}/`, payload),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["carol-announcements-admin", programme?.id] });
      await queryClient.invalidateQueries({ queryKey: ["carol-programme-public", CAROL_SLUG] });
    },
  });
  const updateLiveState = useMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      api.patch(`/carol-programmes/${programme!.id}/live/`, payload),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["carol-programme-public", CAROL_SLUG] }),
  });
  const updateSeasonSettings = useMutation({
    mutationFn: (payload: Partial<ChristmasSettings>) => api.patch("/christmas/settings/", payload),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["christmas-mode-settings"] }),
  });
  const createChristmasResource = useMutation({
    mutationFn: (payload: Record<string, unknown>) => api.post("/christmas-resources/", payload),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["christmas-resources-admin", programme?.id] });
      await queryClient.invalidateQueries({ queryKey: ["christmas-resources-public", programme?.id] });
    },
  });
  const updateChristmasResource = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Record<string, unknown> }) =>
      api.patch(`/christmas-resources/${id}/`, payload),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["christmas-resources-admin", programme?.id] });
      await queryClient.invalidateQueries({ queryKey: ["christmas-resources-public", programme?.id] });
    },
  });
  const createOutreach = useMutation({
    mutationFn: (payload: Record<string, unknown>) => api.post("/christmas-outreach/", payload),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["christmas-outreach-admin"] });
      await queryClient.invalidateQueries({ queryKey: ["christmas-outreach-public"] });
    },
  });
  const updateOutreach = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Record<string, unknown> }) =>
      api.patch(`/christmas-outreach/${id}/`, payload),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["christmas-outreach-admin"] });
      await queryClient.invalidateQueries({ queryKey: ["christmas-outreach-public"] });
    },
  });
  const submitPrayer = useMutation({
    mutationFn: (payload: Record<string, unknown>) => api.post("/christmas-prayers/submit/", payload),
    onSuccess: async () => {
      setPrayerSubmitted(true);
      await queryClient.invalidateQueries({ queryKey: ["christmas-prayers-public"] });
    },
  });
  const moderatePrayer = useMutation({
    mutationFn: ({ id, status }: { id: string; status: "APPROVED" | "REJECTED" }) =>
      api.patch(`/christmas-prayers/${id}/moderate/`, { status }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["christmas-prayers-pending"] });
      await queryClient.invalidateQueries({ queryKey: ["christmas-prayers-public"] });
    },
  });
  const reportPrayer = useMutation({
    mutationFn: ({ id, reason, details }: { id: string; reason: string; details: string }) =>
      api.post(`/christmas-prayers/${id}/report/`, { reason, details }),
    onSuccess: async () => {
      setReportingPrayer(null);
      setReportDetails("");
      await queryClient.invalidateQueries({ queryKey: ["christmas-prayer-reports-open"] });
    },
  });
  const reviewPrayerReport = useMutation({
    mutationFn: ({ id, status }: { id: string; status: "REVIEWED" | "DISMISSED" }) =>
      api.patch(`/christmas-prayer-reports/${id}/`, { status }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["christmas-prayer-reports-open"] }),
  });
  const openCarolAttendance = useMutation({
    mutationFn: () => api.post<{ data: { id: string; attendance_requirement: string; is_open: boolean } }>(
      `/carol-programmes/${programme!.id}/attendance-session/`,
      {},
    ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["carol-attendance-report", programme?.id] });
    },
  });

  const sections = useMemo(
    () => (canManage ? sectionsQuery.data : programme?.sections) || [],
    [canManage, sectionsQuery.data, programme?.sections],
  );
  const allItems = useMemo(() => sections.flatMap((section) => section.items || []), [sections]);
  const liveItems = useMemo(
    () => sections.filter((section) => section.is_published).flatMap((section) => (section.items || []).filter((item) => item.is_published)),
    [sections],
  );
  const filteredSections = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return sections;
    return sections.map((section) => ({
      ...section,
      items: (section.items || []).filter((item) =>
        [item.title, item.item_number, item.performer, item.scripture_reference, item.lyrics, item.content]
          .filter(Boolean).join(" ").toLowerCase().includes(term),
      ),
    })).filter((section) => section.title.toLowerCase().includes(term) || (section.items || []).length > 0);
  }, [search, sections]);

  useEffect(() => {
    const firstItem = allItems[0];
    if (!activeItemId && firstItem) setActiveItemId(firstItem.id);
  }, [activeItemId, allItems]);

  const activeItem = allItems.find((item) => item.id === activeItemId) || allItems[0];
  const liveState = programme?.live_state;
  const liveCurrentIndex = liveItems.findIndex((item) => item.id === liveState?.current_item);
  const liveCurrentItem = liveCurrentIndex >= 0 ? liveItems[liveCurrentIndex] : undefined;
  const liveNextItem = liveCurrentIndex >= 0 ? liveItems[liveCurrentIndex + 1] : liveItems[0];
  const availableCarolSchedules = useMemo(
    () => (programme?.event_schedules || [])
      .filter((schedule) => !schedule.is_cancelled && new Date(schedule.occurrence_end).getTime() > now)
      .sort((a, b) => new Date(a.occurrence_start).getTime() - new Date(b.occurrence_start).getTime()),
    [programme?.event_schedules, now],
  );
  const attendanceWindowOpen = availableCarolSchedules.some((schedule) =>
    new Date(schedule.occurrence_start).getTime() <= now && new Date(schedule.occurrence_end).getTime() > now,
  );
  const nextCarolSchedule = availableCarolSchedules[0];
  const eventDate = programme?.event_start_time;
  const publicAnnouncements = programme?.announcements || [];
  const carolResources = canManage ? adminResourcesQuery.data || [] : publicResourcesQuery.data || [];
  const memoryResources = carolResources.filter((resource) => ["GALLERY", "VIDEO"].includes(resource.resource_type));
  const settings = settingsQuery.data?.data;

  useEffect(() => {
    if (followAlong && liveState?.is_live && liveState.current_item) {
      setActiveItemId(liveState.current_item);
    }
  }, [followAlong, liveState?.current_item, liveState?.is_live]);

  useEffect(() => {
    const requested = searchParams.get("item");
    if (requested && allItems.some((item) => item.id === requested)) {
      setActiveItemId(requested);
      setFollowAlong(true);
    }
  }, [searchParams, allItems]);

  useEffect(() => {
    if (liveState?.is_live && liveState.current_item) {
      setActiveItemId(liveState.current_item);
    }
  }, [liveState?.is_live, liveState?.current_item]);
  const eventUrl = typeof window !== "undefined" ? `${window.location.origin}${CAROL_PATH}` : CAROL_PATH;

  function toggleFavourite(id: string) {
    setFavourites((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
  }

  function moveLiveItem(direction: -1 | 1) {
    if (!liveItems.length) return;
    const currentIndex = liveItems.findIndex((item) => item.id === liveState?.current_item);
    const nextIndex = currentIndex < 0
      ? direction > 0 ? 0 : liveItems.length - 1
      : Math.max(0, Math.min(liveItems.length - 1, currentIndex + direction));
    const nextItem = liveItems[nextIndex];
    if (nextItem) updateLiveState.mutate({ current_item: nextItem.id });
  }

  function downloadAttendanceRegister() {
    const report = attendanceReportQuery.data;
    if (!report?.records.length) return;
    const rows = [
      ["Name", "Matric number", "Visitor name", "Check-in time", "Status", "Method"],
      ...report.records.map((record) => [
        record.member_name,
        record.matric_no,
        record.visitor_name,
        record.checked_in_at ? new Date(record.checked_in_at).toLocaleString("en-NG", { timeZone: "Africa/Lagos" }) : "",
        record.status,
        record.method,
      ]),
    ];
    const csv = "\uFEFF" + rows.map((row) => row.map((value) => `"${String(value ?? "").replace(/"/g, '""')}"`).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "chapelflow-carol-attendance.csv";
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }

  async function shareHymn(item: CarolItem) {
    const url = `${eventUrl}?item=${encodeURIComponent(item.id)}`;
    try {
      if (navigator.share) await navigator.share({ title: item.title, text: "Follow this hymn in the official ChapelFlow Carol programme.", url });
      else if (navigator.clipboard) {
        await navigator.clipboard.writeText(url);
        setCopyState(true);
        window.setTimeout(() => setCopyState(false), 1800);
      }
    } catch {
      // Native sharing may be dismissed by the visitor.
    }
  }

  async function toggleKeepAwake() {
    if (wakeLockRef.current) {
      await wakeLockRef.current.release().catch(() => undefined);
      wakeLockRef.current = null;
      setWakeLockActive(false);
      return;
    }
    const wakeLockApi = (navigator as Navigator & { wakeLock?: { request: (type: "screen") => Promise<WakeLockHandle> } }).wakeLock;
    if (!wakeLockApi) return;
    try {
      wakeLockRef.current = await wakeLockApi.request("screen");
      setWakeLockActive(true);
    } catch {
      setWakeLockActive(false);
    }
  }

  async function shareProgramme() {
    const shareData = { title: "Chrisland University Carol", text: "Open the official ChapelFlow digital Carol programme and hymns.", url: eventUrl };
    try {
      if (navigator.share) await navigator.share(shareData);
      else if (navigator.clipboard) {
        await navigator.clipboard.writeText(eventUrl);
        setCopyState(true);
        window.setTimeout(() => setCopyState(false), 1800);
      }
    } catch {
      // The visitor may dismiss the native share sheet; this is not an error.
    }
  }

  async function downloadGreetingCard() {
    const canvas = document.createElement("canvas");
    canvas.width = 1200;
    canvas.height = 1500;
    const context = canvas.getContext("2d");
    if (!context) return;

    const background = greetingStyle === "green" ? "#173C31" : greetingStyle === "gold" ? "#332844" : "#28183D";
    const accent = "#E7CC91";
    context.fillStyle = background;
    context.fillRect(0, 0, canvas.width, canvas.height);

    const glow = context.createRadialGradient(600, 510, 60, 600, 510, 700);
    glow.addColorStop(0, "rgba(255,255,255,0.08)");
    glow.addColorStop(1, "rgba(255,255,255,0)");
    context.fillStyle = glow;
    context.fillRect(0, 0, canvas.width, canvas.height);

    context.strokeStyle = accent;
    context.lineWidth = 4;
    context.strokeRect(70, 70, 1060, 1360);
    context.strokeStyle = "rgba(231,204,145,.35)";
    context.lineWidth = 2;
    context.strokeRect(92, 92, 1016, 1316);

    const ornaments: [number, number, number][] = [[160,170,10],[1040,180,8],[180,1300,9],[1020,1290,11],[600,250,5],[600,1190,5]];
    ornaments.forEach(([x,y,radius]) => {
      context.beginPath();
      context.arc(x, y, radius, 0, Math.PI * 2);
      context.fillStyle = accent;
      context.fill();
    });

    context.textAlign = "center";
    context.fillStyle = accent;
    context.font = "700 28px Arial, sans-serif";
    context.fillText("CHRISLAND UNIVERSITY CHAPEL", 600, 300);
    context.fillStyle = "#FFFFFF";
    context.font = "700 100px Arial, sans-serif";
    context.fillText("Merry Christmas", 600, 560);
    context.fillStyle = accent;
    context.font = "32px Arial, sans-serif";
    context.fillText("A season of joy, peace and worship", 600, 650);

    context.fillStyle = "#FFFFFF";
    context.font = "32px Arial, sans-serif";
    const words = greeting.trim().split(/\s+/);
    const lines: string[] = [];
    let line = "";
    for (const word of words) {
      const next = line ? `${line} ${word}` : word;
      if (context.measureText(next).width > 820 && line) {
        lines.push(line);
        line = word;
      } else line = next;
    }
    if (line) lines.push(line);
    const visibleLines = lines.slice(0, 5);
    visibleLines.forEach((text, index) => context.fillText(text, 600, 835 + index * 54));

    context.fillStyle = accent;
    context.font = "700 31px Arial, sans-serif";
    context.fillText("CHAPELFLOW", 600, 1270);
    context.fillStyle = "#FFFFFF";
    context.font = "24px Arial, sans-serif";
    context.fillText("ONE CHAPEL. ONE COMMUNITY.", 600, 1330);

    canvas.toBlob(async (blob) => {
      if (!blob) return;
      const file = new File([blob], "chapelflow-christmas-greeting.png", { type: "image/png" });
      const shareNavigator = navigator as Navigator & {
        canShare?: (data: ShareData) => boolean;
      };
      if (navigator.share && shareNavigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: "Merry Christmas from ChapelFlow" });
          return;
        } catch {
          // Fall back to a local download when the share sheet is dismissed.
        }
      }
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = file.name;
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    }, "image/png");
  }

  function onCreateProgramme(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const eventId = String(data.get("event") || "");
    if (!eventId) return;
    createProgramme.mutate({
      event: eventId,
      slug: CAROL_SLUG,
      title: "Chrisland University Carol",
      subtitle: String(data.get("subtitle") || "Digital Order of Service"),
      theme: String(data.get("theme") || "A Season of Joy and Worship"),
    });
  }

  function onCreateSection(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!programme) return;
    const data = new FormData(event.currentTarget);
    createSection.mutate({
      programme: programme.id,
      title: String(data.get("title") || "").trim(),
      description: String(data.get("description") || "").trim(),
      sort_order: Number(data.get("sort_order") || sections.length + 1),
      is_published: false,
    });
    event.currentTarget.reset();
  }

  function onCreateItem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const sectionId = String(data.get("section") || "");
    if (!sectionId) return;
    createItem.mutate({
      section: sectionId,
      item_type: String(data.get("item_type") || "HYMN"),
      title: String(data.get("title") || "").trim(),
      item_number: String(data.get("item_number") || "").trim(),
      performer: String(data.get("performer") || "").trim(),
      scripture_reference: String(data.get("scripture_reference") || "").trim(),
      lyrics: String(data.get("lyrics") || "").trim(),
      chorus: String(data.get("chorus") || "").trim(),
      content: String(data.get("content") || "").trim(),
      audio_url: String(data.get("audio_url") || "").trim(),
      publication_rights_confirmed: data.get("publication_rights_confirmed") === "on",
      sort_order: Number(data.get("sort_order") || 1),
      is_published: false,
    });
    event.currentTarget.reset();
  }

  function onCreateResource(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!programme) return;
    const data = new FormData(event.currentTarget);
    createChristmasResource.mutate({
      programme: programme.id,
      resource_type: String(data.get("resource_type") || "DEVOTIONAL"),
      title: String(data.get("title") || "").trim(),
      summary: String(data.get("summary") || "").trim(),
      body: String(data.get("body") || "").trim(),
      scripture_reference: String(data.get("scripture_reference") || "").trim(),
      media_url: String(data.get("media_url") || "").trim(),
      published_on: String(data.get("published_on") || "") || null,
      upload: String(data.get("upload") || "") || null,
      external_url: String(data.get("external_url") || "").trim(),
      media_permission_confirmed: data.get("media_permission_confirmed") === "on",
      sort_order: Number(data.get("sort_order") || 1),
      is_published: false,
    });
    event.currentTarget.reset();
  }

  function onCreateOutreach(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!programme?.event_branch_id) return;
    const data = new FormData(event.currentTarget);
    createOutreach.mutate({
      branch: programme.event_branch_id,
      title: String(data.get("title") || "").trim(),
      summary: String(data.get("summary") || "").trim(),
      details: String(data.get("details") || "").trim(),
      location: String(data.get("location") || "").trim(),
      start_date: String(data.get("start_date") || "") || null,
      end_date: String(data.get("end_date") || "") || null,
      contact_name: String(data.get("contact_name") || "").trim(),
      contact_email: String(data.get("contact_email") || "").trim(),
      contact_phone: String(data.get("contact_phone") || "").trim(),
      participation_url: String(data.get("participation_url") || "").trim(),
      is_published: false,
    });
    event.currentTarget.reset();
  }

  function onSubmitPrayer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    submitPrayer.mutate({
      body: String(data.get("body") || "").trim(),
      display_name: String(data.get("display_name") || "").trim(),
      is_anonymous: data.get("is_anonymous") === "on",
      allow_public: data.get("allow_public") === "on",
    });
    event.currentTarget.reset();
  }

  function onCreateAnnouncement(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!programme) return;
    const data = new FormData(event.currentTarget);
    createAnnouncement.mutate({
      programme: programme.id,
      title: String(data.get("title") || "").trim(),
      body: String(data.get("body") || "").trim(),
      priority: String(data.get("priority") || "NORMAL"),
      is_published: false,
    });
    event.currentTarget.reset();
  }

  const embedUrl = safeEmbedUrl(programme?.livestream_url);
  const carolAccessDisabled = Boolean(
    settings && (!settings.carol_hub_enabled || !settings.event_visibility_enabled),
  );
  if (carolAccessDisabled && !canManage) {
    return (
      <main className={"carol-page" + (settings?.active === false ? " carol-page--neutral" : "")}>
        <div className="carol-empty">
          <BookOpen />
          <h2>The Carol programme is currently unavailable</h2>
          <p>The Chapel has temporarily disabled public access to this event. Please check back for updates.</p>
          <Link to="/events" className="carol-button carol-button--primary">View chapel events</Link>
        </div>
      </main>
    );
  }

  return (
    <main className={"carol-page" + (settings?.active === false ? " carol-page--neutral" : "")}>
      <section className="carol-hero">
        {settings?.active !== false && settings?.snow_enabled !== false && <div className="carol-hero__snow" aria-hidden="true"><span>✦</span><span>❄</span><span>✧</span><span>❄</span></div>}
        <div className="carol-hero__topline"><span><Sparkles /> ChapelFlow Christmas Edition</span><span>Chrisland University Chapel</span></div>
        <div className="carol-hero__main">
          <div>
            <p className="carol-eyebrow">A celebration of faith, hope and joy</p>
            <h1>{programme?.title || "Chrisland University Carol"}</h1>
            <p className="carol-hero__subtitle">{programme?.subtitle || "Your digital Carol programme and hymnbook"}</p>
            <p className="carol-hero__intro">{programme?.introduction || "Follow the official order of service, read the hymns and stay up to date throughout the University Carol."}</p>
            <div className="carol-hero__facts">
              <span><CalendarDays /> {formatEventDate(programme?.event_start_time)}</span>
              <span><Clock3 /> {formatEventTime(eventDate)}</span><span>{settings?.countdown_enabled === false ? "Event date confirmed" : liveState?.is_live ? liveState.is_paused ? "Live programme paused" : "Carol is live" : programme?.event_end_time && new Date(programme.event_end_time).getTime() < now ? countdownLabel(undefined, now) : countdownLabel(eventDate, now)}</span>
              <span><MapPin /> {programme?.venue || "Venue to be announced"}</span>
            </div>
            <div className="carol-hero__actions">
              <button type="button" className="carol-button carol-button--gold" onClick={() => { setActiveTab("programme"); document.getElementById("carol-programme")?.scrollIntoView({ behavior: "smooth" }); }}>
                <BookOpen /> Open digital programme
              </button>
              <button type="button" className="carol-button carol-button--outline" onClick={shareProgramme}><Share2 /> Share programme</button>
            </div>
          </div>
          <div className="carol-hero__emblem" aria-hidden="true">
            <div className="carol-hero__emblem-inner"><Sparkles /><span>CUC</span><small>Christmas<br/>Carol 2026</small><Snowflake /></div>
          </div>
        </div>
        {!online && <p className="carol-offline-banner"><WifiOff /> Offline mode — showing the last saved published programme.</p>}
        {liveState?.is_live && <div className="carol-live-banner"><span className="carol-live-dot" /> {liveState.is_paused ? "LIVE CAROL · PAUSED" : "LIVE CAROL"} <span>{liveState.organiser_message || "Follow the programme as it unfolds."}</span></div>}
      </section>

      <section className="carol-attendance-info" aria-label="Voluntary attendance information">
        <div><strong>Carol attendance is voluntary</strong><p>Check-in will use the existing ChapelFlow usher QR scanner for this event only. Not attending the Carol does not create an absence or affect regular chapel attendance.</p></div>
        <span>Public programme access requires no account.</span>
      </section>

      {settings?.homepage_banner_enabled !== false && (
        <section className="carol-notice-strip">
          <Sparkles /><p><strong>One Chapel. One Community.</strong> Follow the hymns and official order of service right here on ChapelFlow.</p>
        </section>
      )}

      <nav className="carol-tabs" aria-label="Carol sections">
        <button type="button" className={activeTab === "programme" ? "is-active" : ""} onClick={() => setActiveTab("programme")}><BookOpen /> Programme</button>
        <button type="button" className={activeTab === "live" ? "is-active" : ""} onClick={() => setActiveTab("live")}><Radio /> Live Carol</button>
        <button type="button" className={activeTab === "collection" ? "is-active" : ""} onClick={() => setActiveTab("collection")}><BookOpen /> Christmas collection</button>
        <button type="button" className={activeTab === "community" ? "is-active" : ""} onClick={() => setActiveTab("community")}><Heart /> Prayer & outreach</button>
        <button type="button" className={activeTab === "share" ? "is-active" : ""} onClick={() => setActiveTab("share")}><Share2 /> Share & greetings</button>
        <button type="button" className={activeTab === "memories" ? "is-active" : ""} onClick={() => setActiveTab("memories")}><Gift /> Carol memories</button>
      </nav>

      {activeTab === "programme" && (
        <section id="carol-programme" className="carol-content">
          {programmeQuery.isPending && !programme && <div className="carol-state"><span className="carol-spinner" /> Loading the official Carol programme…</div>}
          {!programme && !programmeQuery.isPending && (
            <div className="carol-empty panel">
              <BookOpen />
              <h2>The digital Carol programme is being prepared</h2>
              <p>The organising team will publish the approved order of service, hymns and lyrics here. Please check back for the official programme.</p>
              <div className="carol-empty__actions"><button className="carol-button carol-button--primary" type="button" onClick={() => programmeQuery.refetch()}>Refresh programme</button><Link to="/events" className="carol-text-link">View other chapel events <ExternalLink /></Link></div>
            </div>
          )}
          {programme && (
            <>
              {isDraftOnly && <div className="carol-draft-notice">{programme.is_published ? <><strong>Public access is temporarily disabled:</strong> the programme remains published, but the Super Admin has disabled public Carol visibility.</> : <><strong>Draft programme:</strong> only authorised event organisers can see this version. Preview it, approve the official content and publish when ready.</>}</div>}
              <div className="carol-programme-heading">
                <div><p className="carol-eyebrow">Official digital order of service</p><h2>Programme & hymns</h2><p>Search the complete programme or choose a section to follow along.</p></div>
                <div className="carol-programme-tools">
                  <label className="carol-search"><Search /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search hymns, readings…" aria-label="Search hymns and programme"/></label>
                  <button className="carol-button carol-button--secondary" type="button" onClick={() => setFollowAlong((value) => !value)}>{followAlong ? <X /> : <BookOpen />}{followAlong ? "Exit follow along" : "Follow along"}</button>
                </div>
              </div>
              {!sections.length && <div className="carol-state carol-state--empty">The official programme has not been added yet. The organising team can add the sections and hymns below.</div>}
              {followAlong && activeItem && (
                <div className="carol-follow-card">
                  <div className="carol-follow-card__top"><span>FOLLOW ALONG</span><span>{activeItem.item_type}</span></div>
                  <h2>{activeItem.title}</h2>
                  {activeItem.performer && <p className="carol-muted">{activeItem.performer}</p>}
                  {activeItem.scripture_reference && <p className="carol-reference">{activeItem.scripture_reference}</p>}
                  <div className="carol-follow-card__lyrics" style={{ fontSize: `${fontSize}px` }}>
                    {activeItem.lyrics && <p>{activeItem.lyrics}</p>}
                    {activeItem.chorus && <p className="carol-chorus"><strong>Chorus</strong>{"\n"}{activeItem.chorus}</p>}
                    {activeItem.content && <p>{activeItem.content}</p>}
                    {!activeItem.lyrics && !activeItem.content && <p>Follow the live programme and the organiser's direction for this item.</p>}
                  </div>
                  <div className="carol-reading-controls"><button onClick={() => setFontSize((size) => Math.max(16, size - 1))} type="button">A−</button><span>{fontSize}px</span><button onClick={() => setFontSize((size) => Math.min(28, size + 1))} type="button">A+</button><button onClick={toggleKeepAwake} type="button">{wakeLockActive ? "Screen awake" : "Keep screen awake"}</button></div>
                  <div className="carol-follow-card__actions">
                    <button type="button" className="carol-button carol-button--secondary" onClick={() => { const index = allItems.findIndex((item) => item.id === activeItem.id); setActiveItemId(allItems[Math.max(0, index - 1)]?.id || activeItem.id); }}><ChevronLeft /> Previous</button>
                    <button type="button" className="carol-button carol-button--primary" onClick={() => { const index = allItems.findIndex((item) => item.id === activeItem.id); setActiveItemId(allItems[Math.min(allItems.length - 1, index + 1)]?.id || activeItem.id); }}>Next <ChevronRight /></button>
                  </div>
                </div>
              )}
              <div className="carol-section-list">
                {filteredSections.map((section, sectionIndex) => (
                  <article className="carol-section" key={section.id}>
                    <header className="carol-section__header">
                      <span className="carol-section__number">{String(sectionIndex + 1).padStart(2, "0")}</span>
                      <div><h3>{section.title}</h3>{section.description && <p>{section.description}</p>}</div>
                      <ChevronDown aria-hidden="true"/>
                    </header>
                    <div className="carol-section__items">
                      {(section.items || []).map((item, itemIndex) => (
                        <article className={`carol-hymn-card ${activeItem?.id === item.id ? "is-selected" : ""}`} key={item.id}>
                          <button type="button" className="carol-hymn-card__main" onClick={() => { setActiveItemId(item.id); setFollowAlong(true); }}>
                            <span className="carol-hymn-card__number">{item.item_number || `${sectionIndex + 1}.${itemIndex + 1}`}</span>
                            <span className="carol-hymn-card__copy"><strong>{item.title}</strong><small>{item.item_type.replaceAll("_", " ").toLowerCase()}{item.performer ? ` · ${item.performer}` : ""}{item.scripture_reference ? ` · ${item.scripture_reference}` : ""}</small></span>
                            <ArrowRight />
                          </button>
                          <button type="button" className="carol-favourite" aria-label={`Share ${item.title}`} onClick={() => shareHymn(item)}><Share2/></button>
                          <button type="button" className={`carol-favourite ${favourites.includes(item.id) ? "is-active" : ""}`} aria-label={favourites.includes(item.id) ? "Remove from favourites" : "Add to favourites"} onClick={() => toggleFavourite(item.id)}><Heart fill={favourites.includes(item.id) ? "currentColor" : "none"}/></button>
                        </article>
                      ))}
                      {!(section.items || []).length && <p className="carol-muted carol-section__empty">No published items in this section yet.</p>}
                    </div>
                  </article>
                ))}
              </div>
            </>
          )}
        </section>
      )}

      {activeTab === "live" && (
        <section className="carol-content carol-live-content">
          <div className="carol-live-heading"><div><p className="carol-eyebrow">Event day experience</p><h2>Live Carol Mode</h2><p>Follow the programme as the organisers move through each presentation.</p></div><span className={liveState?.is_live && !liveState.is_paused ? "carol-status carol-status--live" : "carol-status"}>{liveState?.is_live ? liveState.is_paused ? "PAUSED" : "LIVE NOW" : "NOT LIVE YET"}</span></div>
          {liveState?.is_live ? (
            <div className="carol-live-card">
              <span className="carol-live-dot"/>
              <p className="carol-eyebrow">{liveState.is_paused ? "Live programme paused" : "Now on the programme"}</p>
              <h3>{liveCurrentItem?.title || "The Carol is in progress"}</h3>
              {liveCurrentItem?.performer && <p className="carol-muted">{liveCurrentItem.performer}</p>}
              {liveCurrentItem?.scripture_reference && <p className="carol-reference">{liveCurrentItem.scripture_reference}</p>}
              {(liveCurrentItem?.lyrics || liveCurrentItem?.chorus || liveCurrentItem?.content) && (
                <div className="carol-live-card__content">
                  {liveCurrentItem.lyrics && <p>{liveCurrentItem.lyrics}</p>}
                  {liveCurrentItem.chorus && <p className="carol-chorus"><strong>Chorus</strong>{"\n"}{liveCurrentItem.chorus}</p>}
                  {liveCurrentItem.content && <p>{liveCurrentItem.content}</p>}
                </div>
              )}
              {liveCurrentItem?.audio_url && <audio controls preload="none" src={liveCurrentItem.audio_url}>Your browser does not support audio playback.</audio>}
              {liveState.organiser_message && <p>{liveState.organiser_message}</p>}
              <div className="carol-live-card__next">
                <small>UP NEXT</small>
                <strong>{liveNextItem && liveNextItem.id !== liveCurrentItem?.id ? liveNextItem.title : "The programme team will update the next item."}</strong>
              </div>
              <button type="button" className="carol-button carol-button--primary" onClick={() => { setActiveTab("programme"); setFollowAlong(true); if (liveState.current_item) setActiveItemId(liveState.current_item); }}>Open current item <ArrowRight /></button>
            </div>
          ) : <div className="carol-empty"><Radio/><h3>Live Carol will appear here</h3><p>The event team will activate Live Carol Mode when the programme begins. Until then, you can read and save the published hymns.</p><button type="button" className="carol-button carol-button--secondary" onClick={() => programmeQuery.refetch()}>Check for updates</button></div>}
          <div className="carol-announcements"><div className="carol-subheading"><Megaphone/><h3>Official announcements</h3></div>{publicAnnouncements.length ? publicAnnouncements.map((announcement) => <article key={announcement.id} className="carol-announcement"><span>{announcement.priority === "IMPORTANT" ? "IMPORTANT" : "CHAPEL UPDATE"}</span><h4>{announcement.title}</h4><p>{announcement.body}</p></article>) : <p className="carol-muted">No event announcements have been published yet.</p>}</div>
        </section>
      )}

      {activeTab === "collection" && (
        <section className="carol-content carol-collection">
          <div className="carol-live-heading"><div><p className="carol-eyebrow">Upper Room · Christmas Edition</p><h2>Christmas worship & reflection collection</h2><p>Approved devotionals, sermons, scripture readings, worship recordings and Carol highlights in one place.</p></div></div>
          <div className="carol-resource-grid">
            {(canManage ? adminResourcesQuery.data : publicResourcesQuery.data)?.map((resource) => (
              <article className="carol-resource-card" key={resource.id}>
                <span>{resource.resource_type.replaceAll("_", " ")}</span>
                <h3>{resource.title}</h3>
                {resource.scripture_reference && <strong>{resource.scripture_reference}</strong>}
                {resource.summary && <p>{resource.summary}</p>}
                {resource.body && <details><summary>Read resource</summary><p>{resource.body}</p></details>}
                {resource.media_url && (resource.resource_type === "AUDIO" || resource.resource_type === "WORSHIP") && /\\.(mp3|m4a|wav|ogg)(?:$|\\?)/i.test(resource.media_url) && <audio controls preload="none" src={resource.media_url}>Your browser does not support audio playback.</audio>}
                {resource.media_url && resource.resource_type === "VIDEO" && safeEmbedUrl(resource.media_url) && <iframe className="carol-resource-video" src={safeEmbedUrl(resource.media_url)} title={resource.title} loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowFullScreen/>}
                {resource.media_url && resource.resource_type === "VIDEO" && /\\.(mp4|webm|ogg)(?:$|\\?)/i.test(resource.media_url) && <video className="carol-resource-video" controls preload="none" src={resource.media_url}>Your browser does not support video playback.</video>}
                {resource.media_url && resource.resource_type === "GALLERY" && <img className="carol-resource-image" src={resource.media_url} alt={resource.title} loading="lazy" referrerPolicy="no-referrer"/>}
                {resource.media_url && <a href={resource.media_url} target="_blank" rel="noreferrer" className="carol-text-link"><ExternalLink/> Open media</a>}
                {canManage && (
                  <>
                    <button
                      type="button"
                      className="carol-text-link"
                      disabled={!resource.is_published && Boolean(resource.media_url && ["AUDIO", "WORSHIP", "VIDEO", "GALLERY"].includes(resource.resource_type) && !canManageMedia)}
                      onClick={() => {
                        if (resource.is_published) {
                          updateChristmasResource.mutate({ id: resource.id, payload: { is_published: false } });
                          return;
                        }
                        const requiresMediaConsent = Boolean(resource.media_url && ["AUDIO", "WORSHIP", "VIDEO", "GALLERY"].includes(resource.resource_type));
                        if (requiresMediaConsent && !canManageMedia) return;
                        if (requiresMediaConsent && !resource.media_permission_confirmed && !window.confirm("Confirm that ChapelFlow has the right to publish this recording or image and has the required consent from any identifiable people.")) return;
                        updateChristmasResource.mutate({
                          id: resource.id,
                          payload: {
                            is_published: true,
                            ...(requiresMediaConsent ? { media_permission_confirmed: true } : {}),
                          },
                        });
                      }}
                    >
                      {resource.is_published ? "Unpublish" : "Publish resource"} · {resource.is_published ? "Live" : "Draft"}
                    </button>
                    {!resource.is_published && resource.media_url && ["AUDIO", "WORSHIP", "VIDEO", "GALLERY"].includes(resource.resource_type) && !canManageMedia && <small>Media publication requires an authorised Media Unit manager.</small>}
                  </>
                )}
              </article>
            ))}
            {(!canManage && !(publicResourcesQuery.data || []).length) && <div className="carol-empty"><BookOpen/><h3>Christmas collection is being prepared</h3><p>Authorised media and communications personnel will publish approved Christmas devotionals, sermons, scripture readings and worship resources here.</p><Link to="/sermons" className="carol-text-link">Browse Chapel sermons <ExternalLink/></Link></div>}
          </div>
          {canManage && programme && (
            <form className="carol-admin-form carol-resource-form" onSubmit={onCreateResource}>
              <h3>Add to Christmas / Upper Room collection</h3>
              <p>Use approved content or media URLs. Publish only after checking ownership and recording permissions.</p>
              <div className="carol-admin-form__pair"><label className="carol-field">Resource type<select name="resource_type"><option value="DEVOTIONAL">Daily devotional</option><option value="SERMON">Sermon / message</option><option value="SCRIPTURE">Bible reading</option><option value="WORSHIP">Worship recording</option><option value="AUDIO">Audio resource</option><option value="VIDEO">Video resource</option><option value="GALLERY">Carol photo / archive</option><option value="OTHER">Other</option></select></label><label className="carol-field">Publication date<input type="date" name="published_on"/></label></div>
              <label className="carol-field">Title<input name="title" required/></label>
              <label className="carol-field">Summary<input name="summary" maxLength={500}/></label>
              <label className="carol-field">Scripture reference<input name="scripture_reference"/></label>
              <label className="carol-field">Resource text<textarea name="body" rows={4}/></label>
              {canManageMedia ? (
                <>
                  <label className="carol-field">Existing approved Media Unit upload<select name="upload" defaultValue=""><option value="">No upload selected</option>{(mediaUploadsQuery.data || []).map((upload) => <option key={upload.id} value={upload.id}>{upload.original_filename} · {(upload.size_bytes / (1024 * 1024)).toFixed(1)} MB</option>)}</select></label>
                  <label className="carol-field">Approved external media link (optional)<input name="external_url" type="url" placeholder="https://…"/></label>
                  <label className="carol-check"><input type="checkbox" name="media_permission_confirmed"/> I confirm we have publication rights for this media and required consent for identifiable people shown or heard.</label>
                  <Link to="/app/media" className="carol-text-link"><ExternalLink/> Open existing Media Unit manager to upload files</Link>
                </>
              ) : <p className="carol-muted">Media attachments are managed through the existing Media Unit workflow. Ask an authorised Media Unit member to upload the recording, image or video, then attach it here.</p>}
              <button type="submit" className="carol-button carol-button--secondary" disabled={createChristmasResource.isPending}>Save resource draft</button>
            </form>
          )}
        </section>
      )}

      {activeTab === "community" && (
        <section className="carol-content carol-community">
          <div className="carol-live-heading"><div><p className="carol-eyebrow">Faith in action</p><h2>Christmas prayer & kindness</h2><p>A moderated space for prayer, thanksgiving and approved Chapel outreach initiatives.</p></div></div>
          <div className="carol-community-grid">
            <section className="carol-community-panel">
              <div className="carol-subheading"><Heart/><h3>Christmas Prayer Wall</h3></div>
              <p className="carol-muted">Prayer submissions are private by default. A message only appears here if the author explicitly allows public display and a Chapel moderator approves it.</p>
              {(prayerWallQuery.data || []).map((prayer) => <article className="carol-prayer-card" key={prayer.id}><p>{prayer.body}</p><small>{prayer.display_label || "Chapel community member"} · {new Date(prayer.created_at).toLocaleDateString("en-NG")}</small>{user && <button type="button" className="carol-text-link" onClick={() => { setReportingPrayer(prayer); setReportReason("Harmful or unsafe content"); setReportDetails(""); reportPrayer.reset(); }}>Report prayer</button>}</article>)}
              {reportingPrayer && (
                <div className="carol-report-dialog" role="dialog" aria-modal="true" aria-labelledby="carol-report-title">
                  <form className="carol-report-dialog__panel" onSubmit={(event) => { event.preventDefault(); reportPrayer.mutate({ id: reportingPrayer.id, reason: reportReason, details: reportDetails.trim() }); }}>
                    <p className="carol-eyebrow">Private moderation report</p>
                    <h3 id="carol-report-title">Report this prayer</h3>
                    <p>This report is visible only to authorised Chapel moderators. The prayer will not be removed automatically.</p>
                    <label className="carol-field">Reason
                      <select value={reportReason} onChange={(event) => setReportReason(event.target.value)}>
                        <option>Harmful or unsafe content</option>
                        <option>Spam or promotion</option>
                        <option>Privacy concern</option>
                        <option>False or misleading content</option>
                        <option>Other</option>
                      </select>
                    </label>
                    <label className="carol-field">Additional details (optional)
                      <textarea rows={3} maxLength={500} value={reportDetails} onChange={(event) => setReportDetails(event.target.value)} placeholder="Tell the moderation team what they should review."/>
                    </label>
                    {reportPrayer.isError && <p className="carol-form-error" role="alert">{(reportPrayer.error as Error).message}</p>}
                    <div className="carol-report-dialog__actions">
                      <button type="button" className="carol-button carol-button--secondary" onClick={() => setReportingPrayer(null)} disabled={reportPrayer.isPending}>Cancel</button>
                      <button type="submit" className="carol-button carol-button--primary" disabled={reportPrayer.isPending}>{reportPrayer.isPending ? "Sending report…" : "Submit report"}</button>
                    </div>
                  </form>
                </div>
              )}
              {!(prayerWallQuery.data || []).length && <p className="carol-muted">No public prayer messages have been approved yet.</p>}
              {user ? (
                <form className="carol-admin-form" onSubmit={onSubmitPrayer}>
                  <h4>Submit a prayer or thanksgiving</h4>
                  <label className="carol-field">Your prayer<textarea name="body" rows={4} maxLength={2000} required placeholder="Share a prayer request or thanksgiving message…"/></label>
                  <label className="carol-field">Display name (optional)<input name="display_name" maxLength={100}/></label>
                  <label className="carol-check"><input type="checkbox" name="is_anonymous" defaultChecked/> Submit anonymously</label>
                  <label className="carol-check"><input type="checkbox" name="allow_public"/> I explicitly allow this prayer to be considered for public display after moderation.</label>
                  <button type="submit" className="carol-button carol-button--primary" disabled={submitPrayer.isPending}>{submitPrayer.isPending ? "Submitting…" : "Submit privately for moderation"}</button>
                  {prayerSubmitted && <p className="carol-success-note">Your prayer has been submitted privately. It will not appear publicly unless you allowed it and it is approved.</p>}
                  {submitPrayer.isError && <p className="carol-form-error">{(submitPrayer.error as Error).message}</p>}
                </form>
              ) : <div className="carol-login-note"><p>Guests and visitors can read the Carol programme without an account. Sign in to submit a private prayer or thanksgiving message.</p><Link to="/login" className="carol-button carol-button--secondary">Sign in to submit</Link></div>}
            </section>
            <section className="carol-community-panel">
              <div className="carol-subheading"><Gift/><h3>Christmas kindness & outreach</h3></div>
              {(outreachPublicQuery.data || []).map((initiative) => <article className="carol-outreach-card" key={initiative.id}><h4>{initiative.title}</h4>{initiative.summary && <p>{initiative.summary}</p>}{initiative.details && <p>{initiative.details}</p>}{initiative.location && <small><MapPin/> {initiative.location}</small>}{initiative.start_date && <small><CalendarDays/> {initiative.start_date}{initiative.end_date ? ` – ${initiative.end_date}` : ""}</small>}{initiative.contact_name && <small>Contact: {initiative.contact_name}</small>}{initiative.contact_email && <a href={`mailto:${initiative.contact_email}`}>{initiative.contact_email}</a>}{initiative.contact_phone && <a href={`tel:${initiative.contact_phone}`}>{initiative.contact_phone}</a>}{initiative.participation_url && <a href={initiative.participation_url} target="_blank" rel="noreferrer" className="carol-text-link">Participation details <ExternalLink/></a>}</article>)}
              {!(outreachPublicQuery.data || []).length && <p className="carol-muted">Approved Christmas outreach initiatives will appear here when the Chapel confirms their details.</p>}
            </section>
          </div>
          {canManage && (
            <>
              <div className="carol-admin-columns">
                <form className="carol-admin-form" onSubmit={onCreateOutreach}>
                  <h3>Add an outreach initiative</h3>
                  <p>Only publish verified organisers, activity details and contact information. This form does not collect or process donations.</p>
                  <label className="carol-field">Initiative title<input name="title" required/></label>
                  <label className="carol-field">Summary<input name="summary" maxLength={500}/></label>
                  <label className="carol-field">Details<textarea name="details" rows={3}/></label>
                  <label className="carol-field">Location<input name="location"/></label>
                  <div className="carol-admin-form__pair"><label className="carol-field">Start date<input name="start_date" type="date"/></label><label className="carol-field">End date<input name="end_date" type="date"/></label></div>
                  <label className="carol-field">Verified contact name<input name="contact_name"/></label>
                  <label className="carol-field">Contact email<input name="contact_email" type="email"/></label>
                  <label className="carol-field">Contact phone<input name="contact_phone"/></label>
                  <label className="carol-field">Participation details link<input name="participation_url" type="url"/></label>
                  <button type="submit" className="carol-button carol-button--secondary" disabled={createOutreach.isPending || !programme?.event_branch_id}>Save outreach draft</button>
                </form>
                <div className="carol-admin-form">
                  <h3>Prayer moderation queue</h3>
                  {(prayerSubmissionsQuery.data || []).map((prayer) => <article className="carol-prayer-moderation" key={prayer.id}><p>{prayer.body}</p><small>{prayer.is_anonymous ? "Anonymous" : prayer.display_name || "Member"} · public consent: {prayer.allow_public ? "Yes" : "No"}</small><div><button type="button" onClick={() => moderatePrayer.mutate({ id: prayer.id, status: "APPROVED" })} disabled={!prayer.allow_public}>Approve for public display</button><button type="button" onClick={() => moderatePrayer.mutate({ id: prayer.id, status: "REJECTED" })}>Reject</button></div></article>)}
                  {!(prayerSubmissionsQuery.data || []).length && <p className="carol-muted">No pending prayer submissions.</p>}
                  {prayerReportsQuery.data?.map((report) => <article className="carol-prayer-moderation" key={report.id}><p>{report.prayer_body}</p><small>Reported by {report.reporter_name} · {report.reason}{report.details ? ` · ${report.details}` : ""}</small><div><button type="button" onClick={() => moderatePrayer.mutate({ id: report.prayer_id, status: "REJECTED" })}>Remove prayer from public wall</button><button type="button" onClick={() => reviewPrayerReport.mutate({ id: report.id, status: "DISMISSED" })}>Dismiss report</button></div></article>)}
                  {!(prayerReportsQuery.data || []).length && <p className="carol-muted">No open prayer reports.</p>}
                  {reportPrayer.isError && <p className="carol-form-error">{(reportPrayer.error as Error).message}</p>}
                </div>
              </div>
              <div className="carol-admin-list">
                <h3>Outreach publication</h3>
                {(outreachAdminQuery.data || []).map((initiative) => <article className="carol-admin-announcement" key={initiative.id}><div><strong>{initiative.title}</strong><p>{initiative.summary}</p><small>{initiative.is_published ? "Published" : "Draft"}</small></div><button type="button" onClick={() => updateOutreach.mutate({ id: initiative.id, payload: { is_published: !initiative.is_published } })}>{initiative.is_published ? "Unpublish" : "Publish"}</button></article>)}
              </div>
            </>
          )}
        </section>
      )}

      {activeTab === "share" && (
        <section className="carol-content carol-share-grid">
          <article className="carol-share-card"><div><p className="carol-eyebrow">Public access</p><h2>Share the digital programme</h2><p>Guests can scan this code or open the link. They do not need to sign in just to read the hymns.</p><button type="button" className="carol-button carol-button--primary" onClick={shareProgramme}><Share2/> Share link</button><button type="button" className="carol-text-link" onClick={() => { navigator.clipboard?.writeText(eventUrl).then(() => { setCopyState(true); window.setTimeout(() => setCopyState(false), 1800); }); }}><Copy /> {copyState ? "Copied" : "Copy programme link"}</button></div><div className="carol-qr-card">{qrImage ? <img src={qrImage} alt="QR code linking to the public Carol programme"/> : <div className="carol-qr-placeholder">Generating QR code…</div>}<strong>SCAN TO OPEN</strong><small>Official digital Carol programme</small>{qrImage && <a href={qrImage} download="chapelflow-carol-programme-qr.png" className="carol-text-link"><Download/> Download QR code</a>}</div></article>
          <article className="carol-greeting-card"><p className="carol-eyebrow">Christmas card studio</p><h2>Send a ChapelFlow greeting</h2><div className={`carol-greeting-preview carol-greeting-preview--${greetingStyle}`}><span>CHRISLAND UNIVERSITY CHAPEL</span><strong>Merry Christmas</strong><p>{greeting}</p><small>CHAPELFLOW · ONE CHAPEL. ONE COMMUNITY.</small></div><label className="carol-field">Greeting message<textarea maxLength={220} value={greeting} onChange={(event) => setGreeting(event.target.value)} rows={3}/></label><div className="carol-greeting-styles"><button type="button" className={greetingStyle === "purple" ? "is-active" : ""} onClick={() => setGreetingStyle("purple")}>Purple</button><button type="button" className={greetingStyle === "gold" ? "is-active" : ""} onClick={() => setGreetingStyle("gold")}>Gold</button><button type="button" className={greetingStyle === "green" ? "is-active" : ""} onClick={() => setGreetingStyle("green")}>Green</button></div><button type="button" className="carol-button carol-button--primary" onClick={downloadGreetingCard}><Download/> Download greeting card</button></article>
        </section>
      )}

      {activeTab === "memories" && (
        <section className="carol-content carol-memories">
          <div><p className="carol-eyebrow">After the celebration</p><h2>Carol memories</h2><p>Approved photographs, choir moments and recordings can be published through the ChapelFlow Media Unit and Gallery.</p><Link to="/gallery" className="carol-button carol-button--primary">Open Chapel Gallery <ArrowRight/></Link></div>
          <div className="carol-memory-placeholder">
            {memoryResources.length ? memoryResources.map((resource) => <article key={resource.id}>{resource.resource_type === "GALLERY" && resource.media_url && <img src={resource.media_url} alt={resource.title} loading="lazy" referrerPolicy="no-referrer"/>}<strong>{resource.title}</strong>{resource.summary && <span>{resource.summary}</span>}{resource.media_url && resource.resource_type === "VIDEO" && /\\.(mp4|webm|ogg)(?:$|\\?)/i.test(resource.media_url) && <video className="carol-resource-video" controls playsInline preload="none" src={resource.media_url}/>}{resource.media_url && resource.resource_type === "VIDEO" && safeEmbedUrl(resource.media_url) && !/\\.(mp4|webm|ogg)(?:$|\\?)/i.test(resource.media_url) && <iframe className="carol-resource-video" src={safeEmbedUrl(resource.media_url)} title={resource.title} loading="lazy" allowFullScreen/>}{resource.media_url && <a className="carol-text-link" href={resource.media_url} target="_blank" rel="noreferrer"><ExternalLink/> View highlight</a>}</article>) : <><Gift/><strong>Carol Memories</strong><span>Approved photographs, recordings and highlights will be added here after the Carol.</span></>}
          </div>
          <div className="carol-memory-links"><Link to="/sermons">Christmas sermons and messages <ExternalLink/></Link><Link to="/events">Other chapel events <ExternalLink/></Link></div>
        </section>
      )}

      {programme?.livestream_url && (
        <section className="carol-livestream">
          <div><p className="carol-eyebrow">Watch remotely</p><h2>Carol livestream</h2><p>Watch the official stream when it is made available by the organisers.</p></div>
          {embedUrl ? <iframe src={embedUrl} title="Chrisland University Carol livestream" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowFullScreen loading="lazy"/> : <p className="carol-muted">The livestream link has not been configured with a supported YouTube or Vimeo player.</p>}
        </section>
      )}

      {canManage && (
        <section className="carol-admin">
          <div className="carol-admin__heading"><div><p className="carol-eyebrow">Authorised organisers</p><h2>Carol programme management</h2><p>Manage the single official programme used by every dashboard and the public page.</p></div><span className="carol-admin__lock">Restricted controls</span></div>
          {!adminProgramme && canCreate && (
            <form className="carol-admin-form" onSubmit={onCreateProgramme}>
              <h3>Connect the University Carol event</h3>
              <p>Select the confirmed public Chapel event. The server will set its future attendance expectation to OPTIONAL, without rewriting closed or attended history. Only the organisers' supplied order of service and approved hymn content should be added here.</p>
              <label className="carol-field">Public event<select name="event" required defaultValue=""><option value="" disabled>Select the Carol event</option>{(eventsQuery.data || []).map((item) => <option key={item.id} value={item.id}>{item.title} · {item.date || "Date set in event"}</option>)}</select></label>
              <label className="carol-field">Programme subtitle<input name="subtitle" defaultValue="Digital Order of Service"/></label>
              <label className="carol-field">Carol theme<input name="theme" defaultValue="A Season of Joy and Worship"/></label>
              {eventsQuery.isError && <p className="carol-form-error">Public events could not be loaded. Check your event access and try again.</p>}
              <button className="carol-button carol-button--primary" type="submit" disabled={createProgramme.isPending || !eventsQuery.data?.length}>{createProgramme.isPending ? "Connecting event…" : "Create Carol programme"}</button>
              {createProgramme.isError && <p className="carol-form-error">{(createProgramme.error as Error).message}</p>}
            </form>
          )}
          {programme && (
            <>
              <div className="carol-admin-toolbar">
                <div>
                  <strong>{programme.title}</strong>
                  <small>{programme.is_published ? settings?.event_visibility_enabled === false || settings?.carol_hub_enabled === false ? "Published · public access disabled" : "Published to public visitors" : programme.is_approved ? "Approved · ready to publish" : "Draft · approval required"}</small>
                  {programme.is_approved && programme.approved_at && <small>Approved {new Date(programme.approved_at).toLocaleString("en-NG", { timeZone: "Africa/Lagos" })}</small>}
                </div>
                <div className="carol-admin-toolbar__actions">
                  <button type="button" className="carol-button carol-button--secondary" onClick={() => { setActiveTab("programme"); document.getElementById("carol-programme")?.scrollIntoView({ behavior: "smooth", block: "start" }); }}><Eye/> Preview draft</button>
                  {!programme.is_approved && programme.is_published && <button type="button" className="carol-button carol-button--secondary" onClick={() => saveProgramme.mutate({ is_published: false })} disabled={saveProgramme.isPending}>Withdraw legacy publication</button>}
                  {!programme.is_approved && <button type="button" className="carol-button carol-button--secondary" onClick={() => approveProgramme.mutate()} disabled={approveProgramme.isPending || programme.is_published}><Check/> {approveProgramme.isPending ? "Approving…" : "Approve reviewed programme"}</button>}
                  {programme.is_approved && <button type="button" className="carol-button carol-button--primary" onClick={() => saveProgramme.mutate({ is_published: !programme.is_published })} disabled={saveProgramme.isPending}>{programme.is_published ? "Unpublish" : "Publish programme"}</button>}
                </div>
              </div>
              {approveProgramme.isError && <p className="carol-form-error" role="alert">{(approveProgramme.error as Error).message}</p>}
              {saveProgramme.isError && <p className="carol-form-error" role="alert">{(saveProgramme.error as Error).message}</p>}
              <form className="carol-admin-form carol-livestream-form" onSubmit={(event) => {
                event.preventDefault();
                const data = new FormData(event.currentTarget);
                saveProgramme.mutate({ livestream_url: String(data.get("livestream_url") || "").trim() });
              }}>
                <h3>Official Carol livestream</h3>
                <p>Optional. Add only the official authorised YouTube or Vimeo stream. No empty or broken player is shown when a link is not configured.</p>
                <label className="carol-field">Livestream link<input name="livestream_url" type="url" defaultValue={programme.livestream_url || ""} placeholder="https://youtube.com/watch?v=…"/></label>
                <button type="submit" className="carol-button carol-button--secondary" disabled={saveProgramme.isPending}>{saveProgramme.isPending ? "Saving…" : "Save livestream link"}</button>
              </form>
              {saveProgramme.isError && <p className="carol-form-error" role="alert">{(saveProgramme.error as Error).message}</p>}
              <div className="carol-admin-columns">
                <form className="carol-admin-form" onSubmit={onCreateSection}>
                  <h3>Add programme section</h3>
                  <label className="carol-field">Section title<input name="title" required placeholder="e.g. Opening Session"/></label>
                  <label className="carol-field">Description<input name="description" placeholder="Short description (optional)"/></label>
                  <label className="carol-field">Display order<input name="sort_order" type="number" min="0" defaultValue={sections.length + 1}/></label>
                  <button className="carol-button carol-button--secondary" type="submit" disabled={createSection.isPending}>Add section</button>
                </form>
                <form className="carol-admin-form" onSubmit={onCreateItem}>
                  <h3>Add hymn or programme item</h3>
                  <label className="carol-field">Section<select name="section" required defaultValue=""><option value="" disabled>Select section</option>{sections.map((section) => <option key={section.id} value={section.id}>{section.title}</option>)}</select></label>
                  <label className="carol-field">Item type<select name="item_type"><option value="HYMN">Hymn / Carol</option><option value="SCRIPTURE">Scripture reading</option><option value="PRAYER">Prayer</option><option value="ADDRESS">Address</option><option value="PERFORMANCE">Musical performance</option><option value="PRESENTATION">Presentation</option><option value="OTHER">Other</option></select></label>
                  <label className="carol-field">Title<input name="title" required placeholder="Hymn or programme title"/></label>
                  <div className="carol-admin-form__pair"><label className="carol-field">Hymn number<input name="item_number" placeholder="e.g. 01"/></label><label className="carol-field">Display order<input name="sort_order" type="number" min="0" defaultValue="1"/></label></div>
                  <label className="carol-field">Performer / reader<input name="performer" placeholder="Choir, reader or presenter"/></label>
                  <label className="carol-field">Scripture reference<input name="scripture_reference" placeholder="e.g. Luke 2:1–14"/></label>
                  <label className="carol-field">Lyrics / verses<textarea name="lyrics" rows={5} placeholder="Add approved hymn lyrics, with each verse on its own line."/></label>
                  <label className="carol-field">Chorus<textarea name="chorus" rows={3} placeholder="Add the chorus, if applicable."/></label>
                  <label className="carol-field">Reading / presentation details<textarea name="content" rows={3} placeholder="Scripture text, prayer, or presentation notes."/></label>
                  <label className="carol-field">Approved audio URL<input name="audio_url" type="url" placeholder="https://… (optional)"/></label>
                  <label className="carol-check"><input type="checkbox" name="publication_rights_confirmed"/> I confirm these lyrics and recordings are original, public-domain, or appropriately licensed for ChapelFlow publication.</label>
                  <button className="carol-button carol-button--secondary" type="submit" disabled={createItem.isPending || !sections.length}>Add programme item</button>
                  {!sections.length && <small>Create a programme section first.</small>}
                </form>
              </div>
              <div className="carol-admin-list">
                <h3>Published and draft content</h3>
                {sectionsQuery.isPending ? <p>Loading sections…</p> : sections.map((section) => (
                  <article className="carol-admin-section" key={section.id}>
                    <div className="carol-admin-section__heading"><strong>{section.title}</strong><div><button type="button" onClick={() => { const title = window.prompt("Section title", section.title); if (title?.trim()) updateSection.mutate({ id: section.id, payload: { title: title.trim() } }); }}>Edit title</button><button type="button" onClick={() => { const order = window.prompt("Display order", String(section.sort_order || 0)); if (order !== null && Number.isFinite(Number(order))) updateSection.mutate({ id: section.id, payload: { sort_order: Number(order) } }); }}>Reorder</button><button type="button" onClick={() => updateSection.mutate({ id: section.id, payload: { is_published: !section.is_published } })}>{section.is_published ? "Unpublish section" : "Publish section"}</button><button type="button" onClick={() => deleteSection.mutate(section.id)} aria-label={`Delete ${section.title}`}>Delete</button></div></div>
                    {(section.items || []).map((item) => (
                      <div className="carol-admin-item" key={item.id}>
                        <div><strong>{item.title}</strong><small>{item.item_type} · {item.is_published ? "Published" : "Draft"} · {item.publication_rights_confirmed ? "Rights confirmed" : "Rights not confirmed"}</small></div>
                        <div><button type="button" disabled={!item.is_published && !item.publication_rights_confirmed && Boolean(item.lyrics?.trim() || item.chorus?.trim() || item.audio_url)} onClick={() => updateItem.mutate({ id: item.id, payload: { is_published: !item.is_published } })}>{item.is_published ? "Unpublish" : "Publish"}</button><button type="button" disabled={item.is_published} onClick={() => { if (!item.publication_rights_confirmed && !window.confirm("Confirm that this hymn or recording is original, public-domain, or appropriately licensed for ChapelFlow publication.")) return; updateItem.mutate({ id: item.id, payload: { publication_rights_confirmed: !item.publication_rights_confirmed } }); }}>{item.publication_rights_confirmed ? "Rights confirmed" : "Confirm rights"}</button><button type="button" onClick={() => { const nextTitle = window.prompt("Update item title", item.title); if (nextTitle?.trim()) updateItem.mutate({ id: item.id, payload: { title: nextTitle.trim() } }); }}>Edit title</button><button type="button" onClick={() => { const lyrics = window.prompt("Edit lyrics or verses", item.lyrics || ""); if (lyrics !== null) updateItem.mutate({ id: item.id, payload: { lyrics } }); }}>Edit lyrics</button><button type="button" onClick={() => { const chorus = window.prompt("Edit chorus", item.chorus || ""); if (chorus !== null) updateItem.mutate({ id: item.id, payload: { chorus } }); }}>Edit chorus</button><button type="button" onClick={() => { const order = window.prompt("Display order", String(item.sort_order || 0)); if (order !== null && Number.isFinite(Number(order))) updateItem.mutate({ id: item.id, payload: { sort_order: Number(order) } }); }}>Reorder</button><button type="button" onClick={() => deleteItem.mutate(item.id)}>Delete</button></div>
                      </div>
                    ))}
                  </article>
                ))}
              </div>
              <div className="carol-admin-columns">
                <form className="carol-admin-form" onSubmit={onCreateAnnouncement}>
                  <h3>Publish an event announcement</h3>
                  <label className="carol-field">Announcement title<input name="title" required/></label>
                  <label className="carol-field">Message<textarea name="body" rows={3} required/></label>
                  <label className="carol-field">Priority<select name="priority"><option value="NORMAL">Normal</option><option value="IMPORTANT">Important</option></select></label>
                  <button className="carol-button carol-button--secondary" type="submit" disabled={createAnnouncement.isPending}>Save announcement draft</button>
                </form>
                {(user?.role === "super_admin" || hasPermission(user, "attendance:write")) && (
                  <div className="carol-admin-form">
                    <h3>Voluntary Carol attendance</h3>
                    <p>This creates or reuses the Carol's event-specific OPTIONAL attendance session. Open it when the event is ready for check-in; authorised ushers continue using the existing ChapelFlow QR scanner.</p>
                    <button type="button" className="carol-button carol-button--primary" onClick={() => openCarolAttendance.mutate()} disabled={openCarolAttendance.isPending || !attendanceWindowOpen}>
                      {openCarolAttendance.isPending ? "Preparing voluntary check-in…" : "Open Carol QR attendance"}
                    </button>
                    {!attendanceWindowOpen && <small className="carol-muted">{nextCarolSchedule ? `The existing usher QR check-in opens at ${formatEventDateTime(nextCarolSchedule.occurrence_start)}.` : "Add a valid event schedule before opening Carol attendance. Check-in cannot open outside the official event window."}</small>}
                    {openCarolAttendance.isSuccess && <div className="carol-success-note"><p>Carol check-in session is ready and classified OPTIONAL. The existing usher scanner will use this event-specific session.</p><Link to={`/usher/attendance?session=${encodeURIComponent(openCarolAttendance.data.data.id)}`} className="carol-text-link"><ExternalLink/> Open existing usher QR scanner for this Carol</Link></div>}
                    {openCarolAttendance.isError && <p className="carol-form-error">{(openCarolAttendance.error as Error).message}</p>}
                  </div>
                )}
                {canViewAttendance && (
                  <div className="carol-admin-form carol-attendance-report">
                    <div className="carol-attendance-report__heading">
                      <div><h3>Carol-specific attendance register</h3><p>Only check-ins linked to the University Carol event are shown here. OPTIONAL attendance never creates an absence.</p></div>
                      <button type="button" className="carol-button carol-button--secondary" onClick={() => attendanceReportQuery.refetch()}><Radio/> Refresh</button>
                    </div>
                    {attendanceReportQuery.isPending && <p className="carol-muted">Loading Carol attendance…</p>}
                    {attendanceReportQuery.isError && <p className="carol-form-error">The Carol register could not be loaded. Check attendance access and try again.</p>}
                    {attendanceReportQuery.data && (
                      <>
                        <div className="carol-attendance-summary"><strong>{attendanceReportQuery.data.total_check_ins}</strong><span>successful check-ins</span><span>{attendanceReportQuery.data.sessions.length} event session(s)</span></div>
                        <div className="carol-attendance-sessions">
                          {attendanceReportQuery.data.sessions.map((session) => <div key={session.id}><strong>{session.label}</strong><small>{session.attendance_requirement} · {session.state} · {session.record_count} check-in(s)</small></div>)}
                        </div>
                        <div className="carol-attendance-report__records-heading"><h4>Attendee register</h4><button type="button" className="carol-button carol-button--secondary" onClick={downloadAttendanceRegister} disabled={!attendanceReportQuery.data.records.length}><Download/> Export CSV</button></div>
                        {attendanceReportQuery.data.records.map((record) => <article className="carol-attendance-record" key={record.id}><div><strong>{record.member_name || record.visitor_name || "Guest attendee"}</strong><small>{record.matric_no || "Guest / visitor"} · {record.method}</small></div><time>{record.checked_in_at ? new Date(record.checked_in_at).toLocaleString("en-NG", { timeZone: "Africa/Lagos" }) : "Time unavailable"}</time></article>)}
                        {!attendanceReportQuery.data.records.length && <p className="carol-muted">No check-ins have been recorded for this Carol event yet.</p>}
                      </>
                    )}
                  </div>
                )}
                <div className="carol-admin-form">
                  <h3>Live Carol controls</h3>
                  <p>Only mark the programme live when the event has actually started.</p>
                  <label className="carol-field">Current programme item<select value={liveState?.current_item || ""} onChange={(event) => updateLiveState.mutate({ current_item: event.target.value || null })}><option value="">No current item selected</option>{liveItems.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label>
                  <div className="carol-admin-form__actions">
                    <button type="button" className="carol-button carol-button--secondary" onClick={() => moveLiveItem(-1)} disabled={!liveItems.length}><ChevronLeft/> Previous item</button>
                    <button type="button" className="carol-button carol-button--secondary" onClick={() => moveLiveItem(1)} disabled={!liveItems.length}>Next item <ChevronRight/></button>
                  </div>
                  <label className="carol-field">Live message<input id="carol-live-message" defaultValue={liveState?.organiser_message || ""} placeholder="A brief update for attendees"/></label>
                  <div className="carol-admin-form__actions">
                    <button type="button" className="carol-button carol-button--primary" onClick={() => { const message = (document.getElementById("carol-live-message") as HTMLInputElement | null)?.value || ""; updateLiveState.mutate({ is_live: true, is_paused: false, organiser_message: message }); }}><Play/> Start / update live</button>
                    {liveState?.is_paused
                      ? <button type="button" className="carol-button carol-button--secondary" onClick={() => updateLiveState.mutate({ is_paused: false })}><Play/> Resume</button>
                      : <button type="button" className="carol-button carol-button--secondary" onClick={() => updateLiveState.mutate({ is_paused: true })} disabled={!liveState?.is_live}><Pause/> Pause</button>}
                    <button type="button" className="carol-button carol-button--secondary" onClick={() => updateLiveState.mutate({ is_live: false, is_paused: false })} disabled={!liveState?.is_live}>End live</button>
                  </div>
                </div>
              </div>
              {announcementsQuery.data?.map((announcement) => <article className="carol-admin-announcement" key={announcement.id}><div><strong>{announcement.title}</strong><p>{announcement.body}</p><small>{announcement.is_published ? "Published" : "Draft"}</small></div><button type="button" onClick={() => updateAnnouncement.mutate({ id: announcement.id, payload: { is_published: !announcement.is_published } })}>{announcement.is_published ? "Unpublish" : "Publish"}</button></article>)}
              {user?.role === "super_admin" && settings && (
                <div className="carol-admin-settings">
                  <h3>Christmas Mode controls</h3>
                  <p>Seasonal settings are managed centrally and apply across ChapelFlow.</p>
                  <div className="carol-admin-settings__dates">
                    <label className="carol-field">Season start date<input type="date" value={settings.start_date || ""} onChange={(event) => updateSeasonSettings.mutate({ start_date: event.target.value || null })}/></label>
                    <label className="carol-field">Season end date<input type="date" value={settings.end_date || ""} onChange={(event) => updateSeasonSettings.mutate({ end_date: event.target.value || null })}/></label>
                  </div>
                  {([
                    ["enabled", "Christmas Mode"],
                    ["snow_enabled", "Snow animation"],
                    ["decorations_enabled", "Christmas decorations"],
                    ["homepage_banner_enabled", "Homepage Christmas banner"],
                    ["carol_hub_enabled", "Carol Hub"],
                    ["countdown_enabled", "Event countdown"],
                    ["event_visibility_enabled", "Public Carol event visibility"],
                    ["countdown_enabled", "Event countdown"],
                    ["event_visibility_enabled", "Public Carol visibility"],
                  ] as const).map(([key, label]) => <label key={key} className="carol-toggle"><span>{label}</span><input type="checkbox" checked={Boolean(settings[key])} onChange={(event) => updateSeasonSettings.mutate({ [key]: event.target.checked })}/></label>)}
                </div>
              )}
            </>
          )}
        </section>
      )}

      {settings?.active !== false && settings?.snow_enabled && <div className="carol-page-snow" aria-hidden="true"><Snowflake/><Snowflake/><Snowflake/></div>}
      {!online && <div className="carol-page-offline" role="status"><WifiOff/> Offline — your last saved Carol programme remains available.</div>}
    </main>
  );
}
