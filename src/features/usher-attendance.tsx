import QRCode from "qrcode";
import { useQuery } from "@tanstack/react-query";
import { Camera, Clock3, QrCode, RefreshCw, Wifi } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Button, ErrorState, LoadingState } from "../components/ui";
import { queueOfflineQrScan, readPendingAttendance } from "../lib/offline-queue";
import { useQrScanner } from "../lib/use-qr-scanner";
import { ApiError } from "../lib/api";
import { attendanceService } from "../services/chapelflow";
import { useAuth } from "./auth-context";

export function UsherCheckpointQr({ compact = false, expectedSessionId, panel = false }: { compact?: boolean; expectedSessionId?: string; panel?: boolean }) {
  const { user } = useAuth();
  const [now, setNow] = useState(Date.now());
  const [image, setImage] = useState("");
  const checkpoint = useQuery({
    queryKey: ["usher-checkpoint", expectedSessionId || null],
    queryFn: async () => (await attendanceService.usherCheckpoint(expectedSessionId)).data,
    refetchInterval: false,
    refetchOnWindowFocus: true,
  });
  const { data, error, isError, isPending, refetch } = checkpoint;
  const expires = data ? new Date(data.expires_at).getTime() : 0;
  const secondsLeft = Math.max(0, Math.ceil((expires - now) / 1000));

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1_000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    if (!data) return;
    const delay = Math.max(0, new Date(data.expires_at).getTime() - Date.now());
    const timer = window.setTimeout(() => void refetch(), delay);
    return () => window.clearTimeout(timer);
  }, [data, refetch]);
  useEffect(() => {
    if (!data) return;
    if (user && data.offline_grant) {
      window.sessionStorage.setItem(`chapelflow-offline-grant-${user.id}`, JSON.stringify({
        grant: data.offline_grant, sessionId: data.session.id,
        branchId: user.branchId,
        issuedAt: Date.now(),
      }));
    }
    let active = true;
    void QRCode.toDataURL(data.token, {
      width: 420,
      margin: 2,
      errorCorrectionLevel: "M",
    })
      .then((url) => { if (active) setImage(url); })
      .catch(() => { if (active) setImage(""); });
    return () => { active = false; };
  }, [data, user]);

  if (isPending) return panel ? <p className="usher-qr-panel__loading" role="status">Preparing live attendance QR…</p> : <LoadingState label="Preparing your secure attendance checkpoint" />;
  if (isError) return panel ? <p className="usher-qr-panel__error" role="alert">{error.message}</p> : <ErrorState description={error.message} onRetry={() => void refetch()} />;
  if (expectedSessionId && data.session.id !== expectedSessionId)
    return panel ? <p className="usher-qr-panel__error" role="alert">The live checkpoint belongs to a different attendance session.</p> : <ErrorState description="The live checkpoint belongs to a different attendance session." onRetry={() => void refetch()} />;

  return (
    <section className={"usher-checkpoint__card" + (compact ? " usher-checkpoint__card--compact" : "") + (panel ? " usher-checkpoint__card--panel" : "")} aria-live="polite">
      {!panel && <div className="usher-checkpoint__status"><Wifi /> Live checkpoint</div>}
      {!panel && <p className="eyebrow">{data.checkpoint_name}</p>}
      {!panel && <h2>{data.session.label || "Chapel service attendance"}</h2>}
      {panel && <p className="usher-qr-panel__session-label">{data.session.label || "Chapel service attendance"} · {data.session.attendance_requirement || "REQUIRED"}</p>}
      {!compact && <p>Students can scan the QR or enter its matching 6-digit code. Both are unique to this checkpoint and expire every 20 seconds.</p>}
      {!panel && <p><strong>{data.successful_scans}</strong> successful scans at this checkpoint</p>}
      {!panel && data.session.window_closes_at && <p>Attendance window closes {new Date(data.session.window_closes_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}.</p>}
      <div className="usher-checkpoint__qr">
        {image ? <img src={image} alt="Live attendance QR code for students to scan" /> : <QrCode aria-hidden="true" />}
      </div>
      <div className="usher-checkpoint__manual-code" aria-label="Camera-free attendance code">
        <small>Camera-free student code</small>
        <strong aria-live="polite" aria-atomic="true">{data.code}</strong>
        <span>Enter this 6-digit code in ChapelFlow. It rotates with the QR.</span>
      </div>
      <strong className="usher-checkpoint__countdown"><Clock3 /> Refreshes in {secondsLeft}s</strong>
      {!panel && <small>Token rotation: {data.rotation_seconds}s</small>}
      {!compact && <Button variant="secondary" icon={<RefreshCw />} onClick={() => void refetch()}>Refresh now</Button>}
    </section>
  );
}

export function UsherAttendancePage() {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const expectedSessionId = searchParams.get("session") || "";
  const [scanning, setScanning] = useState(false);
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(0);
  useEffect(() => {
    if (!user) return;
    const refresh = () => setPending(readPendingAttendance().filter((item) => item.method === "qr" && item.usherId === user.id).length);
    refresh();
    window.addEventListener("chapelflow:attendance-queue-changed", refresh);
    return () => window.removeEventListener("chapelflow:attendance-queue-changed", refresh);
  }, [user]);
  const onScan = useCallback(async (token: string) => {
    if (!user || !scanning) return;
    setScanning(false);
    const stored = window.sessionStorage.getItem(`chapelflow-offline-grant-${user.id}`);
    const grant = stored ? JSON.parse(stored) as { grant: string; sessionId: string; branchId: string; issuedAt: number } : null;
    if (expectedSessionId && grant?.sessionId !== expectedSessionId) {
      setMessage("The selected Carol session is not loaded in the Attendance QR yet. Open QR Codes and confirm the event name before scanning.");
      return;
    }
    if (!grant?.grant || !grant.sessionId || !grant.branchId || Date.now() - grant.issuedAt > 4 * 60 * 60 * 1000) {
      setMessage("Open this page while connected during an active service to prepare the offline scanner.");
      return;
    }
    if (!navigator.onLine) {
      const queued = queueOfflineQrScan({ token, grant: grant.grant, sessionId: grant.sessionId, branchId: grant.branchId, usherId: user.id });
      setMessage(queued ? "Identity QR saved. Reconnect with this usher account to synchronize." : "This identity QR is already queued for this service.");
      return;
    }
    try {
      await attendanceService.qrCheckIn({ token, sessionId: grant.sessionId });
      setMessage("Student attendance recorded.");
    } catch (error) {
      const reason = error instanceof Error ? error.message : "";
      if (!navigator.onLine || error instanceof TypeError || (error instanceof Error && error.name === "AbortError") || (error instanceof ApiError && error.status >= 500) || /failed to fetch|network|connection|offline|timeout/i.test(reason)) {
        queueOfflineQrScan({ token, grant: grant.grant, sessionId: grant.sessionId, branchId: grant.branchId, usherId: user.id });
        setMessage("Connection lost. Identity QR saved for synchronization.");
      } else setMessage(reason || "Check-in failed.");
    }
  }, [expectedSessionId, scanning, user]);
  const { videoRef, permissionError, cameras, selectedCameraId, selectCamera } = useQrScanner((token) => { void onScan(token); }, scanning);
  return (
    <main className="usher-checkpoint">
      <section className="usher-checkpoint__card" aria-live="polite">
        <h2>Scan a student identity pass</h2>
        <p>Open this page online during the service. If the connection drops, scan students' personal ChapelFlow QR codes here and keep this tab open until they synchronize.</p>
        {expectedSessionId && <p className="usher-checkpoint__session-notice">Event-specific attendance selected. Open the QR Codes panel and check that its Attendance QR shows the Carol session before scanning.</p>}
        <p>{pending} scan{pending === 1 ? "" : "s"} awaiting synchronization on this device.</p>
        {scanning && <video ref={videoRef} muted playsInline aria-label="Student identity QR scanner camera" className="kiosk__camera" />}
        {scanning && cameras.length > 1 && <label className="scanner-camera-picker">
          <span>Camera lens</span>
          <select value={selectedCameraId} onChange={(event) => selectCamera(event.target.value)}>
            {cameras.map((camera, index) => <option key={camera.deviceId} value={camera.deviceId}>{camera.label || `Camera ${index + 1}`}</option>)}
          </select>
        </label>}
        {permissionError && <p role="alert">{permissionError}</p>}
        {message && <p role="status">{message}</p>}
        <Button icon={<Camera />} onClick={() => { setMessage(""); setScanning((value) => !value); }}>
          {scanning ? "Stop scanner" : "Scan identity QR"}
        </Button>
        {scanning && cameras.length > 1 && <Button variant="secondary" icon={<RefreshCw />} onClick={() => selectCamera(cameras[(cameras.findIndex((camera) => camera.deviceId === selectedCameraId) + 1) % cameras.length]?.deviceId || "")}>Switch lens</Button>}
      </section>
    </main>
  );
}
