import { lazy, Suspense } from "react";
import { useLocation } from "react-router-dom";
import { useAuth } from "../../features/auth-context";
import { INTRO_CONFIG, shouldLoadIntro } from "./intro.config";

const DeferredChapelFlowIntro = lazy(() =>
  import("./chapelflow-intro").then((module) => ({
    default: module.ChapelFlowIntro,
  })),
);

function storageHas(kind: "sessionStorage" | "localStorage", key: string) {
  try {
    return window[kind].getItem(key) === "1";
  } catch {
    return false;
  }
}

/**
 * Keep GSAP and the intro artwork out of the application shell. The animation
 * module is requested only for an eligible first visit to the public homepage.
 */
export function ChapelFlowIntroGate() {
  const { pathname } = useLocation();
  const { user } = useAuth();

  if (typeof window === "undefined") return null;

  const shouldLoad = shouldLoadIntro(
    pathname,
    INTRO_CONFIG.mode,
    storageHas("sessionStorage", INTRO_CONFIG.storageKey),
    storageHas("localStorage", INTRO_CONFIG.storageKey),
    Boolean(user),
    import.meta.env.MODE === "test",
  );

  if (!shouldLoad) return null;

  return (
    <Suspense fallback={null}>
      <DeferredChapelFlowIntro />
    </Suspense>
  );
}
