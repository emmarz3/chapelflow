import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLocation, useNavigate } from "react-router-dom";
import { Modal } from "../../components/ui";
import { useReducedMotionPreference } from "../../components/motion/motion-system";
import { isDemoMode } from "../../lib/fixtures";
import { onboardingService } from "../../services/chapelflow";
import { useAuth } from "../auth-context";
import { selectOnboardingTour } from "./onboarding-config";
import type {
  OnboardingAudience,
  OnboardingProgress,
  OnboardingProgressUpdate,
  OnboardingStep,
  OnboardingTour,
} from "./onboarding-types";
import "./onboarding.css";

type WelcomeKind = "automatic" | "manual";
type SaveState = "idle" | "saving" | "saved" | "error";
interface TargetRect {
  top: number;
  left: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

const DEMO_PROGRESS_PREFIX = "chapelflow:onboarding-progress:";
const SESSION_DISMISSAL_PREFIX = "chapelflow:onboarding-dismissed:";

function readDemoProgress(userId: string): OnboardingProgress[] {
  try {
    const value = sessionStorage.getItem(`${DEMO_PROGRESS_PREFIX}${userId}`);
    return value ? (JSON.parse(value) as OnboardingProgress[]) : [];
  } catch {
    return [];
  }
}

function findProgress(
  records: OnboardingProgress[],
  tour: OnboardingTour,
): OnboardingProgress | undefined {
  return records.find(
    (record) =>
      record.tour_key === tour.key && record.tour_version === tour.version,
  );
}

function rectFor(element: HTMLElement): TargetRect {
  const rect = element.getBoundingClientRect();
  return {
    top: rect.top,
    left: rect.left,
    right: rect.right,
    bottom: rect.bottom,
    width: rect.width,
    height: rect.height,
  };
}

function targetElement(step: OnboardingStep): HTMLElement | null {
  const target = window.matchMedia("(max-width: 760px)").matches
    ? (step.mobileTarget ?? step.target)
    : step.target;
  return (
    Array.from(document.querySelectorAll<HTMLElement>("[data-tour]")).find(
      (element) =>
        element.dataset.tour === target && element.getClientRects().length > 0,
    ) ?? null
  );
}

function sessionDismissalKey(userId: string, tour: OnboardingTour) {
  return `${SESSION_DISMISSAL_PREFIX}${userId}:${tour.key}:${tour.version}`;
}

function hasSessionDismissal(userId: string, tour: OnboardingTour) {
  try {
    return sessionStorage.getItem(sessionDismissalKey(userId, tour)) === "1";
  } catch {
    return false;
  }
}

function rememberSessionDismissal(userId: string, tour: OnboardingTour) {
  try {
    sessionStorage.setItem(sessionDismissalKey(userId, tour), "1");
  } catch {
    /* The server remains the durable source of onboarding state. */
  }
}

export function GuidedOnboarding() {
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const reducedMotion = useReducedMotionPreference();
  const tour = useMemo(() => selectOnboardingTour(user), [user]);
  const [progress, setProgress] = useState<OnboardingProgress[]>([]);
  const [progressLoadedFor, setProgressLoadedFor] = useState("");
  const [progressLoadError, setProgressLoadError] = useState(false);
  const [welcomeRequested, setWelcomeRequested] = useState<WelcomeKind | null>(
    null,
  );
  const [welcomeOpen, setWelcomeOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  const [runningKey, setRunningKey] = useState<OnboardingAudience | null>(null);
  const [stepIndex, setStepIndex] = useState(0);
  const [targetRect, setTargetRect] = useState<TargetRect | null>(null);
  const [tooltipPosition, setTooltipPosition] = useState({ top: 16, left: 16 });
  const [targetMissing, setTargetMissing] = useState(false);
  const [targetAttempt, setTargetAttempt] = useState(0);
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [saveError, setSaveError] = useState("");
  const [resumeAvailable, setResumeAvailable] = useState(false);
  const userRef = useRef(user);
  const saveQueueRef = useRef<Promise<void>>(Promise.resolve());
  const lastSaveRef = useRef<OnboardingProgressUpdate | null>(null);
  const autoHandledRef = useRef(new Set<string>());
  const tooltipRef = useRef<HTMLElement>(null);
  const dialogRef = useRef<HTMLElement>(null);
  const progressKey =
    user && tour ? `${user.id}:${tour.key}:${tour.version}` : "";
  userRef.current = user;

  useEffect(() => {
    if (!user?.id || !progressKey) {
      setProgress([]);
      setProgressLoadedFor("");
      setProgressLoadError(false);
      return;
    }
    let current = true;
    setProgressLoadedFor("");
    setProgressLoadError(false);
    const load = isDemoMode
      ? Promise.resolve({ data: readDemoProgress(user.id) })
      : onboardingService.progress();
    load
      .then((response) => {
        if (current) setProgress(response.data);
      })
      .catch(() => {
        if (current) {
          setProgress([]);
          setProgressLoadError(true);
        }
      })
      .finally(() => {
        if (current) setProgressLoadedFor(progressKey);
      });
    return () => {
      current = false;
    };
  }, [progressKey, user?.id]);

  useEffect(() => {
    if (
      !user ||
      !tour ||
      progressLoadedFor !== progressKey ||
      location.pathname !== "/app"
    )
      return;
    const promptKey = `${user.id}:${tour.key}:${tour.version}`;
    if (autoHandledRef.current.has(promptKey)) return;
    const saved = findProgress(progress, tour);
    if (saved?.status === "completed" || saved?.status === "skipped") {
      autoHandledRef.current.add(promptKey);
      return;
    }
    if (hasSessionDismissal(user.id, tour)) {
      autoHandledRef.current.add(promptKey);
      return;
    }
    autoHandledRef.current.add(promptKey);
    setResumeAvailable(saved?.status === "in_progress");
    setWelcomeRequested("automatic");
  }, [location.pathname, progress, progressKey, progressLoadedFor, tour, user]);

  useEffect(() => {
    if (!welcomeRequested) return;
    if (location.pathname !== "/app") {
      navigate("/app");
      return;
    }
    let observer: MutationObserver | null = null;
    const showWhenClear = () => {
      if (document.querySelector('[role="dialog"][aria-modal="true"]'))
        return false;
      setWelcomeOpen(true);
      return true;
    };
    if (showWhenClear()) return;
    observer = new MutationObserver(() => {
      if (showWhenClear()) observer?.disconnect();
    });
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["aria-modal"],
    });
    return () => observer?.disconnect();
  }, [location.pathname, navigate, welcomeRequested]);

  useEffect(() => {
    const replay = () => {
      if (!selectOnboardingTour(userRef.current)) return;
      setResumeAvailable(false);
      setWelcomeRequested("manual");
      if (location.pathname !== "/app") navigate("/app");
    };
    window.addEventListener("chapelflow:onboarding-replay", replay);
    return () =>
      window.removeEventListener("chapelflow:onboarding-replay", replay);
  }, [location.pathname, navigate]);

  useEffect(() => {
    if (runningKey && tour && runningKey !== tour.key) {
      setTourOpen(false);
      setRunningKey(null);
      setTargetRect(null);
    }
  }, [runningKey, tour]);

  function enqueueProgress(update: OnboardingProgressUpdate) {
    const ownerId = user?.id;
    if (!ownerId || !tour || tour.key !== update.tour_key)
      return Promise.resolve();
    lastSaveRef.current = update;
    setSaveState("saving");
    setSaveError("");
    const queued = saveQueueRef.current
      .catch(() => undefined)
      .then(async () => {
        if (userRef.current?.id !== ownerId) return;
        let saved: OnboardingProgress;
        if (isDemoMode) {
          const previous = readDemoProgress(ownerId);
          const now = new Date().toISOString();
          const old = previous.find(
            (item) =>
              item.tour_key === update.tour_key &&
              item.tour_version === update.tour_version,
          );
          saved = {
            id: old?.id ?? `demo:${update.tour_key}:${update.tour_version}`,
            tour_key: update.tour_key,
            tour_version: update.tour_version,
            status: update.status,
            current_step_id: update.current_step_id,
            started_at: old?.started_at ?? now,
            completed_at:
              update.status === "completed" ? now : (old?.completed_at ?? null),
            skipped_at:
              update.status === "skipped" ? now : (old?.skipped_at ?? null),
            updated_at: now,
          };
          const next = [
            ...previous.filter((item) => item.id !== saved.id),
            saved,
          ];
          sessionStorage.setItem(
            `${DEMO_PROGRESS_PREFIX}${ownerId}`,
            JSON.stringify(next),
          );
        } else {
          saved = (await onboardingService.save(update)).data;
        }
        if (userRef.current?.id === ownerId) {
          setProgress((current) => [
            ...current.filter((item) => item.id !== saved.id),
            saved,
          ]);
          setSaveState("saved");
        }
      })
      .catch(() => {
        if (userRef.current?.id === ownerId) {
          setSaveState("error");
          setSaveError(
            "Your tour progress could not be saved. You can keep going, but it may not resume on another device.",
          );
        }
      });
    saveQueueRef.current = queued;
    return queued;
  }

  function payload(
    status: OnboardingProgressUpdate["status"],
    currentStepId: string | null,
  ): OnboardingProgressUpdate | null {
    if (!tour) return null;
    return {
      tour_key: tour.key,
      tour_version: tour.version,
      status,
      current_step_id: currentStepId,
    };
  }

  function closeWelcome(explore: boolean) {
    if (welcomeRequested === "automatic" && explore && user && tour) {
      rememberSessionDismissal(user.id, tour);
      void enqueueProgress(payload("skipped", null)!);
    }
    setWelcomeOpen(false);
    setWelcomeRequested(null);
  }

  function startTour(stepId?: string | null) {
    if (!tour?.steps.length) return;
    const requestedIndex = stepId
      ? tour.steps.findIndex((step) => step.id === stepId)
      : 0;
    const initialIndex = requestedIndex < 0 ? 0 : requestedIndex;
    setStepIndex(initialIndex);
    setRunningKey(tour.key);
    setTargetMissing(false);
    setTargetAttempt((attempt) => attempt + 1);
    setWelcomeOpen(false);
    setWelcomeRequested(null);
    setTourOpen(true);
    void enqueueProgress(payload("in_progress", tour.steps[initialIndex]!.id)!);
  }

  function exitTour() {
    const step = tour?.steps[stepIndex];
    if (step) void enqueueProgress(payload("in_progress", step.id)!);
    setTourOpen(false);
    setTargetRect(null);
  }

  function skipTour() {
    rememberSessionDismissal(user!.id, tour!);
    void enqueueProgress(payload("skipped", null)!);
    setTourOpen(false);
    setTargetRect(null);
  }

  function finishTour() {
    rememberSessionDismissal(user!.id, tour!);
    void enqueueProgress(payload("completed", null)!);
    setSaveError("");
    setTourOpen(false);
    setTargetRect(null);
  }

  function moveTo(index: number) {
    if (!tour || index < 0 || index >= tour.steps.length) return;
    const next = tour.steps[index]!;
    setStepIndex(index);
    setTargetMissing(false);
    setTargetRect(null);
    setTargetAttempt((attempt) => attempt + 1);
    void enqueueProgress(payload("in_progress", next.id)!);
    if (
      location.pathname !==
        new URL(next.route, window.location.origin).pathname ||
      location.search !== new URL(next.route, window.location.origin).search
    ) {
      navigate(next.route);
    }
  }

  const activeTour = tourOpen && runningKey === tour?.key ? tour : null;
  const step = activeTour?.steps[stepIndex] ?? null;

  useEffect(() => {
    if (!welcomeRequested || !welcomeOpen || !tour) return;
    const saved = findProgress(progress, tour);
    setResumeAvailable(saved?.status === "in_progress");
  }, [progress, tour, welcomeOpen, welcomeRequested]);

  useLayoutEffect(() => {
    if (!activeTour || !step) return;
    const expectedRoute = new URL(step.route, window.location.origin);
    if (
      location.pathname !== expectedRoute.pathname ||
      location.search !== expectedRoute.search
    ) {
      navigate(`${expectedRoute.pathname}${expectedRoute.search}`);
      return;
    }
    let live = true;
    let attempts = 0;
    let timer = 0;
    let measureFrame = 0;
    let observer: ResizeObserver | null = null;
    let cleanupMeasurements: (() => void) | null = null;
    if (
      step.target.startsWith("navigation:") &&
      window.matchMedia("(max-width: 760px)").matches
    ) {
      window.dispatchEvent(new Event("chapelflow:onboarding-open-navigation"));
    }
    setTargetMissing(false);
    setTargetRect(null);
    const measure = () => {
      if (!live) return;
      const target = targetElement(step);
      if (!target) {
        if (attempts++ >= 15) {
          setTargetMissing(true);
          return;
        }
        timer = window.setTimeout(measure, 100);
        return;
      }
      if (targetRect === null && typeof target.scrollIntoView === "function") {
        target.scrollIntoView({
          behavior: reducedMotion ? "auto" : "smooth",
          block: "center",
          inline: "nearest",
        });
      }
      const update = () => {
        if (!live || !target.isConnected) return;
        setTargetRect(rectFor(target));
      };
      measureFrame = window.requestAnimationFrame(update);
      if (typeof ResizeObserver !== "undefined") {
        observer = new ResizeObserver(update);
        observer.observe(target);
        if (tooltipRef.current) observer.observe(tooltipRef.current);
      }
      window.addEventListener("resize", update, { passive: true });
      window.addEventListener("orientationchange", update, { passive: true });
      window.addEventListener("scroll", update, {
        capture: true,
        passive: true,
      });
      cleanupMeasurements = () => {
        window.removeEventListener("resize", update);
        window.removeEventListener("orientationchange", update);
        window.removeEventListener("scroll", update, true);
      };
      timer = window.setTimeout(update, reducedMotion ? 0 : 280);
      setTargetMissing(false);
    };
    measure();
    return () => {
      live = false;
      window.clearTimeout(timer);
      window.cancelAnimationFrame(measureFrame);
      observer?.disconnect();
      cleanupMeasurements?.();
    };
    // targetRect is intentionally excluded; measuring it must not restart lookup.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    activeTour?.key,
    location.pathname,
    location.search,
    navigate,
    reducedMotion,
    step?.id,
    targetAttempt,
  ]);

  useLayoutEffect(() => {
    if (!targetRect || !tooltipRef.current) return;
    const { innerWidth: width, innerHeight: height } = window;
    const tooltip = tooltipRef.current.getBoundingClientRect();
    const margin = 16;
    const tooltipWidth = Math.min(tooltip.width || 360, width - margin * 2);
    const roomBelow = height - targetRect.bottom;
    const roomRight = width - targetRect.right;
    let top: number;
    let left: number;
    if (roomBelow >= tooltip.height + 20) {
      top = targetRect.bottom + 14;
      left = Math.min(
        width - tooltipWidth - margin,
        Math.max(margin, targetRect.left),
      );
    } else if (targetRect.top >= tooltip.height + 20) {
      top = targetRect.top - tooltip.height - 14;
      left = Math.min(
        width - tooltipWidth - margin,
        Math.max(margin, targetRect.left),
      );
    } else if (roomRight >= tooltipWidth + 30) {
      top = Math.max(
        margin,
        Math.min(targetRect.top, height - tooltip.height - margin),
      );
      left = targetRect.right + 14;
    } else if (targetRect.left >= tooltipWidth + 30) {
      top = Math.max(
        margin,
        Math.min(targetRect.top, height - tooltip.height - margin),
      );
      left = targetRect.left - tooltipWidth - 14;
    } else {
      top =
        targetRect.top > height / 2 ? margin : height - tooltip.height - margin;
      left = margin;
    }
    setTooltipPosition({
      top: Math.max(margin, Math.min(top, height - tooltip.height - margin)),
      left,
    });
  }, [targetRect, stepIndex, targetMissing]);

  useEffect(() => {
    if (!activeTour) return;
    const shell = document.querySelector<HTMLElement>(".portal-shell");
    if (!shell) return;
    const wasInert = shell.inert;
    const wasAriaHidden = shell.getAttribute("aria-hidden");
    shell.inert = true;
    shell.setAttribute("aria-hidden", "true");
    return () => {
      shell.inert = wasInert;
      if (wasAriaHidden === null) shell.removeAttribute("aria-hidden");
      else shell.setAttribute("aria-hidden", wasAriaHidden);
    };
  }, [activeTour]);

  useEffect(() => {
    if (!activeTour) return;
    dialogRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        exitTour();
      } else if (event.key === "ArrowRight" && !targetMissing) {
        event.preventDefault();
        if (stepIndex + 1 === activeTour.steps.length) finishTour();
        else moveTo(stepIndex + 1);
      } else if (event.key === "ArrowLeft" && stepIndex > 0) {
        event.preventDefault();
        moveTo(stepIndex - 1);
      } else if (event.key === "Tab") {
        const controls = Array.from(
          dialogRef.current?.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])',
          ) ?? [],
        );
        const first = controls[0];
        const last = controls[controls.length - 1];
        if (event.shiftKey && document.activeElement === first && last) {
          event.preventDefault();
          last.focus();
        } else if (
          !event.shiftKey &&
          document.activeElement === last &&
          first
        ) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
    // Methods are stable within the current tour step; key handling reads current render values.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTour?.key, stepIndex, targetMissing]);

  if (!tour || !user) return null;
  const saved = findProgress(progress, tour);
  const savedStep = saved?.current_step_id;
  const estimatedMinutes = Math.max(1, Math.ceil(tour.steps.length * 0.25));

  return (
    <>
      <Modal
        open={welcomeOpen && Boolean(welcomeRequested)}
        title={
          welcomeRequested === "manual"
            ? tour.title
            : `Welcome, ${user.name.split(/\s+/)[0] || "there"}`
        }
        description={tour.description}
        onClose={() => closeWelcome(true)}
        className="guided-onboarding-welcome"
        footer={
          <div className="guided-onboarding-welcome__actions">
            {resumeAvailable ? (
              <>
                <button
                  className="button button--primary"
                  onClick={() => startTour(savedStep)}
                >
                  Resume my tour
                </button>
                <button
                  className="button button--secondary"
                  onClick={() => startTour()}
                >
                  Start again
                </button>
              </>
            ) : (
              <button
                className="button button--primary"
                onClick={() => startTour()}
              >
                {welcomeRequested === "manual" ? "Start tour" : "Start my tour"}
              </button>
            )}
            <button
              className="button button--secondary"
              onClick={() => closeWelcome(true)}
            >
              Explore on my own
            </button>
          </div>
        }
      >
        <p className="guided-onboarding-welcome__duration">
          About {estimatedMinutes} minutes
        </p>
        {progressLoadError && (
          <p className="guided-onboarding-status" role="status">
            We could not check saved progress. You can start now; progress will
            be marked saved only after the service confirms it.
          </p>
        )}
      </Modal>
      {activeTour &&
        step &&
        createPortal(
          <div className="guided-tour-layer">
            <div className="guided-tour-shade" aria-hidden="true">
              {targetRect ? (
                <>
                  <span
                    style={{
                      top: 0,
                      left: 0,
                      width: "100vw",
                      height: Math.max(0, targetRect.top - 7),
                    }}
                  />
                  <span
                    style={{
                      top: targetRect.top - 7,
                      left: 0,
                      width: Math.max(0, targetRect.left - 7),
                      height: targetRect.height + 14,
                    }}
                  />
                  <span
                    style={{
                      top: targetRect.top - 7,
                      left: targetRect.right + 7,
                      width: Math.max(
                        0,
                        window.innerWidth - targetRect.right - 7,
                      ),
                      height: targetRect.height + 14,
                    }}
                  />
                  <span
                    style={{
                      top: targetRect.bottom + 7,
                      left: 0,
                      width: "100vw",
                      height: Math.max(
                        0,
                        window.innerHeight - targetRect.bottom - 7,
                      ),
                    }}
                  />
                </>
              ) : (
                <span className="guided-tour-shade__full" />
              )}
            </div>
            {targetRect && (
              <div
                className="guided-tour-spotlight"
                style={{
                  top: targetRect.top - 7,
                  left: targetRect.left - 7,
                  width: targetRect.width + 14,
                  height: targetRect.height + 14,
                }}
                aria-hidden="true"
              />
            )}
            <section
              className="guided-tour-card"
              role="dialog"
              aria-modal="true"
              aria-labelledby="guided-tour-title"
              aria-describedby="guided-tour-description"
              tabIndex={-1}
              ref={(element) => {
                dialogRef.current = element;
                tooltipRef.current = element;
              }}
              style={{ top: tooltipPosition.top, left: tooltipPosition.left }}
            >
              <header className="guided-tour-card__header">
                <p>ChapelFlow dashboard tour</p>
                <button
                  className="guided-tour-card__exit"
                  type="button"
                  onClick={exitTour}
                  aria-label="Exit tour"
                >
                  ×
                </button>
              </header>
              <div>
                <p className="guided-tour-card__progress" aria-live="polite">
                  Step {stepIndex + 1} of {activeTour.steps.length}
                </p>
                <h2 id="guided-tour-title" aria-live="polite">
                  {step.title}
                </h2>
                <p id="guided-tour-description">{step.description}</p>
                {step.action && (
                  <p className="guided-tour-card__action">{step.action}</p>
                )}
                {targetMissing && (
                  <p className="guided-tour-card__missing" role="status">
                    This item is not available in the current view. You can skip
                    this step and continue.
                  </p>
                )}
              </div>
              {saveState === "saving" && (
                <p className="guided-tour-card__save" role="status">
                  Saving your place…
                </p>
              )}
              {saveState === "saved" && (
                <p className="guided-tour-card__save" role="status">
                  Progress saved.
                </p>
              )}
              {saveState === "error" && (
                <div
                  className="guided-tour-card__save guided-tour-card__save--error"
                  role="status"
                >
                  <span>{saveError}</span>
                  <button
                    type="button"
                    onClick={() =>
                      lastSaveRef.current &&
                      void enqueueProgress(lastSaveRef.current)
                    }
                  >
                    Retry
                  </button>
                </div>
              )}
              <footer className="guided-tour-card__controls">
                <button
                  className="button button--secondary"
                  type="button"
                  onClick={() => moveTo(stepIndex - 1)}
                  disabled={stepIndex === 0}
                >
                  Previous
                </button>
                {targetMissing ? (
                  <button
                    className="button button--primary"
                    type="button"
                    onClick={() => {
                      if (stepIndex + 1 >= activeTour.steps.length)
                        finishTour();
                      else moveTo(stepIndex + 1);
                    }}
                  >
                    {stepIndex + 1 >= activeTour.steps.length
                      ? "Finish tour"
                      : "Skip this step"}
                  </button>
                ) : stepIndex + 1 === activeTour.steps.length ? (
                  <button
                    className="button button--primary"
                    type="button"
                    onClick={finishTour}
                  >
                    Finish tour
                  </button>
                ) : (
                  <button
                    className="button button--primary"
                    type="button"
                    onClick={() => moveTo(stepIndex + 1)}
                  >
                    Next
                  </button>
                )}
              </footer>
              <button
                className="guided-tour-card__skip"
                type="button"
                onClick={skipTour}
              >
                Skip tour
              </button>
            </section>
          </div>,
          document.body,
        )}
    </>
  );
}
