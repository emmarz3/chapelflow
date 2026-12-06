import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { UsherWebsiteQrPage, CHAPELFLOW_PUBLIC_URL } from "../features/usher-website-qr";
import { UsherPortalShell } from "../features/usher-portal-shell";

const qrMock = vi.hoisted(() => ({ toDataURL: vi.fn() }));
const authMock = vi.hoisted(() => ({ logout: vi.fn(), user: { id: "usher-1", name: "Test Usher", initials: "TU", role: "attendance_usher" } }));

vi.mock("qrcode", () => ({ default: { toDataURL: qrMock.toDataURL } }));
vi.mock("../features/auth-context", () => ({ useAuth: () => authMock }));

describe("Usher QR Centre", () => {
  beforeEach(() => {
    qrMock.toDataURL.mockReset();
    qrMock.toDataURL.mockResolvedValue("data:image/png;base64,dGVzdA==");
    authMock.logout.mockReset();
  });

  it("generates a permanent QR for the public ChapelFlow URL", async () => {
    render(<MemoryRouter><UsherWebsiteQrPage /></MemoryRouter>);
    expect(await screen.findByRole("img", { name: /official chapelFlow website/i })).toBeInTheDocument();
    expect(qrMock.toDataURL).toHaveBeenCalledWith(
      CHAPELFLOW_PUBLIC_URL,
      expect.objectContaining({ errorCorrectionLevel: "H", width: 720 }),
    );
    expect(screen.getByText("chapelflow-cuc.vercel.app")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /download qr image/i })).toHaveAttribute("download", "chapelflow-website-qr.png");
  });

  it("copies the public website link from the QR actions panel", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    render(<MemoryRouter><UsherWebsiteQrPage /></MemoryRouter>);
    fireEvent.click(screen.getByRole("button", { name: /copy website link/i }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(CHAPELFLOW_PUBLIC_URL));
    expect(await screen.findByRole("status")).toHaveTextContent("ChapelFlow link copied.");
  });

  it("shows only the QR Centre navigation for usher workspace routes", () => {
    render(
      <MemoryRouter initialEntries={["/usher/website-qr"]}>
        <Routes>
          <Route path="/usher" element={<UsherPortalShell />}>
            <Route path="website-qr" element={<div>Website QR route content</div>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByRole("navigation", { name: "QR Centre" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /website access qr/i })).toHaveAttribute("href", "/usher/website-qr");
    expect(screen.getByRole("link", { name: /attendance qr/i })).toHaveAttribute("href", "/usher/attendance");
    expect(screen.getByText("Website QR route content")).toBeInTheDocument();
  });
});
