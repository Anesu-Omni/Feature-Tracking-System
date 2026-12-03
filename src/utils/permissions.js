export function getRoleLabel(user) {
  if (!user) return "Guest";
  if (user.role === "Admin" && user.position) return user.position;
  return user.role;
}

export function getPermissions(user) {
  if (!user) return {};

  const effectiveRole = (
    user.role === "Admin" && user.position ? user.position : user.role
  ).toLowerCase();

  const isPM = effectiveRole === "project manager";
  const isSupervisor = effectiveRole === "supervisor";
  const isLeader = effectiveRole === "project leader";
  const isDev = effectiveRole === "developer";
  const isReadOnlyOversight = isPM || isSupervisor;

  return {
    isPM,
    isSupervisor,
    isLeader,
    isDev,
    isReadOnlyOversight,
    canViewRequests: isPM || isSupervisor || isLeader || isDev,
    canViewAllRequests: isReadOnlyOversight || isLeader,
    canViewSystems: true,
    canViewUsers: isReadOnlyOversight || isLeader,
    canViewReports: isReadOnlyOversight || isLeader,
    canViewSettings: isLeader,
    canCreateRequest: isLeader || isDev,
    canApproveMinorModerate: isLeader,
    canApproveMajor: isLeader,
    canAssignDeveloper: isLeader,
    canUpdateProgress: isLeader || isDev,
    canVerifyAndComplete: isLeader,
    canDeleteRequest: false,
    canManageSystems: false,
    canManageUsers: false,
  };
}
