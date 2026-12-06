import { Check, Copy, Download, ExternalLink, Globe, Printer, QrCode, Share2 } from "lucide-react";
import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { Button } from "../components/ui";
import "./usher-website-qr.css";

export const CHAPELFLOW_PUBLIC_URL = "https://chapelflow-cuc.vercel.app/";

export function UsherWebsiteQrPage() {
  const [image, setImage] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    void QRCode.toDataURL(CHAPELFLOW_PUBLIC_URL, {
      width: 720,
      margin: 3,
      errorCorrectionLevel: "H",
      color: { dark: "#352052", light: "#FFFFFF" },
    }).then((url) => {
      if (active) {
        setImage(url);
        setError("");
      }
    }).catch(() => {
      if (active) setError("The website QR code could not be generated. Please refresh the page and try again.");
    });
    return () => { active = false; };
  }, []);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(CHAPELFLOW_PUBLIC_URL);
      setNotice("ChapelFlow link copied.");
    } catch {
      setNotice("Copy is unavailable in this browser. Select the website address above to copy it.");
    }
  }

  async function shareQr() {
    if (!image) return;
    try {
      if (typeof navigator.share === "function") {
        const response = await fetch(image);
        const blob = await response.blob();
        const file = new File([blob], "chapelflow-website-qr.png", { type: "image/png" });
        if (typeof navigator.canShare === "function" && navigator.canShare({ files: [file] })) {
          await navigator.share({
            files: [file],
            title: "ChapelFlow — Chrisland University Chapel",
            text: "Scan this QR code to visit ChapelFlow.",
          });
        } else {
          await navigator.share({
            title: "ChapelFlow — Chrisland University Chapel",
            text: "Visit the official ChapelFlow website.",
            url: CHAPELFLOW_PUBLIC_URL,
          });
        }
        setNotice("ChapelFlow sharing opened.");
        return;
      }
      await copyLink();
    } catch (shareError) {
      if (shareError instanceof Error && shareError.name === "AbortError") return;
      setNotice("Sharing is unavailable on this device. Use Download QR or Copy Link instead.");
    }
  }

  return (
    <section className="usher-website-qr">
      <div className="usher-website-qr__heading">
        <div>
          <span className="usher-website-qr__eyebrow">QR CENTRE / WEBSITE ACCESS</span>
          <h2>Share ChapelFlow with everyone</h2>
          <p>Let students, visitors and new members scan this permanent QR code to open the official ChapelFlow website and continue to sign up or log in.</p>
        </div>
        <span className="usher-website-qr__permanent"><Globe /> Permanent QR</span>
      </div>

      <div className="usher-website-qr__grid">
        <article className="usher-website-qr__preview">
          <div className="usher-website-qr__preview-header">
            <span>CHAPELFLOW · CHRISLAND UNIVERSITY CHAPEL</span>
            <QrCode aria-hidden="true" />
          </div>
          <div className="usher-website-qr__sheet" id="chapelflow-website-qr-print">
            <div className="usher-website-qr__brand">CHAPELFLOW</div>
            <p className="usher-website-qr__tagline">One Chapel. One Community. One Digital Experience.</p>
            <div className="usher-website-qr__image-wrap">
              {image ? <img src={image} alt="QR code linking to the official ChapelFlow website" /> : <div className="usher-website-qr__placeholder" role="status"><QrCode />{error || "Preparing your ChapelFlow QR code…"}</div>}
            </div>
            <h3>Scan to access ChapelFlow</h3>
            <p className="usher-website-qr__sheet-copy">Open the official Chrisland University Chapel digital platform. New here? Continue to create an account.</p>
            <span className="usher-website-qr__sheet-url">chapelflow-cuc.vercel.app</span>
          </div>
          <div className="usher-website-qr__preview-footer">
            <span>High-resolution QR · PNG ready</span>
            <span>Keep the QR clear when printing</span>
          </div>
        </article>

        <aside className="usher-website-qr__details">
          <div className="usher-website-qr__details-heading">
            <h3>QR code actions</h3>
            <p>Display this code during services or print it for chapel registration and onboarding.</p>
          </div>

          <div className="usher-website-qr__destination">
            <span>OFFICIAL WEBSITE DESTINATION</span>
            <a href={CHAPELFLOW_PUBLIC_URL} target="_blank" rel="noreferrer">{CHAPELFLOW_PUBLIC_URL}<ExternalLink aria-hidden="true" /></a>
            <small>This QR contains only the public website address. It does not contain attendance or account credentials.</small>
          </div>

          <div className="usher-website-qr__actions">
            <a className="button button--primary" href={image || undefined} download="chapelflow-website-qr.png" aria-disabled={!image} onClick={(event) => { if (!image) event.preventDefault(); }}>
              <Download aria-hidden="true" /> Download QR image
            </a>
            <Button variant="secondary" icon={<Copy />} onClick={() => void copyLink()}>Copy website link</Button>
            <Button variant="secondary" icon={<Share2 />} onClick={() => void shareQr()} disabled={!image}>Share QR code</Button>
            <Button variant="secondary" icon={<Printer />} onClick={() => window.print()} disabled={!image}>Print QR code</Button>
            <a className="usher-website-qr__open-link" href={CHAPELFLOW_PUBLIC_URL} target="_blank" rel="noreferrer">Open ChapelFlow website <ExternalLink aria-hidden="true" /></a>
          </div>
          {notice && <p className="usher-website-qr__notice" role="status"><Check aria-hidden="true" />{notice}</p>}
          {error && <p className="usher-website-qr__error" role="alert">{error}</p>}
        </aside>
      </div>

      <div className="usher-website-qr__tip">
        <Globe aria-hidden="true" />
        <p><strong>For new users:</strong> scanning opens the public ChapelFlow homepage. Visitors can then choose Sign Up or Login. No usher account or active service is required to open the link.</p>
      </div>
    </section>
  );
}
