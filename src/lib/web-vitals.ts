import { API_BASE_URL } from "./api";
import { COOKIE_CONSENT_UPDATED_EVENT, readCookieConsent } from "./cookie-consent";

type VitalMetric = "LCP" | "INP" | "CLS" | "FCP" | "TTFB";
type RouteGroup = "home" | "auth" | "app" | "public" | "other";
type DeviceClass = "mobile" | "desktop";
type NavigationType = "navigate" | "reload" | "back_forward" | "prerender" | "unknown";

interface VitalPayload {
  metric: VitalMetric;
  value: number;
  route_group: RouteGroup;
  device: DeviceClass;
  navigation_type: NavigationType;
}

interface LayoutShiftEntry extends PerformanceEntry {
  value: number;
  hadRecentInput: boolean;
}

interface EventTimingEntry extends PerformanceEntry {
  duration: number;
  interactionId?: number;
}

export function routeGroupForPath(pathname: string): RouteGroup {
  const matches = (prefix: string) => pathname === prefix || pathname.startsWith(prefix + "/");

  if (pathname === "/") return "home";

  const authRoutes = [
    "/login",
    "/register",
    "/setup/admin",
    "/forgot-password",
    "/change-password-required",
    "/reset-password",
    "/verify-email",
    "/verify-otp",
    "/account-locked",
    "/session-expired",
  ];
  if (authRoutes.some(matches)) return "auth";

  if (
    matches("/app") ||
    matches("/usher") ||
    matches("/kiosk/attendance") ||
    matches("/access-denied") ||
    matches("/offline")
  ) return "app";

  const publicRoutes = [
    "/about",
    "/fellowship",
    "/units",
    "/student-leaders",
    "/mission",
    "/leadership",
    "/service-times",
    "/events",
    "/sermons",
    "/livestream",
    "/giving",
    "/gallery",
    "/news",
    "/contact",
    "/faq",
    "/privacy",
    "/terms",
    "/cookies",
    "/community-standards",
    "/accessibility",
  ];
  if (publicRoutes.some(matches)) return "public";

  return "other";
}

function readNavigationType(): NavigationType {
  const entry = performance.getEntriesByType("navigation")[0] as
    | (PerformanceNavigationTiming & { type?: string })
    | undefined;
  const type = entry?.type;
  return type === "navigate" || type === "reload" || type === "back_forward" || type === "prerender"
    ? type
    : "unknown";
}

function postVital(payload: VitalPayload) {
  const body = new URLSearchParams({
    metric: payload.metric,
    value: String(Number(payload.value.toFixed(4))),
    route_group: payload.route_group,
    device: payload.device,
    navigation_type: payload.navigation_type,
  });

  // Credentials are intentionally omitted. The intake endpoint is anonymous
  // and needs only coarse-grained performance measurements.
  void fetch(API_BASE_URL + "/observability/vitals/", {
    method: "POST",
    body,
    credentials: "omit",
    keepalive: true,
    cache: "no-store",
  }).catch(() => {
    // Performance reporting must never interfere with page navigation.
  });
}

function observe(
  options: PerformanceObserverInit,
  callback: (entries: PerformanceEntry[]) => void,
  observers: PerformanceObserver[],
): boolean {
  if (typeof PerformanceObserver === "undefined") return false;
  let observer: PerformanceObserver | undefined;
  try {
    observer = new PerformanceObserver((list) => callback(list.getEntries()));
    observer.observe(options);
    observers.push(observer);
    return true;
  } catch {
    observer?.disconnect();
    // Some browsers do not support every entry type or option.
    return false;
  }
}

function startReporting(): () => void {
  const routeGroup = routeGroupForPath(window.location.pathname);
  const isMobile = typeof window.matchMedia === "function" && window.matchMedia("(max-width: 767px)").matches;
  const device: DeviceClass = isMobile ? "mobile" : "desktop";
  const navType = readNavigationType();
  const observers: PerformanceObserver[] = [];
  const metrics = new Map<VitalMetric, number>();
  const interactionDurations = new Map<number, number>();
  let clsValue = 0;
  let clsSessionValue = 0;
  let clsSessionStart = 0;
  let clsLastEntry = 0;
  let stopped = false;
  let flushed = false;

  const addMetric = (metric: VitalMetric, value: number) => {
    if (Number.isFinite(value) && value >= 0) metrics.set(metric, value);
  };

  const navigation = performance.getEntriesByType("navigation")[0] as
    | PerformanceNavigationTiming
    | undefined;
  if (navigation && navigation.responseStart >= navigation.requestStart) {
    addMetric("TTFB", navigation.responseStart - navigation.requestStart);
  }

  const fcp = performance.getEntriesByName("first-contentful-paint")[0];
  if (fcp) addMetric("FCP", fcp.startTime);

  observe(
    { type: "largest-contentful-paint", buffered: true },
    (entries) => {
      for (const entry of entries) addMetric("LCP", entry.startTime);
    },
    observers,
  );

  observe(
    { type: "paint", buffered: true },
    (entries) => {
      const entry = entries.find((item) => item.name === "first-contentful-paint");
      if (entry) addMetric("FCP", entry.startTime);
    },
    observers,
  );

  const canMeasureCls = observe(
    { type: "layout-shift", buffered: true },
    (entries) => {
      for (const rawEntry of entries) {
        const entry = rawEntry as LayoutShiftEntry;
        if (entry.hadRecentInput) continue;
        if (
          clsSessionStart === 0 ||
          entry.startTime - clsLastEntry > 1000 ||
          entry.startTime - clsSessionStart > 5000
        ) {
          clsSessionStart = entry.startTime;
          clsSessionValue = 0;
        }
        clsSessionValue += entry.value;
        clsLastEntry = entry.startTime;
        clsValue = Math.max(clsValue, clsSessionValue);
      }
    },
    observers,
  );

  observe(
    { type: "event", buffered: true, durationThreshold: 16 } as PerformanceObserverInit,
    (entries) => {
      for (const rawEntry of entries) {
        const entry = rawEntry as EventTimingEntry;
        const interactionId = entry.interactionId ?? 0;
        if (interactionId <= 0 || !Number.isFinite(entry.duration)) continue;
        interactionDurations.set(
          interactionId,
          Math.max(interactionDurations.get(interactionId) ?? 0, entry.duration),
        );
      }
    },
    observers,
  );

  const flush = () => {
    if (stopped || flushed) return;
    flushed = true;
    if (canMeasureCls) addMetric("CLS", clsValue);

    if (interactionDurations.size) {
      const ordered = [...interactionDurations.values()].sort((a, b) => a - b);
      const p98Index = Math.max(0, Math.ceil(ordered.length * 0.98) - 1);
      const inpValue = ordered[p98Index];
      if (inpValue !== undefined) addMetric("INP", inpValue);
    }

    for (const [metric, value] of metrics) {
      postVital({ metric, value, route_group: routeGroup, device, navigation_type: navType });
    }
    observers.forEach((observer) => observer.disconnect());
  };

  const onVisibilityChange = () => {
    if (document.visibilityState === "hidden") flush();
  };
  const onPageHide = () => flush();
  document.addEventListener("visibilitychange", onVisibilityChange);
  window.addEventListener("pagehide", onPageHide);

  if (document.visibilityState === "hidden") flush();

  return () => {
    stopped = true;
    document.removeEventListener("visibilitychange", onVisibilityChange);
    window.removeEventListener("pagehide", onPageHide);
    observers.forEach((observer) => observer.disconnect());
  };
}

/** Sends coarse Web Vitals only after the user accepts all cookies. */
export function reportWebVitals() {
  if (typeof window === "undefined") return () => undefined;

  let stop: (() => void) | null = null;
  const syncConsent = () => {
    if (readCookieConsent() === "all") {
      if (!stop) stop = startReporting();
    } else if (stop) {
      stop();
      stop = null;
    }
  };

  syncConsent();
  window.addEventListener(COOKIE_CONSENT_UPDATED_EVENT, syncConsent);

  return () => {
    window.removeEventListener(COOKIE_CONSENT_UPDATED_EVENT, syncConsent);
    stop?.();
    stop = null;
  };
}
