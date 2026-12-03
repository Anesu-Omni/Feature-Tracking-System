export const WORKFLOW_STAGES = [
  "Submitted",
  "Approved",
  "Assigned",
  "In Development",
  "In Testing",
  "Completed",
];

export const MAX_ACTIVE_TASKS_PER_DEVELOPER = 5;

const DAY_IN_MS = 86400000;
const APPROVAL_SLA_DAYS = { Major: 2, Moderate: 4 };
const DELIVERY_SLA_DAYS = { Major: 5, Moderate: 10 };

const IMPACT_WEIGHTS = {
  department: 15,
  company: 30,
};

const URGENCY_WEIGHTS = {
  low: 5,
  normal: 15,
  high: 25,
};

export function calculateImpactScore({ businessImpact, affectedUsers, urgency }) {
  const impact = Number(businessImpact);
  if (!Number.isInteger(impact) || impact < 1 || impact > 5) {
    throw new RangeError("Business impact must be between 1 and 5.");
  }
  if (!Object.hasOwn(IMPACT_WEIGHTS, affectedUsers)) {
    throw new RangeError("Affected users must be department or company-wide.");
  }
  if (!Object.hasOwn(URGENCY_WEIGHTS, urgency)) {
    throw new RangeError("Urgency must be low, normal, or high.");
  }

  return Math.round(((impact - 1) / 4) * 45 + IMPACT_WEIGHTS[affectedUsers] + URGENCY_WEIGHTS[urgency]);
}

export function getImpactScope(score) {
  if (score >= 75) return "Major";
  if (score >= 50) return "Moderate";
  return "Minor";
}

export function getRequestScope(request) {
  if (request.suggestedScope) return request.suggestedScope;
  return { High: "Major", Medium: "Moderate", Low: "Minor" }[request.priority] || "Minor";
}

export function getCurrentWorkflowStage(request) {
  if (request.status === "Completed") return "Completed";
  if (request.status === "In Testing") return "In Testing";
  if (request.status === "In Progress") return "In Development";
  if (request.status === "Approved") {
    return request.assignedDeveloper ? "Assigned" : "Approved";
  }
  return "Submitted";
}

export function getStageTimestamp(request, stage) {
  const event = [...(request.stageHistory || [])]
    .reverse()
    .find((entry) => entry.stage === stage);
  if (event) return event.occurredAt;
  return stage === "Submitted" ? request.createdAt : null;
}

export function getStageDurationDays(request, stage) {
  if (stage === "Completed") return null;
  const startedAt = getStageTimestamp(request, stage);
  if (!startedAt) return null;

  const stageIndex = WORKFLOW_STAGES.indexOf(stage);
  const nextStage = WORKFLOW_STAGES.slice(stageIndex + 1)
    .find((candidate) => getStageTimestamp(request, candidate));
  const endedAt = nextStage
    ? getStageTimestamp(request, nextStage)
    : stage === getCurrentWorkflowStage(request)
      ? new Date().toISOString()
      : null;
  if (!endedAt) return null;

  const durationMs = new Date(endedAt).getTime() - new Date(startedAt).getTime();
  return Number.isFinite(durationMs) && durationMs >= 0
    ? Math.floor(durationMs / 86400000)
    : null;
}

export function getPriorityForScope(scope) {
  return { Minor: "Low", Moderate: "Medium", Major: "High" }[scope] || "Medium";
}

export function getDeveloperWorkloads(requests, developers) {
  const workloads = Object.fromEntries(developers.map((developer) => [developer, 0]));
  requests.forEach((request) => {
    if (!request.assignedDeveloper || request.status === "Completed") return;
    workloads[request.assignedDeveloper] = (workloads[request.assignedDeveloper] || 0) + 1;
  });
  return workloads;
}

export function getSlaInfo(request, now = Date.now()) {
  const scope = getRequestScope(request);
  const approvalDays = APPROVAL_SLA_DAYS[scope];
  const deliveryDays = DELIVERY_SLA_DAYS[scope];
  if (!approvalDays || !deliveryDays || request.status === "Completed") return null;

  let phase;
  let startTime;
  let durationDays;
  if (request.status === "Pending") {
    phase = "Approval";
    startTime = request.createdAt;
    durationDays = approvalDays;
  } else {
    const approvalEvent = [...(request.stageHistory || [])]
      .reverse()
      .find((event) => event.stage === "Approved");
    phase = "Delivery";
    startTime = request.approvedAt || approvalEvent?.occurredAt;
    durationDays = deliveryDays;
  }

  if (!startTime) return null;
  const dueAt = new Date(startTime).getTime() + durationDays * DAY_IN_MS;
  if (!Number.isFinite(dueAt)) return null;

  const remainingMs = dueAt - now;
  const overdue = remainingMs < 0;
  const dueSoon = !overdue && remainingMs < DAY_IN_MS;
  const days = Math.max(1, Math.ceil(Math.abs(remainingMs) / DAY_IN_MS));
  const label = overdue
    ? `Overdue by ${days}d`
    : dueSoon
      ? "Due today"
      : `${days}d left`;

  return { phase, dueAt, remainingMs, overdue, dueSoon, label };
}
