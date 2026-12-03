import { useState } from "react";
import Icon from "../Icon/Icon";
import {
  calculateImpactScore,
  getImpactScope,
  getPriorityForScope,
} from "../../utils/requestWorkflow";
import "./NewRequestModal.css";

function NewRequestModal({
  isOpen,
  onClose,
  onAdd,
  systems,
  nextId,
  defaultRequester = "Eunice Chikondo",
}) {
  const [title, setTitle] = useState("");
  const [system, setSystem] = useState(systems[0] || "Payroll Management System");
  const [requester, setRequester] = useState(defaultRequester);
  const [description, setDescription] = useState("");

  if (!isOpen) return null;

  const toggleImpactedSystem = (impactedSystem) => {
    setImpactedSystems((current) =>
      current.includes(impactedSystem)
        ? current.filter((entry) => entry !== impactedSystem)
        : [...current, impactedSystem],
    );
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!title.trim()) return;
    const createdAt = new Date().toISOString();
    onAdd({
      id: nextId,
      title: title.trim(),
      description: description.trim(),
      system,
      priority: getPriorityForScope(suggestedScope),
      status: "Pending",
      requester: requester.trim() || "System Admin",
      createdAt,
      businessImpact,
      affectedUsers,
      urgency,
      impactScore,
      suggestedScope,
      impactedSystems: impactedSystems.filter((entry) => entry !== system),
      stageHistory: [{ stage: "Submitted", occurredAt: createdAt }],
    });
    setTitle("");
    setDescription("");
    onClose();
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
      >
        <div className="modal-header">
          <div>
            <h2 id="modal-title">New Feature Request</h2>
            <p>Log a new enhancement request ({nextId})</p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close modal">
            <Icon name="close" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="modal-form">
          <label className="filter-field">
            <span>Request Title *</span>
            <input
              type="text"
              required
              placeholder="e.g., Export monthly tax summary to CSV"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </label>

          <label className="filter-field">
            <span>Feature Description *</span>
            <textarea
              maxLength={2000}
              required
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe the requested feature and the problem it should solve."
            />
          </label>

          <div className="modal-row">
            <label className="filter-field">
              <span>Target System</span>
              <select value={system} onChange={(e) => setSystem(e.target.value)}>
                {systems.map((sys) => (
                  <option key={sys} value={sys}>
                    {sys}
                  </option>
                ))}
              </select>
            </label>

            <label className="filter-field">
              <span>Business Impact</span>
              <select
                value={businessImpact}
                onChange={(e) => setBusinessImpact(Number(e.target.value))}
              >
                <option value={1}>1 - Minimal</option>
                <option value={2}>2 - Low</option>
                <option value={3}>3 - Moderate</option>
                <option value={4}>4 - High</option>
                <option value={5}>5 - Critical</option>
              </select>
            </label>
          </div>

          <div className="modal-row">
            <label className="filter-field">
              <span>Affected Users</span>
              <select value={affectedUsers} onChange={(e) => setAffectedUsers(e.target.value)}>
                <option value="department">Department</option>
                <option value="company">Company-wide</option>
              </select>
            </label>

            <label className="filter-field">
              <span>Urgency</span>
              <select value={urgency} onChange={(e) => setUrgency(e.target.value)}>
                <option value="low">Low</option>
                <option value="normal">Normal</option>
                <option value="high">High</option>
              </select>
            </label>
          </div>

          <div className="impact-score-preview" aria-live="polite">
            <strong>{impactScore}/100</strong>
            <span>{suggestedScope} change suggested</span>
            <small>
              Impact: up to 45 points · Reach: 15 or 30 · Urgency: 5, 15, or 25.
              Minor &lt;50, Moderate 50-74, Major 75+.
            </small>
          </div>

          <fieldset className="impacted-systems">
            <legend>Other impacted systems</legend>
            {systems.filter((entry) => entry !== system).map((entry) => (
              <label key={entry}>
                <input
                  type="checkbox"
                  checked={impactedSystems.includes(entry)}
                  onChange={() => toggleImpactedSystem(entry)}
                />
                <span>{entry}</span>
              </label>
            ))}
          </fieldset>

          <label className="filter-field">
            <span>Requested By</span>
            <input type="text" value={requester} onChange={(e) => setRequester(e.target.value)} />
          </label>

          <div className="modal-actions">
            <button type="button" className="view-all secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="view-all">
              Submit Request
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default NewRequestModal;
