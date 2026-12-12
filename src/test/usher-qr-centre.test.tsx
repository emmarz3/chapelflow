import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CHAPELFLOW_PUBLIC_URL } from "../features/usher-website-qr";
import { UsherPortalShell } from "../features/usher-portal-shell";

const qrMock = vi.hoisted(() => ({ toDataURL: vi.fn() }));
const authMock = vi.hoisted(() => ({ logout: vi.fn(), user: { id: "usher-1", name: "Test Usher", initials: "TU", role: "attendance_usher" } }));

vi.mock("qrcode", () => ({ default: { toDataURL: qrMock.toDataURL } }));
vi.mock("../features/auth-context", () => ({ useAuth: () => authMock }));
vi.mock("../features/usher-attendance", () => ({
  UsherCheckpointQr: ({ expectedSessionId }: { expectedSessionId?: string }) => <div data-testid="live-attendance-qr" data-session-id={expectedSessionId || ""}>Existing live attendance QR</div>,
}));

function renderUsherWorkspace(initialEntry = "/usher/attendance") {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route path="/usher" element={<UsherPortalShell />}>
          <Route path="attendance" element={<div>Attendance scanner area</div>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

describe("Attendance Usher QR side panel", () => {
  beforeEach(() => {
    qrMock.toDataURL.mockReset();
    qrMock.toDataURL.mockResolvedValue("data:image/png;base64,dGVzdA==");
    authMock.logout.mockReset();
  });

  it("opens one side panel containing only the permanent website QR and live attendance QR", async () => {
    renderUsherWorkspace();

    fireEvent.click(screen.getByRole("button", { name: /open qr codes/i }));

    const panel = await screen.findByRole("dialog", { name: "QR Codes" });
    expect(await screen.findByRole("img", { name: /official chapelflow website/i })).toBeInTheDocument();
    expect(qrMock.toDataURL).toHaveBeenCalledWith(
      CHAPELFLOW_PUBLIC_URL,
      expect.objectContaining({ errorCorrectionLevel: "H", width: 420 }),
    );
    expect(screen.getByRole("heading", { name: "Website QR" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Attendance QR" })).toBeInTheDocument();
    expect(withinPanelSectionCount(panel)).toBe(2);
    expect(screen.getByTestId("live-attendance-qr")).toBeInTheDocument();
    expect(screen.getByText("Attendance scanner area")).toBeInTheDocument();
    expect(screen.queryByText(/QR Centre/i)).not.toBeInTheDocument();
  });

  it("passes a selected Carol session to the existing attendance QR panel", async () => {
    renderUsherWorkspace("/usher/attendance?session=carol-session-123");

    fireEvent.click(screen.getByRole("button", { name: /open qr codes/i }));

    const panel = await screen.findByRole("dialog", { name: "QR Codes" });
    expect(panel.querySelector('[data-testid="live-attendance-qr"]')).toHaveAttribute("data-session-id", "carol-session-123");
  });

  it("closes with the panel close control and restores the page", async () => {
    renderUsherWorkspace();
    fireEvent.click(screen.getByRole("button", { name: /open qr codes/i }));
    expect(await screen.findByRole("dialog", { name: "QR Codes" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /close qr codes panel/i }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "QR Codes" })).not.toBeInTheDocument());
  });

  it("closes when Escape is pressed", async () => {
    renderUsherWorkspace();
    fireEvent.click(screen.getByRole("button", { name: /open qr codes/i }));
    expect(await screen.findByRole("dialog", { name: "QR Codes" })).toBeInTheDocument();

    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "QR Codes" })).not.toBeInTheDocument());
  });
});

function withinPanelSectionCount(panel: HTMLElement) {
  return panel.querySelectorAll(".usher-qr-panel__section").length;
}
