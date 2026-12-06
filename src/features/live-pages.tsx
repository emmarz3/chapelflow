import {
  AlertTriangle,
  BarChart3,
  CalendarDays,
  ClipboardCheck,
  Download,
  FileText,
  Filter,
  ListFilter,
  LockKeyhole,
  MoreHorizontal,
  Pencil,
  Plus,
  Send,
  ShieldCheck,
  UserCheck,
  Users,
  WifiOff,
  Trash2,
} from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
  Field,
  LoadingState,
  Modal,
  PageHeader,
  SearchField,
  useToast,
} from "../components/ui";
import { ApiError } from "../lib/api";
import { downloadPdf } from "../lib/export";
import { BRAND_ASSETS } from "../lib/brand-assets";
import {
  ATTENDANCE_QUEUE_EVENT,
  queueAttendanceCheckIn,
  readPendingAttendance,
} from "../lib/offline-queue";
import {
  analyticsService,
  attendanceService,
  authService,
  dashboardService,
  eventService,
  memberService,
  operationsService,
  privacyService,
  securityService,
  uploadService,
  communityService,
  chapelGroupService,
  queryKeys,
  type ListRow,
  type OperationsModule,
} from "../services/chapelflow";
import type {
  AttendanceRecord,
  EventSummary,
  Member,
  Permission,
} from "../types/domain";
import { hasPermission, useAuth } from "./auth-context";
import { isDjangoBackend } from "../lib/backend";
import { UsherCheckpointQr } from "./usher-attendance";

function message(error: unknown) {
  return error instanceof ApiError || error instanceof Error
    ? error.message
    : "The request could not be completed.";
}

function dateInputValue(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function timeInputValue(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

const academicLevels = ["JUPEB", "100", "200", "300", "400", "500", "600", "POSTGRADUATE"] as const;
const academicLevelLabels: Record<(typeof academicLevels)[number], string> = {
  JUPEB: "JUPEB",
  "100": "100 Level",
  "200": "200 Level",
  "300": "300 Level",
  "400": "400 Level",
  "500": "500 Level",
  "600": "600 Level",
  POSTGRADUATE: "Postgraduate",
};

function academicLevelLabel(level: string) {
  return academicLevelLabels[level as keyof typeof academicLevelLabels] || "No academic level";
}

export function LiveDashboardPage() {
  const { user } = useAuth();
  const query = useQuery({
    queryKey: queryKeys.dashboard(user?.branchId || ""),
    queryFn: async () =>
      (await dashboardService.get(user?.branchId || "", user!.role)).data,
    enabled: Boolean(user),
  });
  const communities = useQuery({
    queryKey: queryKeys.communities(),
    queryFn: async () => (await communityService.mine()).data,
    enabled: Boolean(user?.permissions.includes("community:view")),
  });
  if (query.isPending) return <LoadingState label="Loading dashboard" />;
  if (query.isError)
    return (
      <ErrorState
        description={message(query.error)}
        onRetry={() => void query.refetch()}
      />
    );
  const data = query.data;
  return (
    <>
      <PageHeader
        eyebrow={user?.branchName}
        title={`Welcome back, ${user?.name.split(" ")[0] || "member"}.`}
        description="Live information from your authorized chapel workspace."
        actions={user?.role === "super_admin" ? <div className="button-row">
          <Link className="button button--primary" to="/app/admin/control-room">Start or stop attendance</Link>
          <Link className="button button--secondary" to="/app/admin/accounts">Create institutional account</Link>
        </div> : undefined}
      />
      <div className="metric-grid">
        {data.metrics.map((metric) => (
          <article className="metric-card" key={metric.label}>
            <small>{metric.label}</small>
            <strong>{metric.value}</strong>
            <p className={metric.trend === "down" ? "trend--warning" : ""}>
              {metric.change}
            </p>
          </article>
        ))}
      </div>
      {communities.data && communities.data.length > 0 && (
        <section className="panel dashboard-community-preview">
          <header className="panel-heading">
            <div>
              <h2>My communities</h2>
              <p>Private updates from your unit and fellowship</p>
            </div>
            <Link className="text-link" to="/app/communities">
              View all communities
            </Link>
          </header>
          <div>
            {communities.data.slice(0, 3).map((community) => (
              <Link
                key={community.id}
                to={`/app/communities/${community.slug}`}
              >
                <span>{community.type === "unit" ? "Unit" : "Fellowship"}</span>
                <strong>{community.name}</strong>
                <small>{community.unreadCount ?? 0} unread</small>
              </Link>
            ))}
          </div>
        </section>
      )}
      <section className="panel">
        <header className="panel-heading">
          <div>
            <h2>Attendance trend</h2>
            <p>Authorized summary for the active branch</p>
          </div>
        </header>
        {data.attendanceTrend.length ? (
          <>
            <div
              className="chart-wrap"
              role="img"
              aria-label="Attendance trend for the selected reporting period"
            >
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.attendanceTrend}>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="var(--border)"
                  />
                  <XAxis dataKey="week" />
                  <YAxis />
                  <Tooltip />
                  <Area
                    type="monotone"
                    dataKey="attendance"
                    stroke="var(--purple-500)"
                    fill="var(--purple-100)"
                    strokeWidth={3}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
            <p className="chart-summary">
              <BarChart3 /> The chart is a summary of backend-authorized
              attendance totals and does not expose personal records.
            </p>
          </>
        ) : (
          <EmptyState
            title="No attendance trend yet"
            description="Attendance summaries will appear after sessions are recorded for this reporting period."
          />
        )}
      </section>
    </>
  );
}

export function LiveMembersPage() {
  const { user } = useAuth();
  const canWrite = hasPermission(user, "members:write");
  const [queryText, setQueryText] = useState("");
  const [status, setStatus] = useState("all");
  const [academicLevel, setAcademicLevel] = useState("all");
  const [page, setPage] = useState(1);
  const pageSize = 50;
  const [reportMonth, setReportMonth] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  });
  const [createOpen, setCreateOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [selected, setSelected] = useState<Member | null>(null);
  const toast = useToast();
  const client = useQueryClient();
  const params = {
    search: queryText,
    status: status === "all" ? undefined : status,
    academic_level: academicLevel === "all" ? undefined : academicLevel,
    page,
    pageSize,
  };
  const chapelLeadership = user?.role === "chaplain" || user?.role === "student_chaplain";
  const query = useQuery({
    queryKey: queryKeys.members(params),
    queryFn: () => memberService.list(params),
    enabled: !chapelLeadership,
  });
  const monthlyReport = useQuery({
    queryKey: ["attendance-monthly-report", user?.branchId, reportMonth],
    queryFn: async () => (await attendanceService.monthlyReport(user!.branchId, reportMonth)).data,
    enabled: Boolean(chapelLeadership && user?.branchId && hasPermission(user, "attendance:read")),
  });
  const create = useMutation({
    mutationFn: (payload: Partial<Member>) => memberService.create(payload),
    onSuccess: () => {
      setCreateOpen(false);
      toast("Member created successfully.");
      void client.invalidateQueries({ queryKey: ["members"] });
    },
  });
  const approve = useMutation({
    mutationFn: (memberId: string) => memberService.approve(memberId),
    onSuccess: () => {
      setSelected(null);
      toast("Student registration approved. The account can now sign in.");
      void client.invalidateQueries({ queryKey: ["members"] });
    },
  });
  const reportRows: Member[] = (monthlyReport.data?.students ?? []).map((student) => ({
    id: student.id,
    name: student.name,
    identifier: student.identifier,
    email: student.email,
    programme: student.programme,
    level: student.level,
    department: student.department,
    status: student.status === "ACTIVE" ? "active" : student.status === "PENDING" ? "pending" : "inactive",
    attendanceRate: student.attendance_percentage,
    lastSeen: student.last_seen,
  }));
  const filteredReportRows = reportRows.filter((member) => {
    const needle = queryText.trim().toLowerCase();
    return (!needle || [member.name, member.identifier, member.email, member.programme].some((value) => value.toLowerCase().includes(needle)))
      && (status === "all" || member.status === status)
      && (academicLevel === "all" || member.level === academicLevel);
  });
  const rows = chapelLeadership ? filteredReportRows : query.data?.data ?? [];
  const directoryPending = chapelLeadership ? monthlyReport.isPending : query.isPending;
  const directoryError = chapelLeadership ? monthlyReport.isError : query.isError;
  const directoryErrorMessage = chapelLeadership ? monthlyReport.error : query.error;
  const refetchDirectory = chapelLeadership ? monthlyReport.refetch : query.refetch;
  const memberCount = chapelLeadership ? filteredReportRows.length : query.data?.total ?? 0;
  const currentPage = chapelLeadership ? 1 : query.data?.page ?? page;
  const currentPageSize = chapelLeadership ? pageSize : query.data?.pageSize ?? pageSize;
  const totalPages = Math.max(1, Math.ceil(memberCount / currentPageSize));
  const rangeStart = memberCount === 0 ? 0 : (currentPage - 1) * currentPageSize + 1;
  const rangeEnd = rangeStart + rows.length - 1;
  const reportStudent = selected && monthlyReport.data?.students.find((student) => student.id === selected.id);
  const groupedRows = rows.reduce<Record<string, Member[]>>((groups, member) => {
    const level = member.level || "";
    const group = level || "UNASSIGNED";
    (groups[group] ||= []).push(member);
    return groups;
  }, {});
  const levelOrder = [...academicLevels, "UNASSIGNED"];
  const visibleGroups = Object.entries(groupedRows).sort(
    ([left], [right]) => levelOrder.indexOf(left as (typeof levelOrder)[number]) - levelOrder.indexOf(right as (typeof levelOrder)[number]),
  );
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const name = String(values.get("name"));
    create.mutate({
      name,
      email: String(values.get("email")),
      identifier: String(values.get("identifier")),
      programme: String(values.get("programme") || ""),
      level: String(values.get("level") || ""),
      department: String(values.get("department") || ""),
      status: "active",
    });
  }
  async function exportMembers() {
    setExporting(true);
    try {
      if (isDjangoBackend) {
        await memberService.exportPdf({ search: queryText, status: params.status, academic_level: params.academic_level });
      } else {
        await downloadPdf("chapelflow-members.pdf", rows as unknown as Record<string, unknown>[], { title: "Member directory" });
      }
    } catch (error) {
      toast(message(error), "error");
    } finally {
      setExporting(false);
    }
  }
  return (
    <>
      <PageHeader
        eyebrow="Membership"
        title="Member directory"
        description="Records are scoped by the backend to your active branch and permissions."
        actions={
          <>
            <Button
              variant="secondary"
              icon={<Download />}
              disabled={!rows.length}
              loading={exporting}
              onClick={() => void exportMembers()}
            >
              Download all members PDF
            </Button>
            {canWrite && !isDjangoBackend && (
              <Button icon={<Plus />} onClick={() => setCreateOpen(true)}>
                Add member
              </Button>
            )}
          </>
        }
      />
      {chapelLeadership && (
        <section className="attendance-monthly-tools" aria-label="Monthly attendance report">
          <div className="attendance-monthly-tools__intro">
            <img src={BRAND_ASSETS.institutionLogo} alt="Chrisland University Chapel logo" />
            <div><p className="eyebrow">Chrisland University Chapel</p><h2>Monthly attendance</h2><p>Official compulsory attendance and voluntary chapel participation, reported separately.</p></div>
          </div>
          <label className="field"><span>Report month</span><input type="month" value={reportMonth} onChange={(event) => { if (event.target.value) setReportMonth(event.target.value); }} /></label>
          {monthlyReport.data && (
            <div className="metric-grid attendance-monthly-metrics">
              <article className="metric-card"><small>Compulsory sessions</small><strong>{monthlyReport.data.compulsory_session_count}</strong><p>Official attendance denominator</p></article>
              <article className="metric-card"><small>Voluntary events</small><strong>{monthlyReport.data.voluntary_session_count}</strong><p>Participation opportunities</p></article>
              <article className="metric-card"><small>Voluntary check-ins</small><strong>{monthlyReport.data.voluntary_check_ins}</strong><p>Actual optional participation records</p></article>
            </div>
          )}
          <div className="attendance-monthly-tools__actions">
            <span>{monthlyReport.data?.services.length ?? 0} completed services · {monthlyReport.data?.sunday_absentees.length ?? 0} students missed a Sunday service</span>
            <Button
              variant="secondary"
              icon={<Download />}
              disabled={!monthlyReport.data?.sunday_absentees.length}
              onClick={() => {
                const report = monthlyReport.data;
                if (!report) return;
                const absentRows = report.sunday_absentees.flatMap((student) => student.missed_sunday_services.map((date) => ({
                  name: student.name,
                  student_id: student.identifier,
                  academic_level: academicLevelLabel(student.level),
                  programme: student.programme,
                  email: student.email,
                  phone: student.phone,
                  missed_service_date: date,
                  monthly_attendance: student.attendance_percentage == null ? "Not available" : `${student.attendance_percentage}%`,
                })));
                void downloadPdf(
                  `chrisland-chapel-sunday-absentees-${report.month}.pdf`,
                  absentRows,
                  {
                    title: `Sunday service absentees · ${report.month}`,
                    subtitle: `${absentRows.length} missed-service records`,
                    columns: [
                    { key: "name", label: "Student name" },
                    { key: "student_id", label: "Student ID" },
                    { key: "academic_level", label: "Academic level" },
                    { key: "programme", label: "Programme" },
                    { key: "email", label: "Email" },
                    { key: "phone", label: "Phone" },
                    { key: "missed_service_date", label: "Missed Sunday service" },
                    { key: "monthly_attendance", label: "Monthly attendance" },
                    ],
                  },
                );
              }}
            >Download Sunday absentees PDF</Button>
          </div>
          {!!monthlyReport.data?.sunday_absentees.length && (
            <div className="attendance-absence-list">
              <h3>Students who missed a compulsory Sunday service</h3>
              <div className="attendance-absence-list__scroll">
                <table>
                  <thead><tr><th>Student</th><th>Level</th><th>Missed service dates</th><th>Monthly attendance</th></tr></thead>
                  <tbody>{monthlyReport.data.sunday_absentees.map((student) => (
                    <tr key={student.id}>
                      <td><strong>{student.name}</strong><small>{student.identifier}</small></td>
                      <td>{academicLevelLabel(student.level)}</td>
                      <td>{student.missed_sunday_services.map((date) => new Date(`${date}T12:00:00`).toLocaleDateString("en-NG", { day: "numeric", month: "short" })).join(", ")}</td>
                      <td>{student.attendance_percentage == null ? "Not available" : `${student.attendance_percentage}%`}</td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            </div>
          )}
          {!!monthlyReport.data?.voluntary_events.length && (
            <div className="attendance-absence-list">
              <h3>Voluntary participation by event</h3>
              <p>Attendance is counted as engagement only. Students who did not attend optional events are not listed as absentees.</p>
              <div className="attendance-absence-list__scroll">
                <table>
                  <thead><tr><th>Event</th><th>Date</th><th>Check-ins</th><th>Student attendees</th></tr></thead>
                  <tbody>{monthlyReport.data.voluntary_events.map((event) => (
                    <tr key={event.id}>
                      <td><strong>{event.title}</strong></td>
                      <td>{new Date(`${event.date}T12:00:00`).toLocaleDateString("en-NG", { day: "numeric", month: "short" })}</td>
                      <td>{event.check_ins}</td>
                      <td>
                        <details>
                          <summary>View {event.attendees.length} students</summary>
                          {event.attendees.length ? (
                            <ul>{event.attendees.map((attendee) => (
                              <li key={attendee.id}>{attendee.name}{attendee.identifier ? ` · ${attendee.identifier}` : ""} — {attendee.status.toLowerCase()}</li>
                            ))}</ul>
                          ) : <span>No student check-ins recorded.</span>}
                        </details>
                      </td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            </div>
          )}
          {!!monthlyReport.data?.voluntary_participation_trend.length && (
            <div className="attendance-absence-list">
              <h3>Voluntary participation over time</h3>
              <p>Daily check-ins across optional chapel activities in the selected month.</p>
              <div className="attendance-absence-list__scroll">
                <table>
                  <thead><tr><th>Date</th><th>Voluntary check-ins</th></tr></thead>
                  <tbody>{monthlyReport.data.voluntary_participation_trend.map((day) => (
                    <tr key={day.date}>
                      <td>{new Date(`${day.date}T12:00:00`).toLocaleDateString("en-NG", { day: "numeric", month: "short" })}</td>
                      <td>{day.check_ins}</td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      )}
      <div className="filter-bar">
        <SearchField
          value={queryText}
          onChange={(value) => {
            setQueryText(value);
            setPage(1);
          }}
          placeholder="Search name, student ID, email, or phone"
        />
        <label>
          <ListFilter />
          <select
            aria-label="Academic level"
            value={academicLevel}
            onChange={(event) => {
              setAcademicLevel(event.target.value);
              setPage(1);
            }}
          >
            <option value="all">All academic levels</option>
            {academicLevels.map((level) => (
              <option key={level} value={level}>{academicLevelLabels[level]}</option>
            ))}
          </select>
        </label>
        <label>
          <ListFilter />
          <select
            aria-label="Member status"
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              setPage(1);
            }}
          >
            <option value="all">All statuses</option>
            <option value="pending">Pending approval</option>
            <option value="active">Active</option>
            {!isDjangoBackend && <option value="follow_up">Follow-up</option>}
            <option value="inactive">Inactive</option>
          </select>
        </label>
        <span>{memberCount.toLocaleString("en-NG")} total members</span>
      </div>
      {directoryPending ? (
        <LoadingState />
      ) : directoryError ? (
        <ErrorState
          description={message(directoryErrorMessage)}
          onRetry={() => void refetchDirectory()}
        />
      ) : (
        <section className="table-panel">
          <table>
            <caption className="sr-only">Members in the active branch</caption>
            <thead>
              <tr>
                <th>Member</th>
                <th>Programme</th>
                <th>Team</th>
                <th>Status</th>
                <th>Attendance</th>
                <th>Last seen</th>
                <th>
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {visibleGroups.flatMap(([level, members]) => [
                <tr key={`level-${level}`} className="table-group-heading">
                  <th colSpan={7} scope="rowgroup">
                    {level === "UNASSIGNED" ? "No academic level" : academicLevelLabel(level)}
                    <small> · {members.length} {members.length === 1 ? "student" : "students"}</small>
                  </th>
                </tr>,
                ...members.map((member) => (
                <tr key={member.id} onClick={() => setSelected(member)}>
                  <td>
                    <span className="table-avatar">
                      {member.name
                        .split(" ")
                        .map((part) => part[0])
                        .join("")
                        .slice(0, 2)}
                    </span>
                    <span>
                      <strong>{member.name}</strong>
                      <small>{member.identifier}</small>
                    </span>
                  </td>
                  <td>
                    <strong>{member.programme}</strong>
                    <small>{member.level ? academicLevelLabel(member.level) : "No academic level"}</small>
                  </td>
                  <td>{member.department || "Not assigned"}</td>
                  <td>
                    <Badge
                      tone={
                        member.status === "active"
                          ? "success"
                          : member.status === "pending"
                            ? "warning"
                            : member.status === "follow_up"
                              ? "warning"
                              : "neutral"
                      }
                    >
                      {member.status.replace("_", " ")}
                    </Badge>
                  </td>
                  <td>
                    {member.attendanceRate == null
                      ? "Not available"
                      : `${member.attendanceRate}%`}
                  </td>
                  <td>{member.lastSeen ? new Date(member.lastSeen).toLocaleDateString("en-NG", { timeZone: "Africa/Lagos" }) : "No attendance"}</td>
                  <td>
                    <button
                      className="icon-button"
                      aria-label={`Open ${member.name}`}
                      onClick={() => setSelected(member)}
                    >
                      <MoreHorizontal />
                    </button>
                  </td>
                </tr>
                )),
              ])}
            </tbody>
          </table>
          {!rows.length && (
            <EmptyState
              icon={<Users />}
              title="No member records found"
              description="Adjust the filters or add the first authorized member record."
            />
          )}
        </section>
      )}
      {!chapelLeadership && !directoryPending && !directoryError && memberCount > 0 && (
        <nav className="member-pagination" aria-label="Member directory pagination">
          <span aria-live="polite">
            Showing {rangeStart.toLocaleString("en-NG")}–{rangeEnd.toLocaleString("en-NG")} of {memberCount.toLocaleString("en-NG")} members
          </span>
          <div className="member-pagination__actions">
            <Button
              variant="secondary"
              disabled={currentPage <= 1 || query.isFetching}
              onClick={() => setPage((current) => Math.max(1, current - 1))}
            >
              Previous
            </Button>
            <span>Page {currentPage} of {totalPages}</span>
            <Button
              variant="secondary"
              disabled={currentPage >= totalPages || query.isFetching}
              onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
            >
              Next
            </Button>
          </div>
        </nav>
      )}
      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected?.name || "Member"}
        description={selected?.identifier}
        footer={
          selected?.status === "pending" && canWrite && !isDjangoBackend ? (
            <>
              <Button variant="ghost" onClick={() => setSelected(null)}>
                Review later
              </Button>
              <Button
                loading={approve.isPending}
                onClick={() => selected && approve.mutate(selected.id)}
              >
                Approve student account
              </Button>
            </>
          ) : undefined
        }
      >
        <div className="detail-grid">
          <div>
            <small>Email</small>
            <strong>{selected?.email}</strong>
          </div>
          <div>
            <small>Programme</small>
            <strong>{selected?.programme || "Not provided"}</strong>
          </div>
          <div>
            <small>Attendance rate</small>
            <strong>
              {selected?.attendanceRate == null
                ? "Not available"
                : `${selected.attendanceRate}%`}
            </strong>
          </div>
          <div>
            <small>Status</small>
            <strong>{selected?.status.replace("_", " ")}</strong>
          </div>
        </div>
        {chapelLeadership && reportStudent && (
          <section className="member-service-attendance">
            <h3>Attendance by service · {reportMonth}</h3>
            <div className="detail-grid">
              <div><small>Compulsory attendance</small><strong>{reportStudent.attended_services} of {reportStudent.total_services} · {reportStudent.attendance_percentage == null ? "—" : `${reportStudent.attendance_percentage}%`}</strong></div>
              <div><small>Voluntary participation</small><strong>{reportStudent.voluntary_sessions_attended} events attended</strong></div>
              <div><small>Total chapel participation</small><strong>{reportStudent.total_recorded_participation} sessions</strong></div>
            </div>
            {!monthlyReport.data?.services.length ? <p>No completed services were recorded this month.</p> : monthlyReport.data.services.map((service) => {
              const serviceStatus = reportStudent.service_attendance[service.id];
              const optional = service.attendance_requirement === "OPTIONAL";
              const attended = serviceStatus === "PRESENT" || serviceStatus === "LATE";
              const label = optional
                ? attended ? (serviceStatus === "LATE" ? "Voluntary participation · late" : "Voluntary participation") : "Not attended — optional"
                : serviceStatus ? serviceStatus.toLowerCase() : "absent";
              const tone = attended ? "success" : serviceStatus === "EXCUSED" ? "neutral" : optional ? "neutral" : "warning";
              return <div key={service.id}><span>{new Date(`${service.date}T12:00:00`).toLocaleDateString("en-NG", { day: "numeric", month: "short" })} · {service.title}{service.is_sunday ? " (Sunday)" : ""}<small>{optional ? "Voluntary" : "Compulsory"}</small></span><Badge tone={tone}>{label}</Badge></div>;
            })}
          </section>
        )}
        {approve.isError && (
          <div className="form-error" role="alert">
            {message(approve.error)}
          </div>
        )}
      </Modal>
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Add member"
        description="The backend will validate branch scope, duplicates, and allowed fields."
        footer={
          <>
            <Button variant="ghost" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="live-member-form"
              loading={create.isPending}
            >
              Create member
            </Button>
          </>
        }
      >
        <form id="live-member-form" className="form-grid" onSubmit={submit}>
          <Field name="name" label="Full name" required />
          <Field name="email" label="Email address" type="email" required />
          <Field name="identifier" label="Matric number or staff ID" required />
          <Field name="programme" label="Programme" />
          <Field name="level" label="Academic level" />
          <Field name="department" label="Service team" />
          {create.isError && (
            <div className="form-error field--full" role="alert">
              {message(create.error)}
            </div>
          )}
        </form>
      </Modal>
    </>
  );
}

function isSundaySession(session: { startsAt: string }) {
  const startsAt = new Date(session.startsAt);
  return !Number.isNaN(startsAt.getTime()) &&
    new Intl.DateTimeFormat("en", {
      weekday: "long",
      timeZone: "Africa/Lagos",
    }).format(startsAt) === "Sunday";
}

function SundayAttendanceReport({ branchId }: { branchId: string }) {
  const { user } = useAuth();
  const [selectedSessionId, setSelectedSessionId] = useState("");
  const sessions = useQuery({
    queryKey: ["attendance-sunday-sessions", branchId],
    queryFn: async () => (await attendanceService.sessions(branchId)).data,
    enabled: Boolean(branchId && hasPermission(user, "attendance:read")),
  });
  const sundaySessions = (sessions.data ?? [])
    .filter(isSundaySession)
    .sort((left, right) => right.startsAt.localeCompare(left.startsAt));
  const activeSessionId = sundaySessions.some((session) => session.id === selectedSessionId)
    ? selectedSessionId
    : sundaySessions[0]?.id ?? "";
  const records = useQuery({
    queryKey: ["attendance-sunday-records", activeSessionId],
    queryFn: async () =>
      (await attendanceService.records(activeSessionId, branchId)).data,
    enabled: Boolean(activeSessionId && branchId),
  });
  const presentByLevel = new Map<string, Map<string, AttendanceRecord>>();
  for (const record of records.data ?? []) {
    if (record.isVisitor || (record.status !== "present" && record.status !== "late")) continue;
    const level = record.level || "UNASSIGNED";
    const students = presentByLevel.get(level) ?? new Map<string, AttendanceRecord>();
    students.set(record.identifier || record.memberName, record);
    presentByLevel.set(level, students);
  }
  const levelOrder = [...academicLevels, "UNASSIGNED"];
  const groups = [...presentByLevel.entries()].sort(
    ([left], [right]) => levelOrder.indexOf(left as (typeof levelOrder)[number]) - levelOrder.indexOf(right as (typeof levelOrder)[number]),
  );
  const totalPresent = groups.reduce((sum, [, students]) => sum + students.size, 0);

  return (
    <section className="table-panel attendance-sunday-report">
      <header className="panel-heading">
        <div>
          <p className="eyebrow">Attendance report</p>
          <h2>Sunday attendance by level</h2>
          <p>See the students recorded present or late for each Sunday service.</p>
        </div>
        <label className="field">
          <span>Sunday service</span>
          <select
            aria-label="Sunday attendance service"
            value={activeSessionId}
            onChange={(event) => setSelectedSessionId(event.target.value)}
            disabled={!sundaySessions.length}
          >
            {sundaySessions.map((session) => (
              <option key={session.id} value={session.id}>
                {new Date(session.startsAt).toLocaleDateString("en-NG", {
                  weekday: "long",
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                  timeZone: "Africa/Lagos",
                })} · {session.title}
              </option>
            ))}
          </select>
        </label>
      </header>
      {sessions.isPending ? (
        <LoadingState label="Loading Sunday attendance sessions" />
      ) : sessions.isError ? (
        <ErrorState description={message(sessions.error)} onRetry={() => void sessions.refetch()} />
      ) : !sundaySessions.length ? (
        <EmptyState icon={<CalendarDays />} title="No Sunday sessions found" description="Sunday attendance totals will appear after a Sunday service session has been recorded." />
      ) : records.isPending ? (
        <LoadingState label="Loading Sunday attendance" />
      ) : records.isError ? (
        <ErrorState description={message(records.error)} onRetry={() => void records.refetch()} />
      ) : (
        <>
          <div className="attendance-livebar">
            <div><strong>{totalPresent}</strong><small>Total students present</small></div>
            <div><strong>{groups.length}</strong><small>Academic levels represented</small></div>
          </div>
          {totalPresent > 0 && <table>
            <caption className="sr-only">Students attending the selected Sunday service, grouped by academic level</caption>
            <thead><tr><th>Student</th><th>Level</th><th>Check-in time</th></tr></thead>
            <tbody>
              {groups.flatMap(([level, students]) => [
                <tr key={`sunday-level-${level}`} className="table-group-heading">
                  <th colSpan={3} scope="rowgroup">
                    {level === "UNASSIGNED" ? "No academic level" : academicLevelLabel(level)}
                    <small> · {students.size} {students.size === 1 ? "student" : "students"}</small>
                  </th>
                </tr>,
                ...[...students.values()]
                  .sort((left, right) => left.memberName.localeCompare(right.memberName))
                  .map((record) => (
                    <tr key={record.id}>
                      <td><strong>{record.memberName}</strong></td>
                      <td>{level === "UNASSIGNED" ? "No academic level" : academicLevelLabel(level)}</td>
                      <td>{record.time || "—"}</td>
                    </tr>
                  )),
              ])}
            </tbody>
          </table>}
          {!totalPresent && <EmptyState icon={<ClipboardCheck />} title="No student attendance recorded" description="This Sunday service has no present or late student records yet." />}
        </>
      )}
    </section>
  );
}

export function LiveAttendancePage() {
  const { user } = useAuth();
  const branchId = user?.branchId ?? "";
  const canManage = hasPermission(user, "attendance:write");
  const [manualOpen, setManualOpen] = useState(false);
  const [sessionOpen, setSessionOpen] = useState(false);
  const [showSessionList, setShowSessionList] = useState(false);
  const [editSessionOpen, setEditSessionOpen] = useState(false);
  const [deleteSessionOpen, setDeleteSessionOpen] = useState(false);
  const [closeConfirmOpen, setCloseConfirmOpen] = useState(false);
  const [correction, setCorrection] = useState<AttendanceRecord | null>(null);
  const [pendingCount, setPendingCount] = useState(
    () => readPendingAttendance().length,
  );
  const toast = useToast();
  const client = useQueryClient();
  const query = useQuery({
    queryKey: queryKeys.attendance("current", branchId),
    queryFn: async () => (await attendanceService.current(branchId)).data,
    enabled: Boolean(branchId),
  });
  const scheduled = useQuery({
    queryKey: ["attendance-sessions", branchId],
    queryFn: async () => (await attendanceService.sessions(branchId)).data,
    enabled: hasPermission(user, "attendance:read") && Boolean(branchId),
  });
  const currentSessionId = query.data?.session?.id || "";
  const sessionRecords = useQuery({
    queryKey: ["attendance-records", currentSessionId],
    queryFn: async () => (await attendanceService.records(currentSessionId, branchId)).data,
    enabled: Boolean(currentSessionId && branchId),
    refetchInterval: 5_000,
    refetchOnWindowFocus: true,
  });
  const manual = useMutation({
    mutationFn: ({
      sessionId,
      identifier,
      branchId,
    }: {
      sessionId: string;
      identifier: string;
      branchId: string;
    }) =>
      attendanceService.manual({
        sessionId,
        identifier,
        branchId,
      }),
    onSuccess: () => {
      setManualOpen(false);
      toast("Attendance recorded with an audit reference.");
      void client.invalidateQueries({ queryKey: ["attendance"] });
      void client.invalidateQueries({ queryKey: ["attendance-records", currentSessionId] });
    },
  });
  const createSession = useMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      attendanceService.createSession({ ...payload, branchId }),
    onSuccess: () => {
      setSessionOpen(false);
      setShowSessionList(false);
      toast("Attendance session created.");
      void client.invalidateQueries({ queryKey: ["attendance"] });
      void client.invalidateQueries({ queryKey: ["attendance-sessions"] });
    },
  });
  const closeSession = useMutation({
    mutationFn: () => attendanceService.closeSession(query.data!.session!.id),
    onSuccess: () => {
      setCloseConfirmOpen(false);
      toast("Attendance session closed. New scans are now blocked.");
      void client.invalidateQueries({ queryKey: ["attendance"] });
      void client.invalidateQueries({ queryKey: ["attendance-sessions"] });
      void client.invalidateQueries({ queryKey: ["usher-checkpoint"] });
    },
  });
  const updateSession = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Record<string, unknown> }) =>
      attendanceService.updateSession(id, payload),
    onSuccess: () => {
      setEditSessionOpen(false);
      toast("Attendance session updated.");
      void client.invalidateQueries({ queryKey: ["attendance"] });
      void client.invalidateQueries({ queryKey: ["attendance-sessions"] });
      void client.invalidateQueries({ queryKey: ["usher-checkpoint"] });
    },
  });
  const deleteSession = useMutation({
    mutationFn: attendanceService.deleteSession,
    onSuccess: () => {
      setDeleteSessionOpen(false);
      setShowSessionList(true);
      toast("Attendance session deleted.");
      void client.invalidateQueries({ queryKey: ["attendance"] });
      void client.invalidateQueries({ queryKey: ["attendance-sessions"] });
      void client.invalidateQueries({ queryKey: ["usher-checkpoint"] });
    },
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
    }) => attendanceService.correct(id, { status, reason }),
    onSuccess: () => {
      setCorrection(null);
      toast("Attendance correction saved with an audit reference.");
      void client.invalidateQueries({ queryKey: ["attendance"] });
      void client.invalidateQueries({ queryKey: ["attendance-records", currentSessionId] });
    },
  });
  useEffect(() => {
    const updatePendingCount = () =>
      setPendingCount(readPendingAttendance().length);
    window.addEventListener(ATTENDANCE_QUEUE_EVENT, updatePendingCount);
    return () =>
      window.removeEventListener(ATTENDANCE_QUEUE_EVENT, updatePendingCount);
  }, []);
  if (!branchId)
    return (
      <>
        <PageHeader eyebrow="Attendance" title="Attendance sessions" description="Attendance sessions are scoped to your chapel branch." />
        <section className="panel"><p className="empty-copy">This account has no chapel branch assigned. Ask an administrator to assign a branch before managing attendance.</p></section>
      </>
    );
  if (query.isPending)
    return <LoadingState label="Loading attendance sessions" />;
  if (query.isError)
    return <ErrorState description={message(query.error)} onRetry={() => void query.refetch()} />;
  if (showSessionList || !query.data.session)
    return (
      <>
        <PageHeader
          eyebrow="Attendance"
          title="Attendance sessions"
          description="Create attendance windows for this branch. Sessions open when created; their time window determines when they are current."
          actions={canManage && <Button icon={<Plus />} onClick={() => setSessionOpen(true)}>Create session</Button>}
        />
        <SundayAttendanceReport branchId={branchId} />
        <section className="table-panel">
          <header className="panel-heading"><div><h2>Attendance sessions</h2><p>Students use their attendance pass; ushers use the checkpoint scanner.</p></div></header>
          {scheduled.isPending ? <LoadingState label="Loading attendance sessions" /> : scheduled.isError ? (
            <ErrorState description={message(scheduled.error)} onRetry={() => void scheduled.refetch()} />
          ) : scheduled.data.length ? (
            <table><thead><tr><th>Service</th><th>Venue</th><th>Check-in window</th><th>Status</th></tr></thead><tbody>
              {scheduled.data.map((item) => <tr key={item.id}><td><strong>{item.title}</strong></td><td>{item.venue || "—"}</td><td>{new Date(item.startsAt).toLocaleString()} – {item.endsAt ? new Date(item.endsAt).toLocaleTimeString() : "No closing time"}</td><td><Badge tone={item.status === "active" ? "success" : "neutral"}>{item.status}</Badge></td></tr>)}
            </tbody></table>
          ) : <EmptyState icon={<CalendarDays />} title="No attendance sessions" description="Create a session for your next chapel service." />}
        </section>
        <SessionModal open={sessionOpen} loading={createSession.isPending} error={createSession.error} onClose={() => setSessionOpen(false)} onSubmit={(payload) => createSession.mutate(payload)} />
      </>
    );
  const { session, records } = query.data;
  if (!session) return null;
  const visibleRecords = sessionRecords.data ?? records;
  const presentCount = visibleRecords.filter((record) => record.status === "present" || record.status === "late").length;
  const lateCount = visibleRecords.filter((record) => record.status === "late").length;
  const manualCount = visibleRecords.filter((record) => record.method === "manual").length;
  const deleteAllowed = sessionRecords.isSuccess && visibleRecords.length === 0;
  const editingInitialValues = {
    title: session.title,
    venue: session.venue,
    date: dateInputValue(session.opensAt),
    opensAt: timeInputValue(session.opensAt),
    closesAt: session.closesAt ? timeInputValue(session.closesAt) : "",
  };
  function manualSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const identifier = String(
      new FormData(event.currentTarget).get("identifier"),
    ).trim();
    if (!navigator.onLine) {
      if (!currentSessionId) {
        toast("No active session is available to queue this check-in.", "error");
        return;
      }
      const queued = queueAttendanceCheckIn({
        sessionId: currentSessionId,
        branchId,
        memberIdentifier: identifier,
        method: "manual",
      });
      if (queued) {
        setManualOpen(false);
        toast("Check-in saved on this device and queued to sync when online.");
      } else {
        toast("This check-in is already waiting to sync.", "error");
      }
      return;
    }
    manual.mutate({ sessionId: session.id, identifier, branchId });
  }
  return (
    <>
      <PageHeader
        eyebrow="Attendance"
        title={session.title}
        description={`${session.status} session${session.venue ? ` · ${session.venue}` : ""} · ${new Date(session.opensAt).toLocaleString()}`}
        actions={
          <>
            {canManage && (
              <>
                <Button icon={<Plus />} onClick={() => setManualOpen(true)}>
                  Manual entry
                </Button>
                <Button variant="danger" loading={closeSession.isPending} onClick={() => setCloseConfirmOpen(true)}>
                  Close session
                </Button>
                <details className="attendance-session-menu">
                  <summary aria-label="Session actions"><MoreHorizontal /></summary>
                  <div className="attendance-session-menu__items">
                    <button type="button" onClick={() => setEditSessionOpen(true)}><Pencil /> Edit session</button>
                    <button type="button" className="danger" disabled={!deleteAllowed} onClick={() => setDeleteSessionOpen(true)}><Trash2 /> Delete session</button>
                    {!deleteAllowed && <small>{sessionRecords.isPending || sessionRecords.isError ? "Checking records before allowing deletion." : "Delete is disabled because this session has attendance records."}</small>}
                  </div>
                </details>
              </>
            )}
          </>
        }
      />
      <SundayAttendanceReport branchId={branchId} />
      {isDjangoBackend && user?.role === "attendance_usher" && <UsherCheckpointQr compact expectedSessionId={session.id} />}
      <div className="attendance-livebar">
        <div>
          <span className="live-pulse" />
          <div>
            <strong>Check-in is {session.status}</strong>
            <small>
              Closes {session.closesAt ? new Date(session.closesAt).toLocaleTimeString() : "not set"}
            </small>
          </div>
        </div>
        <div>
          <strong>{sessionRecords.isSuccess ? presentCount : session.count}</strong>
          <small>Total present</small>
        </div>
        <div>
          <strong>{sessionRecords.isSuccess ? lateCount : session.lateCount}</strong>
          <small>Late arrivals</small>
        </div>
        <div>
          <strong>{sessionRecords.isSuccess ? manualCount : session.manualCount}</strong>
          <small>Manual entries</small>
        </div>
      </div>
      {pendingCount > 0 && (
        <div className="insight-note">
          <WifiOff />
          <div>
            <strong>{pendingCount} pending offline check-ins</strong>
            <p>
              These records remain on this device until a safe backend
              reconciliation succeeds. Duplicate identifiers are blocked
              locally.
            </p>
          </div>
        </div>
      )}
      <section className="table-panel attendance-table">
        <header>
          <div className="panel-heading">
            <div>
              <h2>Attendance records</h2>
              <p>Attendance records refresh automatically every few seconds.</p>
            </div>
          </div>
        </header>
        <table>
          <thead>
            <tr>
              <th>Member</th>
              <th>Time</th>
              <th>Method</th>
              <th>Result</th>
              <th>Reference</th>
              {canManage && <th>Action</th>}
            </tr>
          </thead>
          <tbody>
            {visibleRecords.map((record) => (
              <tr key={record.id}>
                <td>
                  <strong>{record.memberName}</strong>
                  <small>{record.identifier}</small>
                </td>
                <td>{record.time}</td>
                <td>{record.method}</td>
                <td>
                  <Badge
                    tone={record.status === "duplicate" ? "warning" : "success"}
                  >
                    {record.status}
                  </Badge>
                </td>
                <td>{record.id}</td>
                {canManage && (
                  <td>
                    <Button
                      variant="ghost"
                      onClick={() => setCorrection(record)}
                    >
                      Correct
                    </Button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
        {!visibleRecords.length && (
          <EmptyState
            icon={<ClipboardCheck />}
            title="No one has checked in yet"
            description="Records will appear here after a student scans an usher checkpoint."
          />
        )}
      </section>
      {sessionRecords.isError && <p className="form-error" role="alert">{message(sessionRecords.error)}</p>}
      <Modal
        open={closeConfirmOpen}
        onClose={() => setCloseConfirmOpen(false)}
        title="Close attendance session?"
        description="Existing attendance records remain available, but all usher devices will be blocked from recording new scans."
        footer={
          <>
            <Button variant="ghost" onClick={() => setCloseConfirmOpen(false)}>
              Keep session active
            </Button>
            <Button
              variant="danger"
              loading={closeSession.isPending}
              onClick={() => closeSession.mutate()}
            >
              Close attendance
            </Button>
          </>
        }
      >
        {closeSession.isError && (
          <div className="form-error" role="alert">
            {message(closeSession.error)}
          </div>
        )}
      </Modal>
      <Modal
        open={manualOpen}
        onClose={() => setManualOpen(false)}
        title="Manual attendance entry"
        description="Look up a member by email. The backend records the actor and time."
        footer={
          <>
            <Button variant="ghost" onClick={() => setManualOpen(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="manual-checkin"
              loading={manual.isPending}
            >
              Record check-in
            </Button>
          </>
        }
      >
        <form id="manual-checkin" onSubmit={manualSubmit} className="form-grid">
          <Field
            className="field--full"
            name="identifier"
            label="Member email"
            required
          />
          {manual.isError && (
            <div className="form-error field--full">
              {message(manual.error)}
            </div>
          )}
        </form>
      </Modal>
      <CorrectionModal
        record={correction}
        loading={correct.isPending}
        error={correct.error}
        onClose={() => setCorrection(null)}
        onSubmit={(status, reason) =>
          correction && correct.mutate({ id: correction.id, status, reason })
        }
      />
      <SessionModal
        open={sessionOpen}
        loading={createSession.isPending}
        error={createSession.error}
        onClose={() => setSessionOpen(false)}
        onSubmit={(payload) => createSession.mutate(payload)}
      />
      <SessionModal
        open={editSessionOpen}
        loading={updateSession.isPending}
        error={updateSession.error}
        title="Edit attendance session"
        submitLabel="Save changes"
        initialValues={editingInitialValues}
        onClose={() => setEditSessionOpen(false)}
        onSubmit={(payload) => updateSession.mutate({ id: session.id, payload })}
      />
      <Modal
        open={deleteSessionOpen}
        onClose={() => setDeleteSessionOpen(false)}
        title="Delete attendance session?"
        description="This permanently deletes the session. Sessions with attendance records cannot be deleted here."
        footer={<><Button variant="ghost" onClick={() => setDeleteSessionOpen(false)}>Cancel</Button><Button variant="danger" loading={deleteSession.isPending} disabled={!deleteAllowed} onClick={() => deleteSession.mutate(session.id)}>Delete session</Button></>}
      >
        {deleteSession.isError && <p className="form-error" role="alert">{message(deleteSession.error)}</p>}
      </Modal>
    </>
  );
}

function CorrectionModal({
  record,
  loading,
  error,
  onClose,
  onSubmit,
}: {
  record: AttendanceRecord | null;
  loading: boolean;
  error: unknown;
  onClose: () => void;
  onSubmit: (status: string, reason: string) => void;
}) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    onSubmit(String(data.get("status")), String(data.get("reason")));
  }
  return (
    <Modal
      open={Boolean(record)}
      onClose={onClose}
      title="Correct attendance record"
      description={`${record?.memberName || ""} · ${record?.id || ""}`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="correction-form" loading={loading}>
            Save correction
          </Button>
        </>
      }
    >
      <form id="correction-form" className="form-grid" onSubmit={submit}>
        <label className="field">
          <span>Corrected status</span>
          <select name="status" defaultValue={record?.status}>
            <option value="present">Present</option>
            <option value="late">Late</option>
            <option value="excused">Excused absence</option>
          </select>
        </label>
        <label className="field field--full">
          <span>
            Reason <em>Required</em>
          </span>
          <textarea name="reason" required />
        </label>
        {Boolean(error) && (
          <div className="form-error field--full">{message(error)}</div>
        )}
      </form>
    </Modal>
  );
}

function SessionModal({
  open,
  loading,
  error,
  onClose,
  onSubmit,
  title = "Create attendance session",
  submitLabel = "Create session",
  initialValues,
}: {
  open: boolean;
  loading: boolean;
  error: unknown;
  onClose: () => void;
  onSubmit: (payload: Record<string, unknown>) => void;
  title?: string;
  submitLabel?: string;
  initialValues?: { title: string; venue: string; date: string; opensAt: string; closesAt: string };
}) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    onSubmit(Object.fromEntries(data.entries()));
  }
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      description="This session is associated with your chapel branch and is available only during its check-in window."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="attendance-session-form"
            loading={loading}
          >
            {submitLabel}
          </Button>
        </>
      }
    >
      <form
        id="attendance-session-form"
        className="form-grid"
        onSubmit={submit}
      >
        <Field
          className="field--full"
          name="title"
          label="Service or event"
          defaultValue={initialValues?.title}
          required
        />
        <Field
          className="field--full"
          name="venue"
          label="Venue"
          defaultValue={initialValues?.venue}
          list="attendance-venue-suggestions"
          required
        />
        <datalist id="attendance-venue-suggestions">
          <option value="Chapel" />
          <option value="Marquee" />
          <option value="Auditorium" />
          <option value="Main Hall" />
        </datalist>
        <Field name="date" label="Date" type="date" defaultValue={initialValues?.date} required />
        <Field name="opensAt" label="Opening time" type="time" defaultValue={initialValues?.opensAt} required />
        <Field name="closesAt" label="Closing time" type="time" defaultValue={initialValues?.closesAt} required />
        {Boolean(error) && (
          <div className="form-error field--full">{message(error)}</div>
        )}
      </form>
    </Modal>
  );
}

export function LiveEventsPage() {
  const { user } = useAuth();
  const canWrite = hasPermission(user, "events:write");
  const [search, setSearch] = useState("");
  const [visibility, setVisibility] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [registerEvent, setRegisterEvent] = useState<EventSummary | null>(null);
  const [expectationEvent, setExpectationEvent] = useState<EventSummary | null>(null);
  const [expectationValue, setExpectationValue] = useState<"REQUIRED" | "OPTIONAL">("REQUIRED");
  const toast = useToast();
  const client = useQueryClient();
  const params = {
    search,
    visibility: visibility || undefined,
    page: 1,
    pageSize: 30,
  };
  const query = useQuery({
    queryKey: queryKeys.events(params),
    queryFn: () => eventService.list(params),
  });
  const attendees = useQuery({
    queryKey: ["events", registerEvent?.id, "registrations"],
    queryFn: () => eventService.registrations(registerEvent!.id),
    enabled: canWrite && Boolean(registerEvent?.requiresRegistration),
  });
  const create = useMutation({
    mutationFn: (payload: Partial<EventSummary>) =>
      eventService.create(payload),
    onSuccess: () => {
      setCreateOpen(false);
      toast("Event created successfully.");
      void client.invalidateQueries({ queryKey: ["events"] });
    },
  });
  const updateExpectation = useMutation({
    mutationFn: ({ eventId, requirement }: { eventId: string; requirement: "REQUIRED" | "OPTIONAL" }) =>
      eventService.updateAttendanceRequirement(eventId, requirement),
    onSuccess: () => {
      setExpectationEvent(null);
      toast("Event expectation updated. Existing attendance sessions keep their saved classification.");
      void client.invalidateQueries({ queryKey: ["events"] });
    },
  });
  const register = useMutation({
    mutationFn: (eventId: string) => eventService.register(eventId, {}),
    onSuccess: (response) => {
      setRegisterEvent(null);
      toast(
        response.data.status === "WAITLISTED"
          ? "You were added to the waitlist."
          : "Registration confirmed.",
      );
      void client.invalidateQueries({ queryKey: ["events"] });
      if (registerEvent) {
        void client.invalidateQueries({ queryKey: ["events", registerEvent.id, "registrations"] });
      }
    },
  });
  const cancelRegistration = useMutation({
    mutationFn: (eventId: string) => eventService.cancelRegistration(eventId),
    onSuccess: () => {
      toast("Your event registration was cancelled.");
      setRegisterEvent(null);
      void client.invalidateQueries({ queryKey: ["events"] });
      if (registerEvent) {
        void client.invalidateQueries({ queryKey: ["events", registerEvent.id, "registrations"] });
      }
    },
  });
  const rows = query.data?.data ?? [];
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    create.mutate({
      title: String(data.get("title")),
      date: String(data.get("date")),
      time: String(data.get("time")),
      endTime: String(data.get("endTime")),
      venue: String(data.get("venue")),
      capacity: Number(data.get("capacity")),
      visibility: String(data.get("visibility")) as EventSummary["visibility"],
      requiresRegistration: String(data.get("requiresRegistration")) === "true",
      registrationDeadline: data.get("registrationDeadline")
        ? new Date(String(data.get("registrationDeadline"))).toISOString()
        : null,
      attendance_requirement: String(data.get("attendance_requirement")) === "OPTIONAL" ? "OPTIONAL" : "REQUIRED",
    });
  }
  return (
    <>
      <PageHeader
        eyebrow="Events"
        title="Events and registrations"
        description="Live event data scoped to your branch and visibility permissions."
        actions={
          canWrite && (
            <Button icon={<Plus />} onClick={() => setCreateOpen(true)}>
              Create event
            </Button>
          )
        }
      />
      <div className="filter-bar">
        <SearchField
          value={search}
          onChange={setSearch}
          placeholder="Search events"
        />
        <label>
          <Filter />
          <select
            aria-label="Event visibility"
            value={visibility}
            onChange={(event) => setVisibility(event.target.value)}
          >
            <option value="">All visibility</option>
            <option value="public">Public</option>
            <option value="private">Private</option>
          </select>
        </label>
      </div>
      {query.isPending ? (
        <LoadingState />
      ) : query.isError ? (
        <ErrorState
          description={message(query.error)}
          onRetry={() => void query.refetch()}
        />
      ) : (
        <div className="event-cards">
          {rows.map((event) => (
            <article key={event.id}>
              <div className="event-card__date">
                <strong>{new Date(`${event.date}T12:00:00`).getDate()}</strong>
                <span>
                  {new Date(`${event.date}T12:00:00`).toLocaleString(
                    undefined,
                    { month: "short" },
                  )}
                </span>
              </div>
              <div className="event-card__body">
                <div>
                  <div className="event-card__badges">
                    <Badge tone={event.visibility === "public" ? "success" : "neutral"}>
                      {event.visibility}
                    </Badge>
                    <Badge tone={event.attendance_requirement === "OPTIONAL" ? "neutral" : "warning"}>
                      {event.attendance_requirement === "OPTIONAL" ? "Voluntary" : "Compulsory"}
                    </Badge>
                  </div>
                  <h2>{event.title}</h2>
                  <p>
                    <CalendarDays /> {event.date} · {event.time}
                  </p>
                  <p>{event.venue}</p>
                </div>
                <div className="event-card__registration">
                  <small>Registration</small>
                  {event.capacity ? (
                    <>
                      <strong>{event.registered} / {event.capacity}</strong>
                      <span>
                        <i
                          style={{
                            width: `${Math.min(100, (event.registered / event.capacity) * 100)}%`,
                          }}
                        />
                      </span>
                    </>
                  ) : (
                    <strong>{event.requiresRegistration ? `${event.registered} registered` : "Not required"}</strong>
                  )}
                  {event.myRegistration && event.myRegistration.status !== "CANCELLED" && (
                    <Badge tone={event.myRegistration.status === "WAITLISTED" ? "warning" : "success"}>
                      {event.myRegistration.status === "WAITLISTED" ? "Waitlisted" : "You’re registered"}
                    </Badge>
                  )}
                </div>
                <div className="button-row">
                  <Button
                    variant="secondary"
                    onClick={() => setRegisterEvent(event)}
                  >
                    {canWrite
                      ? "Manage event"
                      : event.myRegistration && event.myRegistration.status !== "CANCELLED"
                        ? "View registration"
                        : event.requiresRegistration
                          ? event.registrationOpen ? "Register" : "Registration closed"
                          : "Event details"}
                  </Button>
                  {canWrite && (
                    <Button
                      variant="ghost"
                      onClick={() => {
                        setExpectationEvent(event);
                        setExpectationValue(event.attendance_requirement || "REQUIRED");
                      }}
                    >
                      Attendance setting
                    </Button>
                  )}
                </div>
              </div>
            </article>
          ))}
          {!rows.length && (
            <EmptyState
              title="No events found"
              description="Published events will appear here when available to your role."
            />
          )}
        </div>
      )}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create event"
        description="Registration, reminders, and visibility are validated by the backend."
        footer={
          <>
            <Button variant="ghost" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="live-event-form"
              loading={create.isPending}
            >
              Create event
            </Button>
          </>
        }
      >
        <form id="live-event-form" className="form-grid" onSubmit={submit}>
          <Field
            className="field--full"
            name="title"
            label="Event title"
            required
          />
          <Field name="date" label="Date" type="date" required />
          <Field name="time" label="Time" type="time" required />
          <Field name="endTime" label="End time" type="time" required />
          <Field name="venue" label="Venue" required />
          <Field
            name="capacity"
            label="Capacity"
            type="number"
            min="1"
            required
          />
          <label className="field">
            <span>Event registration</span>
            <select name="requiresRegistration" defaultValue="true">
              <option value="true">Members can register</option>
              <option value="false">No registration needed</option>
            </select>
          </label>
          <Field name="registrationDeadline" label="Registration deadline (optional)" type="datetime-local" />
          <label className="field" htmlFor="event-attendance-requirement">
            <span>Attendance expectation</span>
            <select id="event-attendance-requirement" name="attendance_requirement" defaultValue="REQUIRED">
              <option value="REQUIRED">Compulsory — students are expected to attend</option>
              <option value="OPTIONAL">Voluntary — participation is encouraged</option>
            </select>
          </label>
          <small>Voluntary events are recorded as participation and do not count as missed services.</small>
          <label className="field">
            <span>Visibility</span>
            <select name="visibility">
              <option value="public">Public</option>
              <option value="private">Members only</option>
            </select>
          </label>
          {create.isError && (
            <div className="form-error field--full">
              {message(create.error)}
            </div>
          )}
        </form>
      </Modal>
      <Modal
        open={Boolean(expectationEvent)}
        onClose={() => setExpectationEvent(null)}
        title="Attendance expectation"
        description="This setting applies to newly generated attendance sessions. Existing sessions keep their saved expectation."
        footer={
          <>
            <Button variant="ghost" onClick={() => setExpectationEvent(null)}>
              Cancel
            </Button>
            <Button
              loading={updateExpectation.isPending}
              disabled={!expectationEvent}
              onClick={() => expectationEvent && updateExpectation.mutate({ eventId: expectationEvent.id, requirement: expectationValue })}
            >
              Save expectation
            </Button>
          </>
        }
      >
        <div className="form-grid">
          <div className="field--full"><strong>{expectationEvent?.title}</strong></div>
          <label className="field field--full">
            <span>Attendance expectation</span>
            <select value={expectationValue} onChange={(event) => setExpectationValue(event.target.value as "REQUIRED" | "OPTIONAL")}>
              <option value="REQUIRED">Compulsory — students are expected to attend</option>
              <option value="OPTIONAL">Voluntary — participation is encouraged</option>
            </select>
          </label>
          <p className="field--full">Changing this setting will not reclassify attendance sessions that already exist.</p>
          {updateExpectation.isError && <div className="form-error field--full">{message(updateExpectation.error)}</div>}
        </div>
      </Modal>
      <Modal
        open={Boolean(registerEvent)}
        onClose={() => setRegisterEvent(null)}
        title={canWrite ? "Event details" : registerEvent?.myRegistration ? "Your registration" : "Event details"}
        description={registerEvent?.title}
        footer={
          <>
            <Button variant="ghost" onClick={() => setRegisterEvent(null)}>
              Cancel
            </Button>
            {!canWrite && (
              registerEvent?.myRegistration && registerEvent.myRegistration.status !== "CANCELLED" ? (
                <Button
                  variant="danger"
                  loading={cancelRegistration.isPending}
                  onClick={() => registerEvent && cancelRegistration.mutate(registerEvent.id)}
                >
                  Cancel registration
                </Button>
              ) : (
                registerEvent?.requiresRegistration && registerEvent.registrationOpen && user?.role === "member" && (
                  <Button
                    loading={register.isPending}
                    onClick={() => registerEvent && register.mutate(registerEvent.id)}
                  >
                    Register for event
                  </Button>
                )
              )
            )}
          </>
        }
      >
        <div className="detail-grid">
          <div>
            <small>Date</small>
            <strong>{registerEvent?.date}</strong>
          </div>
          <div>
            <small>Time</small>
            <strong>{registerEvent?.time}</strong>
          </div>
          <div>
            <small>Venue</small>
            <strong>{registerEvent?.venue}</strong>
          </div>
          {registerEvent?.capacity != null && (
            <div>
              <small>Places remaining</small>
              <strong>{Math.max(0, registerEvent.capacity - registerEvent.registered)}</strong>
            </div>
          )}
        </div>
        {registerEvent?.myRegistration && registerEvent.myRegistration.status !== "CANCELLED" && (
          <p role="status">
            You are {registerEvent.myRegistration.status === "WAITLISTED" ? "on the waitlist" : "registered"} for this event.
          </p>
        )}
        {!canWrite && registerEvent?.myRegistration?.status === "CANCELLED" && (
          <p role="status">Your previous registration was cancelled. You can register again while registration is open.</p>
        )}
        {!canWrite && registerEvent?.requiresRegistration && !registerEvent.registrationOpen && (!registerEvent.myRegistration || registerEvent.myRegistration.status === "CANCELLED") && (
          <p>Registration is closed for this event.</p>
        )}
        {!canWrite && registerEvent && !registerEvent.requiresRegistration && (
          <p>This event does not require advance registration.</p>
        )}
        {!canWrite && user?.role !== "member" && registerEvent?.requiresRegistration && (
          <p>Only active member accounts can register for events.</p>
        )}
        {register.isError && (
          <div className="form-error">{message(register.error)}</div>
        )}
        {cancelRegistration.isError && (
          <div className="form-error">{message(cancelRegistration.error)}</div>
        )}
        {canWrite && registerEvent?.requiresRegistration && (
          <section className="event-registration-roster" aria-label="Event attendee list">
            <h3>Attendee list</h3>
            {attendees.isPending ? <p>Loading registrations…</p> : null}
            {attendees.isError ? <ErrorState description={message(attendees.error)} onRetry={() => void attendees.refetch()} /> : null}
            {attendees.data?.data.length === 0 ? <p>No one has registered yet.</p> : null}
            {attendees.data?.data.map((attendee) => (
              <article key={attendee.id}>
                <strong>{attendee.name}</strong>
                <Badge tone={attendee.status === "WAITLISTED" ? "warning" : "success"}>
                  {attendee.status === "WAITLISTED" ? "Waitlisted" : "Confirmed"}
                </Badge>
              </article>
            ))}
          </section>
        )}
      </Modal>
    </>
  );
}

const moduleMeta: Record<
  OperationsModule,
  {
    eyebrow: string;
    title: string;
    description: string;
    action: string;
    icon: ReactNode;
  }
> = {
  workers: {
    eyebrow: "Workers and volunteers",
    title: "Worker directory and rosters",
    description: "Assignments, availability, leave, and service history.",
    action: "Create roster item",
    icon: <UserCheck />,
  },
  finance: {
    eyebrow: "Finance and giving",
    title: "Financial records",
    description:
      "Permission-filtered transactions, approvals, and reconciliation.",
    action: "Record transaction",
    icon: <FileText />,
  },
  communication: {
    eyebrow: "Communication centre",
    title: "Broadcasts",
    description: "Draft, confirm, and monitor targeted messages.",
    action: "Create broadcast",
    icon: <Send />,
  },
  assets: {
    eyebrow: "Assets and inventory",
    title: "Asset register",
    description: "Custody, stock movements, condition, and maintenance.",
    action: "Add asset",
    icon: <ListFilter />,
  },
  media: {
    eyebrow: "Chapel gallery",
    title: "Gallery and media",
    description: "Upload chapel photos and videos. Sermons are published separately by the Chaplain.",
    action: "Upload to gallery",
    icon: <FileText />,
  },
  cms: {
    eyebrow: "Website CMS",
    title: "Website content",
    description: "Draft, preview, schedule, and publish public content.",
    action: "Create content",
    icon: <FileText />,
  },
  branches: {
    eyebrow: "Headquarters oversight",
    title: "Branches",
    description: "Branch-scoped configuration and cross-branch oversight.",
    action: "Add branch",
    icon: <Users />,
  },
  audit: {
    eyebrow: "Security and accountability",
    title: "Audit log",
    description: "Authorized, redacted administrative activity.",
    action: "Export log",
    icon: <ShieldCheck />,
  },
  settings: {
    eyebrow: "Account and institution",
    title: "Privacy and account settings",
    description: "Preferences, data requests, password, and active sessions.",
    action: "Save preferences",
    icon: <LockKeyhole />,
  },
};

export function LiveOperationsPage({ module }: { module: OperationsModule }) {
  if (module === "settings") return <LiveSettingsPage />;
  return <LiveModuleOperationsPage module={module} />;
}

const GALLERY_IMAGE_EXTENSIONS = new Set(["jpg", "jpeg", "png", "gif", "webp"]);
const GALLERY_VIDEO_EXTENSIONS = new Set(["mp4", "mov", "webm"]);
const MAX_PUBLIC_MEDIA_BYTES = 100 * 1024 * 1024;

function fileExtension(file: File) {
  return file.name.split(".").pop()?.toLowerCase() || "";
}

function publicMediaKind(file: File): "image" | "video" | "audio" | "pdf" | null {
  const extension = fileExtension(file);
  const mime = (file.type || "").toLowerCase();
  if (GALLERY_IMAGE_EXTENSIONS.has(extension) && (!mime || mime.startsWith("image/"))) return "image";
  if (GALLERY_VIDEO_EXTENSIONS.has(extension) && (!mime || mime.startsWith("video/"))) return "video";
  if (extension === "mp3" && (!mime || mime.startsWith("audio/"))) return "audio";
  if (extension === "m4a" && (!mime || mime.startsWith("audio/") || mime === "video/mp4")) return "audio";
  if (extension === "pdf" && (!mime || mime === "application/pdf")) return "pdf";
  return null;
}

function formatUploadSize(bytes: number) {
  return bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const GALLERY_PUBLISH_TYPES = new Set(["GALLERY", "GALLERY_IMAGE", "GALLERY_VIDEO", "MEDIA"]);

function LiveModuleOperationsPage({
  module,
}: {
  module: Exclude<OperationsModule, "settings">;
}) {
  const { user } = useAuth();
  const meta = moduleMeta[module];
  const [searchParams] = useSearchParams();
  const chaplain = user?.role === "chaplain" || user?.role === "super_admin";
  const urlContentType = searchParams.get("content_type") || "";
  const safeUrlContentType = chaplain || !["SERMON", "SERMON_SERIES"].includes(urlContentType) ? urlContentType : "";
  const writePermissions: Partial<Record<OperationsModule, Permission>> = {
    workers: "workers:write",
    finance: "finance:write",
    communication: "communication:write",
    assets: "assets:write",
    media: "media:write",
    cms: "cms:write",
    branches: "branches:manage",
  };
  const canCreate = hasPermission(user, writePermissions[module]);
  const canActOnRecord =
    (module === "workers" && hasPermission(user, "workers:acknowledge")) ||
    (module === "communication" &&
      hasPermission(user, "communication:write")) ||
    (module === "assets" && hasPermission(user, "assets:write")) ||
    (module === "cms" && hasPermission(user, "cms:write")) ||
    (module === "media" && hasPermission(user, "media:write"));
  const [search, setSearch] = useState("");
  const [exportingAudit, setExportingAudit] = useState(false);
  const [contentTypeFilter, setContentTypeFilter] = useState(safeUrlContentType);
  const [selectedContentType, setSelectedContentType] = useState(safeUrlContentType || "GALLERY");
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [pendingPayload, setPendingPayload] = useState<Record<
    string,
    unknown
  > | null>(null);
  const [selected, setSelected] = useState<ListRow | null>(null);
  const selectedGalleryContent = module === "media" && GALLERY_PUBLISH_TYPES.has(selected?.contentType || "");
  const canReviewContent = module === "media"
    ? chaplain && !selectedGalleryContent
    : user?.role === "super_admin" || chaplain;
  const [rejecting, setRejecting] = useState<ListRow | null>(null);
  const [rejectionReason, setRejectionReason] = useState("");
  const [uploadError, setUploadError] = useState("");
  const [uploading, setUploading] = useState(false);
  const [selectedGalleryFiles, setSelectedGalleryFiles] = useState<File[]>([]);
  const [statusFilter, setStatusFilter] = useState("");
  const toast = useToast();
  const client = useQueryClient();
  useEffect(() => {
    setContentTypeFilter(safeUrlContentType);
    setSelectedContentType(safeUrlContentType || "GALLERY");
  }, [safeUrlContentType]);
  const params = {
    search,
    status: statusFilter || undefined,
    content_type: module === "media" ? contentTypeFilter || undefined : undefined,
    page: 1,
    pageSize: 40,
  };
  const query = useQuery({
    queryKey: queryKeys.operations(module, params),
    queryFn: () => operationsService.list(module, params),
  });
  const galleryAlbums = useQuery({
    queryKey: ["media-gallery-albums"],
    queryFn: () => operationsService.list("media", { content_type: "GALLERY", page: 1, pageSize: 200 }),
    enabled: module === "media" && canCreate,
  });
  const groupScopedCommunicator =
    user?.role === "unit_leader" || user?.role === "fellowship_leader";
  const communities = useQuery({
    queryKey: ["communication-targets"],
    queryFn: async () => (await communityService.mine()).data,
    enabled: module === "communication" && canCreate,
  });
  const chapelGroups = useQuery({
    queryKey: ["chapel-groups", "communication-targets"],
    queryFn: async () => (await chapelGroupService.list()).data,
    enabled: module === "communication" && canCreate && !groupScopedCommunicator,
  });
  const leaderCommunities = communities.data?.filter((community) => community.is_leader) ?? [];
  const communicationTargets = groupScopedCommunicator
    ? leaderCommunities
    : chapelGroups.data ?? [];
  const create = useMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      operationsService.create(module, payload),
    onSuccess: (_result, payload) => {
      setOpen(false);
      setConfirm(false);
      const type = String(payload.content_type || "");
      toast(type === "SERMON" || type === "SERMON_SERIES" ? "Sermon published." : GALLERY_PUBLISH_TYPES.has(type) ? "Gallery content published." : `${meta.action} completed.`);
      void client.invalidateQueries({ queryKey: [module] });
    },
  });
  const recordAction = useMutation({
    mutationFn: async ({ row, action }: { row: ListRow; action?: string }) => {
      if (module === "workers")
        return operationsService.workerAcknowledge(row.id);
      if (module === "communication")
        return operationsService.sendBroadcast(row.id);
      if (module === "assets")
        return operationsService.assetMovement(row.id, {
          action: action || (row.status === "ISSUED" ? "return" : "issue"),
        });
      if (module === "cms" || module === "media") {
        const isInstantGalleryItem =
          module === "media" && GALLERY_PUBLISH_TYPES.has(row.contentType || "");
        const action = isInstantGalleryItem && row.status !== "PUBLISHED"
          ? "publish"
          : row.status === "DRAFT" || row.status === "REJECTED"
            ? "submit"
            : row.status === "IN_REVIEW"
              ? "approve"
              : row.status === "PUBLISHED"
                ? "archive"
                : "publish";
        return operationsService.contentWorkflow(row.id, action);
      }
    },
    onSuccess: () => {
      setSelected(null);
      toast("Record action completed.");
      void client.invalidateQueries({ queryKey: [module] });
    },
  });
  const rejectContent = useMutation({
    mutationFn: ({ row, reason }: { row: ListRow; reason: string }) =>
      operationsService.contentWorkflow(row.id, "reject", { reason }),
    onSuccess: () => {
      setRejecting(null);
      setSelected(null);
      setRejectionReason("");
      toast("Changes requested from the content author.");
      void client.invalidateQueries({ queryKey: [module] });
    },
  });
  const rows = query.data?.data ?? [];
  const assetHistory = useQuery({
    queryKey: ["asset-history", selected?.id],
    queryFn: async () => (await operationsService.assetHistory(selected!.id)).data,
    enabled: module === "assets" && Boolean(selected?.id),
  });
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setUploadError("");
    const form = new FormData(event.currentTarget);
    const payload: Record<string, unknown> = Object.fromEntries(form.entries());
    if (module === "media") {
      const mediaFile = form.get("media_file");
      const coverImageFile = form.get("cover_image_file");
      const galleryFiles = form.getAll("gallery_files").filter(
        (file): file is File => file instanceof File && Boolean(file.name),
      );
      delete payload.media_file;
      delete payload.cover_image_file;
      delete payload.gallery_files;
      const contentType = String(payload.content_type || "");
      if (contentType === "GALLERY") {
        if (!galleryFiles.length) {
          setUploadError("Choose at least one photo or video for the gallery album.");
          return;
        }
        const unsupportedFile = galleryFiles.find((file) =>
          !["image", "video"].includes(publicMediaKind(file) || ""),
        );
        if (unsupportedFile) {
          setUploadError(`"${unsupportedFile.name}" is not a supported gallery photo or video. Use JPG, PNG, GIF, WebP, MP4, MOV or WebM.`);
          return;
        }
        const oversizedFile = galleryFiles.find((file) => file.size > MAX_PUBLIC_MEDIA_BYTES);
        if (oversizedFile) {
          setUploadError(`"${oversizedFile.name}" exceeds the 100 MB limit. Choose a smaller file.`);
          return;
        }
        if (galleryFiles.length > 30) {
          setUploadError("Choose no more than 30 files in one gallery album.");
          return;
        }
        if (!String(payload.slug || "").trim()) {
          const titleSlug = String(payload.title || "gallery").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 100) || "gallery";
          payload.slug = `${titleSlug}-${crypto.randomUUID().slice(0, 8)}`;
        }
        payload.detail = String(payload.detail || payload.summary || payload.title || "").trim();
        setUploading(true);
        try {
          const uploadedFiles: { id: string; file: File; url: string; mediaType: "image" | "video" }[] = [];
          for (const file of galleryFiles) {
            try {
              const upload = await uploadService.upload(file, "MEDIA_CONTENT");
              if (!upload.data.file_url) throw new Error("The storage service did not return a file URL.");
              const mediaType = publicMediaKind(file);
              if (mediaType !== "image" && mediaType !== "video") {
                throw new Error("This file is not a supported gallery photo or video.");
              }
              uploadedFiles.push({
                id: upload.data.id,
                file,
                url: upload.data.file_url,
                mediaType,
              });
            } catch (error) {
              throw new Error(`Could not upload "${file.name}": ${message(error)}`);
            }
          }

          const firstImage = uploadedFiles.find(({ mediaType }) => mediaType === "image");
          await operationsService.create("media", {
            ...payload,
            cover_image_url: firstImage?.url || "",
            content_type: "GALLERY",
            gallery_upload_ids: uploadedFiles.map(({ id }) => id),
          });
          setOpen(false);
          setSelectedGalleryFiles([]);
          toast(`Gallery album published with ${uploadedFiles.length} ${uploadedFiles.length === 1 ? "file" : "files"}.`);
          void client.invalidateQueries({ queryKey: [module] });
          void client.invalidateQueries({ queryKey: ["media-gallery-albums"] });
          void client.invalidateQueries({ queryKey: ["public-content", "gallery"] });
        } catch (error) {
          setUploadError(message(error));
        } finally {
          setUploading(false);
        }
        return;
      }
      const requiresUploadedMedia = ["SERMON", "MEDIA", "GALLERY_IMAGE", "GALLERY_VIDEO"].includes(contentType);
      if (requiresUploadedMedia && !(mediaFile instanceof File && mediaFile.name)) {
        setUploadError("Choose the media file you want to publish.");
        return;
      }
      if (mediaFile instanceof File && mediaFile.name) {
        const mediaKind = publicMediaKind(mediaFile);
        const validForType = contentType === "SERMON"
          ? mediaKind === "audio" || mediaKind === "video"
          : contentType === "GALLERY_IMAGE"
            ? mediaKind === "image"
            : contentType === "GALLERY_VIDEO"
              ? mediaKind === "video"
              : contentType === "MEDIA"
                ? Boolean(mediaKind)
                : true;
        if (!validForType) {
          setUploadError(contentType === "SERMON"
            ? "A sermon recording must be MP3, M4A, MP4, MOV or WebM."
            : contentType === "GALLERY_IMAGE"
              ? "Choose a JPG, PNG, GIF or WebP photo."
              : contentType === "GALLERY_VIDEO"
                ? "Choose an MP4, MOV or WebM video."
                : "Unsupported file. Use JPG, PNG, GIF, WebP, MP4, MOV, WebM, MP3, M4A or PDF.");
          return;
        }
        if (mediaFile.size > MAX_PUBLIC_MEDIA_BYTES) {
          setUploadError(`"${mediaFile.name}" exceeds the 100 MB limit.`);
          return;
        }
      }
      if (coverImageFile instanceof File && coverImageFile.name) {
        if (publicMediaKind(coverImageFile) !== "image" || coverImageFile.size > MAX_PUBLIC_MEDIA_BYTES) {
          setUploadError("The cover image must be a JPG, PNG, GIF or WebP file no larger than 100 MB.");
          return;
        }
      }
      if (contentType === "LIVESTREAM") {
        payload.media_url = String(payload.stream_url || "").trim();
      }
      delete payload.stream_url;
      try {
        setUploading(true);
        if (coverImageFile instanceof File && coverImageFile.name) {
          const uploadedCover = await uploadService.upload(coverImageFile, "MEDIA_CONTENT");
          payload.cover_image_url = uploadedCover.data.file_url;
        }
        if (mediaFile instanceof File && mediaFile.name) {
          const uploadedMedia = await uploadService.upload(mediaFile, "MEDIA_CONTENT");
          if (!uploadedMedia.data.file_url) throw new Error("The storage service did not return a file URL.");
          payload.media_url = uploadedMedia.data.file_url;
          const metadata = payload.metadata && typeof payload.metadata === "object"
            ? payload.metadata as Record<string, unknown>
            : {};
          metadata.media_type = publicMediaKind(mediaFile);
          metadata.mime_type = uploadedMedia.data.content_type || mediaFile.type || "";
          metadata.original_filename = mediaFile.name;
          payload.metadata = metadata;
        }
      } catch (error) {
        setUploadError(message(error));
        return;
      } finally {
        setUploading(false);
      }
    }
    if (module === "communication") {
      const targetGroup = String(payload.target_group || "");
      delete payload.target_group;
      if (payload.audience_type === "CUSTOM") payload.target_groups = [targetGroup];
      payload.channels = [payload.channel];
      delete payload.channel;
    }
    if (module === "communication" || module === "finance") {
      setPendingPayload(payload);
      setConfirm(true);
      return;
    }
    create.mutate(payload);
  }
  return (
    <>
      <PageHeader
        eyebrow={module === "media" && contentTypeFilter === "SERMON" ? "Chapel sermons" : meta.eyebrow}
        title={module === "media" && contentTypeFilter === "SERMON" ? "Sermons" : meta.title}
        description={module === "media" && contentTypeFilter === "SERMON" ? "Publish sermons directly to the chapel homepage and public sermon library." : meta.description}
        actions={
          module === "audit" ? (
            <Button
              icon={<Download />}
              loading={exportingAudit}
              disabled={exportingAudit}
              onClick={() => {
                setExportingAudit(true);
                void securityService.exportAuditPdf({ search })
                  .catch((error) => toast(message(error), "error"))
                  .finally(() => setExportingAudit(false));
              }}
            >
              Export full audit PDF
            </Button>
          ) : canCreate ? (
            <Button icon={<Plus />} onClick={() => {
              if (module === "media") setSelectedContentType(contentTypeFilter || "GALLERY");
              setSelectedGalleryFiles([]);
              setUploadError("");
              setOpen(true);
            }}>
              {module === "media" && contentTypeFilter === "SERMON" ? "Post a sermon" : meta.action}
            </Button>
          ) : undefined
        }
      />
      <div className="filter-bar">
        <SearchField
          value={search}
          onChange={setSearch}
          placeholder={`Search ${meta.title.toLowerCase()}`}
        />
        <label>
          <Filter />
          <select
            aria-label="Filter records"
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
          >
            <option value="">All records</option>
            <option value="attention">Needs attention</option>
            <option value="recent">Recently updated</option>
            {module === "assets" && <option value="LOW_STOCK">Low stock</option>}
          </select>
        </label>
        {module === "media" && (
          <label>
            <Filter />
            <select aria-label="Filter gallery and media" value={contentTypeFilter} onChange={(event) => setContentTypeFilter(event.target.value)}>
              <option value="">All gallery and media</option>
              <option value="GALLERY">Gallery albums</option>
              <option value="GALLERY_IMAGE">Gallery photos</option>
              <option value="GALLERY_VIDEO">Gallery videos</option>
              <option value="MEDIA">Other media resources</option>
              <option value="LIVESTREAM">Livestreams</option>
              {chaplain && <><option value="SERMON">Sermons</option><option value="SERMON_SERIES">Sermon series</option></>}
            </select>
          </label>
        )}
      </div>
      {query.isPending ? (
        <LoadingState />
      ) : query.isError ? (
        <ErrorState
          description={message(query.error)}
          onRetry={() => void query.refetch()}
        />
      ) : (
        <section className="module-list">
          <header>
            <span>{meta.icon}</span>
            <div>
              <h2>Records</h2>
              <p>Data is filtered and authorized by the backend.</p>
            </div>
          </header>
          {rows.map((row) => (
            <article key={row.id}>
              <span className="module-row__icon">{meta.icon}</span>
              <div>
                <strong>{row.primary}</strong>
                <small>{row.secondary}</small>
              </div>
              <div>
                <strong>{row.detail}</strong>
                <small>Current detail</small>
              </div>
              <Badge
                tone={
                  /approved|published|active|healthy|delivered|complete/i.test(
                    row.status,
                  )
                    ? "success"
                    : /pending|draft|due|failed/i.test(row.status)
                      ? "warning"
                      : "neutral"
                }
              >
                {row.status}
              </Badge>
              <button
                className="icon-button"
                aria-label={`Actions for ${row.primary}`}
                onClick={() => setSelected(row)}
              >
                <MoreHorizontal />
              </button>
            </article>
          ))}
          {!rows.length && (
            <EmptyState
              title={`No ${meta.title.toLowerCase()} found`}
              description="Records will appear when the backend returns data for the active scope."
            />
          )}
        </section>
      )}
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={module === "media" && selectedContentType === "SERMON" ? "Post a sermon" : meta.action}
        description={module === "media"
          ? selectedContentType === "SERMON"
            ? "Publish a sermon with its recording. It will appear on the chapel homepage and sermon page."
            : "Create a gallery album and add several photos or videos in one upload. Published gallery content appears immediately."
          : "Required fields and authorization are validated again by the backend."}
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="operation-form"
              loading={create.isPending || uploading}
            >
              {module === "media" && selectedContentType === "GALLERY"
                ? "Publish gallery"
                : module === "media" && selectedContentType === "SERMON"
                  ? "Publish sermon"
                  : "Continue"}
            </Button>
          </>
        }
      >
        <form id="operation-form" onSubmit={submit} className="form-grid">
          <Field
            className="field--full"
            name="title"
            label={
              module === "finance"
                ? "Description"
                : module === "assets"
                  ? "Asset name"
                  : module === "communication"
                    ? "Broadcast title"
                    : module === "media" && selectedContentType === "GALLERY"
                      ? "Album title"
                      : module === "media" && selectedContentType === "SERMON"
                        ? "Sermon title"
                        : "Title"
            }
            required
          />
          {module === "communication" && (
            <>
              <label className="field">
                <span>Channel</span>
                <select name="channel">
                  <option value="EMAIL">Email</option>
                  <option value="IN_APP">In-app inbox</option>
                </select>
              </label>
              <label className="field">
                <span>Audience</span>
                <select
                  name="audience_type"
                  defaultValue={groupScopedCommunicator ? "CUSTOM" : "EVERYONE"}
                >
                  <option value="EVERYONE" disabled={groupScopedCommunicator}>
                    Everyone in this chapel branch
                  </option>
                  <option value="STAFF_COMMUNITY" disabled={groupScopedCommunicator}>
                    Staff community
                  </option>
                  <option value="CUSTOM" disabled={!communicationTargets.length}>
                    Selected unit, fellowship, or ministry
                  </option>
                </select>
              </label>
              {communicationTargets.length > 0 && (
                <label className="field">
                  <span>Group target</span>
                  <select
                    name="target_group"
                    defaultValue={groupScopedCommunicator ? communicationTargets[0]?.id : ""}
                  >
                    {!groupScopedCommunicator && <option value="">Select when targeting a community</option>}
                    {communicationTargets.map((group) => (
                        <option key={group.id} value={group.id}>
                          {group.name}
                        </option>
                      ))}
                  </select>
                </label>
              )}
              <Field name="publish_at" label="Schedule delivery (optional)" type="datetime-local" />
              <label className="field field--full">
                <span>Message</span>
                <textarea name="message" required />
              </label>
            </>
          )}
          {module === "finance" && (
            <>
              <Field
                name="amount"
                label="Amount"
                type="number"
                min="0"
                required
              />
              <label className="field">
                <span>Category</span>
                <select name="category">
                  <option>Offering</option>
                  <option>Donation</option>
                  <option>Expense</option>
                </select>
              </label>
            </>
          )}
          {module === "assets" && (
            <>
              <label className="field">
                <span>Inventory type</span>
                <select name="tracking_mode" defaultValue="SERIALIZED">
                  <option value="SERIALIZED">Individual asset</option>
                  <option value="STOCK">Stock item</option>
                </select>
              </label>
              <Field name="asset_tag" label="Asset tag" placeholder="CUC-PRO-001" />
              <Field name="serial_number" label="Serial number" />
              <Field name="category_name" label="Category" placeholder="Protocol equipment" />
              <Field name="location_name" label="Current location" placeholder="Protocol store" />
              <Field name="quantity_on_hand" label="Quantity on hand" type="number" min="0" defaultValue="1" required />
              <Field name="reorder_level" label="Low-stock threshold" type="number" min="0" defaultValue="0" required />
              <Field name="unit_of_measure" label="Unit of measure" defaultValue="item" required />
              <label className="field">
                <span>Condition</span>
                <select name="condition" defaultValue="GOOD">
                  <option value="EXCELLENT">Excellent</option>
                  <option value="GOOD">Good</option>
                  <option value="FAIR">Fair</option>
                  <option value="POOR">Poor</option>
                </select>
              </label>
              <Field name="custodian_name" label="Current custodian" />
              <Field name="next_maintenance_at" label="Next maintenance" type="date" />
            </>
          )}
          {module !== "communication" && module !== "finance" && (
            <>
              {(module === "cms" || module === "media") && (
                <>
                  <label className="field">
                    <span>Content type</span>
                    <select name="content_type" required value={module === "media" ? selectedContentType : undefined} onChange={(event) => {
                      if (module === "media") {
                        setSelectedContentType(event.target.value);
                        setSelectedGalleryFiles([]);
                        setUploadError("");
                      }
                    }}>
                      {module === "cms" ? (
                        <>
                          <option value="PAGE">Website page</option>
                          <option value="NEWS">News article</option>
                        </>
                      ) : (
                        <>
                          {chaplain && <><option value="SERMON">Sermon</option><option value="SERMON_SERIES">Sermon series</option></>}
                          <option value="GALLERY">Gallery album</option>
                          <option value="GALLERY_IMAGE">Gallery image</option>
                          <option value="GALLERY_VIDEO">Gallery video</option>
                          <option value="LIVESTREAM">Livestream</option>
                          <option value="MEDIA">Media resource</option>
                        </>
                      )}
                    </select>
                  </label>
                  {module === "media" && selectedContentType === "GALLERY" && <div className="media-publish-intro field--full">
                    <strong>Step 1 · Collection details</strong>
                    <p>Give this gallery collection a clear name and a short description. All selected photos and videos will appear together inside it.</p>
                  </div>}
                  <Field name="slug" label="Public URL slug (optional)" placeholder={selectedContentType === "GALLERY" ? "sunday-worship-gallery" : "sunday-message"} />
                  <Field
                    className="field--full"
                    name="summary"
                    label={module === "media" && selectedContentType === "GALLERY"
                      ? "Collection description"
                      : module === "media" && selectedContentType === "SERMON"
                        ? "Sermon summary"
                        : "Public summary"}
                    required={module !== "media" || selectedContentType === "SERMON" || selectedContentType === "GALLERY"}
                  />
                  {(module !== "media" || selectedContentType === "SERMON" || selectedContentType === "SERMON_SERIES") && <Field name="author_name" label="Speaker" required={selectedContentType === "SERMON"} defaultValue={selectedContentType === "SERMON" ? user?.name || "" : ""} />}
                  <Field name="publish_at" label="Schedule publication" type="datetime-local" />
                  {module === "media" ? selectedContentType === "GALLERY" ? <>
                    <section className="media-publish-group field--full" aria-labelledby="gallery-files-title">
                      <div className="media-publish-group__heading">
                        <strong id="gallery-files-title">Gallery files</strong>
                        <span>Step 2 of 2</span>
                      </div>
                      <p className="media-publish-group__description">Choose one or more photos and videos. Supported formats: JPG, PNG, GIF, WebP, MP4, MOV and WebM. Each file may be up to 100 MB.</p>
                      <label className="media-file-picker">
                        <span className="media-file-picker__title">Select photos and videos</span>
                        <span className="media-file-picker__hint">You can select multiple files in one go</span>
                        <input
                          name="gallery_files"
                          type="file"
                          accept=".jpg,.jpeg,.png,.gif,.webp,.mp4,.mov,.webm,image/jpeg,image/png,image/gif,image/webp,video/mp4,video/quicktime,video/webm"
                          multiple
                          required
                          onChange={(event) => {
                            setSelectedGalleryFiles(Array.from(event.target.files || []));
                            setUploadError("");
                          }}
                        />
                      </label>
                      {selectedGalleryFiles.length > 0 && <div className="media-selected-files" aria-live="polite">
                        <div className="media-selected-files__heading"><strong>{selectedGalleryFiles.length} selected</strong><span>{formatUploadSize(selectedGalleryFiles.reduce((sum, file) => sum + file.size, 0))} total</span></div>
                        <ul>
                          {selectedGalleryFiles.map((file, index) => <li key={`${file.name}-${file.size}-${index}`}>
                            <span className="media-selected-files__kind">{publicMediaKind(file) === "video" ? "VIDEO" : "PHOTO"}</span>
                            <span className="media-selected-files__name">{file.name}</span>
                            <span className="media-selected-files__size">{formatUploadSize(file.size)}</span>
                          </li>)}
                        </ul>
                      </div>}
                    </section>
                  </> : <>
                    <label className="field field--full">
                      <span>Cover image (optional)</span>
                      <input name="cover_image_file" type="file" accept=".jpg,.jpeg,.png,.gif,.webp,image/jpeg,image/png,image/gif,image/webp" />
                      <small>JPG, PNG, GIF or WebP. Maximum 100 MB.</small>
                    </label>
                    <label className="field field--full">
                      <span>{selectedContentType === "SERMON" ? "Sermon recording (required)" : "Media file (required)"}</span>
                      <input
                        name="media_file"
                        type="file"
                        accept={selectedContentType === "SERMON"
                          ? ".mp3,.m4a,.mp4,.mov,.webm,audio/mpeg,audio/mp4,video/mp4,video/quicktime,video/webm"
                          : selectedContentType === "GALLERY_IMAGE"
                            ? ".jpg,.jpeg,.png,.gif,.webp,image/jpeg,image/png,image/gif,image/webp"
                            : selectedContentType === "GALLERY_VIDEO"
                              ? ".mp4,.mov,.webm,video/mp4,video/quicktime,video/webm"
                              : ".jpg,.jpeg,.png,.gif,.webp,.mp4,.mov,.webm,.mp3,.m4a,.pdf,image/jpeg,image/png,image/gif,image/webp,video/mp4,video/quicktime,video/webm,audio/mpeg,audio/mp4,application/pdf"}
                      />
                      <small>{selectedContentType === "SERMON"
                        ? "Recording formats: MP3, M4A, MP4, MOV or WebM. Maximum 100 MB."
                        : selectedContentType === "GALLERY_IMAGE"
                          ? "Photo formats: JPG, PNG, GIF or WebP. Maximum 100 MB."
                          : selectedContentType === "GALLERY_VIDEO"
                            ? "Video formats: MP4, MOV or WebM. Maximum 100 MB."
                            : "Formats: JPG, PNG, GIF, WebP, MP4, MOV, WebM, MP3, M4A or PDF. Maximum 100 MB."}</small>
                    </label>
                    <Field className="field--full" name="stream_url" label="Livestream URL" type="url" />
                  </> : <>
                    <Field className="field--full" name="cover_image_url" label="Cover image URL" type="url" />
                    <Field className="field--full" name="media_url" label="Audio, video, image, PDF or stream URL" type="url" />
                  </>}
                  <label className="field field--full checkbox-field">
                    <input name="downloadable" type="checkbox" />
                    <span>Allow this resource to be downloaded from the public library</span>
                  </label>
                  {module === "media" && ["GALLERY_IMAGE", "GALLERY_VIDEO"].includes(selectedContentType) && (
                    <label className="field field--full">
                      <span>Gallery album</span>
                      <select name="parent" required={selectedContentType === "GALLERY_IMAGE" || selectedContentType === "GALLERY_VIDEO"}>
                        <option value="">{galleryAlbums.data?.data.length ? "Select an album" : "Create an album first"}</option>
                        {(galleryAlbums.data?.data ?? [])
                          .map((row) => <option key={row.id} value={row.id}>{row.primary}</option>)}
                      </select>
                    </label>
                  )}
                </>
              )}
              <label className="field field--full">
                <span>{module === "media" && selectedContentType === "GALLERY"
                  ? "Collection notes (optional)"
                  : module === "media" && selectedContentType === "SERMON"
                    ? "Sermon notes"
                    : module === "cms"
                      ? "Page content"
                      : "Details"}</span>
                <textarea name="detail" required={module !== "media" || selectedContentType === "SERMON"} />
              </label>
            </>
          )}
          {create.isError && (
            <div className="form-error field--full">
              {message(create.error)}
            </div>
          )}
          {uploadError && <div className="form-error field--full">{uploadError}</div>}
        </form>
      </Modal>
      <Modal
        open={confirm}
        onClose={() => setConfirm(false)}
        title={
          module === "communication"
            ? "Confirm broadcast audience"
            : "Confirm financial record"
        }
        description="This sensitive action requires an explicit confirmation."
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirm(false)}>
              Go back
            </Button>
            <Button
              loading={create.isPending}
              onClick={() =>
                create.mutate({ ...(pendingPayload || {}), confirmed: true })
              }
            >
              Confirm and continue
            </Button>
          </>
        }
      >
        <div className="insight-note">
          <AlertTriangle />
          <div>
            <strong>Review before submitting</strong>
            <p>
              {module === "communication"
                ? "Verify the audience, channel, and message. Large broadcasts cannot be sent with a single unconfirmed action."
                : "Verify the amount, category, and supporting information. The backend will preserve the audit trail."}
            </p>
          </div>
        </div>
      </Modal>
      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected?.primary || "Record"}
        description={selected?.secondary}
        footer={
          <>
            <Button variant="ghost" onClick={() => setSelected(null)}>
              Close
            </Button>
            {selected &&
              canActOnRecord &&
              ["workers", "communication", "assets", "cms", "media"].includes(
                module,
              ) &&
              !((module === "cms" || module === "media") && selected.status === "IN_REVIEW" && !selectedGalleryContent && !canReviewContent) &&
              !((module === "cms" || module === "media") && selected.status === "SCHEDULED" && Boolean(selected.publishAt && new Date(selected.publishAt) > new Date())) && (
                <>
                  {(module === "cms" || module === "media") &&
                    selected.status === "IN_REVIEW" &&
                    canReviewContent && (
                      <Button
                        variant="ghost"
                        onClick={() => {
                          setRejectionReason("");
                          setRejecting(selected);
                        }}
                      >
                        Request changes
                      </Button>
                    )}
                  {module === "assets" ? (
                    <>
                      {(selected.status === "AVAILABLE" || selected.status === "LOW_STOCK" || selected.status === "ISSUED") && (
                        <Button
                          loading={recordAction.isPending}
                          onClick={() => recordAction.mutate({ row: selected })}
                        >
                          {selected.status === "ISSUED" ? "Record return" : "Record issue"}
                        </Button>
                      )}
                      {(selected.status === "AVAILABLE" || selected.status === "LOW_STOCK") && (
                        <Button
                          variant="ghost"
                          disabled={recordAction.isPending}
                          onClick={() => recordAction.mutate({ row: selected, action: "maintenance_start" })}
                        >
                          Send to maintenance
                        </Button>
                      )}
                      {selected.status === "MAINTENANCE" && (
                        <Button
                          loading={recordAction.isPending}
                          onClick={() => recordAction.mutate({ row: selected, action: "maintenance_complete" })}
                        >
                          Complete maintenance
                        </Button>
                      )}
                    </>
                  ) : (
                    <Button
                      loading={recordAction.isPending}
                      onClick={() => recordAction.mutate({ row: selected })}
                    >
                      {module === "media" &&
                      GALLERY_PUBLISH_TYPES.has(selected.contentType || "") &&
                      selected.status !== "PUBLISHED"
                        ? "Publish now"
                        : module === "workers"
                        ? "Acknowledge assignment"
                        : module === "communication"
                          ? "Confirm and send"
                          : selected.status === "DRAFT" || selected.status === "REJECTED"
                            ? "Submit for review"
                            : selected.status === "IN_REVIEW"
                              ? "Approve content"
                              : selected.status === "PUBLISHED"
                                ? "Archive content"
                                : "Publish content"}
                    </Button>
                  )}
                </>
              )}
          </>
        }
      >
        <div className="detail-grid">
          <div>
            <small>Current detail</small>
            <strong>{selected?.detail}</strong>
          </div>
          <div>
            <small>Status</small>
            <strong>{selected?.status}</strong>
          </div>
          <div>
            <small>Reference</small>
            <strong>{selected?.id}</strong>
          </div>
          <div>
            <small>Module</small>
            <strong>{module}</strong>
          </div>
        </div>
        {module === "assets" && selected && (
          <div className="inventory-ledger" aria-label="Asset inventory detail">
            <div><small>Stock</small><strong>{selected.quantityOnHand ?? 0} {selected.unitOfMeasure || "item"}{selected.lowStock ? " · low stock" : ""}</strong></div>
            <div><small>Location</small><strong>{selected.locationName || "Not assigned"}</strong></div>
            <div><small>Custodian</small><strong>{selected.custodianName || "In store"}</strong></div>
            <div><small>Condition</small><strong>{selected.condition?.toLowerCase() || "Not recorded"}</strong></div>
            <div><small>Asset tag</small><strong>{selected.assetTag || "Stock item"}</strong></div>
            <div><small>Maintenance</small><strong>{selected.nextMaintenanceAt || "Not scheduled"}</strong></div>
          </div>
        )}
        {module === "assets" && selected && (
          <section className="asset-history" aria-live="polite">
            <h3>Register history</h3>
            {assetHistory.isPending ? (
              <p>Loading movements and maintenance historyâ€¦</p>
            ) : assetHistory.isError ? (
              <p className="form-error">The history could not be loaded. Try opening this asset again.</p>
            ) : (
              <div className="detail-grid">
                <div>
                  <small>Latest movement</small>
                  <strong>{assetHistory.data?.movements[0]
                    ? `${assetHistory.data.movements[0].type.replaceAll("_", " ")} Â· ${assetHistory.data.movements[0].quantityAfter}`
                    : "No movements recorded"}</strong>
                </div>
                <div>
                  <small>Maintenance record</small>
                  <strong>{assetHistory.data?.maintenance[0]
                    ? `${assetHistory.data.maintenance[0].title} Â· ${assetHistory.data.maintenance[0].status}`
                    : "No maintenance scheduled"}</strong>
                </div>
              </div>
            )}
          </section>
        )}
        {(module === "cms" || module === "media") && (
          <>
            <div className="publication-rail" aria-label="Publication workflow">
              {["DRAFT", "IN_REVIEW", "APPROVED", "PUBLISHED"].map((status) => (
                <span
                  key={status}
                  className={
                    selected?.status === status ||
                    (status === "APPROVED" && selected?.status === "SCHEDULED")
                      ? "publication-rail__step publication-rail__step--current"
                      : "publication-rail__step"
                  }
                >
                  {status === "IN_REVIEW" ? "Review" : status.toLowerCase()}
                </span>
              ))}
            </div>
            <div className="cms-preview">
              <small>{selected?.contentType?.replaceAll("_", " ") || "Content preview"}</small>
              <h2>{selected?.primary}</h2>
              {selected?.authorName && <p>By {selected.authorName}</p>}
              <p>{selected?.detail}</p>
              {selected?.rejectionReason && (
                <p className="form-error">Changes requested: {selected.rejectionReason}</p>
              )}
            </div>
          </>
        )}
        {recordAction.isError && (
          <div className="form-error">{message(recordAction.error)}</div>
        )}
      </Modal>
      <Modal
        open={Boolean(rejecting)}
        onClose={() => setRejecting(null)}
        title="Request content changes"
        description="Explain what must be corrected before this item can be approved."
        footer={
          <>
            <Button variant="ghost" onClick={() => setRejecting(null)}>
              Cancel
            </Button>
            <Button
              loading={rejectContent.isPending}
              disabled={!rejectionReason.trim()}
              onClick={() =>
                rejecting &&
                rejectContent.mutate({ row: rejecting, reason: rejectionReason.trim() })
              }
            >
              Send changes
            </Button>
          </>
        }
      >
        <label className="field field--full">
          <span>Required changes</span>
          <textarea
            value={rejectionReason}
            onChange={(event) => setRejectionReason(event.target.value)}
            required
          />
        </label>
        {rejectContent.isError && (
          <div className="form-error">{message(rejectContent.error)}</div>
        )}
      </Modal>
    </>
  );
}

  function LiveSettingsPage() {
    const { user } = useAuth();
    const toast = useToast();
    const queryClient = useQueryClient();
  const privacyRequests = useQuery({
    queryKey: ["privacy-requests"],
    queryFn: async () => (await privacyService.requests()).data,
  });
  const exportRequest = useMutation({
    mutationFn: () => privacyService.requestExport(),
    onSuccess: (response) => {
      toast(`Data request submitted: ${response.data.requestId}`);
      void queryClient.invalidateQueries({ queryKey: ["privacy-requests"] });
    },
  });
  const deleteRequest = useMutation({
    mutationFn: () => privacyService.requestDeletion(),
    onSuccess: (response) => {
      toast(`Account request submitted: ${response.data.requestId}`);
      void queryClient.invalidateQueries({ queryKey: ["privacy-requests"] });
    },
  });
  const [deleteOpen, setDeleteOpen] = useState(false);
  return (
    <>
      <PageHeader
        eyebrow="Account and institution"
        title="Privacy and account settings"
        description="Control optional communications, data requests, and account security."
      />
      <div className="settings-grid">
        {user?.role === "super_admin" && <section className="panel">
          <h2>Fresh launch reset</h2>
          <p>Clear saved accounts and operational records while keeping your Super Admin access and system configuration. Review the scope before confirming.</p>
          <Link className="button button--secondary" to="/app/admin/launch-reset">Open launch reset</Link>
        </section>}
        <section className="panel">
          <header className="panel-heading"><div><h2>Notifications</h2><p>Choose topics, delivery channels, and quiet hours.</p></div></header>
          <Link className="button button--secondary" to="/app/notification-settings">Open notification settings</Link>
        </section>
        <section className="panel">
          <header className="panel-heading">
            <div>
              <h2>Your data and account</h2>
              <p>
                Requests are reviewed according to institutional retention
                policy.
              </p>
            </div>
          </header>
          <div className="settings-actions">
            <article>
              <span>
                <Download />
              </span>
              <div>
                <strong>Request a copy of your data</strong>
                <p>Request an export of eligible ChapelFlow records. Track its status below.</p>
              </div>
              <Button
                variant="secondary"
                loading={exportRequest.isPending}
                onClick={() => exportRequest.mutate()}
              >
                Request
              </Button>
            </article>
            <article>
              <span>
                <ShieldCheck />
              </span>
              <div>
                <strong>Review privacy policy</strong>
                <p>See how chapel information is handled.</p>
              </div>
              <a className="button button--secondary" href="/privacy">
                Open policy
              </a>
            </article>
            <article>
              <span>
                <LockKeyhole />
              </span>
              <div>
                <strong>Request account deletion</strong>
                <p>Requests are due for review and action within 30 days. Some records may be retained where policy requires it.</p>
              </div>
              <Button variant="secondary" onClick={() => setDeleteOpen(true)}>
                Request
              </Button>
            </article>
          </div>
          {privacyRequests.isPending ? (
            <LoadingState label="Loading data request status" />
          ) : privacyRequests.isError ? (
            <ErrorState
              description={message(privacyRequests.error)}
              onRetry={() => void privacyRequests.refetch()}
            />
          ) : privacyRequests.data.length > 0 ? (
            <div className="stack-list" aria-label="Your data request status">
              {privacyRequests.data.map((request) => (
                <article key={request.id}>
                  <div>
                    <strong>{request.request_type === "EXPORT" ? "Data export" : "Account deletion"}</strong>
                    <small>Submitted {new Date(request.created_at).toLocaleDateString()}</small>
                    {request.deletion_due_at && request.status !== "COMPLETED" && (
                      <small>Action due {new Date(request.deletion_due_at).toLocaleDateString()}</small>
                    )}
                  </div>
                  <Badge tone={request.status === "COMPLETED" ? "success" : "warning"}>
                    {request.status.toLowerCase()}
                  </Badge>
                </article>
              ))}
            </div>
          ) : null}
        </section>
        <LiveSecurityPanel />
      </div>
      <Modal
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title="Request account deletion"
        description="This submits a request for review and action within 30 days; it does not immediately erase institutional records."
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeleteOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              loading={deleteRequest.isPending}
              onClick={() =>
                deleteRequest.mutate()
              }
            >
              Submit request
            </Button>
          </>
        }
      >
        <div className="insight-note">
          <AlertTriangle />
          <div>
            <strong>Review the consequences</strong>
            <p>
              You may lose access to your chapel profile and saved content.
              Attendance or financial records may be retained when institutional
              policy requires them.
            </p>
          </div>
        </div>
      </Modal>
    </>
  );
}

function LiveSecurityPanel() {
  const [passwordOpen, setPasswordOpen] = useState(false);
  const toast = useToast();
  const client = useQueryClient();
  const sessions = useQuery({
    queryKey: ["account-sessions"],
    queryFn: async () => (await authService.sessions()).data,
  });
  const revoke = useMutation({
    mutationFn: (id: string) => authService.revokeSession(id),
    onSuccess: () => {
      toast("Session signed out.");
      void client.invalidateQueries({ queryKey: ["account-sessions"] });
    },
  });
  const password = useMutation({
    mutationFn: ({
      currentPassword,
      nextPassword,
    }: {
      currentPassword: string;
      nextPassword: string;
    }) => authService.changePassword(currentPassword, nextPassword),
    onSuccess: () => {
      setPasswordOpen(false);
      toast("Password changed successfully.");
    },
  });
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const currentPassword = String(data.get("currentPassword"));
    const nextPassword = String(data.get("nextPassword"));
    const confirmation = String(data.get("confirmation"));
    if (nextPassword !== confirmation) return;
    password.mutate({ currentPassword, nextPassword });
  }
  return (
    <section className="panel settings-security">
      <header className="panel-heading">
        <div>
          <h2>Password and active sessions</h2>
          <p>Review devices with access to your ChapelFlow account.</p>
        </div>
        <Button variant="secondary" onClick={() => setPasswordOpen(true)}>
          Change password
        </Button>
      </header>
      {sessions.isPending ? (
        <LoadingState />
      ) : sessions.isError ? (
        <ErrorState
          description={message(sessions.error)}
          onRetry={() => void sessions.refetch()}
        />
      ) : (
        <div className="session-list">
          {sessions.data.map((session) => (
            <article key={session.id}>
              <span>
                <LockKeyhole />
              </span>
              <div>
                <strong>{session.device}</strong>
                <p>
                  {session.current
                    ? "Current session"
                    : `Last active ${new Date(session.lastActiveAt).toLocaleString()}`}
                </p>
              </div>
              {session.current ? (
                <Badge tone="success">Current</Badge>
              ) : (
                <Button
                  variant="ghost"
                  loading={revoke.isPending}
                  onClick={() => revoke.mutate(session.id)}
                >
                  Sign out
                </Button>
              )}
            </article>
          ))}
          {!sessions.data.length && (
            <EmptyState
              title="No active sessions returned"
              description="The backend did not return any current device sessions."
            />
          )}
        </div>
      )}
      <Modal
        open={passwordOpen}
        onClose={() => setPasswordOpen(false)}
        title="Change password"
        description="Changing your password may revoke other active sessions."
        footer={
          <>
            <Button variant="ghost" onClick={() => setPasswordOpen(false)}>
              Cancel
            </Button>
            <Button
              form="change-password-form"
              type="submit"
              loading={password.isPending}
            >
              Change password
            </Button>
          </>
        }
      >
        <form id="change-password-form" className="form-grid" onSubmit={submit}>
          <Field
            className="field--full"
            name="currentPassword"
            label="Current password"
            type="password"
            required
          />
          <Field
            name="nextPassword"
            label="New password"
            type="password"
            minLength={8}
            required
          />
          <Field
            name="confirmation"
            label="Confirm password"
            type="password"
            minLength={8}
            required
          />
          {password.isError && (
            <div className="form-error field--full">
              {message(password.error)}
            </div>
          )}
        </form>
      </Modal>
    </section>
  );
}

export function LiveAnalyticsPage() {
  const { user } = useAuth();
  const canExport = hasPermission(user, "reports:export");
  const [range, setRange] = useState<"semester" | "previous_semester" | "year">("semester");
  const [exporting, setExporting] = useState(false);
  const toast = useToast();
  const query = useQuery({
    queryKey: queryKeys.analytics({ range }),
    queryFn: async () => (await analyticsService.get({ range })).data,
  });
  return (
    <>
      <PageHeader
        eyebrow="Analytics and reports"
        title="Chapel insights"
        description="Backend-generated summaries with privacy-respecting decision support."
        actions={
          query.data && canExport && (
            <Button
              variant="secondary"
              icon={<Download />}
              loading={exporting}
              disabled={exporting}
              onClick={() => {
                setExporting(true);
                void analyticsService.exportPdf({ range })
                  .catch((error) => toast(message(error), "error"))
                  .finally(() => setExporting(false));
              }}
            >
              Export report
            </Button>
          )
        }
      />
      <div className="report-toolbar">
        <label>
          <CalendarDays />
          <span>Date range</span>
          <select
            value={range}
            onChange={(event) => setRange(event.target.value as typeof range)}
          >
            <option value="semester">Last 6 months</option>
            <option value="previous_semester">Previous 6 months</option>
            <option value="year">Last 12 months</option>
          </select>
        </label>
      </div>
      {query.isPending ? (
        <LoadingState />
      ) : query.isError ? (
        <ErrorState
          description={message(query.error)}
          onRetry={() => void query.refetch()}
        />
      ) : (
        <>
          <div className="metric-grid">
            {query.data.metrics.map((metric) => (
              <article className="metric-card" key={metric.label}>
                <small>{metric.label}</small>
                <strong>{metric.value}</strong>
                <p>{metric.note}</p>
              </article>
            ))}
          </div>
          <div className="analytics-grid">
            <section className="panel panel--wide">
              <header className="panel-heading">
                <div>
                  <h2>Attendance over time</h2>
                  <p>Selected reporting period</p>
                </div>
              </header>
              <div className="chart-wrap">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={query.data.attendanceTrend}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="week" />
                    <YAxis />
                    <Tooltip />
                    <Area
                      dataKey="attendance"
                      stroke="var(--purple-500)"
                      fill="var(--purple-100)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </section>
            <section className="panel">
              <header className="panel-heading">
                <div>
                  <h2>Attendance by level</h2>
                  <p>Authorized aggregated values</p>
                </div>
              </header>
              <div className="chart-wrap">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart layout="vertical" data={query.data.byLevel}>
                    <XAxis type="number" />
                    <YAxis type="category" dataKey="name" />
                    <Tooltip />
                    <Bar dataKey="value" fill="var(--purple-500)" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
          </div>
          <div className="insight-note">
            <AlertTriangle />
            <div>
              <strong>Decision support only</strong>
              <p>
                Patterns may guide considerate follow-up but must not be treated
                as judgments about an individual.
              </p>
            </div>
          </div>
        </>
      )}
    </>
  );
}
