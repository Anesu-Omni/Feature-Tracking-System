import { useState } from "react";
import Icon from "../../components/Icon/Icon";
import { exportToCSV, getMonthKey } from "../../utils/requestHelpers";
import {
  getCurrentWorkflowStage,
  getRequestScope,
  getSlaInfo,
  getStageTimestamp,
  WORKFLOW_STAGES,
} from "../../utils/requestWorkflow";
import "./DeveloperRequests.css";

const STATUS_PROGRESS = {
  Pending: 0,
  Approved: 25,
  "In Progress": 50,
  "In Testing": 80,
  Completed: 100,
};

const STAGES = [
  { label: "Assigned", stage: "Assigned" },
  { label: "In progress", stage: "In Development" },
  { label: "Testing", stage: "In Testing" },
  { label: "Completed", stage: "Completed" },
];

function getProgress(request) {
  return Number.isFinite(request.progress)
    ? Math.max(0, Math.min(100, request.progress))
    : STATUS_PROGRESS[request.status] ?? 0;
}

function formatDate(value, options = { month: "short", day: "2-digit", year: "numeric" }) {
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toLocaleDateString("en", options) : "—";
}

function formatRelativeTime(value, now) {
  const timestamp = new Date(value).getTime();
  if (!Number.isFinite(timestamp)) return "Unknown time";
  const minutes = Math.max(0, Math.floor((now - timestamp) / 60000));
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

function getActivities(requests) {
  return requests
    .flatMap((request) => [
      {
        id: `${request.id}-submitted`,
        request,
        occurredAt: request.createdAt,
        text: "Request created",
        tone: "assigned",
      },
      ...(request.stageHistory || [])
        .filter((event) => event.stage !== "Submitted")
        .map((event, index) => ({
          id: `${request.id}-${event.stage}-${index}`,
          request,
          occurredAt: event.occurredAt,
          text: {
            Approved: "Request approved",
            Assigned: "Assigned to you",
            "In Development": "Moved to In Progress",
            "In Testing": "Submitted for testing",
            Completed: "Request completed",
          }[event.stage] || `Updated to ${event.stage}`,
          tone: event.stage === "Completed" ? "completed" : "progress",
        })),
      ...(request.comments || []).map((comment, index) => ({
        id: comment.id || `${request.id}-comment-${index}`,
        request,
        occurredAt: comment.occurredAt,
        text: `Comment: ${comment.text}`,
        tone: "comment",
      })),
    ])
    .filter((activity) => Number.isFinite(new Date(activity.occurredAt).getTime()))
    .sort((a, b) => new Date(b.occurredAt) - new Date(a.occurredAt))
    .slice(0, 3);
}

function PanelHeading({ icon, children, action }) {
  return (
    <header className="developer-requests-panel-heading">
      <Icon name={icon} />
      <h2>{children}</h2>
      {action}
    </header>
  );
}

function DeveloperRequests({
  requests,
  allRequests,
  requestView,
  onFilterChange,
  periodLabel,
  availableMonths,
  monthFilter,
  onMonthChange,
  slaFilter,
  onSlaFilterChange,
  permissions,
  onStatusChange,
  onProgressChange,
  onAddComment,
  now,
}) {
  const [selectedRequestId, setSelectedRequestId] = useState("");
  const [dialog, setDialog] = useState("");
  const [progressValue, setProgressValue] = useState(0);
  const [comment, setComment] = useState("");
  const canUpdateProgress = permissions.canUpdateProgress;
  const monthRequests = allRequests.filter(
    (request) => monthFilter === "all" || getMonthKey(new Date(request.createdAt)) === monthFilter,
  );
  const selectedRequest = requests.find((request) => request.id === selectedRequestId)
    || requests.find((request) => request.status !== "Completed")
    || requests[0]
    || null;
  const countStatus = (status) => monthRequests.filter((request) => request.status === status).length;
  const overdueRequests = monthRequests.filter((request) => getSlaInfo(request, now)?.overdue);
  const completedCount = countStatus("Completed");
  const progressPercent = monthRequests.length
    ? Math.round(monthRequests.reduce((total, request) => total + getProgress(request), 0) / monthRequests.length)
    : 0;
  const activities = getActivities(monthRequests);

  const openProgressDialog = () => {
    if (!selectedRequest || selectedRequest.status !== "In Progress") return;
    setProgressValue(Math.min(getProgress(selectedRequest), 99));
    setDialog("progress");
  };

  const saveProgress = (event) => {
    event.preventDefault();
    if (!selectedRequest || !canUpdateProgress) return;
    onProgressChange(selectedRequest.id, progressValue);
    setDialog("");
  };

  const saveComment = (event) => {
    event.preventDefault();
    const text = comment.trim();
    if (!selectedRequest || !text) return;
    onAddComment(selectedRequest.id, text);
    setComment("");
    setDialog("");
  };

  const submitForTesting = () => {
    if (selectedRequest?.status === "In Progress" && canUpdateProgress) {
      onStatusChange(selectedRequest.id, "In Testing");
    }
  };

  return (
    <section className="developer-requests" aria-label="My assigned feature requests">
      <div className="developer-requests-stats">
        {[
          { title: "My Assigned Requests", value: monthRequests.length, icon: "requests", tone: "blue", status: "All" },
          { title: "In Progress", value: countStatus("In Progress"), icon: "clock", tone: "purple", status: "In Progress" },
          { title: "Completed", value: completedCount, icon: "check", tone: "green", status: "Completed" },
          { title: "Overdue", value: overdueRequests.length, icon: "alert", tone: "red", status: "Overdue" },
        ].map((stat) => (
          <button
            type="button"
            className={`developer-request-stat is-${stat.tone}`}
            key={stat.title}
            onClick={() => {
              if (stat.status === "Overdue") {
                onSlaFilterChange(slaFilter === "Overdue" ? "All" : "Overdue");
                onFilterChange("status", "All");
              } else {
                onSlaFilterChange("All");
                onFilterChange("status", stat.status);
              }
            }}
          >
            <span className="developer-request-stat-icon"><Icon name={stat.icon} /></span>
            <span className="developer-request-stat-copy">
              <span>{stat.title}</span>
              <strong>{stat.value}</strong>
              <small>{periodLabel}</small>
            </span>
          </button>
        ))}
      </div>

      <div className="developer-requests-grid developer-requests-primary">
        <section className="developer-requests-panel developer-assigned-panel">
          <PanelHeading icon="users">
            My Assigned Requests
            <span className="developer-requests-count">{requests.length}</span>
          </PanelHeading>
          <div className="developer-requests-toolbar">
            <label>
              <span className="sr-only">Filter requests by month</span>
              <Icon name="calendar" />
              <select aria-label="Filter requests by month" value={monthFilter} onChange={(event) => onMonthChange(event.target.value)}>
                <option value="all">All months</option>
                {availableMonths.map((month) => (
                  <option key={month.value} value={month.value}>{month.label}</option>
                ))}
              </select>
            </label>
            <label>
              <span className="sr-only">Filter requests by status</span>
              <select
                aria-label="Filter requests by status"
                value={requestView.status}
                onChange={(event) => onFilterChange("status", event.target.value)}
              >
                <option value="All">All statuses</option>
                {["Pending", "Approved", "In Progress", "In Testing", "Completed"].map((status) => (
                  <option key={status} value={status}>{status}</option>
                ))}
              </select>
            </label>
            <button type="button" className="developer-request-export" onClick={() => exportToCSV(requests)}>
              <Icon name="download" /> Export
            </button>
          </div>
          {requests.length ? (
            <div className="developer-assigned-table-wrap">
              <table className="developer-assigned-table">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Title</th>
                    <th>System</th>
                    <th>Priority</th>
                    <th>Impact</th>
                    <th>Status</th>
                    <th>Deadline</th>
                    <th>Progress</th>
                    <th>Details</th>
                  </tr>
                </thead>
                <tbody>
                  {requests.map((request) => {
                    const sla = getSlaInfo(request, now);
                    const progress = getProgress(request);
                    return (
                      <tr
                        key={request.id}
                        className={selectedRequest?.id === request.id ? "is-selected" : ""}
                      >
                        <td><strong className="developer-request-id">{request.id}</strong></td>
                        <td className="developer-assigned-title" title={request.title}>{request.title}</td>
                        <td className="developer-assigned-system" title={request.system}>{request.system}</td>
                        <td><span className={`developer-request-badge is-${request.priority.toLowerCase()}`}>{request.priority}</span></td>
                        <td><span className={`developer-request-badge is-impact-${getRequestScope(request).toLowerCase()}`}>{getRequestScope(request)}</span></td>
                        <td>
                          {canUpdateProgress ? (
                            <select
                              aria-label={`Update status for ${request.id}`}
                              className={`developer-request-status is-${request.status.toLowerCase().replace(/\s+/g, "-")}`}
                              value={request.status}
                              onChange={(event) => onStatusChange(request.id, event.target.value)}
                            >
                              <option value={request.status}>{request.status}</option>
                              {request.status === "Approved" && <option value="In Progress">In Progress</option>}
                              {request.status === "In Progress" && <option value="In Testing">In Testing</option>}
                            </select>
                          ) : (
                            <span className={`developer-request-status is-${request.status.toLowerCase().replace(/\s+/g, "-")}`}>{request.status}</span>
                          )}
                        </td>
                        <td className={sla?.overdue ? "is-overdue" : ""}>{sla ? formatDate(sla.dueAt) : "—"}</td>
                        <td>
                          <div className="developer-row-progress" aria-label={`${progress}% complete`}>
                            <span><i style={{ width: `${progress}%` }} /></span>
                            <small>{progress}%</small>
                          </div>
                        </td>
                        <td>
                          <button
                            type="button"
                            className="developer-request-view"
                            aria-label={`View details for ${request.id}`}
                            aria-pressed={selectedRequest?.id === request.id}
                            onClick={() => setSelectedRequestId(request.id)}
                          >
                            View
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="developer-requests-empty">No assigned feature requests match these filters.</p>
          )}
          <footer className="developer-assigned-footer">
            Showing {requests.length} {requests.length === 1 ? "request" : "requests"} for {periodLabel}
          </footer>
        </section>

        <section className="developer-requests-panel developer-my-progress">
          <PanelHeading icon="reports">My Progress</PanelHeading>
          <div className="developer-progress-content">
            <div
              className="developer-progress-donut"
              role="img"
              aria-label={`${progressPercent}% of assigned requests completed`}
              style={{ background: `conic-gradient(#1477f8 ${progressPercent}%, #e5ebf5 ${progressPercent}% 100%)` }}
            >
              <span><strong>{progressPercent}%</strong><small>Overall<br />Progress</small></span>
            </div>
            <ul>
              {[
                { label: "Completed", value: completedCount, tone: "completed" },
                { label: "In Progress", value: countStatus("In Progress"), tone: "progress" },
                { label: "Pending", value: countStatus("Pending") + countStatus("Approved"), tone: "pending" },
              ].map((item) => (
                <li key={item.label}>
                  <i className={`is-${item.tone}`} />
                  <span>{item.label}</span>
                  <strong>{item.value}</strong>
                </li>
              ))}
            </ul>
          </div>
        </section>
      </div>

      <div className="developer-requests-grid developer-requests-secondary">
        <section className="developer-requests-panel developer-request-details">
          <PanelHeading icon="file">Request Details</PanelHeading>
          {selectedRequest ? (
            <>
              <div className="developer-detail-title">
                <div>
                  <strong>{selectedRequest.id} – {selectedRequest.title}</strong>
                  <p>
                    System: {selectedRequest.system}
                    <span>Priority: {selectedRequest.priority}</span>
                    <span>Impact: {getRequestScope(selectedRequest)}</span>
                  </p>
                </div>
                <span className={`developer-request-status is-${selectedRequest.status.toLowerCase().replace(/\s+/g, "-")}`}>
                  {selectedRequest.status}
                </span>
              </div>
              <p className="developer-detail-description">
                {selectedRequest.description || selectedRequest.details || "No additional description provided."}
              </p>
              <div className="developer-detail-progress">
                <strong>Progress</strong>
                <span><i style={{ width: `${getProgress(selectedRequest)}%` }} /></span>
                <strong>{getProgress(selectedRequest)}%</strong>
              </div>
              <ol className="developer-detail-timeline">
                {STAGES.map((step) => {
                  const currentStage = getCurrentWorkflowStage(selectedRequest);
                  const currentIndex = WORKFLOW_STAGES.indexOf(currentStage);
                  const stageIndex = WORKFLOW_STAGES.indexOf(step.stage);
                  const state = stageIndex < currentIndex ? "is-complete" : stageIndex === currentIndex ? "is-current" : "";
                  const timestamp = getStageTimestamp(selectedRequest, step.stage);
                  return (
                    <li key={step.stage} className={state}>
                      <i>{state === "is-complete" ? "✓" : ""}</i>
                      <strong>{step.label}</strong>
                      <small>{timestamp ? formatDate(timestamp, { month: "short", day: "2-digit" }) : state === "is-current" ? "In progress" : "Pending"}</small>
                    </li>
                  );
                })}
              </ol>
            </>
          ) : (
            <p className="developer-requests-empty">Select an assigned request to view its details.</p>
          )}
        </section>

        <section className="developer-requests-panel developer-quick-actions">
          <PanelHeading icon="bolt">Quick Actions</PanelHeading>
          <div className="developer-quick-action-list">
            <button
              type="button"
              className="is-primary"
              disabled={!selectedRequest || selectedRequest.status !== "In Progress" || !canUpdateProgress}
              onClick={openProgressDialog}
            >
              <Icon name="activity" /> Update Progress
            </button>
            <button type="button" disabled={!selectedRequest} onClick={() => setDialog("comment")}>
              <Icon name="file" /> Add Comment
            </button>
            <button
              type="button"
              disabled={!selectedRequest || selectedRequest.status !== "In Progress" || !canUpdateProgress}
              onClick={submitForTesting}
            >
              <Icon name="check" /> Submit for Testing
            </button>
          </div>
          {selectedRequest && selectedRequest.status !== "In Progress" && selectedRequest.status !== "Completed" && (
            <small className="developer-action-hint">
              {selectedRequest.status === "Approved" ? "Start this request from the status control before updating progress." : "This request must be in progress to use these actions."}
            </small>
          )}
        </section>

        <section className="developer-requests-panel developer-recent-activity">
          <PanelHeading icon="clock">Recent Activity</PanelHeading>
          {activities.length ? (
            <ol>
              {activities.map((activity) => (
                <li key={activity.id}>
                  <i className={`is-${activity.tone}`} />
                  <div>
                    <strong>{activity.request.id} – {activity.text}</strong>
                    <time>{formatRelativeTime(activity.occurredAt, now)}</time>
                  </div>
                </li>
              ))}
            </ol>
          ) : (
            <p className="developer-requests-empty">No recent request activity.</p>
          )}
        </section>
      </div>

      {dialog && selectedRequest && (
        <div className="developer-request-dialog-backdrop" onClick={() => setDialog("")}>
          <section
            className="developer-request-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="developer-request-dialog-title"
            onClick={(event) => event.stopPropagation()}
          >
            <button type="button" className="developer-dialog-close" aria-label="Close dialog" onClick={() => setDialog("")}>
              <Icon name="close" />
            </button>
            {dialog === "progress" ? (
              <form onSubmit={saveProgress}>
                <h2 id="developer-request-dialog-title">Update progress · {selectedRequest.id}</h2>
                <p>Set the current implementation progress for this request.</p>
                <label className="developer-progress-input">
                  <span>{progressValue}% complete</span>
                  <input
                    type="range"
                    min="0"
                    max="99"
                    value={Math.min(progressValue, 99)}
                    onChange={(event) => setProgressValue(Number(event.target.value))}
                  />
                </label>
                <div className="developer-dialog-actions">
                  <button type="button" onClick={() => setDialog("")}>Cancel</button>
                  <button type="submit" className="is-primary">Save progress</button>
                </div>
              </form>
            ) : (
              <form onSubmit={saveComment}>
                <h2 id="developer-request-dialog-title">Add a comment · {selectedRequest.id}</h2>
                <label className="developer-comment-input">
                  <span>Comment</span>
                  <textarea
                    autoFocus
                    maxLength={2000}
                    required
                    rows={4}
                    value={comment}
                    onChange={(event) => setComment(event.target.value)}
                    placeholder="Share an update about this request..."
                  />
                </label>
                <div className="developer-dialog-actions">
                  <button type="button" onClick={() => setDialog("")}>Cancel</button>
                  <button type="submit" className="is-primary">Add comment</button>
                </div>
              </form>
            )}
          </section>
        </div>
      )}
    </section>
  );
}

export default DeveloperRequests;
