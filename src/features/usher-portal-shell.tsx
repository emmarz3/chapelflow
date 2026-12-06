import {
  ChevronDown,
  ChevronLeft,
  Globe,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  QrCode,
  ScanQrCode,
  UserRound,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { Brand } from "../components/ui";
import { useAuth } from "./auth-context";
import "./usher-portal-shell.css";

export function UsherPortalShell() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [qrExpanded, setQrExpanded] = useState(true);
  const isWebsiteQr = location.pathname === "/usher/website-qr";
  const pageTitle = isWebsiteQr ? "Website Access QR" : "Attendance QR";

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (location.pathname.startsWith("/usher/")) setQrExpanded(true);
  }, [location.pathname]);

  return (
    <div className={`usher-workspace${collapsed ? " usher-workspace--collapsed" : ""}`}>
      <aside className={`usher-sidebar${mobileOpen ? " usher-sidebar--open" : ""}`} aria-label="Attendance usher navigation">
        <div className="usher-sidebar__brand">
          <Brand />
          <button className="usher-sidebar__mobile-close" type="button" aria-label="Close navigation" onClick={() => setMobileOpen(false)}>
            <X />
          </button>
        </div>

        <div className="usher-sidebar__workspace">
          <span className="usher-sidebar__eyebrow">USHER WORKSPACE</span>
          <button
            className="usher-sidebar__group"
            type="button"
            aria-expanded={qrExpanded}
            aria-controls="usher-qr-submenu"
            onClick={() => setQrExpanded((expanded) => !expanded)}
            title={collapsed ? "QR Centre" : undefined}
          >
            <QrCode aria-hidden="true" />
            <span>QR Centre</span>
            <ChevronDown className={qrExpanded ? "is-expanded" : ""} aria-hidden="true" />
          </button>

          {qrExpanded && (
            <nav id="usher-qr-submenu" className="usher-sidebar__submenu" aria-label="QR Centre">
              <NavLink to="/usher/website-qr" className={({ isActive }) => `usher-sidebar__link${isActive ? " is-active" : ""}`} title={collapsed ? "Website Access QR" : undefined}>
                <Globe aria-hidden="true" />
                <span>Website Access QR</span>
              </NavLink>
              <NavLink to="/usher/attendance" className={({ isActive }) => `usher-sidebar__link${isActive ? " is-active" : ""}`} title={collapsed ? "Attendance QR" : undefined}>
                <ScanQrCode aria-hidden="true" />
                <span>Attendance QR</span>
              </NavLink>
            </nav>
          )}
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
            <span>QR CENTRE</span>
            <h1>{pageTitle}</h1>
          </div>
          <div className="usher-topbar__account">
            <span className="usher-topbar__avatar" aria-hidden="true">{user?.initials || "AU"}</span>
            <span className="usher-topbar__identity">
              <strong>{user?.name || "Attendance Usher"}</strong>
              <small>Attendance Usher</small>
            </span>
          </div>
        </header>

        <main className="usher-workspace__content">
          <Outlet />
        </main>
        <footer className="usher-workspace__footer">
          <span>ChapelFlow · Chrisland University Chapel</span>
          <Link to="/" target="_blank" rel="noreferrer">Visit public website <ChevronLeft aria-hidden="true" /></Link>
        </footer>
      </div>
    </div>
  );
}
