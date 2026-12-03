import { useMemo, useState } from "react";
import Icon from "../../components/Icon/Icon";
import { exportToCSV } from "../../utils/requestHelpers";
import { getSlaInfo } from "../../utils/requestWorkflow";
import "./reports.css";

const DAY_MS = 86400000;
const STATUS_COLORS = {
  Pending: "#f59e0b",
  Approved: "#22a447",
  "In Progress": "#0891b2",
  "In Testing": "#4388e8",
  Completed: "#25a34a",
  Rejected: "#ef4444",
};
const PRIORITY_COLORS = {
  High: "#ef4444",
  Medium: "#f59e0b",
  Low: "#4388e8",
};

function toDateValue(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function getDefaultRange() {
  const today = new Date();
  return {
    from: toDateValue(new Date(today.getFullYear(), today.getMonth() - 5, 1)),
    to: toDateValue(today),
  };
}

function getRequestsInRange(requests, from, to) {
  const start = from ? new Date(`${from}T00:00:00`).getTime() : -Infinity;
  const end = to ? new Date(`${to}T23:59:59.999`).getTime() : Infinity;
  return requests.filter((request) => {
    const createdAt = new Date(request.createdAt).getTime();
    return Number.isFinite(createdAt) && createdAt >= start && createdAt <= end;
  });
}

function getMetrics(requests, now) {
  return {
    total: requests.length,
    completed: requests.filter((request) => request.status === "Completed").length,
    inProgress: requests.filter((request) => request.status === "In Progress").length,
    overdue: requests.filter((request) => getSlaInfo(request, now)?.overdue).length,
  };
}

function getPercentChange(current, previous) {
  if (!previous) return current ? "New" : "0%";
  const change = Math.round(((current - previous) / previous) * 100);
  return `${change > 0 ? "+" : ""}${change}%`;
}

function getMonthKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function getMonthLabel(key) {
  const [year, month] = key.split("-").map(Number);
  return new Intl.DateTimeFormat("en", { month: "short" }).format(
    new Date(year, month - 1, 1),
  );
}

function getTimeline(requests, from, to) {
  const endDate = to ? new Date(`${to}T00:00:00`) : new Date();
  const startDate = from
    ? new Date(`${from}T00:00:00`)
    : new Date(endDate.getFullYear(), endDate.getMonth() - 5, 1);
  const firstMonth = new Date(startDate.getFullYear(), startDate.getMonth(), 1);
  const lastMonth = new Date(endDate.getFullYear(), endDate.getMonth(), 1);
  const months = [];
  for (
    let month = new Date(firstMonth);
    month <= lastMonth;
    month.setMonth(month.getMonth() + 1)
  ) {
    months.push(getMonthKey(month));
    if (months.length > 6) months.shift();
  }

  return months.map((key) => {
    const created = requests.filter(
      (request) => getMonthKey(new Date(request.createdAt)) === key,
    ).length;
    const completed = requests.filter((request) => {
      if (!request.completedAt) return false;
      const completedAt = new Date(request.completedAt);
      return Number.isFinite(completedAt.getTime()) && getMonthKey(completedAt) === key;
    }).length;
    return { key, label: getMonthLabel(key), created, completed };
  });
}

function StatCard({ title, value, change, icon, tone, inverted = false }) {
  const isPositive = inverted
    ? change.startsWith("-")
    : change.startsWith("+") || change === "New";
  const isNeutral = change === "0%";
  const changeClass = isNeutral
    ? "reports-change-neutral"
    : isPositive
      ? "reports-change-up"
      : "reports-change-down";
  return (
    <article className={`reports-stat reports-tone-${tone}`}>
      <span className="reports-stat-icon"><Icon name={icon} /></span>
      <div className="reports-stat-copy">
        <p>{title}</p>
        <div className="reports-stat-value">
          <strong>{value}</strong>
          <span className={changeClass}>
            {change === "New" || change.startsWith("+")
              ? "↑"
              : change === "0%"
                ? "→"
                : "↓"} {change}
          </span>
        </div>
        <small>vs previous period</small>
      </div>
    </article>
  );
}

function ReportPanel({ title, icon, className = "", children }) {
  return (
    <section className={`reports-panel ${className}`}>
      <header className="reports-panel-heading">
        <Icon name={icon} />
        <h2>{title}</h2>
      </header>
      {children}
    </section>
  );
}

function StatusReport({ requests }) {
  const statuses = ["Pending", "Approved", "In Progress", "In Testing", "Completed", "Rejected"];
  const counts = statuses.map((status) => ({
    status,
    count: requests.filter((request) => request.status === status).length,
    color: STATUS_COLORS[status],
  }));
  const total = requests.length;
  let current = 0;
  const segments = counts.map(({ count, color }) => {
    const start = current;
    current += total ? (count / total) * 100 : 0;
    return `${color} ${start}% ${current}%`;
  });

  return (
    <ReportPanel title="Request Status Report" icon="activity">
      <div className="reports-status-content">
        <div
          className="reports-donut"
          style={{
            background: total
              ? `conic-gradient(${segments.join(", ")})`
              : "conic-gradient(#e7edf5 0 100%)",
          }}
          role="img"
          aria-label={`Request status breakdown for ${total} requests`}
        >
          <div className="reports-donut-center">
            <strong>{total}</strong>
            <span>Total</span>
          </div>
        </div>
        <ul className="reports-legend">
          {counts.filter(({ count }) => count > 0).map(({ status, count, color }) => (
            <li key={status}>
              <i style={{ backgroundColor: color }} />
              <span>{status}</span>
              <strong>{count}</strong>
              <small>{total ? Math.round((count / total) * 100) : 0}%</small>
            </li>
          ))}
          {!total && <li className="reports-empty-legend">No requests in this period.</li>}
        </ul>
      </div>
    </ReportPanel>
  );
}

function PriorityReport({ requests }) {
  const priorities = ["High", "Medium", "Low"].map((priority) => ({
    priority,
    count: requests.filter((request) => request.priority === priority).length,
  }));
  const maxCount = Math.max(1, ...priorities.map(({ count }) => count));

  return (
    <ReportPanel title="Priority Analysis" icon="star">
      <div className="reports-priority-chart">
        {[0, 0.5, 1].map((fraction) => (
          <div className="reports-chart-gridline" key={fraction} style={{ bottom: `${20 + fraction * 65}%` }}>
            <span>{Math.round(maxCount * fraction)}</span>
          </div>
        ))}
        <div className="reports-priority-bars">
          {priorities.map(({ priority, count }) => (
            <div className="reports-priority-column" key={priority}>
              <strong>{count}</strong>
              <div className="reports-priority-bar-track">
                <div
                  className="reports-priority-bar"
                  style={{
                    height: `${count ? Math.max(6, (count / maxCount) * 100) : 0}%`,
                    backgroundColor: PRIORITY_COLORS[priority],
                  }}
                  title={`${priority}: ${count} requests`}
                />
              </div>
              <span>{priority}</span>
            </div>
          ))}
        </div>
      </div>
    </ReportPanel>
  );
}

function SystemsReport({ requests, systems }) {
  const rows = systems.map((system) => ({
    system,
    count: requests.filter((request) => request.system === system).length,
  }));
  const maxCount = Math.max(1, ...rows.map(({ count }) => count));

  return (
    <ReportPanel title="Feature Requests by System" icon="monitor">
      <div className="reports-system-list">
        {rows.map(({ system, count }) => (
          <div className="reports-system-row" key={system}>
            <span title={system}>{system}</span>
            <div className="reports-system-track">
              <i style={{ width: `${(count / maxCount) * 100}%` }} />
            </div>
            <strong>{count}</strong>
            <small>{requests.length ? Math.round((count / requests.length) * 100) : 0}%</small>
          </div>
        ))}
        {!rows.length && <p className="reports-empty">No systems are configured.</p>}
      </div>
    </ReportPanel>
  );
}

function DeveloperReport({ requests, developers, now }) {
  const rows = developers.map((developer) => {
    const assigned = requests.filter((request) => request.assignedDeveloper === developer);
    const completed = assigned.filter((request) => request.status === "Completed");
    const durations = completed
      .filter((request) => request.completedAt && request.createdAt)
      .map((request) =>
        (new Date(request.completedAt).getTime() - new Date(request.createdAt).getTime()) /
        DAY_MS,
      )
      .filter((days) => Number.isFinite(days) && days >= 0);

    return {
      developer,
      assigned: assigned.length,
      completed: completed.length,
      inProgress: assigned.filter((request) => request.status === "In Progress").length,
      overdue: assigned.filter((request) => getSlaInfo(request, now)?.overdue).length,
      averageDays: durations.length
        ? durations.reduce((sum, days) => sum + days, 0) / durations.length
        : null,
    };
  }).filter((row) => row.assigned > 0);

  return (
    <ReportPanel title="Developer Performance" icon="users" className="reports-developer-panel">
      <div className="reports-table-scroll">
        <table className="reports-table">
          <thead>
            <tr>
              <th>Developer</th>
              <th>Assigned</th>
              <th>Completed</th>
              <th>In Progress</th>
              <th>Overdue</th>
              <th>Avg Time</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.developer}>
                <td>{row.developer}</td>
                <td>{row.assigned}</td>
                <td>{row.completed}</td>
                <td>{row.inProgress}</td>
                <td className={row.overdue ? "reports-overdue" : ""}>{row.overdue}</td>
                <td>{row.averageDays === null ? "—" : `${row.averageDays.toFixed(1)} days`}</td>
              </tr>
            ))}
            {!rows.length && (
              <tr><td className="reports-table-empty" colSpan="6">No assigned developer requests in this period.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </ReportPanel>
  );
}

function TimelineReport({ requests, from, to }) {
  const data = getTimeline(requests, from, to);
  const maxValue = Math.max(1, ...data.flatMap(({ created, completed }) => [created, completed]));
  const width = 520;
  const height = 150;
  const left = 32;
  const right = 12;
  const top = 14;
  const bottom = 28;
  const x = (index) =>
    data.length < 2
      ? (left + width - right) / 2
      : left + (index * (width - left - right)) / (data.length - 1);
  const y = (value) => height - bottom - (value / maxValue) * (height - top - bottom);
  const createdPoints = data.map((item, index) => `${x(index)},${y(item.created)}`).join(" ");
  const completedPoints = data.map((item, index) => `${x(index)},${y(item.completed)}`).join(" ");

  return (
    <ReportPanel title="Request Timeline" icon="clock">
      <div className="reports-timeline-legend">
        <span><i className="is-submitted" /> Requests submitted</span>
        <span><i className="is-completed" /> Requests completed</span>
      </div>
      <div className="reports-timeline-scroll">
        <svg
          className="reports-timeline-chart"
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label="Monthly submitted and completed request totals"
        >
          {[0, 0.5, 1].map((fraction) => {
            const value = Math.round(maxValue * fraction);
            const gridY = y(value);
            return (
              <g key={fraction}>
                <line x1={left} y1={gridY} x2={width - right} y2={gridY} />
                <text x={left - 7} y={gridY + 4} textAnchor="end">{value}</text>
              </g>
            );
          })}
          {data.length > 1 && (
            <>
              <polyline className="reports-line-submitted" points={createdPoints} />
              <polyline className="reports-line-completed" points={completedPoints} />
            </>
          )}
          {data.map((item, index) => (
            <g key={item.key}>
              <circle className="reports-point-submitted" cx={x(index)} cy={y(item.created)} r="3" />
              <circle className="reports-point-completed" cx={x(index)} cy={y(item.completed)} r="3" />
              <text className="reports-month-label" x={x(index)} y={height - 6} textAnchor="middle">{item.label}</text>
            </g>
          ))}
        </svg>
      </div>
    </ReportPanel>
  );
}

function ApprovalReport({ requests }) {
  const pending = requests.filter((request) => request.status === "Pending").length;
  const rejected = requests.filter((request) => request.status === "Rejected").length;
  const approved = requests.length - pending - rejected;
  const rate = requests.length
    ? Math.round((approved / requests.length) * 100)
    : 0;

  return (
    <ReportPanel title="Approval Report" icon="shield" className="reports-approval-panel">
      <div className="reports-approval-content">
        <ul className="reports-approval-legend">
          <li><i className="is-pending" /><span>Awaiting Approval</span><strong>{pending}</strong></li>
          <li><i className="is-approved" /><span>Approved / Progressed</span><strong>{approved}</strong></li>
          <li><i className="is-rejected" /><span>Rejected</span><strong>{rejected}</strong></li>
        </ul>
        <div className="reports-approval-rate" style={{ "--approval-rate": `${rate}%` }}>
          <div><strong>{rate}%</strong></div>
          <span>Approval Rate</span>
        </div>
      </div>
    </ReportPanel>
  );
}

function Reports({ requests = [], systems = [], developers = [] }) {
  const defaultRange = useMemo(() => getDefaultRange(), []);
  const [now] = useState(() => Date.now());
  const [dateFrom, setDateFrom] = useState(defaultRange.from);
  const [dateTo, setDateTo] = useState(defaultRange.to);
  const [systemFilter, setSystemFilter] = useState("All");
  const [priorityFilter, setPriorityFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState("All");
  const [developerFilter, setDeveloperFilter] = useState("All");
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [dateError, setDateError] = useState("");

  const allDevelopers = useMemo(
    () => [...new Set([...developers, ...requests.map((request) => request.assignedDeveloper).filter(Boolean)])].sort(),
    [developers, requests],
  );
  const systemOptions = useMemo(
    () => [...new Set([...systems, ...requests.map((request) => request.system).filter(Boolean)])].sort(),
    [systems, requests],
  );
  const validDateRange = !dateFrom || !dateTo || dateFrom <= dateTo;
  const rangedRequests = useMemo(
    () => validDateRange ? getRequestsInRange(requests, dateFrom, dateTo) : [],
    [requests, dateFrom, dateTo, validDateRange],
  );
  const filteredRequests = useMemo(
    () => rangedRequests.filter((request) =>
      (systemFilter === "All" || request.system === systemFilter) &&
      (priorityFilter === "All" || request.priority === priorityFilter) &&
      (statusFilter === "All" || request.status === statusFilter) &&
      (developerFilter === "All" || request.assignedDeveloper === developerFilter),
    ),
    [rangedRequests, systemFilter, priorityFilter, statusFilter, developerFilter],
  );
  const metrics = getMetrics(filteredRequests, now);
  const rangeDuration =
    dateFrom && dateTo
      ? Math.max(1, Math.ceil((new Date(`${dateTo}T00:00:00`) - new Date(`${dateFrom}T00:00:00`)) / DAY_MS) + 1)
      : 0;
  const previousFrom =
    dateFrom && rangeDuration
      ? toDateValue(new Date(new Date(`${dateFrom}T00:00:00`).getTime() - rangeDuration * DAY_MS))
      : "";
  const previousTo =
    dateFrom && rangeDuration
      ? toDateValue(new Date(new Date(`${dateFrom}T00:00:00`).getTime() - DAY_MS))
      : "";
  const previousRequests = useMemo(
    () => (previousFrom
      ? getRequestsInRange(requests, previousFrom, previousTo)
      : []
    ).filter((request) =>
      (systemFilter === "All" || request.system === systemFilter) &&
      (priorityFilter === "All" || request.priority === priorityFilter) &&
      (statusFilter === "All" || request.status === statusFilter) &&
      (developerFilter === "All" || request.assignedDeveloper === developerFilter),
    ),
    [requests, previousFrom, previousTo, systemFilter, priorityFilter, statusFilter, developerFilter],
  );
  const previousMetrics = getMetrics(previousRequests, now);
  const timelineRequests = useMemo(
    () => rangedRequests.filter((request) =>
      (systemFilter === "All" || request.system === systemFilter) &&
      (priorityFilter === "All" || request.priority === priorityFilter) &&
      (developerFilter === "All" || request.assignedDeveloper === developerFilter),
    ),
    [rangedRequests, systemFilter, priorityFilter, developerFilter],
  );
  const completed = metrics.completed;
  const handleDateChange = (setter) => (event) => {
    setter(event.target.value);
    setDateError("");
  };

  return (
    <section className="reports-page">
      <header className="reports-page-heading">
        <span className="reports-heading-icon"><Icon name="reports" /></span>
        <div>
          <h1>Reports &amp; Analytics</h1>
          <p>Monitor feature requests, implementation progress and team performance.</p>
        </div>
      </header>

      <div className="reports-toolbar" aria-label="Report filters">
        <div className="reports-date-range">
          <Icon name="calendar" />
          <input
            type="date"
            aria-label="Report start date"
            value={dateFrom}
            max={dateTo || undefined}
            onChange={handleDateChange(setDateFrom)}
          />
          <span>to</span>
          <input
            type="date"
            aria-label="Report end date"
            value={dateTo}
            min={dateFrom || undefined}
            onChange={handleDateChange(setDateTo)}
          />
        </div>
        <select aria-label="Filter reports by system" value={systemFilter} onChange={(event) => setSystemFilter(event.target.value)}>
          <option value="All">All Systems</option>
          {systemOptions.map((system) => <option key={system} value={system}>{system}</option>)}
        </select>
        <select aria-label="Filter reports by priority" value={priorityFilter} onChange={(event) => setPriorityFilter(event.target.value)}>
          <option value="All">All Priority</option>
          <option value="High">High</option>
          <option value="Medium">Medium</option>
          <option value="Low">Low</option>
        </select>
        <select aria-label="Filter reports by status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
          <option value="All">All Status</option>
          {Object.keys(STATUS_COLORS).map((status) => <option key={status} value={status}>{status}</option>)}
        </select>
        <select aria-label="Filter reports by developer" value={developerFilter} onChange={(event) => setDeveloperFilter(event.target.value)}>
          <option value="All">All Developers</option>
          {allDevelopers.map((developer) => <option key={developer} value={developer}>{developer}</option>)}
        </select>
        <div className="reports-export-wrap">
          <button
            type="button"
            className="reports-export-button"
            aria-expanded={isExportOpen}
            onClick={() => setIsExportOpen((open) => !open)}
          >
            <Icon name="download" /> Export Report <span aria-hidden="true">⌄</span>
          </button>
          {isExportOpen && (
            <div className="reports-export-menu">
              <button type="button" onClick={() => { exportToCSV(filteredRequests); setIsExportOpen(false); }}>Download CSV</button>
              <button type="button" onClick={() => { exportToCSV(filteredRequests); setIsExportOpen(false); }}>Excel-compatible CSV</button>
              <button type="button" onClick={() => { window.print(); setIsExportOpen(false); }}>Print / Save as PDF</button>
            </div>
          )}
        </div>
      </div>

      {(!validDateRange || dateError) && (
        <p className="reports-error" role="alert">{dateError || "The start date must be before the end date."}</p>
      )}

      <div className="reports-stat-grid">
        <StatCard title="Total Requests" value={metrics.total} change={getPercentChange(metrics.total, previousMetrics.total)} icon="requests" tone="blue" />
        <StatCard title="Completed" value={completed} change={getPercentChange(completed, previousMetrics.completed)} icon="check" tone="green" />
        <StatCard title="In Progress" value={metrics.inProgress} change={getPercentChange(metrics.inProgress, previousMetrics.inProgress)} icon="play" tone="orange" />
        <StatCard title="Overdue" value={metrics.overdue} change={getPercentChange(metrics.overdue, previousMetrics.overdue)} icon="alert" tone="red" inverted />
      </div>

      <div className="reports-grid reports-grid-top">
        <StatusReport requests={filteredRequests} />
        <PriorityReport requests={filteredRequests} />
      </div>
      <div className="reports-grid reports-grid-middle">
        <SystemsReport requests={filteredRequests} systems={systemOptions} />
        <DeveloperReport requests={filteredRequests} developers={allDevelopers} now={now} />
      </div>
      <div className="reports-grid reports-grid-bottom">
        <TimelineReport requests={timelineRequests} from={dateFrom} to={dateTo} />
        <ApprovalReport requests={filteredRequests} />
        <section className="reports-export-card">
          <span className="reports-export-file"><Icon name="file" /></span>
          <h2>Generate Detailed Report</h2>
          <p>Download or print the filtered report in your preferred format.</p>
          <div className="reports-export-actions">
            <button type="button" className="reports-format-pdf" onClick={() => window.print()}>PDF</button>
            <button type="button" className="reports-format-excel" onClick={() => exportToCSV(filteredRequests)}>Excel CSV</button>
            <button type="button" className="reports-format-csv" onClick={() => exportToCSV(filteredRequests)}>CSV</button>
          </div>
        </section>
      </div>
    </section>
  );
}

export default Reports;
