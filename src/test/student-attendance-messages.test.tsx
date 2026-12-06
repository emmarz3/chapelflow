import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { StudentAttendancePassPage } from "../features/student-attendance-pass";

const queryMocks = vi.hoisted(() => ({
  useQuery: vi.fn(),
  useMutation: vi.fn(),
}));

vi.mock("@tanstack/react-query", () => ({
  useQuery: queryMocks.useQuery,
  useMutation: queryMocks.useMutation,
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
    queryMocks.useQuery
      .mockReset()
      .mockReturnValueOnce({
        isPending: false,
        isError: false,
        data: passResponse,
        refetch: vi.fn(),
      })
      .mockReturnValueOnce({
        isPending: false,
        isError: false,
        data: [],
        refetch: vi.fn(),
      });
    queryMocks.useMutation.mockReset().mockReturnValue({
      mutate: vi.fn(),
      isPending: false,
      isError: false,
    });
  });

  it("renders attendance-process validation messages in the animated message region", async () => {
    render(<StudentAttendancePassPage />);

    const recoveryForm = document.querySelector(".chapel-pass__recovery");
    expect(recoveryForm).toBeTruthy();
    fireEvent.submit(recoveryForm!);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The attendance window is not open yet.",
    );
    expect(document.querySelector('[data-animated="attendance-error-message"]')).toBeInTheDocument();
  });
});
