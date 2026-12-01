import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, expect, it, vi } from "vitest";

const authState = vi.hoisted(() => ({
  user: {
    id: "super-admin",
    role: "super_admin",
    permissions: ["attendance:write"],
    branchId: "chapel-1",
    branchName: "Chrisland Chapel",
  } as { id: string; role: string; permissions: string[]; branchId: string; branchName: string } | null,
}));

vi.mock("../features/auth-context", () => ({
  useAuth: () => ({ user: authState.user }),
  hasPermission: (user: typeof authState.user, permission: string) =>
    Boolean(user?.permissions.includes(permission)),
}));

import { AdminOperationsPage } from "../features/admin-operations";
import { adminAttendanceService, operationsService } from "../services/chapelflow";

vi.mock("../services/chapelflow", () => ({
  adminAttendanceService: {
    sessions: vi.fn(), records: vi.fn(), scanAttempts: vi.fn(),
    createSession: vi.fn(), transition: vi.fn(), correct: vi.fn(), setMemberStatsExclusion: vi.fn(),
  },
  operationsService: { list: vi.fn() },
  securityService: { auditLogs: vi.fn(), sessions: vi.fn(), revokeSession: vi.fn(), revokeAllSessions: vi.fn() },
}));

function renderPage() {
  return render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter><AdminOperationsPage /></MemoryRouter>
  </QueryClientProvider>);
}

beforeEach(() => {
  vi.clearAllMocks();
  authState.user = {
    id: "super-admin",
    role: "super_admin",
    permissions: ["attendance:write"],
    branchId: "chapel-1",
    branchName: "Chrisland Chapel",
  };
  vi.mocked(operationsService.list).mockResolvedValue({ data: [{ id: "chapel-1", primary: "Chrisland Chapel" }] } as never);
  vi.mocked(adminAttendanceService.sessions).mockResolvedValue({ data: [] });
  vi.mocked(adminAttendanceService.records).mockResolvedValue({ data: [] });
  vi.mocked(adminAttendanceService.scanAttempts).mockResolvedValue({ data: [] });
  vi.mocked(adminAttendanceService.createSession).mockResolvedValue({ data: {} } as never);
  vi.mocked(adminAttendanceService.setMemberStatsExclusion).mockResolvedValue({ data: {} } as never);
});

it("allows a Chaplain with attendance permission to manage attendance without exposing Super Admin controls", async () => {
  const user = userEvent.setup();
  authState.user = {
    id: "chaplain-1",
    role: "chaplain",
    permissions: ["attendance:write"],
    branchId: "chapel-1",
    branchName: "Chrisland Chapel",
  };

  renderPage();

  await screen.findByRole("option", { name: "Chrisland Chapel" });
  expect(screen.getByRole("heading", { name: "Start attendance" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Audit trail" })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Session security" })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Reset for everyone" })).not.toBeInTheDocument();

  await user.type(screen.getByLabelText("Service name"), "Wednesday Midweek Chapel");
  await user.selectOptions(screen.getByLabelText("Attendance expectation"), "OPTIONAL");
  const opens = new Date(Date.now() + 60 * 60 * 1000);
  const closes = new Date(Date.now() + 3 * 60 * 60 * 1000);
  const localTime = (date: Date) => new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
  fireEvent.change(screen.getByLabelText("Opens"), { target: { value: localTime(opens) } });
  fireEvent.change(screen.getByLabelText("Closes"), { target: { value: localTime(closes) } });
  await user.click(screen.getByRole("button", { name: "Start attendance" }));

  await waitFor(() => expect(adminAttendanceService.createSession).toHaveBeenCalledWith(expect.objectContaining({
    branch: "chapel-1",
    label: "Wednesday Midweek Chapel",
    attendance_requirement: "OPTIONAL",
  }), expect.anything()));
});

it("starts attendance with the selected chapel and time window", async () => {
  const user = userEvent.setup();
  renderPage();
  await screen.findByRole("option", { name: "Chrisland Chapel" });
  await user.type(screen.getByLabelText("Service name"), "Sunday worship");
  const opens = new Date(Date.now() + 60 * 60 * 1000);
  const closes = new Date(Date.now() + 3 * 60 * 60 * 1000);
  const localTime = (date: Date) => new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
  fireEvent.change(screen.getByLabelText("Opens"), { target: { value: localTime(opens) } });
  fireEvent.change(screen.getByLabelText("Closes"), { target: { value: localTime(closes) } });
  await user.click(screen.getByRole("button", { name: "Start attendance" }));
  await waitFor(() => expect(adminAttendanceService.createSession).toHaveBeenCalledWith(expect.objectContaining({
    branch: "chapel-1", label: "Sunday worship", attendance_requirement: "REQUIRED", window_opens_at: expect.any(String), window_closes_at: expect.any(String),
  }), expect.anything()));
  expect(await screen.findByRole("status")).toHaveTextContent("Attendance scheduled.");
});


it("starts an optional midweek session without using the compulsory default", async () => {
  const user = userEvent.setup();
  renderPage();
  await screen.findByRole("option", { name: "Chrisland Chapel" });
  await user.type(screen.getByLabelText("Service name"), "Wednesday Midweek Chapel");
  await user.selectOptions(screen.getByLabelText("Attendance expectation"), "OPTIONAL");
  const opens = new Date(Date.now() + 60 * 60 * 1000);
  const closes = new Date(Date.now() + 3 * 60 * 60 * 1000);
  const localTime = (date: Date) => new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
  fireEvent.change(screen.getByLabelText("Opens"), { target: { value: localTime(opens) } });
  fireEvent.change(screen.getByLabelText("Closes"), { target: { value: localTime(closes) } });
  await user.click(screen.getByRole("button", { name: "Start attendance" }));
  await waitFor(() => expect(adminAttendanceService.createSession).toHaveBeenCalledWith(expect.objectContaining({
    branch: "chapel-1",
    label: "Wednesday Midweek Chapel",
    attendance_requirement: "OPTIONAL",
  }), expect.anything()));
});

it("stops a paused session and removes its stop control after refresh", async () => {
  const user = userEvent.setup();
  const session = { id: "service-1", label: "Sunday worship", state: "PAUSED", is_open: true, record_count: 0 };
  vi.mocked(adminAttendanceService.sessions).mockResolvedValue({ data: [session] } as never);
  vi.mocked(adminAttendanceService.transition).mockImplementation(async () => {
    vi.mocked(adminAttendanceService.sessions).mockResolvedValue({ data: [{ ...session, state: "CLOSED", is_open: false }] } as never);
    return { data: {} } as never;
  });
  renderPage();
  await user.click(await screen.findByRole("button", { name: "Stop attendance" }));
  await waitFor(() => expect(adminAttendanceService.transition).toHaveBeenCalledWith("service-1", "close"));
  await waitFor(() => expect(screen.queryByRole("button", { name: "Stop attendance" })).not.toBeInTheDocument());
  expect(screen.getByText("closed")).toBeInTheDocument();
});

it("rejects a closing time before the opening time", async () => {
  const user = userEvent.setup();
  renderPage();
  await screen.findByRole("option", { name: "Chrisland Chapel" });
  await user.type(screen.getByLabelText("Service name"), "Sunday worship");
  fireEvent.change(screen.getByLabelText("Opens"), { target: { value: "2026-11-15T11:00" } });
  fireEvent.change(screen.getByLabelText("Closes"), { target: { value: "2026-11-15T09:00" } });
  await user.click(screen.getByRole("button", { name: "Start attendance" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("closing time after the opening time");
  expect(adminAttendanceService.createSession).not.toHaveBeenCalled();
});


it("pre-fills today's local start time and a later closing time", async () => {
  renderPage();
  await screen.findByRole("option", { name: "Chrisland Chapel" });
  const opening = (screen.getByLabelText("Opens") as HTMLInputElement).value;
  const closing = (screen.getByLabelText("Closes") as HTMLInputElement).value;
  expect(opening).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
  expect(new Date(closing).getTime()).toBeGreaterThan(new Date(opening).getTime());
});

it("shows an actionable error when the backend rejects an attendance start", async () => {
  const user = userEvent.setup();
  vi.mocked(adminAttendanceService.createSession).mockRejectedValue(new Error("Closing time must be after opening time."));
  renderPage();
  await screen.findByRole("option", { name: "Chrisland Chapel" });
  await user.type(screen.getByLabelText("Service name"), "Sunday worship");
  await user.click(screen.getByRole("button", { name: "Start attendance" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Closing time must be after opening time.");
  expect(screen.queryByText("Attendance session started.")).not.toBeInTheDocument();
});

it("stops an open attendance session and confirms that QR check-ins are blocked", async () => {
  const user = userEvent.setup();
  const session = { id: "service-open", label: "Morning worship", state: "OPEN", is_open: true, record_count: 5 };
  vi.mocked(adminAttendanceService.sessions).mockResolvedValue({ data: [session] } as never);
  vi.mocked(adminAttendanceService.transition).mockImplementation(async () => {
    vi.mocked(adminAttendanceService.sessions).mockResolvedValue({ data: [{ ...session, state: "CLOSED", is_open: false }] } as never);
    return { data: {} } as never;
  });
  renderPage();
  await user.click(await screen.findByRole("button", { name: "Stop attendance" }));
  await waitFor(() => expect(adminAttendanceService.transition).toHaveBeenCalledWith("service-open", "close"));
  expect(await screen.findByRole("status")).toHaveTextContent("New QR check-ins are blocked.");
  await waitFor(() => expect(screen.queryByRole("button", { name: "Stop attendance" })).not.toBeInTheDocument());
});

it("sends the attendance reset when the confirmation button is clicked", async () => {
  const user = userEvent.setup();
  const session = {
    id: "service-reset",
    label: "Pre-launch Sunday service",
    venue: "",
    state: "CLOSED" as const,
    is_open: false,
    opened_at: "2026-11-29T09:00:00Z",
    window_opens_at: null,
    window_closes_at: null,
    record_count: 24,
    exclude_from_member_stats: false,
    member_stats_excluded_at: null,
    member_stats_exclusion_reason: "",
  };
  vi.mocked(adminAttendanceService.sessions).mockResolvedValue({ data: [session] } as never);
  vi.mocked(adminAttendanceService.setMemberStatsExclusion).mockResolvedValue({
    data: { ...session, exclude_from_member_stats: true },
  } as never);

  renderPage();
  await user.click(await screen.findByRole("button", { name: "Reset for everyone" }));
  const dialog = await screen.findByRole("dialog");
  const reasonField = within(dialog).getByPlaceholderText(
    "Example: Initial live demonstration before official attendance tracking began.",
  );
  const reason = "Initial live demonstration before official attendance tracking began.";
  await user.type(reasonField, reason);
  expect(reasonField).toHaveValue(reason);

  const confirm = within(dialog).getByRole("button", { name: "Confirm reset for everyone" });
  expect(confirm).toBeEnabled();
  expect(confirm).toHaveAttribute("type", "submit");
  expect(confirm).toHaveAttribute("form", "attendance-stats-reset-form");
  await user.click(confirm);

  await waitFor(() => expect(adminAttendanceService.setMemberStatsExclusion).toHaveBeenCalledWith(
    "service-reset",
    true,
    "Initial live demonstration before official attendance tracking began.",
  ));
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
});

it("keeps the reset dialog open and shows an actionable backend error", async () => {
  const user = userEvent.setup();
  const session = {
    id: "service-reset-error",
    label: "Pre-launch Sunday service",
    venue: "",
    state: "CLOSED" as const,
    is_open: false,
    opened_at: "2026-11-29T09:00:00Z",
    window_opens_at: null,
    window_closes_at: null,
    record_count: 24,
    exclude_from_member_stats: false,
    member_stats_excluded_at: null,
    member_stats_exclusion_reason: "",
  };
  vi.mocked(adminAttendanceService.sessions).mockResolvedValue({ data: [session] } as never);
  vi.mocked(adminAttendanceService.setMemberStatsExclusion).mockRejectedValue(
    new Error("Complete multi-factor authentication before changing attendance totals."),
  );

  renderPage();
  await user.click(await screen.findByRole("button", { name: "Reset for everyone" }));
  const dialog = await screen.findByRole("dialog");
  const reasonField = within(dialog).getByPlaceholderText(
    "Example: Initial live demonstration before official attendance tracking began.",
  );
  await user.type(reasonField, "Remove the initial demonstration attendance.");
  await user.click(within(dialog).getByRole("button", { name: "Confirm reset for everyone" }));

  expect(await within(dialog).findByRole("alert")).toHaveTextContent(
    "Complete multi-factor authentication before changing attendance totals.",
  );
  expect(screen.getByRole("dialog")).toBeInTheDocument();
  expect(adminAttendanceService.setMemberStatsExclusion).toHaveBeenCalledWith(
    "service-reset-error",
    true,
    "Remove the initial demonstration attendance.",
  );
});

it("shows a retryable error if attendance records cannot be loaded", async () => {
  vi.mocked(adminAttendanceService.records).mockRejectedValue(new Error("Attendance records unavailable"));
  renderPage();
  expect(await screen.findByText("Attendance records unavailable")).toBeInTheDocument();
});
