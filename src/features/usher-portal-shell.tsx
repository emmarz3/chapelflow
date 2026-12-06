import {
  ChevronLeft,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  QrCode,
  UserRound,
  X,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link, Outlet, useLocation } from "react-router-dom";
import { Brand } from "../components/ui";
import { useAuth } from "./auth-context";
import { UsherQrPanel } from "./usher-qr-panel";
import "./usher-portal-shell.css";

export function UsherPortalShell() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [qrPanelOpen, setQrPanelOpen] = useState(false);
  const closeQrPanel = useCallback(() => setQrPanelOpen(false), []);

  useEffect(() => {
    setMobileOpen(false);
    setQrPanelOpen(false);
  }, [location.pathname]);

  return (
    <div className={"usher-workspace" + (collapsed ? " usher-workspace--collapsed" : "")}>
      <aside className={"usher-sidebar" + (mobileOpen ? " usher-sidebar--open" : "")} aria-label="Attendance usher account">
        <div className="usher-sidebar__brand">
          <Brand />
          <button className="usher-sidebar__mobile-close" type="button" aria-label="Close navigation" onClick={() => setMobileOpen(false)}>
            <X />
          </button>
        </div>

        <div className="usher-sidebar__workspace">
          <span className="usher-sidebar__eyebrow">ATTENDANCE USHER</span>
        </div>

        <div className="usher-sidebar__footer">
          <Link to="/app/account" className="usher-sidebar__utility" title={collapsed ? "My Profile" : undefined}>
            <UserRound aria-hidden="true" />
            <span>My Profile</span>
          </Link>
          <button className="usher-sidebar__utility usher-sidebar__signout" type="button" onClick={() => void logout()} title={collapsed ? "Sign out" : undefined}>
            <LogOut aria-hidden="true" />
            <span>Sign out</span>
          </button>
          <button className="usher-sidebar__collapse" type="button" onClick={() => setCollapsed((value) => !value)} aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}>
            {collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
            <span>{collapsed ? "Expand" : "Collapse sidebar"}</span>
          </button>
        </div>
      </aside>

      {mobileOpen && <button className="usher-workspace__scrim" type="button" aria-label="Close navigation overlay" onClick={() => setMobileOpen(false)} />}

      <div className="usher-workspace__main">
        <header className="usher-topbar">
          <button className="usher-topbar__menu" type="button" aria-label="Open navigation" onClick={() => setMobileOpen(true)}>
            <Menu />
          </button>
          <div className="usher-topbar__title">
            <span>ATTENDANCE WORKSPACE</span>
            <h1>Attendance Usher</h1>
          </div>
          <div className="usher-topbar__account">
            <span className="usher-topbar__avatar" aria-hidden="true">{user?.initials || "AU"}</span>
            <span className="usher-topbar__identity">
              <strong>{user?.name || "Attendance Usher"}</strong>
              <small>Attendance Usher</small>
            </span>
          </div>
          <button
            className="usher-topbar__qr-trigger"
            type="button"
            aria-label="Open QR codes"
            aria-haspopup="dialog"
            aria-expanded={qrPanelOpen}
            aria-controls="usher-qr-panel"
            onClick={() => setQrPanelOpen(true)}
          >
            <QrCode aria-hidden="true" />
            <span>QR Codes</span>
          </button>
        </header>

        <main className="usher-workspace__content">
          <Outlet />
        </main>
        <footer className="usher-workspace__footer">
          <span>ChapelFlow · Chrisland University Chapel</span>
          <Link to="/" target="_blank" rel="noreferrer">Visit public website <ChevronLeft aria-hidden="true" /></Link>
        </footer>
      </div>

      <UsherQrPanel open={qrPanelOpen} onClose={closeQrPanel} />
    </div>
  );
}
