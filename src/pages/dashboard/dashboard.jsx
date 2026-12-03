import { useState } from "react";
import Icon from "../../components/Icon/Icon";
import {
  formatMonthLabel,
  getMonthKey,
} from "../../utils/requestHelpers";
import {
  getCurrentWorkflowStage,
  getRequestScope,
  getSlaInfo,
  getStageTimestamp,
  MAX_ACTIVE_TASKS_PER_DEVELOPER,
} from "../../utils/requestWorkflow";
import { AVAILABLE_DEVELOPERS } from "../../data/sampleData.js";
import "./dashboard.css";

const PRIORITY_COLORS = { High: "#d9383a", Medium: "#2f75bd", Low: "#4a82b8" };

function Dashboard({
  requests,
  permissions,
  onOpenRequests,
  onStatusChange,
  now,
  onRefresh,
}) {
  if (!permissions.isDev) {
    return (
      <AdminDashboard
        requests={requests}
        onOpenRequests={onOpenRequests}
        now={now}
        onRefresh={onRefresh}
      />
    );
  }

  return (
    <DeveloperDashboard
      requests={requests}
      permissions={permissions}
      onOpenRequests={onOpenRequests}
      onStatusChange={onStatusChange}
      now={now}
      onRefresh={onRefresh}
    />
  );
}

function getCountTrend(current, previous, inverse = false) {
  const difference = current - previous;
  const direction = difference === 0
    ? 0
    : (difference > 0 ? 1 : -1) * (inverse ? -1 : 1);
  return {
    direction,
    value: `${direction > 0 ? "↑" : direction < 0 ? "↓" : "→"} ${Math.abs(difference)}`,
  };
}

function formatDueDate(value, now) {
  const dueDate = new Date(value);
  const today = new Date(now);
  dueDate.setHours(0, 0, 0, 0);
  today.setHours(0, 0, 0, 0);
  const dayDifference = Math.round((dueDate - today) / 86400000);
  if (dayDifference === 0) return "Today";
  if (dayDifference === 1) return "Tomorrow";
  if (dayDifference === -1) return "Yesterday";
  return dueDate.toLocaleDateString("en", {
    month: "short",
    day: "2-digit",
    year: "numeric",
  });
}

function DeveloperDashboard({
  requests,
  permissions,
  onOpenRequests,
  onStatusChange,
  now,
  onRefresh,
}) {
  const currentMonth = getMonthKey(new Date(now));
  const [monthFilter, setMonthFilter] = useState(currentMonth);
  const [selectedRequestId, setSelectedRequestId] = useState("");
  const monthOptions = [
    ...new Set([
      currentMonth,
      ...requests
        .map((request) => new Date(request.createdAt))
        .filter((date) => Number.isFinite(date.getTime()))
        .map(getMonthKey),
    ]),
  ].sort((a, b) => b.localeCompare(a));
  const monthRequests = requests.filter(
    (request) =>
      monthFilter === "all" ||
      getMonthKey(new Date(request.createdAt)) === monthFilter,
  );
  const previousMonth = monthFilter === "all" ? "" : getPreviousMonthKey(monthFilter);
  const previousMonthRequests = previousMonth
    ? requests.filter(
        (request) => getMonthKey(new Date(request.createdAt)) === previousMonth,
      )
    : [];
  const countStatus = (rows, status) =>
    rows.filter((request) => request.status === status).length;
  const overdueCount = (rows) =>
    rows.filter((request) => getSlaInfo(request, now)?.overdue).length;
  const statValues = [
    {
      title: "My Assigned Requests",
      value: monthRequests.length,
      previous: previousMonthRequests.length,
      icon: "requests",
      tone: "blue",
      inverse: false,
      view: {},
    },
    {
      title: "In Progress",
      value: countStatus(monthRequests, "In Progress"),
      previous: countStatus(previousMonthRequests, "In Progress"),
      icon: "clock",
      tone: "purple",
      inverse: false,
      view: { status: "In Progress" },
    },
    {
      title: "Completed",
      value: countStatus(monthRequests, "Completed"),
      previous: countStatus(previousMonthRequests, "Completed"),
      icon: "check",
      tone: "green",
      inverse: false,
      view: { status: "Completed" },
    },
    {
      title: "Overdue",
      value: overdueCount(monthRequests),
      previous: overdueCount(previousMonthRequests),
      icon: "alert",
      tone: "red",
      inverse: true,
      view: { slaFilter: "Overdue" },
    },
  ];
  const progressCount = countStatus(monthRequests, "In Progress");
  const todoCount = countStatus(monthRequests, "Pending") + countStatus(monthRequests, "Approved");
  const testingCount = countStatus(monthRequests, "In Testing");
  const activeCount = progressCount + todoCount + testingCount;
  const statusData = [
    { label: "In Progress", value: progressCount, color: "#1688f6" },
    { label: "To Do", value: todoCount, color: "#10b981" },
    { label: "Testing", value: testingCount, color: "#8b5cf6" },
  ];
  let donutStart = 0;
  const donutStops = statusData.map((item) => {
    const start = donutStart;
    donutStart += activeCount ? (item.value / activeCount) * 100 : 0;
    return `${item.color} ${start}% ${donutStart}%`;
  });
  const deadlines = monthRequests
    .map((request) => {
      const sla = getSlaInfo(request, now);
      return sla ? { request, dueAt: sla.dueAt, overdue: sla.overdue } : null;
    })
    .filter(Boolean)
    .sort((a, b) => a.dueAt - b.dueAt)
    .slice(0, 3);
  const activities = getRecentActivity(monthRequests);
  const selectedRequest = monthRequests.find((request) => request.id === selectedRequestId)
    || monthRequests.find((request) => request.status !== "Completed")
    || monthRequests[0]
    || null;
  const selectedStage = selectedRequest
    ? getCurrentWorkflowStage(selectedRequest)
    : "Submitted";
  const currentStageIndex = {
    Submitted: 0,
    Approved: 0,
    Assigned: 0,
    "In Development": 1,
    "In Testing": 2,
    Completed: 3,
  }[selectedStage] ?? 0;
  const workflowSteps = [
    { label: "Assigned", stage: "Assigned" },
    { label: "In Progress", stage: "In Development" },
    { label: "Testing", stage: "In Testing" },
    { label: "Completed", stage: "Completed" },
  ];
  const nextStatus = selectedRequest?.status === "Approved"
    ? "In Progress"
    : selectedRequest?.status === "In Progress"
      ? "In Testing"
      : "";
  const updateLabel = selectedRequest?.status === "Pending"
    ? "Waiting for Approval"
    : selectedRequest?.status === "In Testing"
      ? "Awaiting QA Sign-off"
      : selectedRequest?.status === "Completed"
        ? "Completed"
        : "Update Status";
  const monthLabel = monthFilter === "all"
    ? "All Dates"
    : formatMonthLabel(new Date(`${monthFilter}-01T00:00:00`));

  const openRequests = (filters = {}) => {
    onOpenRequests({
      month: monthFilter,
      ...filters,
    });
  };

  return (
    <section className="developer-dashboard">
      <header className="developer-dashboard-header">
        <div className="developer-dashboard-title">
          <span className="developer-dashboard-mark" aria-hidden="true">&lt;/&gt;</span>
          <div>
            <h1>Developer Dashboard</h1>
            <p>Track your assigned feature requests and update progress.</p>
          </div>
        </div>
        <div className="developer-dashboard-controls">
          <label className="developer-dashboard-month">
            <Icon name="calendar" />
            <span className="sr-only">Filter assigned requests by month</span>
            <select
              aria-label="Filter assigned requests by month"
              value={monthFilter}
              onChange={(event) => setMonthFilter(event.target.value)}
            >
              <option value="all">All Dates</option>
              {monthOptions.map((month) => (
                <option key={month} value={month}>
                  {formatMonthLabel(new Date(`${month}-01T00:00:00`))}
                </option>
              ))}
            </select>
          </label>
          <button type="button" className="developer-dashboard-refresh" onClick={onRefresh}>
            <span aria-hidden="true">↻</span>
            Refresh
          </button>
        </div>
      </header>

      <div className="developer-dashboard-stats">
        {statValues.map((stat) => {
          const trend = monthFilter === "all"
            ? null
            : getCountTrend(stat.value, stat.previous, stat.inverse);
          return (
            <button
              className={`developer-stat-card developer-stat-${stat.tone}`}
              key={stat.title}
              type="button"
              onClick={() => openRequests(stat.view)}
            >
              <span className="developer-stat-icon"><Icon name={stat.icon} /></span>
              <span className="developer-stat-copy">
                <span className="developer-stat-title">{stat.title}</span>
                <span className="developer-stat-value-row">
                  <strong>{stat.value}</strong>
                  {trend && (
                    <small className={`developer-stat-trend${trend.direction < 0 ? " is-down" : trend.direction === 0 ? " is-neutral" : ""}`}>
                      {trend.value}
                    </small>
                  )}
                </span>
                <span className="developer-stat-caption">
                  {trend ? "vs last month" : "all dates"}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      <div className="developer-dashboard-grid developer-dashboard-grid-top">
        <section className="developer-panel developer-status-panel">
          <DashboardPanelHeading icon="reports" title="My Tasks by Status" />
          <div className="developer-status-content">
            <div
              className="developer-status-donut"
              role="img"
              aria-label={`Task status: ${statusData.map((item) => `${item.label} ${item.value}`).join(", ")}`}
              style={{
                background: activeCount
                  ? `conic-gradient(${donutStops.join(", ")})`
                  : "conic-gradient(#e5ebf5 0% 100%)",
              }}
            >
              <span>
                <strong>{activeCount}</strong>
                <small>Total</small>
              </span>
            </div>
            <ul className="developer-status-legend">
              {statusData.map((item) => (
                <li key={item.label}>
                  <i style={{ backgroundColor: item.color }} />
                  <span>{item.label}</span>
                  <strong>{item.value}</strong>
                  <small>{activeCount ? `${((item.value / activeCount) * 100).toFixed(1)}%` : "0%"}</small>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="developer-panel developer-deadlines-panel">
          <DashboardPanelHeading icon="bolt" title="Upcoming Deadlines" />
          {deadlines.length ? (
            <div className="developer-deadlines-table-wrap">
              <table className="developer-deadlines-table">
                <thead>
                  <tr>
                    <th>Request ID</th>
                    <th>Title</th>
                    <th>Priority</th>
                    <th>Due Date</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {deadlines.map(({ request, dueAt, overdue }) => (
                    <tr
                      key={request.id}
                      className={selectedRequest?.id === request.id ? "is-selected" : ""}
                      onClick={() => setSelectedRequestId(request.id)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          setSelectedRequestId(request.id);
                        }
                      }}
                      tabIndex={0}
                      aria-selected={selectedRequest?.id === request.id}
                    >
                      <td><strong>{request.id}</strong></td>
                      <td className="developer-deadline-title">{request.title}</td>
                      <td><span className={`developer-priority-badge is-${request.priority.toLowerCase()}`}>{request.priority}</span></td>
                      <td className={overdue ? "is-overdue" : ""}>{formatDueDate(dueAt, now)}</td>
                      <td><span className={`developer-status-badge is-${request.status.toLowerCase().replace(/\s+/g, "-")}`}>{request.status}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="developer-panel-empty">No active requests with a recorded deadline for {monthLabel}.</p>
          )}
        </section>
      </div>

      <div className="developer-dashboard-grid developer-dashboard-grid-bottom">
        <section className="developer-panel developer-activity-panel">
          <DashboardPanelHeading icon="users" title="My Request Activity" />
          {activities.length ? (
            <ol className="developer-activity-list">
              {activities.map((activity) => (
                <li className="developer-activity-item" key={activity.id}>
                  <i className={`is-${activity.tone}`} />
                  <time dateTime={activity.occurredAt}>{formatRelativeTime(activity.occurredAt, now)}</time>
                  <span>{activity.request.id} {activity.text}</span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="developer-panel-empty">No request activity for {monthLabel}.</p>
          )}
        </section>

        <section className="developer-panel developer-request-details">
          <DashboardPanelHeading icon="star" title="Request Details" />
          {selectedRequest ? (
            <>
              <div className="developer-request-title">
                <strong>{selectedRequest.id}</strong>
                <h3>{selectedRequest.title}</h3>
                <span className="developer-request-badges">
                  <span className={`developer-priority-badge is-${selectedRequest.priority.toLowerCase()}`}>
                    {selectedRequest.priority} Priority
                  </span>
                  <span className={`developer-impact-badge is-${getRequestScope(selectedRequest).toLowerCase()}`}>
                    {getRequestScope(selectedRequest)} Impact
                  </span>
                </span>
              </div>
              <p className="developer-request-description">
                {selectedRequest.description || selectedRequest.details || "No additional description provided."}
              </p>
              <div className="developer-request-progress">
                <strong>Progress</strong>
                <div
                  className="developer-request-progress-track"
                  role="progressbar"
                  aria-label="Request workflow progress"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={selectedRequest.status === "Completed" ? 100 : Math.round(((currentStageIndex + 1) / workflowSteps.length) * 100)}
                >
                  <span style={{ width: `${selectedRequest.status === "Completed" ? 100 : ((currentStageIndex + 1) / workflowSteps.length) * 100}%` }} />
                </div>
                <strong>{selectedRequest.status === "Completed" ? 100 : Math.round(((currentStageIndex + 1) / workflowSteps.length) * 100)}%</strong>
              </div>
              <div className="developer-request-workflow">
                {workflowSteps.map((step, index) => {
                  const stepState = index < currentStageIndex
                    ? "is-complete"
                    : index === currentStageIndex
                      ? "is-current"
                      : "";
                  const stageDate = getStageTimestamp(selectedRequest, step.stage);
                  return (
                    <div className={`developer-workflow-step ${stepState}`} key={step.stage}>
                      <i>{index < currentStageIndex ? "✓" : ""}</i>
                      <strong>{step.label}</strong>
                      <small>{stageDate ? formatStageDateShort(stageDate) : index === currentStageIndex ? "(Current)" : ""}</small>
                    </div>
                  );
                })}
              </div>
              <button
                type="button"
                className="developer-update-status"
                disabled={!nextStatus || !permissions.canUpdateProgress}
                onClick={() => onStatusChange(selectedRequest.id, nextStatus)}
                title={!nextStatus ? "This request cannot be advanced by a developer at its current stage." : ""}
              >
                {updateLabel}<span aria-hidden="true">→</span>
              </button>
            </>
          ) : (
            <p className="developer-panel-empty">Select an assigned request to view its workflow.</p>
          )}
        </section>
      </div>
    </section>
  );
}

function formatStageDateShort(value) {
  return `(${new Date(value).toLocaleDateString("en", { month: "short", day: "2-digit" })})`;
}

function DashboardPanelHeading({ icon, title }) {
  return (
    <header className="developer-panel-heading">
      <Icon name={icon} />
      <h2>{title}</h2>
    </header>
  );
}

function getTrendChange(current, previous, inverse = false) {
  if (!previous) return current ? { value: "New", direction: 1 } : { value: "0%", direction: 0 };
  const change = Math.round(((current - previous) / previous) * 100);
  return {
    value: `${change > 0 ? "+" : ""}${change}%`,
    direction: change === 0 ? 0 : (change > 0 ? 1 : -1) * (inverse ? -1 : 1),
  };
}

function getPreviousMonthKey(monthKey) {
  const [year, month] = monthKey.split("-").map(Number);
  return getMonthKey(new Date(year, month - 2, 1));
}

function getTrendPoints(requests, type, now, monthFilter) {
  const buckets = Array(7).fill(0);
  const timestamps = requests
    .map((request) => new Date(request.createdAt).getTime())
    .filter(Number.isFinite);
  const earliest = Math.min(...timestamps);
  const latest = Math.max(...timestamps);

  requests.forEach((request) => {
    const createdAt = new Date(request.createdAt);
    if (!Number.isFinite(createdAt.getTime())) return;
    const bucket = monthFilter === "all"
      ? latest === earliest
        ? 6
        : Math.min(6, Math.floor(((createdAt.getTime() - earliest) / (latest - earliest)) * 7))
      : Math.min(6, Math.floor((createdAt.getDate() - 1) / 5));
    const matches = {
      total: true,
      pending: request.status === "Pending",
      inProgress: request.status === "In Progress",
      completed: request.status === "Completed",
      overdue: Boolean(getSlaInfo(request, now)?.overdue),
    }[type];
    if (matches) buckets[bucket] += 1;
  });

  const max = Math.max(1, ...buckets);
  return buckets
    .map((count, index) => {
      const x = (index / (buckets.length - 1)) * 100;
      const y = 28 - (count / max) * 24;
      return `${x},${y}`;
    })
    .join(" ");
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

function getRecentActivity(requests) {
  const activities = requests.flatMap((request) => {
    const events = [{
      id: `${request.id}-submitted`,
      request,
      occurredAt: request.createdAt,
      text: `submitted by ${request.requester || "a requester"}`,
      label: "New",
      tone: "new",
    }];
    (request.stageHistory || []).forEach((event, index) => {
      if (event.stage === "Submitted") return;
      const stageText = {
        Approved: "approved",
        Assigned: `assigned to ${request.assignedDeveloper || "a developer"}`,
        "In Development": "moved to In Progress",
        "In Testing": "moved to In Testing",
        Completed: "completed",
      }[event.stage] || `updated to ${event.stage}`;
      const tone = event.stage === "Completed" || event.stage === "Approved"
        ? "approved"
        : event.stage === "In Development" || event.stage === "In Testing"
          ? "progress"
          : "updated";
      events.push({
        id: `${request.id}-${event.stage}-${index}`,
        request,
        occurredAt: event.occurredAt,
        text: `${stageText}${event.actor ? ` by ${event.actor}` : ""}`,
        label: event.stage === "In Development" ? "In Progress" : event.stage,
        tone,
      });
    });
    return events;
  });

  return activities
    .filter((activity) => Number.isFinite(new Date(activity.occurredAt).getTime()))
    .sort((a, b) => new Date(b.occurredAt) - new Date(a.occurredAt))
    .slice(0, 5);
}

function AdminDashboard({ requests, onOpenRequests, now, onRefresh }) {
  const [monthFilter, setMonthFilter] = useState(() => getMonthKey(new Date(now)));
  const [systemFilter, setSystemFilter] = useState("All");
  const [priorityFilter, setPriorityFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState("All");
  const monthOptions = [
    ...new Set([
      getMonthKey(new Date(now)),
      ...requests
        .map((request) => new Date(request.createdAt))
        .filter((date) => Number.isFinite(date.getTime()))
        .map(getMonthKey),
    ]),
  ].sort((a, b) => b.localeCompare(a));
  const systems = [...new Set(requests.map((request) => request.system).filter(Boolean))].sort();
  const monthLabel = monthFilter === "all"
    ? "All dates"
    : formatMonthLabel(new Date(`${monthFilter}-01T00:00:00`));

  const matchingFilters = (request, selectedMonth) =>
    (selectedMonth === "all" || getMonthKey(new Date(request.createdAt)) === selectedMonth) &&
    (systemFilter === "All" || request.system === systemFilter) &&
    (priorityFilter === "All" || request.priority === priorityFilter) &&
    (statusFilter === "All" || request.status === statusFilter);
  const filteredRequests = requests.filter((request) => matchingFilters(request, monthFilter));
  const previousMonth = monthFilter === "all" ? "" : getPreviousMonthKey(monthFilter);
  const previousRequests = previousMonth
    ? requests.filter((request) => matchingFilters(request, previousMonth))
    : [];
  const count = (rows, status) => rows.filter((request) => request.status === status).length;
  const overdueRequests = (rows) =>
    rows.filter((request) => getSlaInfo(request, now)?.overdue);
  const overdueCount = overdueRequests(filteredRequests).length;
  const previousOverdueCount = overdueRequests(previousRequests).length;
  const stats = [
    { title: "Total Requests", value: filteredRequests.length, previous: previousRequests.length, icon: "file", tone: "blue", trend: "total" },
    { title: "Pending", value: count(filteredRequests, "Pending"), previous: count(previousRequests, "Pending"), icon: "clock", tone: "orange", trend: "pending" },
    { title: "In Progress", value: count(filteredRequests, "In Progress"), previous: count(previousRequests, "In Progress"), icon: "activity", tone: "purple", trend: "inProgress" },
    { title: "Completed", value: count(filteredRequests, "Completed"), previous: count(previousRequests, "Completed"), icon: "check", tone: "green", trend: "completed" },
    { title: "Overdue SLA", value: overdueCount, previous: previousOverdueCount, icon: "alert", tone: "red", trend: "overdue", inverse: true },
  ];
  const priorityData = ["High", "Medium", "Low"].map((priority) => ({
    priority,
    count: filteredRequests.filter((request) => request.priority === priority).length,
    color: PRIORITY_COLORS[priority],
  }));
  const priorityTotal = priorityData.reduce((total, item) => total + item.count, 0);
  let donutProgress = 0;
  const donutSegments = priorityData.map((item) => {
    const start = donutProgress;
    donutProgress += priorityTotal ? (item.count / priorityTotal) * 100 : 0;
    return `${item.color} ${start}% ${donutProgress}%`;
  });
  const majorApprovals = filteredRequests.filter(
    (request) => request.status === "Pending" && getRequestScope(request) === "Major",
  );
  const moderateChanges = filteredRequests.filter(
    (request) => getRequestScope(request) === "Moderate",
  ).length;
  const majorChanges = filteredRequests.filter(
    (request) => getRequestScope(request) === "Major",
  ).length;
  const roster = AVAILABLE_DEVELOPERS;
  const workload = roster
    .map((developer, index) => ({
      developer,
      index,
      count: filteredRequests.filter(
        (request) =>
          request.assignedDeveloper === developer && request.status !== "Completed",
      ).length,
    }))
    .sort((a, b) => b.count - a.count || a.index - b.index);
  const activeAssigned = filteredRequests.filter(
    (request) =>
      roster.includes(request.assignedDeveloper) && request.status !== "Completed",
  ).length;
  const unassigned = filteredRequests.filter(
    (request) =>
      (!request.assignedDeveloper || !roster.includes(request.assignedDeveloper)) &&
      request.status !== "Completed",
  ).length;
  const activities = getRecentActivity(filteredRequests);
  const openFilteredRequests = (filters = {}) => {
    onOpenRequests({
      month: monthFilter,
      system: systemFilter,
      priority: priorityFilter,
      status: statusFilter,
      ...filters,
    });
  };

  return (
    <section className="admin-dashboard">
      <header className="admin-dashboard-header">
        <div className="admin-dashboard-title">
          <span className="admin-dashboard-title-icon"><Icon name="dashboard" /></span>
          <div>
            <h1>Dashboard</h1>
            <p>Overview of feature requests and team performance.</p>
          </div>
        </div>
        <div className="admin-dashboard-filters">
          <label className="admin-dashboard-select">
            <span className="sr-only">Filter dashboard by month</span>
            <Icon name="calendar" />
            <select value={monthFilter} onChange={(event) => setMonthFilter(event.target.value)}>
              <option value="all">All Dates</option>
              {monthOptions.map((month) => (
                <option key={month} value={month}>{formatMonthLabel(new Date(`${month}-01T00:00:00`))}</option>
              ))}
            </select>
          </label>
          <label className="admin-dashboard-select">
            <span className="sr-only">Filter dashboard by system</span>
            <select value={systemFilter} onChange={(event) => setSystemFilter(event.target.value)}>
              <option value="All">All Systems</option>
              {systems.map((system) => <option key={system} value={system}>{system}</option>)}
            </select>
          </label>
          <label className="admin-dashboard-select">
            <span className="sr-only">Filter dashboard by priority</span>
            <select value={priorityFilter} onChange={(event) => setPriorityFilter(event.target.value)}>
              <option value="All">All Priorities</option>
              <option value="High">High</option>
              <option value="Medium">Medium</option>
              <option value="Low">Low</option>
            </select>
          </label>
          <label className="admin-dashboard-select">
            <span className="sr-only">Filter dashboard by status</span>
            <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
              <option value="All">All Status</option>
              {["Pending", "Approved", "In Progress", "In Testing", "Completed"].map((status) => (
                <option key={status} value={status}>{status}</option>
              ))}
            </select>
          </label>
          <button type="button" className="admin-dashboard-refresh" onClick={onRefresh}>
            <span aria-hidden="true">↻</span> Refresh
          </button>
        </div>
      </header>

      <div className="admin-stats-grid">
        {stats.map((stat) => {
          const change = monthFilter === "all"
            ? null
            : getTrendChange(stat.value, stat.previous, stat.inverse);
          return (
            <button
              type="button"
              className={`admin-stat-card admin-stat-${stat.tone}`}
              key={stat.title}
              onClick={() => openFilteredRequests(
                stat.title === "Pending"
                  ? { status: "Pending" }
                  : stat.title === "In Progress"
                    ? { status: "In Progress" }
                    : stat.title === "Completed"
                      ? { status: "Completed" }
                      : stat.title === "Overdue SLA"
                        ? { slaFilter: "Overdue", month: "all" }
                        : {},
              )}
            >
              <span className="admin-stat-icon"><Icon name={stat.icon} /></span>
              <span className="admin-stat-copy">
                <span className="admin-stat-label">{stat.title}</span>
                <span className="admin-stat-value-row">
                  <strong>{stat.value}</strong>
                  {change && (
                    <small className={`admin-stat-change ${change.direction > 0 ? "is-up" : change.direction < 0 ? "is-down" : "is-neutral"}`}>
                      {change.direction > 0 ? "↑" : change.direction < 0 ? "↓" : "→"} {change.value}
                    </small>
                  )}
                </span>
                <span className="admin-stat-caption">
                  {change ? "vs last month" : "all selected dates"}
                </span>
                <Sparkline requests={filteredRequests} type={stat.trend} now={now} monthFilter={monthFilter} />
              </span>
            </button>
          );
        })}
      </div>

      <div className="admin-dashboard-grid admin-dashboard-grid-charts">
        <section className="admin-panel admin-priority-panel">
          <PanelHeading icon="reports" title="Requests by Priority" />
          <div className="admin-priority-content">
            <div
              className="admin-priority-donut"
              style={{ background: priorityTotal ? `conic-gradient(${donutSegments.join(", ")})` : "conic-gradient(#e8eef6 0 100%)" }}
              role="img"
              aria-label={`Priority breakdown for ${priorityTotal} requests`}
            >
              <div><strong>{priorityTotal}</strong><span>Total</span></div>
            </div>
            <ul className="admin-priority-legend">
              {priorityData.map((item) => (
                <li key={item.priority}>
                  <i style={{ backgroundColor: item.color }} />
                  <span>{item.priority}</span>
                  <strong>{item.count}</strong>
                  <small>{priorityTotal ? ((item.count / priorityTotal) * 100).toFixed(1) : "0.0"}%</small>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="admin-panel admin-status-panel">
          <PanelHeading icon="activity" title="Request Status Overview" />
          <div className="admin-status-chart">
            {[
              { label: "Completed", value: count(filteredRequests, "Completed"), tone: "green" },
              { label: "In Progress", value: count(filteredRequests, "In Progress"), tone: "blue" },
              { label: "Pending", value: count(filteredRequests, "Pending"), tone: "orange" },
              { label: "Approved", value: count(filteredRequests, "Approved"), tone: "purple" },
              { label: "Overdue", value: overdueCount, tone: "red" },
            ].map((item) => {
              const max = Math.max(
                1,
                count(filteredRequests, "Completed"),
                count(filteredRequests, "In Progress"),
                count(filteredRequests, "Pending"),
                count(filteredRequests, "Approved"),
                overdueCount,
              );
              return (
                <button
                  type="button"
                  className={`admin-status-bar-column tone-${item.tone}`}
                  key={item.label}
                  onClick={() => openFilteredRequests(
                    item.label === "Overdue"
                      ? { slaFilter: "Overdue", month: "all" }
                      : { status: item.label },
                  )}
                  title={`${item.label}: ${item.value}`}
                >
                  <strong>{item.value}</strong>
                  <span className="admin-status-bar-track">
                    <i style={{ height: `${item.value ? Math.max(5, (item.value / max) * 100) : 0}%` }} />
                  </span>
                  <small>{item.label}</small>
                </button>
              );
            })}
          </div>
        </section>

        <section className="admin-major-card">
          <div className="admin-major-heading"><Icon name="alert" /><h2>Major Changes Awaiting Approval</h2></div>
          <strong className="admin-major-count">{majorApprovals.length}</strong>
          <p>Feature requests requiring Project Manager approval.</p>
          <button
            type="button"
            onClick={() => openFilteredRequests({
              status: "Pending",
              priority: "High",
              title: "Major Changes Awaiting Approval",
            })}
          >
            Review Approvals <span aria-hidden="true">→</span>
          </button>
          <span className="admin-major-decoration" aria-hidden="true"><Icon name="requests" /></span>
        </section>
      </div>

      <div className="admin-dashboard-grid admin-dashboard-grid-lower">
        <section className="admin-panel admin-bandwidth-panel">
          <PanelHeading icon="users" title="Team Bandwidth" aside="Live Overview" />
          <div className="admin-bandwidth-summary">
            <div><strong>{roster.length}</strong><span>Developers</span></div>
            <div><strong>{activeAssigned}</strong><span>Assigned Requests</span></div>
            <div><strong>{unassigned}</strong><span>Unassigned</span></div>
          </div>
          <div className="admin-workload-list">
            {workload.slice(0, 6).map((item) => (
              <button
                type="button"
                className="admin-workload-row"
                key={item.developer}
                onClick={() => openFilteredRequests({ searchQuery: item.developer })}
                title={`View requests assigned to ${item.developer}`}
              >
                <span>{item.developer}</span>
                <i><b style={{ width: `${Math.min(100, (item.count / MAX_ACTIVE_TASKS_PER_DEVELOPER) * 100)}%` }} /></i>
                <small>{item.count} assigned</small>
              </button>
            ))}
          </div>
          <button type="button" className="admin-dashboard-link" onClick={() => openFilteredRequests()}>
            View All Developers <span aria-hidden="true">→</span>
          </button>
        </section>

        <section className="admin-panel admin-impact-panel">
          <PanelHeading icon="systems" title="Change Impact Classification" />
          <div className="admin-impact-cards">
            <button
              type="button"
              className="admin-impact-card is-moderate"
              onClick={() => openFilteredRequests({ priority: "Medium", title: "Moderate Changes" })}
            >
              <span>Moderate Change</span>
              <strong>{moderateChanges}</strong>
              <p>Requests requiring moderate changes.</p>
              <Icon name="settings" />
            </button>
            <button
              type="button"
              className="admin-impact-card is-major"
              onClick={() => openFilteredRequests({ priority: "High", title: "Major Changes" })}
            >
              <span>Major Change</span>
              <strong>{majorChanges}</strong>
              <p>Requests requiring major changes.</p>
              <Icon name="alert" />
            </button>
          </div>
          <button type="button" className="admin-dashboard-link admin-impact-link" onClick={() => openFilteredRequests()}>
            View Details <span aria-hidden="true">→</span>
          </button>
        </section>

        <section className="admin-panel admin-activity-panel">
          <PanelHeading
            icon="activity"
            title="Recent Activity"
            action={(
              <button type="button" className="admin-activity-view-all" onClick={() => openFilteredRequests()}>
                View All <span aria-hidden="true">→</span>
              </button>
            )}
          />
          <div className="admin-activity-list">
            {activities.map((activity) => (
              <button
                type="button"
                className="admin-activity-row"
                key={activity.id}
                onClick={() => openFilteredRequests({ searchQuery: activity.request.id })}
              >
                <i className={`admin-activity-dot is-${activity.tone}`} />
                <span className="admin-activity-request">{activity.request.id}</span>
                <span className="admin-activity-description">{activity.text}</span>
                <time dateTime={activity.occurredAt}>{formatRelativeTime(activity.occurredAt, now)}</time>
                <small className={`admin-activity-badge is-${activity.tone}`}>{activity.label}</small>
              </button>
            ))}
            {!activities.length && <p className="admin-activity-empty">No activity for the selected filters.</p>}
          </div>
        </section>
      </div>
      <span className="admin-dashboard-period sr-only">Showing {filteredRequests.length} requests for {monthLabel}</span>
    </section>
  );
}

function Sparkline({ requests, type, now, monthFilter }) {
  const points = getTrendPoints(requests, type, now, monthFilter);
  const areaPath = points
    .split(" ")
    .map((point, index) => `${index === 0 ? "M" : "L"}${point}`)
    .join(" ");
  return (
    <svg className="admin-stat-sparkline" viewBox="0 0 100 32" preserveAspectRatio="none" aria-hidden="true">
      <path d={`${areaPath} L100,32 L0,32 Z`} />
      <polyline points={points} />
    </svg>
  );
}

function PanelHeading({ icon, title, aside, action }) {
  return (
    <header className="admin-panel-heading">
      <Icon name={icon} />
      <h2>{title}</h2>
      {aside && <span className="admin-panel-aside">{aside}</span>}
      {action}
    </header>
  );
}

export default Dashboard;
