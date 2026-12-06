import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { StudentAttendancePassPage } from "../features/student-attendance-pass";

const attendanceMocks = vi.hoisted(() => ({
  pass: vi.fn(),
  history: vi.fn(),
  studentScan: vi.fn(),
  studentCode: vi.fn(),
}));

vi.mock("../services/chapelflow", () => ({
  attendanceService: {
    pass: attendanceMocks.pass,
    history: attendanceMocks.history,
    studentScan: attendanceMocks.studentScan,
    studentCode: attendanceMocks.studentCode,
  },
}));

vi.mock("../lib/use-qr-scanner", () => ({
  useQrScanner: () => ({
    videoRef: { current: null },
    permissionError: "",
    cameras: [],
    selectedCameraId: "",
    selectCamera: vi.fn(),
  }),
}));

vi.mock("../components/motion/motion-system", () => ({
  useReducedMotionPreference: () => true,
}));

const passResponse = {
  passStatus: "active",
  student: {
    name: "Test Student",
    identifier: "CU/26/101",
    programme: "Software Engineering",
  },
  session: { id: "session-1", state: "closed" },
};

describe("student attendance feedback", () => {
  beforeEach(() => {
    attendanceMocks.pass.mockReset().mockResolvedValue({ data: passResponse });
    attendanceMocks.history.mockReset().mockResolvedValue({ data: [] });
    attendanceMocks.studentScan.mockReset();
    attendanceMocks.studentCode.mockReset();
  });

  it("renders attendance-process validation messages in the animated message region", async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <StudentAttendancePassPage />
      </QueryClientProvider>,
    );

    const recoveryForm = await screen.findByText("Can’t scan the QR?");
    const form = recoveryForm.closest("form");
    expect(form).toBeTruthy();
    fireEvent.submit(form!);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The attendance window is not open yet.",
    );
    expect(
      document.querySelector('[data-animated="attendance-error-message"]'),
    ).toBeInTheDocument();
  });
});
