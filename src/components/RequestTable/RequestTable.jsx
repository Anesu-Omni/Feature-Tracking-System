import { useState, useMemo } from "react";
import Icon from "../Icon/Icon";
import {
  getCurrentWorkflowStage,
  getRequestScope,
  getStageDurationDays,
  getStageTimestamp,
  getSlaInfo,
  MAX_ACTIVE_TASKS_PER_DEVELOPER,
  WORKFLOW_STAGES,
} from "../../utils/requestWorkflow";
import { AVAILABLE_DEVELOPERS } from "../../data/sampleData";
import "./RequestTable.css";

const PRIORITY_WEIGHT = { High: 3, Medium: 2, Low: 1 };
const QA_CHECKS = [
  { key: "acceptanceCriteriaMet", label: "Acceptance criteria met" },
  { key: "noRegressions", label: "No regressions in existing system modules" },
  { key: "documentationUpdated", label: "Documentation / release notes updated" },
];

function formatStageDate(value) {
  return value
    ? new Date(value).toLocaleDateString("en", { month: "short", day: "numeric", year: "numeric" })
    : "Date not recorded";
}

function RequestTable({
  requests,
  onStatusChange,
  onAssignDeveloper,
  onDelete,
  permissions = {},
  showActions = true,
  variant = "default",
  developers = AVAILABLE_DEVELOPERS,
  developerWorkloads = {},
  now,
}) {
  const [sortConfig, setSortConfig] = useState({ key: "createdAt", direction: "desc" });
  const [qaRequest, setQaRequest] = useState(null);
  const [qaChecklist, setQaChecklist] = useState({});
  const canAssignDeveloper = permissions.canAssignDeveloper ?? true;
  const canUpdateProgress = permissions.canUpdateProgress ?? true;
  const canVerifyAndComplete = permissions.canVerifyAndComplete ?? true;
  const canApproveMinorModerate = permissions.canApproveMinorModerate ?? true;
  const canApproveMajor = permissions.canApproveMajor ?? true;
  const canDeleteRequest = permissions.canDeleteRequest ?? true;
  const isCompact = variant === "compact";

  const sortedRequests = useMemo(() => {
    return [...requests].sort((a, b) => {
      let comparison;
      if (sortConfig.key === "createdAt") {
        comparison = new Date(a.createdAt) - new Date(b.createdAt);
      } else if (sortConfig.key === "priority") {
        comparison = PRIORITY_WEIGHT[a.priority] - PRIORITY_WEIGHT[b.priority];
      } else {
        comparison = String(a[sortConfig.key] || "").localeCompare(
          String(b[sortConfig.key] || ""),
        );
      }
      return sortConfig.direction === "asc" ? comparison : -comparison;
    });
  }, [requests, sortConfig]);

  const handleSort = (key) => {
    setSortConfig((prev) => ({
      key,
      direction: prev.key === key && prev.direction === "desc" ? "asc" : "desc",
    }));
  };

  const sortArrow = (key) =>
    sortConfig.key === key ? (sortConfig.direction === "asc" ? "↑" : "↓") : "";

  const openQaChecklist = (request) => {
    setQaRequest(request);
    setQaChecklist(request.qaChecklist || {});
  };

  const submitQaChecklist = (event) => {
    event.preventDefault();
    if (!QA_CHECKS.every(({ key }) => qaChecklist[key])) return;
    onStatusChange(qaRequest.id, "Completed", qaChecklist);
    setQaRequest(null);
  };

  if (requests.length === 0) {
    return <p className="empty-requests">No feature requests match the current filters.</p>;
  }

  return (
    <div className={`table-wrapper${isCompact ? " compact-request-table-wrapper" : ""}`}>
      <table className={isCompact ? "compact-request-table" : undefined}>
        <thead>
          {isCompact ? (
            <tr>
              <th>ID</th>
              <th>Title</th>
              <th>System</th>
              <th>Priority</th>
              <th>Impact</th>
              <th>Status</th>
              <th>Assigned To</th>
              <th>Due Date</th>
              <th>Progress</th>
              {showActions && <th>Actions</th>}
            </tr>
          ) : (
            <tr>
              <th className="sortable" onClick={() => handleSort("id")}>
                ID {sortArrow("id")}
              </th>
              <th className="sortable" onClick={() => handleSort("title")}>
                Request Title {sortArrow("title")}
              </th>
              <th>System</th>
              <th>Assigned Dev</th>
              <th className="sortable" onClick={() => handleSort("priority")}>
                Priority {sortArrow("priority")}
              </th>
              <th>Status</th>
              <th className="sortable" onClick={() => handleSort("createdAt")}>
                Date {sortArrow("createdAt")}
              </th>
              {showActions && canDeleteRequest && <th>Actions</th>}
            </tr>
          )}
        </thead>
        <tbody>
          {sortedRequests.map((request) => {
            const slaInfo = getSlaInfo(request, now);
            if (isCompact) {
              const progress = Number.isFinite(request.progress)
                ? Math.max(0, Math.min(100, request.progress))
                : {
                    Pending: 0,
                    Approved: 20,
                    "In Progress": 55,
                    "In Testing": 80,
                    Completed: 100,
                  }[request.status] ?? 0;
              return (
                <tr key={request.id}>
                  <td className="mono-id">{request.id}</td>
                  <td>
                    <div className="title-cell">
                      <strong>{request.title}</strong>
                      {request.requester && <small>Requested by {request.requester}</small>}
                    </div>
                  </td>
                  <td>{request.system}</td>
                  <td><span className={`priority ${request.priority.toLowerCase()}`}>{request.priority}</span></td>
                  <td><span className={`impact-badge ${getRequestScope(request).toLowerCase()}`}>{getRequestScope(request)}</span></td>
                  <td>
                    <div className="status-cell">
                      {canUpdateProgress ? (
                        <select
                          aria-label={`Change status for ${request.id}`}
                          className={`status-select ${request.status.toLowerCase().replace(" ", "-")}`}
                          value={request.status}
                          onChange={(event) => {
                            if (event.target.value === "Completed") {
                              openQaChecklist(request);
                            } else {
                              onStatusChange(request.id, event.target.value);
                            }
                          }}
                        >
                          <option value={request.status}>{request.status}</option>
                          {request.status === "Pending" &&
                            ((getRequestScope(request) === "Major" && canApproveMajor) ||
                              (getRequestScope(request) !== "Major" && canApproveMinorModerate)) && (
                              <option value="Approved">Approved</option>
                            )}
                          {request.status === "Approved" && request.assignedDeveloper && (
                            <option value="In Progress">In Progress</option>
                          )}
                          {request.status === "In Progress" && <option value="In Testing">In Testing</option>}
                          {request.status === "In Testing" && canVerifyAndComplete && (
                            <option value="Completed">Completed</option>
                          )}
                        </select>
                      ) : (
                        <span className={`status ${request.status.toLowerCase().replace(" ", "-")}`}>{request.status}</span>
                      )}
                    </div>
                  </td>
                  <td>
                    {canAssignDeveloper && onAssignDeveloper ? (
                      <select
                        aria-label={`Assign developer for ${request.id}`}
                        className="assign-select"
                        value={request.assignedDeveloper || ""}
                        disabled={
                          request.status === "Completed" ||
                          (request.status === "Pending" &&
                            request.impactScore != null &&
                            !request.assignedDeveloper)
                        }
                        onChange={(event) => onAssignDeveloper(request.id, event.target.value)}
                      >
                        <option value="">Unassigned</option>
                        {developers.map((developer) => {
                          const activeCount = developerWorkloads[developer] || 0;
                          return (
                            <option key={developer} value={developer}>
                              {developer} ({activeCount} active
                              {activeCount >= MAX_ACTIVE_TASKS_PER_DEVELOPER ? " - Heavy Load" : ""})
                            </option>
                          );
                        })}
                      </select>
                    ) : (
                      <span className="assigned-dev-label">{request.assignedDeveloper || "Unassigned"}</span>
                    )}
                  </td>
                  <td className={slaInfo?.overdue ? "compact-due-date is-overdue" : "compact-due-date"}>
                    {slaInfo
                      ? new Date(slaInfo.dueAt).toLocaleDateString("en", {
                          month: "short",
                          day: "2-digit",
                          year: "numeric",
                        })
                      : "—"}
                  </td>
                  <td>
                    <div className="compact-row-progress" aria-label={`${progress}% complete`}>
                      <span><i style={{ width: `${progress}%` }} /></span>
                      <small>{progress}%</small>
                    </div>
                  </td>
                  {showActions && (
                    <td>
                      <details className="compact-request-details">
                        <summary>View</summary>
                        <div>
                          <strong>{request.title}</strong>
                          <p>{request.description || request.details || "No additional description provided."}</p>
                          <small>Requester: {request.requester || "Not recorded"}</small>
                          {request.impactScore != null && (
                            <small>Impact score: {request.impactScore}/100</small>
                          )}
                          {onDelete && canDeleteRequest && (
                            <button type="button" className="icon-btn danger" onClick={() => onDelete(request.id)}>
                              Delete request
                            </button>
                          )}
                        </div>
                      </details>
                    </td>
                  )}
                </tr>
              );
            }
            return (
            <tr key={request.id}>
              <td className="mono-id">{request.id}</td>
              <td>
                <div className="title-cell">
                  <strong>{request.title}</strong>
                  {request.requester && <small>Requested by {request.requester}</small>}
                  {request.impactScore != null && (
                    <span className={`impact-badge ${getRequestScope(request).toLowerCase()}`}>
                      {request.impactScore}/100 · {getRequestScope(request)} change
                    </span>
                  )}
                  <details className="workflow-timeline">
                    <summary>Workflow timeline</summary>
                    <div className="workflow-timeline-content">
                      {(() => {
                        const currentStage = getCurrentWorkflowStage(request);
                        const currentIndex = WORKFLOW_STAGES.indexOf(currentStage);
                        const currentTimestamp = getStageTimestamp(request, currentStage);
                        const elapsedMs = currentTimestamp
                          ? Date.now() - new Date(currentTimestamp).getTime()
                          : null;
                        const elapsedDays = elapsedMs == null ? null : Math.floor(elapsedMs / 86400000);
                        const isStalled = elapsedMs > 3 * 86400000;

                        return (
                          <>
                            {isStalled && (
                              <p className="stalled-notice" role="status">
                                Stalled in {currentStage} for {elapsedDays} days
                              </p>
                            )}
                            <ol className="workflow-steps">
                              {WORKFLOW_STAGES.map((stage, index) => {
                                const stageTimestamp = getStageTimestamp(request, stage);
                                const stageDuration = getStageDurationDays(request, stage);
                                const stepState = index < currentIndex
                                  ? "complete"
                                  : index === currentIndex
                                    ? "current"
                                    : "upcoming";
                                return (
                                  <li
                                    key={stage}
                                    className={`workflow-step ${stepState}${stage === currentStage && isStalled ? " stalled" : ""}`}
                                    aria-current={stepState === "current" ? "step" : undefined}
                                  >
                                    <span className="workflow-step-marker" />
                                    <strong>{stage}</strong>
                                    <small>
                                      {stageTimestamp
                                        ? `${formatStageDate(stageTimestamp)}${
                                            stage === "Completed"
                                              ? ""
                                              : ` · ${stageDuration == null ? "duration unavailable" : `${stageDuration} days in stage`}`
                                          }`
                                        : stepState === "complete"
                                          ? "Reached · date not recorded"
                                          : "Not reached"}
                                    </small>
                                  </li>
                                );
                              })}
                            </ol>
                          </>
                        );
                      })()}
                    </div>
                  </details>
                </div>
              </td>
              <td>
                <div className="system-cell">
                  <span>{request.system}</span>
                  {request.impactedSystems?.length > 0 && (
                    <small>Also impacts: {request.impactedSystems.join(", ")}</small>
                  )}
                </div>
              </td>
              <td>
                {canAssignDeveloper && onAssignDeveloper ? (
                  <select
                    aria-label={`Assign developer for ${request.id}`}
                    className="assign-select"
                    value={request.assignedDeveloper || ""}
                    disabled={
                      request.status === "Completed" ||
                      (request.status === "Pending" &&
                        request.impactScore != null &&
                        !request.assignedDeveloper)
                    }
                    onChange={(e) => onAssignDeveloper(request.id, e.target.value)}
                  >
                    <option value="">Unassigned</option>
                    {developers.map((developer) => {
                      const activeCount = developerWorkloads[developer] || 0;
                      return (
                        <option key={developer} value={developer}>
                          {developer} ({activeCount} active
                          {activeCount >= MAX_ACTIVE_TASKS_PER_DEVELOPER ? " - Heavy Load" : ""})
                        </option>
                      );
                    })}
                  </select>
                ) : (
                  <span className="assigned-dev-label">
                    {request.assignedDeveloper || "Unassigned"}
                  </span>
                )}
              </td>
              <td>
                <span className={`priority ${request.priority.toLowerCase()}`}>
                  {request.priority}
                </span>
              </td>
              <td>
                <div className="status-cell">
                  {canUpdateProgress ? (
                    <select
                      aria-label={`Change status for ${request.id}`}
                      className={`status-select ${request.status.toLowerCase().replace(" ", "-")}`}
                      value={request.status}
                      onChange={(e) => {
                        if (e.target.value === "Completed") {
                          openQaChecklist(request);
                        } else {
                          onStatusChange(request.id, e.target.value);
                        }
                      }}
                    >
                      <option value={request.status}>{request.status}</option>
                      {request.status === "Pending" &&
                        ((getRequestScope(request) === "Major" && canApproveMajor) ||
                          (getRequestScope(request) !== "Major" && canApproveMinorModerate)) && (
                          <option value="Approved">Approved</option>
                        )}
                      {request.status === "Approved" && request.assignedDeveloper && (
                        <option value="In Progress">In Progress</option>
                      )}
                      {request.status === "In Progress" && <option value="In Testing">In Testing</option>}
                      {request.status === "In Testing" && canVerifyAndComplete && (
                        <option value="Completed">Completed</option>
                      )}
                    </select>
                  ) : (
                    <span className={`status ${request.status.toLowerCase().replace(" ", "-")}`}>
                      {request.status}
                    </span>
                  )}
                  {slaInfo && (
                    <span
                      className={`sla-pill${slaInfo.overdue ? " overdue" : slaInfo.dueSoon ? " due-soon" : ""}`}
                      title={`Due ${new Date(slaInfo.dueAt).toLocaleString()}`}
                    >
                      {slaInfo.phase}: {slaInfo.label}
                    </span>
                  )}
                </div>
              </td>
              <td>
                {new Date(request.createdAt).toLocaleDateString("en", {
                  month: "short",
                  day: "numeric",
                  year: "numeric",
                })}
              </td>
              {showActions && canDeleteRequest && (
                <td>
                  <button
                    type="button"
                    className="icon-btn danger"
                    title="Delete request"
                    aria-label={`Delete ${request.id}`}
                    onClick={() => onDelete(request.id)}
                  >
                    <Icon name="trash" />
                  </button>
                </td>
              )}
            </tr>
            );
          })}
        </tbody>
      </table>
      {qaRequest && (
        <div className="qa-modal-backdrop" onClick={() => setQaRequest(null)}>
          <section
            className="qa-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="qa-modal-title"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id="qa-modal-title">QA sign-off · {qaRequest.id}</h2>
            <p>Verify every item before marking this request complete.</p>
            <form onSubmit={submitQaChecklist}>
              <div className="qa-checklist">
                {QA_CHECKS.map(({ key, label }) => (
                  <label key={key}>
                    <input
                      type="checkbox"
                      checked={Boolean(qaChecklist[key])}
                      onChange={(event) =>
                        setQaChecklist((current) => ({ ...current, [key]: event.target.checked }))
                      }
                    />
                    <span>{label}</span>
                  </label>
                ))}
              </div>
              <div className="qa-modal-actions">
                <button type="button" className="view-all secondary" onClick={() => setQaRequest(null)}>
                  Cancel
                </button>
                <button
                  type="submit"
                  className="view-all"
                  disabled={!QA_CHECKS.every(({ key }) => qaChecklist[key])}
                >
                  Confirm completion
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}

export default RequestTable;
