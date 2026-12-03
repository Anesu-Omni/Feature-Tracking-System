import { useState } from "react";
import Icon from "../../components/Icon/Icon";
import { exportToCSV } from "../../utils/requestHelpers";
import { getRequestScope, getSlaInfo } from "../../utils/requestWorkflow";
import "./systems.css";

const STATUSES = ["Pending", "Approved", "In Progress", "In Testing", "Completed"];
const IMPACT_SCOPES = ["Minor", "Moderate", "Major"];
const BACKLOG_RISK_THRESHOLD = 2;

function formatDate(value) {
  const date = new Date(value);
  return Number.isFinite(date.getTime())
    ? date.toLocaleDateString("en", { month: "short", day: "2-digit", year: "numeric" })
    : "Date not recorded";
}

function getSystemActivity(requests, limit = 4) {
  return requests
    .flatMap((request) => [
      {
        id: `${request.id}-created`,
        request,
        occurredAt: request.createdAt,
        text: `${request.system} – ${request.id} submitted`,
        tone: "submitted",
      },
      ...(request.stageHistory || [])
        .filter((event) => event.stage !== "Submitted")
        .map((event, index) => {
          const activity = {
              Approved: "approved the request",
              Assigned: `assigned ${request.id} to ${request.assignedDeveloper || "a developer"}`,
              "In Development": `started ${request.id}`,
              "In Testing": `submitted ${request.id} for testing`,
            }[event.stage] || `updated ${request.id} to ${event.stage}`;
          return {
            id: `${request.id}-${event.stage}-${index}`,
            request,
            occurredAt: event.occurredAt,
            text: event.stage === "Completed"
              ? `${request.system} – ${request.id} marked as completed`
              : `${request.system} – ${event.actor || "Team member"} ${activity}`,
            tone: event.stage === "Completed" ? "completed" : "progress",
          };
        }),
      ...(request.comments || []).map((comment, index) => ({
        id: comment.id || `${request.id}-comment-${index}`,
        request,
        occurredAt: comment.occurredAt,
        text: `${request.system} – ${comment.author || "Team member"} added a comment on ${request.id}`,
        tone: "comment",
      })),
    ])
    .filter((activity) => Number.isFinite(new Date(activity.occurredAt).getTime()))
    .sort((a, b) => new Date(b.occurredAt) - new Date(a.occurredAt))
    .slice(0, limit);
}

function Systems({ requests, systems, onViewSystemRequests, permissions, now }) {
  const [selectedSystemName, setSelectedSystemName] = useState("");
  const [showAnalytics, setShowAnalytics] = useState(false);
  const [showAllActivity, setShowAllActivity] = useState(false);
  const [showAllRisks, setShowAllRisks] = useState(false);

  const systemSummaries = systems.map((name) => {
    const systemRequests = requests.filter((request) => request.system === name);
    const openRequests = systemRequests.filter((request) => request.status !== "Completed");
    const overdueRequests = openRequests.filter((request) => getSlaInfo(request, now)?.overdue);
    const completed = systemRequests.length - openRequests.length;
    const needsAttention = overdueRequests.length > 0 || openRequests.length > BACKLOG_RISK_THRESHOLD;
    return {
      name,
      requests: systemRequests,
      total: systemRequests.length,
      open: openRequests.length,
      awaitingApproval: systemRequests.filter((request) => request.status === "Pending").length,
      completed,
      overdue: overdueRequests.length,
      resolution: systemRequests.length ? Math.round((completed / systemRequests.length) * 100) : 0,
      health: needsAttention ? "Needs Attention" : "Healthy",
      healthTone: needsAttention ? "attention" : "healthy",
      needsAttention,
      impactCounts: IMPACT_SCOPES.map((scope) => ({
        scope,
        count: systemRequests.filter((request) => getRequestScope(request) === scope).length,
      })),
    };
  });

  const totalRequests = systemSummaries.reduce((total, system) => total + system.total, 0);
  const healthyCount = systemSummaries.filter((system) => !system.needsAttention).length;
  const attentionSystems = systemSummaries.filter((system) => system.needsAttention);
  const selectedSystem = systemSummaries.find((system) => system.name === selectedSystemName);
  const statusCounts = selectedSystem
    ? STATUSES.map((status) => ({
        status,
        count: selectedSystem.requests.filter((request) => request.status === status).length,
      }))
    : [];
  const maxStatusCount = Math.max(1, ...statusCounts.map((item) => item.count));
  const deadlines = selectedSystem
    ? selectedSystem.requests
        .map((request) => {
          const sla = getSlaInfo(request, now);
          return sla ? { request, ...sla } : null;
        })
        .filter(Boolean)
        .sort((left, right) => left.dueAt - right.dueAt)
        .slice(0, 5)
    : [];
  const activities = getSystemActivity(requests, showAllActivity ? 10 : 4);
  const scopeLabel = permissions.isDev ? "Assigned requests only" : "All team requests";

  const openAnalytics = (systemName) => {
    setSelectedSystemName(systemName);
    setShowAnalytics(true);
  };

  return (
    <section className="systems-page" aria-label="Monitored systems">
      <p className="systems-scope-note">
        <Icon name="shield" />
        {scopeLabel}. Health indicators use request backlog and recorded SLAs; live system uptime is not monitored.
      </p>

      <div className="systems-summary-grid">
        {[
          { label: "Systems Monitored", value: systems.length, icon: "monitor", tone: "blue" },
          { label: "Healthy Systems", value: healthyCount, icon: "check", tone: "green" },
          { label: "Needs Attention", value: attentionSystems.length, icon: "alert", tone: "orange" },
          { label: "Total System Requests", value: totalRequests, icon: "reports", tone: "purple" },
        ].map((item) => (
          <article className={`systems-summary-card is-${item.tone}`} key={item.label}>
            <span><Icon name={item.icon} /></span>
            <div><strong>{item.value}</strong><small>{item.label}</small></div>
          </article>
        ))}
      </div>

      <div className="systems-grid">
        {systemSummaries.map((system) => (
          <article className="system-card" key={system.name}>
            <header className="system-card-header">
              <span className="system-card-icon"><Icon name="systems" /></span>
              <h2>{system.name}</h2>
              <span
                className={`system-health is-${system.healthTone}`}
                title="Based on open backlog and recorded SLA deadlines, not live system uptime."
              >
                <i /> {system.health}
              </span>
            </header>

            <div className="system-card-metrics">
              {[
                { label: "Total Requests", value: system.total },
                { label: "Open Backlog", value: system.open },
                { label: "Awaiting Approval", value: system.awaitingApproval },
                { label: "Completed", value: system.completed },
              ].map((item) => (
                <div key={item.label}><strong>{item.value}</strong><span>{item.label}</span></div>
              ))}
            </div>

            <div className="system-card-insights">
              <section className="system-impact">
                <h3>Change Impact</h3>
                <div className="system-impact-list">
                  {system.impactCounts.map((item) => (
                    <span className={`is-${item.scope.toLowerCase()}`} key={item.scope}>
                      <Icon name={item.scope === "Minor" ? "check" : item.scope === "Moderate" ? "alert" : "bolt"} />
                      <strong>{item.scope}</strong>
                      <small>{item.count}</small>
                    </span>
                  ))}
                </div>
              </section>
              <section className="system-resolution">
                <h3>Backlog Resolution</h3>
                <strong>{system.resolution}%</strong>
                <span className="system-resolution-track">
                  <i style={{ width: `${system.resolution}%` }} />
                </span>
                <small>{system.completed} Resolved · {system.open} Outstanding</small>
              </section>
            </div>

            <footer className="system-card-actions">
              <button
                type="button"
                className="is-primary"
                onClick={() => onViewSystemRequests(system.name)}
              >
                <Icon name="eye" /> View Details
              </button>
              <button type="button" onClick={() => openAnalytics(system.name)}>
                <Icon name="reports" /> Analytics
              </button>
            </footer>
          </article>
        ))}
      </div>

      <div className="systems-bottom-grid">
        <section className="systems-bottom-panel systems-risk-panel">
          <header>
            <div><Icon name="alert" /><h2>Systems at Risk</h2></div>
            <button type="button" onClick={() => setShowAllRisks((visible) => !visible)}>
              {showAllRisks ? "Show Less" : "View All"} <span aria-hidden="true">→</span>
            </button>
          </header>
          {attentionSystems.length ? (
            <ul>
              {attentionSystems.slice(0, showAllRisks ? attentionSystems.length : 3).map((system) => (
                <li key={system.name}>
                  <i><Icon name="alert" /></i>
                  <div>
                    <strong>{system.name}</strong>
                    <span>
                      {system.overdue
                        ? `${system.overdue} request${system.overdue === 1 ? "" : "s"} overdue.`
                        : `Backlog has exceeded target (> ${BACKLOG_RISK_THRESHOLD} open requests).`}
                    </span>
                  </div>
                  <button type="button" onClick={() => onViewSystemRequests(system.name)}>Review</button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="systems-bottom-empty">No systems currently meet the risk threshold.</p>
          )}
        </section>

        <section className="systems-bottom-panel systems-activity-panel">
          <header>
            <div><Icon name="clock" /><h2>Recent System Activity</h2></div>
            <button type="button" onClick={() => setShowAllActivity((visible) => !visible)}>
              {showAllActivity ? "Show Less" : "View All"} <span aria-hidden="true">→</span>
            </button>
          </header>
          {activities.length ? (
            <ol>
              {activities.map((activity) => (
                <li key={activity.id}>
                  <i className={`is-${activity.tone}`} />
                  <time>{formatDate(activity.occurredAt)} · {new Date(activity.occurredAt).toLocaleTimeString("en", { hour: "2-digit", minute: "2-digit" })}</time>
                  <span>{activity.text}</span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="systems-bottom-empty">No system activity has been recorded.</p>
          )}
        </section>
      </div>

      {showAnalytics && selectedSystem && (
        <div className="system-analytics-backdrop" onClick={() => setShowAnalytics(false)}>
          <section
            className="system-analytics-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="system-analytics-title"
            onClick={(event) => event.stopPropagation()}
          >
            <header>
              <div>
                <span className={`system-health is-${selectedSystem.healthTone}`}><i /> {selectedSystem.health}</span>
                <h2 id="system-analytics-title">{selectedSystem.name} Analytics</h2>
                <p>Request workflow, change impact, and recorded SLA deadlines.</p>
              </div>
              <button type="button" aria-label="Close analytics" onClick={() => setShowAnalytics(false)}>
                <Icon name="close" />
              </button>
            </header>
            <div className="system-analytics-summary">
              <span><small>Total</small><strong>{selectedSystem.total}</strong></span>
              <span><small>Open</small><strong>{selectedSystem.open}</strong></span>
              <span><small>Completed</small><strong>{selectedSystem.completed}</strong></span>
              <span><small>Overdue</small><strong>{selectedSystem.overdue}</strong></span>
            </div>
            <div className="system-analytics-content">
              <section>
                <h3>Workflow distribution</h3>
                {statusCounts.map((item) => (
                  <div className="system-analytics-bar" key={item.status}>
                    <span>{item.status}</span>
                    <i><b style={{ width: `${(item.count / maxStatusCount) * 100}%` }} /></i>
                    <strong>{item.count}</strong>
                  </div>
                ))}
              </section>
              <section>
                <h3>Change impact</h3>
                {selectedSystem.impactCounts.map((item) => (
                  <div className="system-analytics-impact" key={item.scope}>
                    <span className={`is-${item.scope.toLowerCase()}`}>{item.scope}</span>
                    <strong>{item.count}</strong>
                  </div>
                ))}
              </section>
              <section className="system-analytics-deadlines">
                <h3>Upcoming SLA deadlines</h3>
                {deadlines.length ? (
                  <ul>
                    {deadlines.map(({ request, dueAt, overdue, label }) => (
                      <li key={request.id}>
                        <i className={overdue ? "is-overdue" : ""} />
                        <div><strong>{request.id} · {request.title}</strong><small>{request.status} · {getRequestScope(request)} · {label}</small></div>
                        <time className={overdue ? "is-overdue" : ""}>{formatDate(dueAt)}</time>
                      </li>
                    ))}
                  </ul>
                ) : <p>No active requests have a recorded SLA deadline.</p>}
              </section>
            </div>
            <footer>
              <button type="button" className="view-all secondary" onClick={() => exportToCSV(selectedSystem.requests)}>
                <Icon name="download" /> Export Requests
              </button>
              <button type="button" className="view-all" onClick={() => onViewSystemRequests(selectedSystem.name)}>
                View System Requests
              </button>
            </footer>
          </section>
        </div>
      )}
    </section>
  );
}

export default Systems;
