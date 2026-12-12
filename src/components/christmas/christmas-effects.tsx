import { useQuery } from "@tanstack/react-query";
import { createPortal } from "react-dom";
import type { CSSProperties } from "react";
import { api } from "../../lib/api";
import "./christmas-effects.css";

type ChristmasVisualSettings = {
  active?: boolean;
  enabled?: boolean;
  snow_enabled?: boolean;
  decorations_enabled?: boolean;
};

type ChristmasEffectsProps = {
  variant: "home" | "dashboard";
};

type FlakeConfig = {
  left: number;
  delay: number;
  duration: number;
  size: number;
  drift: number;
  opacity: number;
};

const FLAKES: FlakeConfig[] = Array.from({ length: 64 }, (_, index) => ({
  left: (index * 43 + 7) % 100,
  delay: (index * 7) % 17,
  duration: 8.5 + (index % 6) * 1.15,
  size: 14 + (index % 5) * 2,
  drift: -45 + ((index * 19) % 91),
  opacity: 0.8 + (index % 4) * 0.06,
}));

function SnowflakeShape() {
  return (
    <svg className="cf-christmas-snowflake__shape" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 1.5v21M3 6.75l18 10.5M3 17.25l18-10.5M12 1.5 9.7 4.6M12 1.5l2.3 3.1M12 22.5l-2.3-3.1M12 22.5l2.3-3.1M3 6.75l3.7.2M3 6.75l1.2 3M21 17.25l-3.7-.2M21 17.25l-1.2-3M3 17.25l3.7-.2M3 17.25l1.2-3M21 6.75l-3.7.2M21 6.75l-1.2 3" />
    </svg>
  );
}

function Snowfall({ variant }: { variant: "home" | "dashboard" }) {
  const flakes = variant === "home" ? FLAKES : FLAKES.slice(0, 14);
  return (
    <div className={"cf-christmas-snowfall cf-christmas-snowfall--" + variant} aria-hidden="true">
      {flakes.map((flake, index) => (
        <span
          className="cf-christmas-snowflake"
          key={index}
          style={
            {
              left: flake.left + "%",
              top: "0px",
              width: flake.size + "px",
              height: flake.size + "px",
              animationDelay: "-" + flake.delay + "s",
              animationDuration: flake.duration + "s",
              opacity: flake.opacity,
              "--cf-snow-drift": flake.drift + "px",
              "--cf-snow-static-top": ((index * 19 + 8) % 92) + "vh",
            } as CSSProperties
          }
        >
          <SnowflakeShape />
        </span>
      ))}
    </div>
  );
}

function ChristmasTree() {
  return (
    <svg className="cf-christmas-decor__tree" viewBox="0 0 120 180" aria-hidden="true">
      <defs>
        <linearGradient id="cf-tree-green" x1="0" x2="1" y1="0" y2="1">
          <stop offset="0" stopColor="#397d58" />
          <stop offset="1" stopColor="#174c37" />
        </linearGradient>
        <radialGradient id="cf-tree-gold">
          <stop offset="0" stopColor="#fff4c7" />
          <stop offset="1" stopColor="#c49a4b" />
        </radialGradient>
      </defs>
      <path d="M54 137h14v27H54z" fill="#80552f" />
      <path d="M61 9 28 57h18L18 93h27L9 132h104L75 93h27L74 57h19z" fill="url(#cf-tree-green)" />
      <path d="M20 128c24-13 55-13 80 0" fill="none" stroke="#d7b76d" strokeWidth="3" strokeLinecap="round" />
      <path d="M30 89c18-10 42-10 61 0" fill="none" stroke="#d7b76d" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M40 53c13-8 28-8 42 0" fill="none" stroke="#d7b76d" strokeWidth="2" strokeLinecap="round" />
      <circle cx="36" cy="76" r="4.5" fill="#c6a1d8" />
      <circle cx="78" cy="103" r="4.5" fill="#c6a1d8" />
      <circle cx="61" cy="44" r="4" fill="url(#cf-tree-gold)" />
      <circle cx="49" cy="115" r="4" fill="#a94447" />
      <circle cx="87" cy="119" r="3.5" fill="url(#cf-tree-gold)" />
      <path d="m61 0 4.2 8.4 9.3 1.4-6.7 6.5 1.6 9.2-8.4-4.4-8.3 4.4 1.6-9.2-6.8-6.5 9.3-1.4z" fill="#e2c276" className="cf-christmas-decor__tree-star" />
    </svg>
  );
}

function ChristmasWreath() {
  return (
    <svg className="cf-christmas-decor__wreath" viewBox="0 0 120 120" aria-hidden="true">
      <circle cx="60" cy="60" r="39" fill="none" stroke="#1e633f" strokeWidth="14" strokeDasharray="5 3" />
      <circle cx="60" cy="60" r="30" fill="none" stroke="#397e55" strokeWidth="5" strokeDasharray="2 5" />
      <g fill="#b43e45">
        <circle cx="42" cy="24" r="4" /><circle cx="75" cy="25" r="4" />
        <circle cx="94" cy="52" r="4" /><circle cx="76" cy="94" r="4" />
        <circle cx="31" cy="83" r="4" /><circle cx="23" cy="52" r="4" />
      </g>
      <path d="M52 93c-3 11-18 12-24 4 9 1 13-5 13-11-7 2-11-2-12-8 11 1 19 5 23 15z" fill="#b43e45" />
      <path d="M68 93c3 11 18 12 24 4-9 1-13-5-13-11 7 2 11-2 12-8-11 1-19 5-23 15z" fill="#bd4950" />
      <circle cx="60" cy="93" r="4" fill="#d8b86f" />
    </svg>
  );
}

function GiftBoxes() {
  return (
    <svg className="cf-christmas-decor__gifts" viewBox="0 0 150 82" aria-hidden="true">
      <rect x="5" y="35" width="62" height="42" rx="4" fill="#4c266a" />
      <rect x="5" y="35" width="62" height="10" rx="2" fill="#d7b76d" />
      <rect x="31" y="35" width="10" height="42" fill="#d7b76d" />
      <path d="M36 35c-18-2-23-19-10-20 8 0 10 10 10 20zm0 0c18-2 23-19 10-20-8 0-10 10-10 20z" fill="#e3c780" />
      <rect x="76" y="21" width="67" height="56" rx="4" fill="#9b343b" />
      <rect x="76" y="21" width="67" height="11" rx="2" fill="#e5c77b" />
      <rect x="104" y="21" width="11" height="56" fill="#e5c77b" />
      <path d="M109 21c-19-2-22-18-10-18 8 0 10 8 10 18zm0 0c19-2 22-18 10-18-8 0-10 8-10 18z" fill="#f0d994" />
    </svg>
  );
}

function HomeDecorations() {
  return (
    <div className="cf-christmas-home-decor" aria-hidden="true">
      <div className="cf-christmas-garland">
        <svg viewBox="0 0 1200 100" preserveAspectRatio="none">
          <path d="M-20 10 C220 82 390 74 600 43 C810 12 980 17 1220 73" fill="none" stroke="#1d5d3c" strokeWidth="10" strokeLinecap="round" />
          <path d="M-20 13 C220 85 390 77 600 46 C810 15 980 20 1220 76" fill="none" stroke="#397d55" strokeWidth="4" strokeLinecap="round" />
          {Array.from({ length: 22 }, (_, index) => {
            const x = 18 + index * 55;
            const y = 18 + Math.sin(index * 0.58) * 25 + (index / 22) * 42;
            return (
              <g key={index} className="cf-christmas-garland__sprig">
                <path d={"M" + x + " " + y + " l-10 -13 M" + x + " " + y + " l10 -13"} stroke="#246444" strokeWidth="4" strokeLinecap="round" />
                {index % 3 === 0 && <circle cx={x} cy={y + 5} r="4" fill="#d8b96e" className="cf-christmas-light" />}
              </g>
            );
          })}
          <path d="M92 43c-17-19-35-17-39-7 13 0 22 7 26 15-13-3-23 5-23 16 19-1 31-9 36-24zm0 0c17-19 35-17 39-7-13 0-22 7-26 15 13-3 23 5 23 16-19-1-31-9-36-24z" fill="#b94b50" />
          <circle cx="92" cy="47" r="6" fill="#e0bf75" />
        </svg>
      </div>
      <span className="cf-christmas-ornament cf-christmas-ornament--one" />
      <span className="cf-christmas-ornament cf-christmas-ornament--two" />
      <span className="cf-christmas-ornament cf-christmas-ornament--three" />
      <span className="cf-christmas-bell cf-christmas-bell--left" />
      <span className="cf-christmas-bell cf-christmas-bell--right" />
      <span className="cf-christmas-snow-edge cf-christmas-snow-edge--left" />
      <span className="cf-christmas-snow-edge cf-christmas-snow-edge--right" />
      <span className="cf-christmas-star cf-christmas-star--one">✦</span>
      <span className="cf-christmas-star cf-christmas-star--two">✧</span>
      <span className="cf-christmas-star cf-christmas-star--three">✦</span>
      <ChristmasTree />
      <ChristmasWreath />
      <GiftBoxes />
    </div>
  );
}

function DashboardAccents() {
  return (
    <div className="cf-christmas-dashboard-accents" aria-hidden="true">
      <span>✦</span><span>✧</span><span>✦</span>
    </div>
  );
}

export function ChristmasEffects({ variant }: ChristmasEffectsProps) {
  const settings = useQuery({
    queryKey: ["christmas-mode-settings"],
    queryFn: () => api.get<{ data: ChristmasVisualSettings }>("/christmas/settings/"),
    staleTime: 60_000,
    retry: false,
    enabled: variant !== "home",
  });
  const configuration = settings.data?.data;

  // The public homepage must not disappear because the backend date window is
  // stale or a cached seasonal toggle is disabled. Dashboard accents remain
  // governed by the existing Super Admin settings.
  const isHomepage = variant === "home";
  const active = isHomepage ? true : configuration?.active ?? configuration?.enabled ?? true;
  const snowEnabled = isHomepage ? true : configuration?.snow_enabled ?? true;
  const decorationsEnabled = isHomepage ? true : configuration?.decorations_enabled ?? true;

  if (!active || (!snowEnabled && !decorationsEnabled)) return null;
  if (typeof document === "undefined") return null;

  const visualLayer = (
    <div className={"cf-christmas-effects-root cf-christmas-effects-root--" + variant}>
      {snowEnabled && <Snowfall variant={variant} />}
      {decorationsEnabled && (
        variant === "home" ? <HomeDecorations /> : <DashboardAccents />
      )}
    </div>
  );

  // Portal directly to body so page wrappers, hero overflow and motion
  // transforms cannot clip or trap the fixed seasonal layers.
  return createPortal(visualLayer, document.body);
}
