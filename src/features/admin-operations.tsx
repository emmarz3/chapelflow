import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CalendarClock,
  History,
  RotateCcw,
  Pause,
  Play,
  ShieldCheck,
  UserRound,
  XCircle,
} from "lucide-react";
import { Link, Navigate } from "react-router-dom";
import { useState, type FormEvent } from "react";
import { hasPermission, useAuth } from "./auth-context";
import {
  Badge,
  Button,
  ErrorState,
  LoadingState,
  Modal,
  PageHeader,
  useToast,
} from "../components/ui";
import {
  adminAttendanceService,
  securityService,
  operationsService,
  type AdminAttendanceSession,
} from "../services/chapelflow";

type Tab = "attendance" | "audit" | "security";

function localDateTime(timestamp: number) {
  const date = new Date(timestamp);
  return new Date(timestamp - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

function sessionStatus(session: AdminAttendanceSession) {
  if (!session.is_open || session.state === "CLOSED") return "closed";
  if (session.state === "PAUSED") return "paused";
  if (session.window_opens_at && new Date(session.window_opens_at).getTime() > Date.now()) return "scheduled";
  if (session.window_closes_at && new Date(session.window_closes_at).getTime() < Date.now()) return "expired";
  return "open";
}

export function AdminOperationsPage() {
  const { user } = useAuth();
  const canManageAttendance = hasPermission(user, "attendance:write");
  const isSuperAdmin = user?.role === "super_admin";
  const [tab, setTab] = useState<Tab>("attendance");
  const [auditExporting, setAuditExporting] = useState(false);
  const toast = useToast();
  const [selectedBranch, setSelectedBranch] = useState("");
  const [sessionError, setSessionError] = useState("");
  const [initialWindow] = useState(() => {
    const now = Date.now();
    return { opens: localDateTime(now), closes: localDateTime(now + 2 * 60 * 60_000) };
  });
  const branches = useQuery({
    queryKey: ["admin-attendance", "branches"],
    queryFn: async () => (await operationsService.list("branches", { pageSize: 100 })).data,
  });
  const branchId = selectedBranch || (branches.data?.length === 1 ? branches.data[0]!.id : "");
  const [correction, setCorrection] = useState<{
    id: string;
    status: string;
  } | null>(null);
  const [statsResetTarget, setStatsResetTarget] = useState<AdminAttendanceSession | null>(null);
  const [statsResetReason, setStatsResetReason] = useState("");
  const client = useQueryClient();
  const sessions = useQuery({
    queryKey: ["admin-attendance", "sessions"],
    queryFn: async () => (await adminAttendanceService.sessions()).data,
    enabled: tab === "attendance",
  });
  const records = useQuery({
    queryKey: ["admin-attendance", "records"],
    queryFn: async () => (await adminAttendanceService.records()).data,
    enabled: tab === "attendance",
  });
  const attempts = useQuery({
    queryKey: ["admin-attendance", "scan-attempts"],
    queryFn: async () => (await adminAttendanceService.scanAttempts()).data,
    enabled: tab === "attendance",
  });
  const audit = useQuery({
    queryKey: ["admin-audit"],
    queryFn: async () => (await securityService.auditLogs()).data,
    enabled: isSuperAdmin && tab === "audit",
  });
  const activeSessions = useQuery({
    queryKey: ["admin-security-sessions"],
    queryFn: async () => (await securityService.sessions()).data,
    enabled: isSuperAdmin && tab === "security",
  });
  const refreshAttendance = () =>
    void client.invalidateQueries({ queryKey: ["admin-attendance"] });
  const create = useMutation({
    mutationFn: adminAttendanceService.createSession,
    onSuccess: refreshAttendance,
  });
  const transition = useMutation({
    mutationFn: ({
      id,
      action,
    }: {
      id: string;
      action: "pause" | "resume" | "close";
    }) => adminAttendanceService.transition(id, action),
    onSuccess: refreshAttendance,
  });
  const correct = useMutation({
    mutationFn: ({
      id,
      status,
      reason,
    }: {
      id: string;
      status: string;
      reason: string;
    }) => adminAttendanceService.correct(id, status, reason),
    onSuccess: () => {
      setCorrection(null);
      refreshAttendance();
    },
  });
  const setMemberStatsExclusion = useMutation({
    mutationFn: async ({ id, excluded, reason }: { id: string; excluded: boolean; reason: string }) => {
      const response = await adminAttendanceService.setMemberStatsExclusion(id, excluded, reason);
      if (response.data.exclude_from_member_stats !== excluded) {
        throw new Error("The server did not confirm the attendance reset. Refresh the page and try again.");
      }
      return response;
    },
    onSuccess: (_response, variables) => {
      setStatsResetTarget(null);
      setStatsResetReason("");
      refreshAttendance();
      void client.invalidateQueries({ queryKey: ["attendance-pass"] });
      void client.invalidateQueries({ queryKey: ["attendance-history"] });
      void client.invalidateQueries({ queryKey: ["dashboard"] });
      toast(
        variables.excluded
          ? "Reset completed. Student attendance summaries will refresh automatically."
          : "Attendance totals restored for students.",
      );
    },
    onError: (error) => {
      toast(
        error instanceof Error ? error.message : "Attendance reset failed. Please try again.",
        "error",
      );
    },
  });
  const revoke = useMutation({
    mutationFn: securityService.revokeSession,
    onSuccess: () => void activeSessions.refetch(),
  });
  const revokeAll = useMutation({
    mutationFn: securityService.revokeAllSessions,
    onSuccess: () => void activeSessions.refetch(),
  });
  function createSession(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setSessionError("");
    create.reset();
    const opens = new Date(String(form.get("opens")));
    const closes = new Date(String(form.get("closes")));
    if (!branchId || !Number.isFinite(opens.getTime()) || !Number.isFinite(closes.getTime()) || closes <= opens) {
      setSessionError("Select a chapel branch and a closing time after the opening time.");
      return;
    }
    if (closes.getTime() <= Date.now()) {
      setSessionError("The attendance closing time must be in the future.");
      return;
    }
    create.mutate({
      branch: branchId,
      label: String(form.get("label")),
      attendance_requirement: String(form.get("attendance_requirement")) === "OPTIONAL" ? "OPTIONAL" : "REQUIRED",
      window_opens_at: opens.toISOString(),
      window_closes_at: closes.toISOString(),
    });
  }
  function submitCorrection(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!correction) return;
    const form = new FormData(event.currentTarget);
    correct.mutate({ ...correction, reason: String(form.get("reason")) });
  }
  function submitMemberStatsExclusion() {
    if (!statsResetTarget) return;
    const reason = statsResetReason.trim();
    if (reason.length < 8 || reason.length > 500) return;
    setMemberStatsExclusion.mutate({
      id: statsResetTarget.id,
      excluded: !statsResetTarget.exclude_from_member_stats,
      reason,
    });
  }
  if (!canManageAttendance) return <Navigate to="/access-denied" replace />;

  return (
    <div className="motion-feature admin-operations">
      <PageHeader
        eyebrow={isSuperAdmin ? "Super administration" : "Chapel administration"}
        title="Service control room"
        description={isSuperAdmin
          ? "Open chapel attendance, review outcomes, and manage ChapelFlow security."
          : "Open compulsory or voluntary chapel attendance and review check-in outcomes."}
        actions={
          <Link className="button button--secondary" to="/app/members">
            <UserRound /> Registered students
          </Link>
        }
      />
      {isSuperAdmin && (
      <nav
        className="admin-operations__tabs"
        aria-label="Control room sections"
      >
        {(
          [
            ["attendance", "Attendance", CalendarClock],
            ["audit", "Audit trail", History],
            ["security", "Session security", ShieldCheck],
          ] as const
        ).map(([value, label, Icon]) => (
          <button
            type="button"
            key={value}
            className={tab === value ? "is-active" : ""}
            onClick={() => setTab(value)}
          >
            <Icon />
            {label}
          </button>
        ))}
      </nav>
      )}
      {tab === "attendance" && canManageAttendance && (
        <>
          <section className="admin-operations__grid">
            <form className="panel" onSubmit={createSession}>
              <div className="panel-heading">
                <div>
                  <h2>Start attendance</h2>
                  <p>Times are enforced by the server, not student devices.</p>
                </div>
              </div>
              <label className="field">
                <span>Chapel branch</span>
                <select required value={branchId} onChange={(event) => setSelectedBranch(event.target.value)} disabled={branches.isPending || branches.isError}>
                  <option value="">Select a chapel branch</option>
                  {branches.data?.map((branch) => <option key={branch.id} value={branch.id}>{branch.primary}</option>)}
                </select>
              </label>
              {branches.isError && <ErrorState description={branches.error.message} onRetry={() => void branches.refetch()} />}
              <label className="field">
                <span>Service name</span>
                <input name="label" required placeholder="Sunday worship" />
              </label>
              <label className="field" htmlFor="attendance-requirement">
                <span>Attendance expectation</span>
                <select id="attendance-requirement" name="attendance_requirement" defaultValue="REQUIRED">
                  <option value="REQUIRED">Compulsory — students are expected to attend</option>
                  <option value="OPTIONAL">Voluntary — participation is encouraged</option>
                </select>
              </label>
              <small>Voluntary sessions are recorded but do not create absences or lower compulsory attendance.</small>
              <label className="field">
                <span>Opens</span>
                <input name="opens" type="datetime-local" defaultValue={initialWindow.opens} required />
              </label>
              <label className="field">
                <span>Closes</span>
                <input name="closes" type="datetime-local" defaultValue={initialWindow.closes} required />
              </label>
              <Button type="submit" loading={create.isPending} disabled={!branchId}>
                Start attendance
              </Button>
              {create.isError && <p role="alert">{create.error.message}</p>}
              {sessionError && <p role="alert">{sessionError}</p>}
              {create.isSuccess && (
                <p role="status">
                  {create.variables?.window_opens_at && new Date(create.variables.window_opens_at).getTime() > Date.now()
                    ? "Attendance scheduled. Check-ins will open at the selected start time."
                    : "Attendance session started. Students can now check in."}
                </p>
              )}
            </form>
            <section className="panel">
              <div className="panel-heading">
                <div>
                  <h2>Live sessions</h2>
                  <p>
                    Usher QR codes stop immediately when a session pauses or
                    closes.
                  </p>
                </div>
              </div>
              {sessions.isPending ? (
                <LoadingState label="Loading sessions" />
              ) : sessions.isError ? (
                <ErrorState
                  description={sessions.error.message}
                  onRetry={() => void sessions.refetch()}
                />
              ) : sessions.data.length ? (
                <div className="admin-operations__sessions">
                  {sessions.data.map((session) => {
                    const resetEligible =
                      session.state === "CLOSED" ||
                      !session.is_open ||
                      Boolean(session.window_closes_at && new Date(session.window_closes_at).getTime() <= Date.now());
                    return (
                    <article key={session.id}>
                      <div>
                        <strong>{session.label || "Chapel service"}</strong>
                        <small>{session.attendance_requirement === "OPTIONAL" ? "Voluntary participation" : "Compulsory attendance"}</small>
                        <small>{session.record_count} recorded</small>
                        {session.exclude_from_member_stats && (
                          <small>Excluded from student attendance totals</small>
                        )}
                      </div>
                      <Badge
                        tone={
                          sessionStatus(session) === "open"
                            ? "success"
                            : sessionStatus(session) === "paused"
                              ? "warning"
                              : "neutral"
                        }
                      >
                        {sessionStatus(session)}
                      </Badge>
                      <span>
                        {session.state === "OPEN" && (
                          <Button
                            variant="ghost"
                            icon={<Pause />}
                            disabled={transition.isPending}
                            onClick={() =>
                              transition.mutate({
                                id: session.id,
                                action: "pause",
                              })
                            }
                          >
                            Pause
                          </Button>
                        )}
                        {session.state === "PAUSED" && (
                          <Button
                            variant="ghost"
                            icon={<Play />}
                            disabled={transition.isPending}
                            onClick={() =>
                              transition.mutate({
                                id: session.id,
                                action: "resume",
                              })
                            }
                          >
                            Resume
                          </Button>
                        )}
                        {session.is_open && (
                          <Button
                            variant="danger"
                            icon={<XCircle />}
                            disabled={transition.isPending}
                            onClick={() =>
                              transition.mutate({
                                id: session.id,
                                action: "close",
                              })
                            }
                          >
                            Stop attendance
                          </Button>
                        )}
                      </span>
                      {isSuperAdmin && resetEligible && (
                        <Button
                          variant={session.exclude_from_member_stats ? "secondary" : "danger"}
                          icon={<RotateCcw />}
                          disabled={setMemberStatsExclusion.isPending}
                          onClick={() => {
                            setStatsResetTarget(session);
                            setStatsResetReason("");
                            setMemberStatsExclusion.reset();
                          }}
                        >
                          {session.exclude_from_member_stats ? "Restore totals" : "Reset for everyone"}
                        </Button>
                      )}
                    </article>
                    );
                  })}
                </div>
              ) : (
                <p>No attendance services have been opened.</p>
              )}
              {transition.isError && <p role="alert">{transition.error.message}</p>}
              {transition.isSuccess && <p role="status">
                {transition.variables.action === "close" ? "Attendance stopped. New QR check-ins are blocked."
                  : transition.variables.action === "pause" ? "Attendance paused."
                    : "Attendance resumed."}
              </p>}
            </section>
          </section>
          <section className="table-panel">
            <header>
              <div className="panel-heading">
                <div>
                  <h2>Attendance records</h2>
                  <p>
                    Any correction requires a reason and retains its audit
                    history.
                  </p>
                </div>
              </div>
            </header>
            {records.isPending ? (
              <LoadingState label="Loading attendance records" />
            ) : records.isError ? (
              <ErrorState description={records.error.message} onRetry={() => void records.refetch()} />
            ) : (
              <table>
                <thead>
                  <tr>
                    <th>Student</th>
                    <th>Matric number</th>
                    <th>Status</th>
                    <th>Checked in</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {records.data?.map((record) => (
                    <tr key={record.id}>
                      <td>{record.member_name || (record.member ? "Student" : "Visitor")}</td>
                      <td>{record.matric_no || "—"}</td>
                      <td>
                        <Badge tone="success">{record.status}</Badge>
                      </td>
                      <td>{new Date(record.checked_in_at).toLocaleString()}</td>
                      <td>
                        <Button
                          variant="ghost"
                          onClick={() =>
                            setCorrection({
                              id: record.id,
                              status: record.status,
                            })
                          }
                        >
                          Correct
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
          <section className="table-panel">
            <header>
              <div className="panel-heading">
                <div>
                  <h2>Recent scan outcomes</h2>
                  <p>
                    Tokens are redacted; this shows only safe checkpoint
                    outcomes.
                  </p>
                </div>
              </div>
            </header>
            {attempts.isPending ? (
              <LoadingState label="Loading scan outcomes" />
            ) : attempts.isError ? (
              <ErrorState description={attempts.error.message} onRetry={() => void attempts.refetch()} />
            ) : (
              <table>
                <thead>
                  <tr>
                    <th>Student</th>
                    <th>Matric number</th>
                    <th>Result</th>
                    <th>When</th>
                  </tr>
                </thead>
                <tbody>
                  {attempts.data?.map((attempt) => (
                    <tr key={attempt.id}>
                      <td>{attempt.student_name || (attempt.student ? "Student" : "—")}</td>
                      <td>{attempt.matric_no || "—"}</td>
                      <td>
                        <Badge
                          tone={
                            attempt.result === "recorded"
                              ? "success"
                              : "warning"
                          }
                        >
                          {attempt.result.replaceAll("_", " ")}
                        </Badge>
                      </td>
                      <td>{new Date(attempt.created_at).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        </>
      )}
      <Modal
        open={Boolean(statsResetTarget)}
        title={statsResetTarget?.exclude_from_member_stats ? "Restore attendance totals?" : "Reset attendance for everyone?"}
        description={
          statsResetTarget?.exclude_from_member_stats
            ? "This will include the service in student attendance rates and missed-service counts again."
            : "This removes the selected completed service from every student's attendance rate and missed-service count. The original session and all attendance records remain available to administrators."
        }
        onClose={() => {
          if (!setMemberStatsExclusion.isPending) {
            setStatsResetTarget(null);
            setStatsResetReason("");
            setMemberStatsExclusion.reset();
          }
        }}
        footer={
          <>
            <Button
              variant="secondary"
              disabled={setMemberStatsExclusion.isPending}
              onClick={() => {
                setStatsResetTarget(null);
                setStatsResetReason("");
                setMemberStatsExclusion.reset();
              }}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form="attendance-stats-reset-form"
              variant={statsResetTarget?.exclude_from_member_stats ? "primary" : "danger"}
              loading={setMemberStatsExclusion.isPending}
              disabled={!statsResetTarget || statsResetReason.trim().length < 8 || statsResetReason.trim().length > 500}
            >
              {statsResetTarget?.exclude_from_member_stats ? "Restore for everyone" : "Confirm reset for everyone"}
            </Button>
          </>
        }
      >
        {statsResetTarget && (
          <form
            id="attendance-stats-reset-form"
            className="form-grid"
            onSubmit={(event) => {
              event.preventDefault();
              submitMemberStatsExclusion();
            }}
          >
            <div className="field--full">
              <strong>{statsResetTarget.label || "Chapel service"}</strong>
              <small>
                {statsResetTarget.record_count} attendance records · opened{" "}
                {new Date(statsResetTarget.opened_at).toLocaleString()}
              </small>
            </div>
            <label className="field field--full">
              <span>Reason for this change</span>
              <textarea
                value={statsResetReason}
                onChange={(event) => setStatsResetReason(event.target.value)}
                rows={3}
                maxLength={500}
                minLength={8}
                required
                placeholder="Example: Initial live demonstration before official attendance tracking began."
              />
              <small>
                {statsResetReason.trim().length < 8
                  ? "Enter at least 8 characters to enable confirmation."
                  : `${statsResetReason.trim().length}/500 characters.`}
              </small>
            </label>
            {setMemberStatsExclusion.isError && (
              <p className="form-error" role="alert">{setMemberStatsExclusion.error.message}</p>
            )}
          </form>
        )}
      </Modal>
      {isSuperAdmin && tab === "audit" && (
        <section className="table-panel">
          <header>
            <div className="panel-heading">
              <div>
                <h2>Audit trail</h2>
                <p>Security and administrative actions are append-only.</p>
              </div>
              <Button
                loading={auditExporting}
                disabled={auditExporting}
                onClick={() => {
                  setAuditExporting(true);
                  void securityService.exportAuditPdf()
                    .catch((error) => toast(error instanceof Error ? error.message : "Could not export the audit trail.", "error"))
                    .finally(() => setAuditExporting(false));
                }}
              >
                Export full audit PDF
              </Button>
            </div>
          </header>
          {audit.isPending ? (
            <LoadingState label="Loading audit trail" />
          ) : audit.isError ? (
            <ErrorState
              description={audit.error.message}
              onRetry={() => void audit.refetch()}
            />
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Action</th>
                  <th>Target</th>
                  <th>When</th>
                </tr>
              </thead>
              <tbody>
                {audit.data.map((entry) => (
                  <tr key={entry.id}>
                    <td>
                      <strong>{entry.action.replaceAll("_", " ")}</strong>
                    </td>
                    <td>{entry.resource_type}</td>
                    <td>{new Date(entry.created_at).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      )}
      {isSuperAdmin && tab === "security" && (
        <section className="table-panel">
          <header>
            <div className="panel-heading">
              <div>
                <h2>Active sessions</h2>
                <p>Revoke a device session or terminate all other sessions.</p>
              </div>
              <Button variant="danger" onClick={() => revokeAll.mutate(true)}>
                Log out other devices
              </Button>
            </div>
          </header>
          {activeSessions.isPending ? (
            <LoadingState label="Loading active sessions" />
          ) : activeSessions.isError ? (
            <ErrorState
              description={activeSessions.error.message}
              onRetry={() => void activeSessions.refetch()}
            />
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Last active</th>
                  <th>Device</th>
                  <th>Current</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {activeSessions.data.map((session) => (
                  <tr key={session.id}>
                    <td>{new Date(session.lastActiveAt).toLocaleString()}</td>
                    <td>{session.device}</td>
                    <td>
                      {session.current ? "This device" : "Another device"}
                    </td>
                    <td>
                      {!session.current && (
                        <Button
                          variant="ghost"
                          onClick={() => revoke.mutate(session.id)}
                        >
                          Revoke
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      )}
      {correction && (
        <div className="modal-backdrop">
          <form className="modal" onSubmit={submitCorrection}>
            <header className="modal__header">
              <h2>Correct attendance</h2>
            </header>
            <div className="modal__body">
              <label className="field">
                <span>Status</span>
                <select
                  value={correction.status}
                  onChange={(event) =>
                    setCorrection({ ...correction, status: event.target.value })
                  }
                >
                  <option value="PRESENT">Present</option>
                  <option value="LATE">Late</option>
                  <option value="EXCUSED">Excused</option>
                  <option value="ABSENT">Absent</option>
                </select>
              </label>
              <label className="field">
                <span>Reason</span>
                <textarea name="reason" required maxLength={500} />
              </label>
            </div>
            <footer className="modal__footer">
              <Button
                variant="secondary"
                type="button"
                onClick={() => setCorrection(null)}
              >
                Cancel
              </Button>
              <Button type="submit" loading={correct.isPending}>
                Save correction
              </Button>
            </footer>
          </form>
        </div>
      )}
    </div>
  );
}
