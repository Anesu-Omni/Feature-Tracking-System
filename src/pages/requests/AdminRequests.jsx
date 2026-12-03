import { useState } from "react";
import Icon from "../../components/Icon/Icon";
import RequestTable from "../../components/RequestTable/RequestTable";
import { exportToCSV, getMonthKey } from "../../utils/requestHelpers";
import {
  getRequestScope,
  getSlaInfo,
  MAX_ACTIVE_TASKS_PER_DEVELOPER,
} from "../../utils/requestWorkflow";
import "./AdminRequests.css";

const PRIORITY_COLORS = { High: "#ef4444", Medium: "#f59e0b", Low: "#3987ed" };
const REQUEST_STATUSES = ["Pending", "Approved", "In Progress", "In Testing", "Completed"];

function getPreviousMonthKey(value) {
  const [year, month] = value.split("-").map(Number);
  return getMonthKey(new Date(year, month - 2, 1));
}

function getTrend(current, previous, inverse = false) {
  if (!previous) return { label: current ? "New" : "0%", direction: current ? 1 : 0 };
  const change = Math.round(((current - previous) / previous) * 100);
  return {
    label: `${change > 0 ? "+" : ""}${change}%`,
    direction: change === 0 ? 0 : (change > 0 ? 1 : -1) * (inverse ? -1 : 1),
  };
}

function formatRelativeTime(value, now) {
  const timestamp = new Date(value).getTime();
  if (!Number.isFinite(timestamp)) return "Unknown time";
  const minutes = Math.max(0, Math.floor((now - timestamp) / 60000));
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return days < 30 ? `${days}d ago` : new Date(value).toLocaleDateString();
}

function formatDate(value) {
  const date = new Date(value);
  return Number.isFinite(date.getTime())
    ? date.toLocaleDateString("en", { month: "short", day: "2-digit", year: "numeric" })
    : "Date not recorded";
}

function getActivities(requests) {
  return requests
    .flatMap((request) => [
      {
        id: `${request.id}-created`,
        request,
        occurredAt: request.createdAt,
        actor: request.requester || "Requester",
        text: "submitted a feature request",
        tone: "new",
      },
      ...(request.stageHistory || [])
        .filter((event) => event.stage !== "Submitted")
        .map((event, index) => ({
          id: `${request.id}-${event.stage}-${index}`,
          request,
          occurredAt: event.occurredAt,
          actor: event.actor || "Team member",
          text: {
            Approved: "approved the request",
            Assigned: `assigned to ${request.assignedDeveloper || "a developer"}`,
            "In Development": "moved the request to In Progress",
            "In Testing": "submitted the request for testing",
            Completed: "completed the request",
          }[event.stage] || `updated the request to ${event.stage}`,
          tone: event.stage === "Completed" || event.stage === "Approved" ? "done" : "progress",
        })),
      ...(request.comments || []).map((comment, index) => ({
        id: comment.id || `${request.id}-comment-${index}`,
        request,
        occurredAt: comment.occurredAt,
        actor: comment.author || "Team member",
        text: "added a comment",
        tone: "comment",
      })),
    ])
    .filter((activity) => Number.isFinite(new Date(activity.occurredAt).getTime()))
    .sort((a, b) => new Date(b.occurredAt) - new Date(a.occurredAt))
    .slice(0, 3);
}

function PanelHeading({ icon, children, action }) {
  return (
    <header className="admin-requests-panel-heading">
      <Icon name={icon} />
      <h2>{children}</h2>
      {action}
    </header>
  );
}

function AdminRequests({
  requests,
  allRequests,
  permissions,
  requestView,
  periodLabel,
  systems,
  developers,
  developerWorkloads,
  now,
  availableMonths,
  searchQuery,
  onSearchChange,
  monthFilter,
  onMonthChange,
  systemFilter,
  onSystemChange,
  onFilterChange,
  slaFilter,
  onSlaFilterChange,
  onStatusChange,
  onAssignDeveloper,
  onDelete,
  onCreateRequest,
  onViewReports,
}) {
  const [viewMode, setViewMode] = useState("table");
  const previousMonth = monthFilter === "all" ? "" : getPreviousMonthKey(monthFilter);
  const matchesSummaryFilters = (request, selectedMonth) =>
    (selectedMonth === "all" || getMonthKey(new Date(request.createdAt)) === selectedMonth) &&
    (systemFilter === "All" || request.system === systemFilter) &&
    (requestView.priority === "All" || request.priority === requestView.priority);
  const summaryRequests = allRequests.filter((request) => matchesSummaryFilters(request, monthFilter));
  const previousRequests = previousMonth
    ? allRequests.filter((request) => matchesSummaryFilters(request, previousMonth))
    : [];
  const countStatus = (rows, status) => rows.filter((request) => request.status === status).length;
  const overdueCount = (rows) => rows.filter((request) => getSlaInfo(request, now)?.overdue).length;
  const currentOverdue = overdueCount(summaryRequests);
  const previousOverdue = overdueCount(previousRequests);
  const stats = [
    { title: "Total Requests", value: summaryRequests.length, previous: previousRequests.length, icon: "file", tone: "blue", status: "All" },
    { title: "Pending Review", value: countStatus(summaryRequests, "Pending"), previous: countStatus(previousRequests, "Pending"), icon: "clock", tone: "orange", status: "Pending" },
    { title: "In Progress", value: countStatus(summaryRequests, "In Progress"), previous: countStatus(previousRequests, "In Progress"), icon: "activity", tone: "purple", status: "In Progress" },
    { title: "Completed", value: countStatus(summaryRequests, "Completed"), previous: countStatus(previousRequests, "Completed"), icon: "check", tone: "green", status: "Completed" },
    { title: "Overdue", value: currentOverdue, previous: previousOverdue, icon: "alert", tone: "red", status: "Overdue", inverse: true },
  ];
  const priorityData = ["High", "Medium", "Low"].map((priority) => ({
    priority,
    count: summaryRequests.filter((request) => request.priority === priority).length,
    color: PRIORITY_COLORS[priority],
  }));
  const priorityTotal = priorityData.reduce((total, item) => total + item.count, 0);
  let donutProgress = 0;
  const donutSegments = priorityData.map((item) => {
    const start = donutProgress;
    donutProgress += priorityTotal ? (item.count / priorityTotal) * 100 : 0;
    return `${item.color} ${start}% ${donutProgress}%`;
  });
  const workflowData = [
    { label: "Submitted", status: "Pending" },
    { label: "Approved", status: "Approved" },
    { label: "In Progress", status: "In Progress" },
    { label: "In Testing", status: "In Testing" },
    { label: "Completed", status: "Completed" },
  ].map((stage) => ({
    ...stage,
    count: countStatus(summaryRequests, stage.status),
  }));
  const reviewNeeded = summaryRequests.filter(
    (request) => request.status === "Pending" &&
      (!permissions.canApproveMajor || getRequestScope(request) === "Major"),
  ).length;
  const activeRequests = summaryRequests.filter((request) => request.status !== "Completed");
  const assignedCount = activeRequests.filter((request) => request.assignedDeveloper).length;
  const inProgressCount = countStatus(summaryRequests, "In Progress");
  const deadlines = summaryRequests
    .map((request) => {
      const sla = getSlaInfo(request, now);
      return sla ? { request, ...sla } : null;
    })
    .filter(Boolean)
    .sort((a, b) => a.dueAt - b.dueAt)
    .slice(0, 3);
  const activities = getActivities(summaryRequests);
  const roleName = permissions.isLeader
    ? "Project Leader"
    : permissions.isPM
      ? "Project Manager"
      : "Supervisor";
  const readOnly = !permissions.canUpdateProgress && !permissions.canAssignDeveloper;
  const totalPriorityCount = (count) =>
    priorityTotal ? `${((count / priorityTotal) * 100).toFixed(1)}%` : "0%";

  const applyStatFilter = (status) => {
    onSlaFilterChange("All");
    onFilterChange("priority", "All");
    onFilterChange("status", status);
  };

  return (
    <section className="admin-requests-page" aria-label="Feature request management">
      <div className="admin-requests-access">
        <span className={`admin-access-badge${readOnly ? " is-read-only" : " is-manager"}`}>
          <Icon name={readOnly ? "shield" : "users"} />
          {readOnly ? `Read-only overview · ${roleName}` : `Management actions · ${roleName}`}
        </span>
        {readOnly && <span>Requests and reports are available to review; changes are restricted to project leaders.</span>}
      </div>

      <div className="admin-requests-stats">
        {stats.map((stat) => {
          const change = monthFilter === "all" ? null : getTrend(stat.value, stat.previous, stat.inverse);
          return (
            <button
              type="button"
              className={`admin-request-stat is-${stat.tone}`}
              key={stat.title}
              onClick={() => {
                if (stat.status === "Overdue") {
                  onSlaFilterChange(slaFilter === "Overdue" ? "All" : "Overdue");
                  onFilterChange("status", "All");
                  onFilterChange("priority", "All");
                } else {
                  applyStatFilter(stat.status);
                }
              }}
            >
              <span className="admin-request-stat-icon"><Icon name={stat.icon} /></span>
              <span className="admin-request-stat-copy">
                <span>{stat.title}</span>
                <strong>{stat.value}</strong>
                {change && (
                  <small className={`admin-request-trend${change.direction > 0 ? " is-up" : change.direction < 0 ? " is-down" : ""}`}>
                    {change.label}
                  </small>
                )}
              </span>
            </button>
          );
        })}
      </div>

      <div className="admin-requests-overview">
        <section className="admin-requests-panel admin-workflow-panel">
          <PanelHeading icon="activity">
            Request Progress Overview
            <span className="admin-live-indicator"><i /> Live</span>
          </PanelHeading>
          <p className="admin-workflow-intro">Track feature requests across their workflow stages.</p>
          <div className="admin-workflow-bars">
            {workflowData.map((stage) => (
              <button
                type="button"
                key={stage.status}
                className="admin-workflow-row"
                onClick={() => applyStatFilter(stage.status)}
              >
                <span className="admin-workflow-label">
                  <strong>{stage.label}</strong>
                  <small>{stage.count} {stage.count === 1 ? "request" : "requests"} · {summaryRequests.length ? Math.round((stage.count / summaryRequests.length) * 100) : 0}%</small>
                </span>
                <span className="admin-workflow-track">
                  <i style={{ width: `${summaryRequests.length ? (stage.count / summaryRequests.length) * 100 : 0}%` }} />
                </span>
              </button>
            ))}
          </div>
        </section>

        <section className="admin-requests-panel admin-priority-panel">
          <PanelHeading icon="reports">Requests by Priority</PanelHeading>
          <div className="admin-priority-content">
            <div
              className="admin-priority-donut"
              role="img"
              aria-label={`Priority breakdown: ${priorityData.map((item) => `${item.priority} ${item.count}`).join(", ")}`}
              style={{ background: `conic-gradient(${donutSegments.join(", ")})` }}
            >
              <span><strong>{priorityTotal}</strong><small>Total</small></span>
            </div>
            <ul className="admin-priority-legend">
              {priorityData.map((item) => (
                <li key={item.priority}>
                  <i style={{ backgroundColor: item.color }} />
                  <span>{item.priority}</span>
                  <strong>{item.count}</strong>
                  <small>{totalPriorityCount(item.count)}</small>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <div className="admin-requests-side-overview">
          <section className="admin-attention-card">
            <div><Icon name="alert" /><h2>Attention Needed</h2></div>
            <strong>{reviewNeeded}</strong>
            <p>{permissions.canApproveMajor ? "Major requests awaiting your approval." : "Requests currently awaiting review or approval."}</p>
            <button type="button" onClick={() => applyStatFilter("Pending")}>
              View Details <span aria-hidden="true">→</span>
            </button>
          </section>
          <section className="admin-requests-panel admin-team-panel">
            <PanelHeading icon="users">Team Bandwidth</PanelHeading>
            <div className="admin-team-metrics">
              <div><small>Developers</small><strong>{developers.length}</strong></div>
              <div><small>Assigned</small><strong>{assignedCount}</strong></div>
              <div><small>In Progress</small><strong>{inProgressCount}</strong></div>
            </div>
            <div className="admin-team-loads">
              {[...developers]
                .sort((left, right) => (developerWorkloads[right] || 0) - (developerWorkloads[left] || 0))
                .slice(0, 3)
                .map((developer) => {
                  const count = developerWorkloads[developer] || 0;
                  return (
                    <div key={developer}>
                      <span>{developer}</span>
                      <i><b style={{ width: `${Math.min(100, (count / MAX_ACTIVE_TASKS_PER_DEVELOPER) * 100)}%` }} /></i>
                      <small>{count}</small>
                    </div>
                  );
                })}
            </div>
          </section>
        </div>
      </div>

      <section className="admin-requests-panel admin-recent-requests">
        <PanelHeading icon="requests">
          Recent Feature Requests
          <span className="admin-request-result-count">{requests.length} shown · {periodLabel}</span>
        </PanelHeading>
        <div className="admin-request-filters">
          <label className="admin-request-search">
            <Icon name="search" />
            <span className="admin-sr-only">Search requests</span>
            <input
              type="search"
              value={searchQuery}
              onChange={(event) => onSearchChange(event.target.value)}
              placeholder="Search requests..."
            />
          </label>
          <label>
            <span className="admin-sr-only">Filter by month</span>
            <select aria-label="Filter by month" value={monthFilter} onChange={(event) => onMonthChange(event.target.value)}>
              <option value="all">All months</option>
              {availableMonths.map((month) => <option key={month.value} value={month.value}>{month.label}</option>)}
            </select>
          </label>
          <label>
            <span className="admin-sr-only">Filter by system</span>
            <select aria-label="Filter by system" value={systemFilter} onChange={(event) => onSystemChange(event.target.value)}>
              <option value="All">All systems</option>
              {systems.map((system) => <option key={system} value={system}>{system}</option>)}
            </select>
          </label>
          <label>
            <span className="admin-sr-only">Filter by priority</span>
            <select aria-label="Filter by priority" value={requestView.priority} onChange={(event) => onFilterChange("priority", event.target.value)}>
              <option value="All">All priorities</option>
              {["High", "Medium", "Low"].map((priority) => <option key={priority} value={priority}>{priority}</option>)}
            </select>
          </label>
          <label>
            <span className="admin-sr-only">Filter by status</span>
            <select aria-label="Filter by status" value={requestView.status} onChange={(event) => onFilterChange("status", event.target.value)}>
              <option value="All">All statuses</option>
              {REQUEST_STATUSES.map((status) => <option key={status} value={status}>{status}</option>)}
            </select>
          </label>
          <label>
            <span className="admin-sr-only">Filter by SLA</span>
            <select aria-label="Filter by SLA" value={slaFilter} onChange={(event) => onSlaFilterChange(event.target.value)}>
              <option value="All">All deadlines</option>
              <option value="Overdue">Overdue only</option>
            </select>
          </label>
          <div className="admin-request-view-toggle" role="group" aria-label="Request display mode">
            <button type="button" className={viewMode === "table" ? "is-active" : ""} aria-pressed={viewMode === "table"} onClick={() => setViewMode("table")}>
              <Icon name="file" /> Table
            </button>
            <button type="button" className={viewMode === "kanban" ? "is-active" : ""} aria-pressed={viewMode === "kanban"} onClick={() => setViewMode("kanban")}>
              <Icon name="dashboard" /> Board
            </button>
          </div>
        </div>

        {viewMode === "table" ? (
          <RequestTable
            requests={requests}
            permissions={permissions}
            developers={developers}
            developerWorkloads={developerWorkloads}
            now={now}
            onStatusChange={onStatusChange}
            onAssignDeveloper={onAssignDeveloper}
            onDelete={onDelete}
            variant="compact"
          />
        ) : (
          <div className="admin-kanban-board">
            {REQUEST_STATUSES.map((status) => {
              const statusRequests = requests.filter((request) => request.status === status);
              return (
                <section key={status} className="admin-kanban-column">
                  <h3>{status}<span>{statusRequests.length}</span></h3>
                  {statusRequests.length ? statusRequests.map((request) => {
                    const sla = getSlaInfo(request, now);
                    return (
                      <article key={request.id} className="admin-kanban-card">
                        <div><strong>{request.id}</strong><span className={`priority ${request.priority.toLowerCase()}`}>{request.priority}</span></div>
                        <h4>{request.title}</h4>
                        <p>{request.system}</p>
                        <small>{request.assignedDeveloper || "Unassigned"}</small>
                        {sla && <time className={sla.overdue ? "is-overdue" : ""}>Due {formatDate(sla.dueAt)}</time>}
                      </article>
                    );
                  }) : <p className="admin-kanban-empty">No requests</p>}
                </section>
              );
            })}
          </div>
        )}
        {readOnly && <p className="admin-readonly-note">Status, assignment, and approval controls are available to Project Leaders only.</p>}
      </section>

      <div className="admin-requests-bottom">
        <section className="admin-requests-panel admin-activity-panel">
          <PanelHeading
            icon="bolt"
            action={(
              <button type="button" className="admin-inline-link" onClick={() => {
                onSearchChange("");
                onFilterChange("status", "All");
                onFilterChange("priority", "All");
                onSlaFilterChange("All");
              }}>
                View All <span aria-hidden="true">→</span>
              </button>
            )}
          >
            Recent Activity
          </PanelHeading>
          {activities.length ? (
            <ol>
              {activities.map((activity) => (
                <li key={activity.id}>
                  <i className={`is-${activity.tone}`} />
                  <strong>{activity.actor}</strong>
                  <span>{activity.text} · {activity.request.id}</span>
                  <time>{formatRelativeTime(activity.occurredAt, now)}</time>
                </li>
              ))}
            </ol>
          ) : <p className="admin-panel-empty">No recent request activity.</p>}
        </section>

        <section className="admin-requests-panel admin-deadlines-panel">
          <PanelHeading
            icon="calendar"
            action={(
              <button type="button" className="admin-inline-link" onClick={() => {
                onSlaFilterChange("Overdue");
                onMonthChange("all");
              }}>
                View All <span aria-hidden="true">→</span>
              </button>
            )}
          >
            Upcoming Deadlines
          </PanelHeading>
          {deadlines.length ? (
            <ul>
              {deadlines.map(({ request, dueAt, overdue, label }) => (
                <li key={request.id}>
                  <i className={overdue ? "is-overdue" : ""} />
                  <strong>{request.id} – {request.title}</strong>
                  <time className={overdue ? "is-overdue" : ""}>{formatDate(dueAt)}</time>
                  <span className={overdue ? "is-overdue" : ""}>{label}</span>
                </li>
              ))}
            </ul>
          ) : <p className="admin-panel-empty">No active requests with a recorded SLA deadline.</p>}
        </section>

        <section className="admin-requests-panel admin-quick-actions">
          <PanelHeading icon="bolt">Quick Actions</PanelHeading>
          <div>
            {permissions.canCreateRequest && (
              <button type="button" onClick={onCreateRequest}><Icon name="plus" /> Create New Request</button>
            )}
            <button type="button" onClick={() => exportToCSV(requests)}><Icon name="download" /> Export Report</button>
            {permissions.canViewReports && (
              <button type="button" onClick={onViewReports}><Icon name="reports" /> View Reports</button>
            )}
          </div>
        </section>
      </div>
    </section>
  );
}

export default AdminRequests;
