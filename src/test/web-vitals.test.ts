import { afterEach, describe, expect, it, vi } from "vitest";
import { reportWebVitals, routeGroupForPath } from "../lib/web-vitals";
import { writeCookieConsent } from "../lib/cookie-consent";

class MockPerformanceObserver {
  static instances: MockPerformanceObserver[] = [];
  options: PerformanceObserverInit | undefined;
  disconnect = vi.fn();

  constructor(
    private readonly callback: (list: { getEntries: () => PerformanceEntry[] }) => void,
  ) {
    MockPerformanceObserver.instances.push(this);
  }

  observe(options: PerformanceObserverInit) {
    this.options = options;
  }

  emit(entries: PerformanceEntry[]) {
    this.callback({ getEntries: () => entries });
  }
}

describe("privacy-safe Web Vitals", () => {
  afterEach(() => {
    localStorage.clear();
    MockPerformanceObserver.instances = [];
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      value: "visible",
    });
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("maps pages to broad categories without retaining route identifiers", () => {
    expect(routeGroupForPath("/")).toBe("home");
    expect(routeGroupForPath("/login")).toBe("auth");
    expect(routeGroupForPath("/app/members/123456")).toBe("app");
    expect(routeGroupForPath("/gallery/sunday-service")).toBe("public");
    expect(routeGroupForPath("/unknown/private-path")).toBe("other");
  });

  it("does not construct observers before the user accepts all cookies", () => {
    localStorage.clear();
    vi.stubGlobal("PerformanceObserver", MockPerformanceObserver);

    const stop = reportWebVitals();

    expect(MockPerformanceObserver.instances).toHaveLength(0);
    stop();
  });

  it("sends coarse metrics without browser credentials after consent", () => {
    writeCookieConsent("all");
    vi.stubGlobal("PerformanceObserver", MockPerformanceObserver);
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 202 }));
    vi.stubGlobal("fetch", fetchMock);
    vi.spyOn(performance, "getEntriesByType").mockImplementation((type) => {
      if (type === "navigation") {
        return [{
          requestStart: 10,
          responseStart: 130,
        } as PerformanceNavigationTiming];
      }
      return [];
    });
    vi.spyOn(performance, "getEntriesByName").mockReturnValue([]);

    const stop = reportWebVitals();
    const byType = (type: string) =>
      MockPerformanceObserver.instances.find((observer) => observer.options?.type === type);

    byType("largest-contentful-paint")?.emit([
      { startTime: 2200 } as PerformanceEntry,
    ]);
    byType("paint")?.emit([
      { name: "first-contentful-paint", startTime: 900 } as PerformanceEntry,
    ]);
    byType("layout-shift")?.emit([
      {
        startTime: 2400,
        value: 0.03,
        hadRecentInput: false,
      } as unknown as PerformanceEntry,
    ]);
    byType("event")?.emit([
      { interactionId: 1, duration: 150 } as unknown as PerformanceEntry,
      { interactionId: 2, duration: 80 } as unknown as PerformanceEntry,
    ]);

    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      value: "hidden",
    });
    document.dispatchEvent(new Event("visibilitychange"));

    expect(fetchMock).toHaveBeenCalledTimes(5);
    for (const [url, init] of fetchMock.mock.calls) {
      expect(String(url)).toContain("/observability/vitals/");
      expect(init).toMatchObject({
        method: "POST",
        credentials: "omit",
        keepalive: true,
      });
      const body = new URLSearchParams(String(init.body));
      expect(body.get("route_group")).toBe("home");
      expect(body.get("device")).toMatch(/^(mobile|desktop)$/);
      expect(body.has("user_id")).toBe(false);
      expect(body.has("pathname")).toBe(false);
    }
    const metrics = fetchMock.mock.calls.map(([, init]) =>
      new URLSearchParams(String(init.body)).get("metric"),
    );
    expect(metrics).toEqual(expect.arrayContaining(["TTFB", "FCP", "LCP", "CLS", "INP"]));
    expect(MockPerformanceObserver.instances.every((observer) => observer.disconnect.mock.calls.length > 0)).toBe(true);
    stop();
  });

  it("disconnects observers immediately when consent changes to necessary only", () => {
    writeCookieConsent("all");
    vi.stubGlobal("PerformanceObserver", MockPerformanceObserver);
    const stop = reportWebVitals();
    expect(MockPerformanceObserver.instances.length).toBeGreaterThan(0);

    writeCookieConsent("necessary");

    expect(MockPerformanceObserver.instances.every((observer) => observer.disconnect.mock.calls.length > 0)).toBe(true);
    stop();
  });
});
