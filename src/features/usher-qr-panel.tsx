import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { QrCode, X } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { CHAPELFLOW_PUBLIC_URL } from "./usher-website-qr";
import { UsherCheckpointQr } from "./usher-attendance";
import "./usher-qr-panel.css";

type UsherQrPanelProps = {
  open: boolean;
  onClose: () => void;
};

export function UsherQrPanel({ open, onClose }: UsherQrPanelProps) {
  const [websiteQr, setWebsiteQr] = useState("");
  const [websiteQrError, setWebsiteQrError] = useState("");
  const [searchParams] = useSearchParams();
  const expectedSessionId = searchParams.get("session") || undefined;
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    let active = true;
    void QRCode.toDataURL(CHAPELFLOW_PUBLIC_URL, {
      width: 420,
      margin: 2,
      errorCorrectionLevel: "H",
      color: { dark: "#352052", light: "#FFFFFF" },
    }).then((url) => {
      if (active) {
        setWebsiteQr(url);
        setWebsiteQrError("");
      }
    }).catch(() => {
      if (active) setWebsiteQrError("The website QR code could not be generated.");
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!open) return;

    previousFocusRef.current = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeButtonRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
      previousFocusRef.current?.focus();
      previousFocusRef.current = null;
    };
  }, [open, onClose]);

  return (
    <>
      <button
        className="usher-qr-panel__scrim"
        type="button"
        aria-label="Dismiss QR panel backdrop"
        tabIndex={open ? 0 : -1}
        hidden={!open}
        onClick={onClose}
      />
      <aside
        id="usher-qr-panel"
        className={"usher-qr-panel" + (open ? " is-open" : "")}
        role={open ? "dialog" : undefined}
        aria-modal={open ? true : undefined}
        aria-labelledby="usher-qr-panel-title"
        aria-hidden={!open}
        data-open={open}
      >
        <header className="usher-qr-panel__header">
          <h2 id="usher-qr-panel-title">QR Codes</h2>
          <button
            ref={closeButtonRef}
            className="usher-qr-panel__close"
            type="button"
            aria-label="Close QR codes panel"
            tabIndex={open ? 0 : -1}
            onClick={onClose}
          >
            <X aria-hidden="true" />
          </button>
        </header>

        <div className="usher-qr-panel__content">
          <section className="usher-qr-panel__section" aria-labelledby="usher-website-qr-title">
            <h3 id="usher-website-qr-title">Website QR</h3>
            <div className="usher-qr-panel__website-frame">
              {websiteQr
                ? <img src={websiteQr} alt="QR code that opens the official ChapelFlow website" />
                : <div className="usher-qr-panel__placeholder" role={websiteQrError ? "alert" : "status"}>
                    <QrCode aria-hidden="true" />
                    <span>{websiteQrError || "Preparing website QR…"}</span>
                  </div>}
            </div>
          </section>

          <section className="usher-qr-panel__section" aria-labelledby="usher-attendance-qr-title">
            <h3 id="usher-attendance-qr-title">Attendance QR</h3>
            <UsherCheckpointQr compact panel expectedSessionId={expectedSessionId} />
          </section>
        </div>
      </aside>
    </>
  );
}
