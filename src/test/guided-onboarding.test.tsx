import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { buildDemoUser } from "../lib/permissions";
import { onboardingTours } from "../features/onboarding/onboarding-config";
import { GuidedOnboarding } from "../features/onboarding/guided-onboarding";
import { ContextualTaskGuides } from "../features/onboarding/contextual-task-guides";
import type { OnboardingProgress } from "../features/onboarding/onboarding-types";

const onboardingMocks = vi.hoisted(() => ({
  user: null as ReturnType<typeof buildDemoUser> | null,
  progress: vi.fn(),
  save: vi.fn(),
}));

vi.mock("../features/auth-context", () => ({
  useAuth: () => ({ user: onboardingMocks.user }),
}));

vi.mock("../services/chapelflow", () => ({
  onboardingService: {
    progress: onboardingMocks.progress,
    save: onboardingMocks.save,
  },
}));

vi.mock("../lib/fixtures", () => ({ isDemoMode: false }));

vi.mock("../components/motion/motion-system", () => ({
  useReducedMotionPreference: () => true,
}));

function CurrentPath() {
  const location = useLocation();
  return <output data-testid="current-path">{location.pathname}</output>;
}

function renderOnboarding() {
  return render(
    <MemoryRouter initialEntries={["/app"]}>
      <div className="portal-shell">
        <Routes>
          <Route path="/app" element={<h1 data-tour="page-heading">Dashboard</h1>} />
          <Route
            path="/app/chapel-pass"
            element={<h1 data-tour="page-heading">Chapel Pass</h1>}
          />
          <Route path="/app/*" element={<h1 data-tour="page-heading">Dashboard</h1>} />
        </Routes>
        <CurrentPath />
        <GuidedOnboarding />
      </div>
    </MemoryRouter>,
  );
}

function progressRecord(
  status: OnboardingProgress["status"],
  current_step_id: string | null,
): OnboardingProgress {
  return {
    id: "progress-1",
    tour_key: "student_member",
    tour_version: 1,
    status,
    current_step_id,
    started_at: "2026-01-01T00:00:00Z",
    completed_at: status === "completed" ? "2026-01-01T00:01:00Z" : null,
    skipped_at: status === "skipped" ? "2026-01-01T00:01:00Z" : null,
    updated_at: "2026-01-01T00:01:00Z",
  };
}

describe("guided onboarding launch and replay", () => {
  beforeEach(() => {
    sessionStorage.clear();
    onboardingMocks.user = buildDemoUser("member");
    onboardingMocks.progress.mockReset().mockResolvedValue({ data: [] });
    onboardingMocks.save.mockReset().mockImplementation(async (update) => ({
      data: {
        ...progressRecord(update.status, update.current_step_id),
        ...update,
      },
    }));
  });

  it("welcomes an existing member without a record and starts the tour", async () => {
    renderOnboarding();

    expect(await screen.findByRole("dialog", { name: /welcome/i })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Start my tour" }));

    expect(await screen.findByText("Step 1 of 15")).toBeVisible();
    await waitFor(() =>
      expect(onboardingMocks.save).toHaveBeenCalledWith(
        expect.objectContaining({
          tour_key: "student_member",
          status: "in_progress",
          current_step_id: "dashboard",
        }),
      ),
    );
  });

  it.each(["completed", "skipped"] as const)(
    "does not show an automatic welcome after the tour is %s but allows replay",
    async (status) => {
      onboardingMocks.progress.mockResolvedValue({
        data: [progressRecord(status, null)],
      });
      renderOnboarding();

      await waitFor(() => expect(onboardingMocks.progress).toHaveBeenCalled());
      expect(screen.queryByRole("dialog", { name: /welcome/i })).toBeNull();

      fireEvent(
        window,
        new Event("chapelflow:onboarding-replay"),
      );
      expect(await screen.findByRole("dialog", { name: /welcome/i })).toBeVisible();
      expect(screen.getByRole("button", { name: "Start tour" })).toBeVisible();
    },
  );

  it("resumes the saved step and navigates to its route", async () => {
    onboardingMocks.progress.mockResolvedValue({
      data: [progressRecord("in_progress", "chapel_pass")],
    });
    renderOnboarding();

    fireEvent.click(await screen.findByRole("button", { name: "Resume my tour" }));
    expect(await screen.findByRole("heading", { name: "Your Chapel Pass" })).toBeVisible();
    await waitFor(() =>
      expect(screen.getByTestId("current-path")).toHaveTextContent("/app/chapel-pass"),
    );
  });

  it("keeps navigation available after a save failure and supports keyboard back and exit", async () => {
    onboardingMocks.save.mockRejectedValueOnce(new Error("network unavailable"));
    renderOnboarding();

    await screen.findByRole("dialog", { name: /welcome/i });
    fireEvent.click(screen.getByRole("button", { name: "Start my tour" }));
    expect(await screen.findByText(/could not be saved/i)).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() => expect(screen.getByText("Progress saved.")).toBeVisible());

    fireEvent.keyDown(document, { key: "ArrowRight" });
    expect(await screen.findByRole("heading", { name: "Your account menu" })).toBeVisible();
    fireEvent.keyDown(document, { key: "ArrowLeft" });
    expect(await screen.findByRole("heading", { name: "Your chapel dashboard" })).toBeVisible();
    fireEvent.keyDown(document, { key: "Escape" });

    await waitFor(() => expect(screen.queryByRole("dialog", { name: "ChapelFlow dashboard tour" })).toBeNull());
    expect(onboardingMocks.save).toHaveBeenCalledWith(
      expect.objectContaining({ status: "in_progress", current_step_id: "dashboard" }),
    );
  });

  it("saves completion when an existing member finishes the final step", async () => {
    const lastStep = onboardingTours.student_member.steps.at(-1)!;
    onboardingMocks.progress.mockResolvedValue({
      data: [progressRecord("in_progress", lastStep.id)],
    });
    renderOnboarding();

    fireEvent.click(await screen.findByRole("button", { name: "Resume my tour" }));
    expect(await screen.findByText(`Step ${onboardingTours.student_member.steps.length} of ${onboardingTours.student_member.steps.length}`)).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Finish tour" }));

    await waitFor(() =>
      expect(onboardingMocks.save).toHaveBeenCalledWith(
        expect.objectContaining({ status: "completed", current_step_id: null }),
      ),
    );
  });

  it("records an explicit skip and closes the active tour", async () => {
    renderOnboarding();
    await screen.findByRole("dialog", { name: /welcome/i });
    fireEvent.click(screen.getByRole("button", { name: "Start my tour" }));
    await screen.findByText("Step 1 of 15");
    fireEvent.click(screen.getByRole("button", { name: "Skip tour" }));

    await waitFor(() =>
      expect(onboardingMocks.save).toHaveBeenCalledWith(
        expect.objectContaining({ status: "skipped", current_step_id: null }),
      ),
    );
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("does not launch a tour for an unsupported role", async () => {
    onboardingMocks.user = buildDemoUser("treasurer");
    renderOnboarding();

    await waitFor(() => expect(onboardingMocks.progress).not.toHaveBeenCalled());
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("opens a route-specific task guide without running the guided tour", async () => {
    render(
      <MemoryRouter initialEntries={["/app/join-community"]}>
        <div className="portal-shell">
          <Routes>
            <Route path="/app/join-community" element={<h1>Join a community</h1>} />
          </Routes>
          <ContextualTaskGuides />
        </div>
      </MemoryRouter>,
    );

    fireEvent.click(
      screen.getByRole("button", { name: "Open this page's task guide" }),
    );
    expect(
      await screen.findByRole("dialog", {
        name: "Request to join a Unit or Fellowship",
      }),
    ).toBeVisible();
    expect(
      screen.getByText(/submit a request only when you are ready/i),
    ).toBeVisible();
    expect(onboardingMocks.progress).not.toHaveBeenCalled();
  });
});
