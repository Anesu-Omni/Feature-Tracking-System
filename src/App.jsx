import { useState, useEffect, useMemo } from "react";
import "./App.css";

import AuthPage from "./pages/auth/AuthPage";
import { AuthProvider } from "./context/AuthContext.jsx";
import { useAuth } from "./context/useAuth";

import Sidebar from "./components/Sidebar/Sidebar";
import Header from "./components/Header/Header";
import NewRequestModal from "./components/NewRequestModal/NewRequestModal";

import Dashboard from "./pages/dashboard/dashboard";
import Requests from "./pages/requests/requests";
import Systems from "./pages/systems/systems";
import Users from "./pages/users/Users";
import Reports from "./pages/reports/reports";
import Settings from "./pages/settings/settings";

import {
  AVAILABLE_DEVELOPERS,
  AVAILABLE_SYSTEMS,
  STORAGE_KEY,
  getInitialRequests,
} from "./data/sampleData";
import {
  formatMonthLabel,
  getAvailableMonths,
  getMonthKey,
  getNextRequestId,
  getRequestViewTitle,
} from "./utils/requestHelpers";
import {
  getDeveloperWorkloads,
  getRequestScope,
  getSlaInfo,
} from "./utils/requestWorkflow";
import { getPermissions, getRoleLabel } from "./utils/permissions";

function Workspace({ user, onLogout, logoutError, onRequestPasswordReset }) {
  const permissions = useMemo(() => getPermissions(user), [user]);
  const roleLabel = getRoleLabel(user);
  const [requests, setRequests] = useState(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved ? JSON.parse(saved) : getInitialRequests();
  });
  const [now, setNow] = useState(() => Date.now());
  const [slaFilter, setSlaFilter] = useState("All");

  const [screen, setScreen] = useState("dashboard");
  const [monthFilter, setMonthFilter] = useState(() => getMonthKey(new Date()));
  const [systemFilter, setSystemFilter] = useState("All");
  const [searchQuery, setSearchQuery] = useState("");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [requestView, setRequestView] = useState({
    title: "All Requests",
    status: "All",
    priority: "All",
  });

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(requests));
  }, [requests]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60000);
    return () => window.clearInterval(timer);
  }, []);

  const developers = useMemo(
    () => [
      ...new Set([
        ...AVAILABLE_DEVELOPERS,
        ...requests.map((request) => request.assignedDeveloper).filter(Boolean),
      ]),
    ],
    [requests],
  );
  const developerWorkloads = useMemo(
    () => getDeveloperWorkloads(requests, developers),
    [requests, developers],
  );

  const roleScopedRequests = useMemo(() => {
    if (permissions.isDev) {
      return requests.filter((request) => request.assignedDeveloper === user.fullName);
    }
    return permissions.canViewAllRequests ? requests : [];
  }, [requests, permissions.canViewAllRequests, permissions.isDev, user.fullName]);

  const monthLabel = formatMonthLabel(new Date());
  const nextRequestId = useMemo(() => getNextRequestId(requests), [requests]);
  const availableMonths = getAvailableMonths(roleScopedRequests);
  const selectedMonth = availableMonths.find((m) => m.value === monthFilter);
  const periodLabel = monthFilter === "all" ? "all months" : selectedMonth?.label ?? monthLabel;
  const pendingAlerts = roleScopedRequests
    .filter((r) => r.status !== "Completed")
    .map((request) => ({ ...request, slaInfo: getSlaInfo(request, now) }))
    .sort((a, b) => Number(Boolean(b.slaInfo?.overdue)) - Number(Boolean(a.slaInfo?.overdue)));

  const filteredRequests = roleScopedRequests.filter((r) => {
    const query = searchQuery.toLowerCase();
    const matchesMonth = monthFilter === "all" || getMonthKey(new Date(r.createdAt)) === monthFilter;
    const matchesSystem = systemFilter === "All" || r.system === systemFilter;
    const matchesStatus = requestView.status === "All" || r.status === requestView.status;
    const matchesPriority = requestView.priority === "All" || r.priority === requestView.priority;
    const matchesSla = slaFilter !== "Overdue" || getSlaInfo(r, now)?.overdue === true;
    const matchesSearch =
      !searchQuery.trim() ||
      r.title.toLowerCase().includes(query) ||
      r.id.toLowerCase().includes(query) ||
      r.system.toLowerCase().includes(query) ||
      r.assignedDeveloper?.toLowerCase().includes(query) ||
      r.requester?.toLowerCase().includes(query);

    return matchesMonth && matchesSystem && matchesStatus && matchesPriority && matchesSla && matchesSearch;
  });

  /* ---------- Request data handlers ---------- */
  const handleAddRequest = (newReq) => {
    if (!permissions.canCreateRequest) return;
    setRequests((prev) => [newReq, ...prev]);
  };

  const handleStatusChange = (id, newStatus, qaChecklist) => {
    setRequests((prev) =>
      prev.map((req) => {
        if (
          req.id !== id ||
          req.status === newStatus ||
          !["Approved", "In Progress", "In Testing", "Completed"].includes(newStatus)
        ) {
          return req;
        }

        if (newStatus === "Approved") {
          const canApprove = getRequestScope(req) === "Major"
            ? permissions.canApproveMajor
            : permissions.canApproveMinorModerate;
          if (!canApprove || req.status !== "Pending") return req;
        } else if (newStatus === "Completed") {
          const hasFullQaSignOff = [
            "acceptanceCriteriaMet",
            "noRegressions",
            "documentationUpdated",
          ].every((key) => qaChecklist?.[key] === true);
          if (!permissions.canVerifyAndComplete || req.status !== "In Testing" || !hasFullQaSignOff) {
            return req;
          }
        } else if (!permissions.canUpdateProgress) {
          return req;
        }

        if (
          (newStatus === "In Progress" && (req.status !== "Approved" || !req.assignedDeveloper)) ||
          (newStatus === "In Testing" && req.status !== "In Progress")
        ) {
          return req;
        }

        const stageByStatus = {
          Approved: "Approved",
          "In Progress": "In Development",
          "In Testing": "In Testing",
          Completed: "Completed",
        };
        const stage = stageByStatus[newStatus];
        const occurredAt = new Date().toISOString();
        const stageHistory = [...(req.stageHistory || [])];
        if (!stageHistory.some((event) => event.stage === "Submitted")) {
          stageHistory.unshift({ stage: "Submitted", occurredAt: req.createdAt });
        }
        stageHistory.push({ stage, occurredAt, actor: user.fullName });

        return {
          ...req,
          status: newStatus,
          stageHistory,
          ...(newStatus === "In Testing" ? { progress: Math.max(req.progress || 0, 80) } : {}),
          ...(newStatus === "Approved" ? { approvedAt: occurredAt } : {}),
          ...(newStatus === "Completed" ? { completedAt: occurredAt, qaChecklist, progress: 100 } : {}),
        };
      }),
    );
  };

  const handleAssignDeveloper = (id, developerName) => {
    if (!permissions.canAssignDeveloper) return;
    setRequests((prev) =>
      prev.map((req) => {
        if (req.id !== id) return req;
        if (
          developerName &&
          req.status === "Pending" &&
          req.impactScore != null &&
          developerName !== req.assignedDeveloper
        ) {
          return req;
        }
        const stageHistory = [...(req.stageHistory || [])];
        if (
          req.status !== "Pending" &&
          req.status !== "Completed" &&
          developerName &&
          !stageHistory.some((event) => event.stage === "Assigned")
        ) {
          stageHistory.push({ stage: "Assigned", occurredAt: new Date().toISOString() });
        }
        return { ...req, assignedDeveloper: developerName, stageHistory };
      }),
    );
  };

  const handleProgressChange = (id, progress) => {
    if (
      !permissions.canUpdateProgress ||
      !Number.isFinite(progress) ||
      progress < 0 ||
      progress > 99
    ) return;
    setRequests((prev) =>
      prev.map((req) =>
        req.id === id && req.status === "In Progress"
          ? { ...req, progress }
          : req,
      ),
    );
  };

  const handleAddComment = (id, text) => {
    if (!permissions.canUpdateProgress || !text.trim()) return;
    const comment = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      author: user.fullName,
      text: text.trim(),
      occurredAt: new Date().toISOString(),
    };
    setRequests((prev) =>
      prev.map((req) =>
        req.id === id
          ? { ...req, comments: [...(req.comments || []), comment] }
          : req,
      ),
    );
  };

  const handleDeleteRequest = (id) => {
    if (!permissions.canDeleteRequest) return;
    setRequests((prev) => prev.filter((req) => req.id !== id));
  };

  const handleResetDemoData = () => {
    const fresh = getInitialRequests();
    setRequests(fresh);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(fresh));
  };

  /* ---------- Navigation ---------- */
  const navigateTo = (targetScreen) => {
    const screenPermissions = {
      requests: permissions.canViewRequests,
      systems: permissions.canViewSystems,
      users: permissions.canViewUsers,
      reports: permissions.canViewReports,
      settings: permissions.canViewSettings,
    };
    if (screenPermissions[targetScreen] === false) return;
    setScreen(targetScreen);
    setIsDrawerOpen(false);
  };

  const openRequests = (view = {}) => {
    const {
      slaFilter: selectedSlaFilter = "All",
      month,
      monthFilter: legacyMonth,
      system,
      searchQuery: requestedSearch = "",
      ...requestFilters
    } = view;
    setRequestView({ title: "All Requests", status: "All", priority: "All", ...requestFilters });
    setSlaFilter(selectedSlaFilter);
    setMonthFilter(
      month || legacyMonth || (selectedSlaFilter === "Overdue" ? "all" : getMonthKey(new Date())),
    );
    setSystemFilter(system || "All");
    setSearchQuery(requestedSearch);
    navigateTo("requests");
  };

  const handleSidebarNavigate = (id) => {
    if (id === "requests") openRequests();
    else navigateTo(id);
  };

  const viewSystemRequests = (system) => {
    setSlaFilter("All");
    setSystemFilter(system);
    setMonthFilter("all");
    setSearchQuery("");
    setRequestView({ title: "All Requests", status: "All", priority: "All" });
    navigateTo("requests");
  };

  const handleSlaFilterChange = (value) => {
    setSlaFilter(value);
    if (value === "Overdue") setMonthFilter("all");
  };

  const updateRequestFilter = (key, value) => {
    setRequestView((current) => {
      const updated = { ...current, [key]: value };
      return {
        ...updated,
        title: slaFilter === "Overdue"
          ? "Overdue SLA Requests"
          : getRequestViewTitle(updated.status, updated.priority),
      };
    });
  };

  /* ---------- Page header text ---------- */
  const pageHeaders = {
    dashboard: {
      title: permissions.isPM ? "Department Oversight" : "Dashboard",
      subtitle: permissions.isPM
        ? `Welcome back, ${user.fullName} (${roleLabel}). Read-only overview for ${monthLabel}.`
        : `Welcome back, ${user.fullName} (${roleLabel}). Here is your ${monthLabel} overview.`,
    },
    requests: {
      title: permissions.isDev
        ? "My Assigned Requests"
        : slaFilter === "Overdue"
          ? "Overdue SLA Requests"
          : requestView.title,
      subtitle: `Showing ${filteredRequests.length} requests for ${periodLabel}${systemFilter === "All" ? "." : ` in ${systemFilter}.`}`,
    },
    systems: {
      title: "Monitored Systems",
      subtitle: permissions.isDev
        ? "Track your assigned request load and change impact across systems."
        : "Track request backlog, SLA health, and change impact across all systems.",
    },
    users: {
      title: "Team & Requesters",
      subtitle: "Active contributors and system administrators.",
    },
    reports: {
      title: "Analytics & Reports",
      subtitle: "Exportable completion metrics and system distribution.",
    },
    settings: {
      title: "System Settings",
      subtitle: "Manage local dashboard preferences and sample data.",
    },
  };

  return (
    <div className="app-shell">
      <Sidebar
        activeScreen={screen}
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        onNavigate={handleSidebarNavigate}
        user={user}
        roleLabel={roleLabel}
        permissions={permissions}
        onLogout={onLogout}
      />

      <main className="main-content">
        <Header
          title={screen === "users" || screen === "reports" || screen === "dashboard" ? "" : pageHeaders[screen].title}
          subtitle={screen === "users" || screen === "reports" || screen === "dashboard" ? "" : pageHeaders[screen].subtitle}
          isDrawerOpen={isDrawerOpen}
          onToggleDrawer={() => setIsDrawerOpen((prev) => !prev)}
          onNewRequest={
            screen !== "users" &&
            screen !== "reports" &&
            screen !== "dashboard" &&
            permissions.canCreateRequest
              ? () => setIsModalOpen(true)
              : null
          }
          pendingAlerts={pendingAlerts}
          onAlertClick={(item) => openRequests({ status: item.status })}
          user={user}
          showProfile={screen !== "users" && screen !== "reports"}
        />

        {logoutError && (
          <div className="auth-alert auth-alert-error" role="alert">
            {logoutError}
          </div>
        )}

        {screen === "dashboard" && (
          <Dashboard
            requests={roleScopedRequests}
            permissions={permissions}
            onOpenRequests={openRequests}
            onDelete={handleDeleteRequest}
            onStatusChange={handleStatusChange}
            now={now}
            onRefresh={() => setNow(Date.now())}
          />
        )}

        {screen === "requests" && (
          <Requests
            requests={filteredRequests}
            allRequests={roleScopedRequests}
            permissions={permissions}
            requestView={{
              ...requestView,
              title: slaFilter === "Overdue" ? "Overdue SLA Requests" : requestView.title,
            }}
            periodLabel={periodLabel}
            systems={AVAILABLE_SYSTEMS}
            developers={developers}
            developerWorkloads={developerWorkloads}
            now={now}
            availableMonths={availableMonths}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            monthFilter={monthFilter}
            onMonthChange={setMonthFilter}
            systemFilter={systemFilter}
            onSystemChange={setSystemFilter}
            onFilterChange={updateRequestFilter}
            slaFilter={slaFilter}
            onSlaFilterChange={handleSlaFilterChange}
            onBack={() => navigateTo("dashboard")}
            onDelete={handleDeleteRequest}
            onStatusChange={handleStatusChange}
            onAssignDeveloper={handleAssignDeveloper}
            onProgressChange={handleProgressChange}
            onAddComment={handleAddComment}
            onCreateRequest={() => setIsModalOpen(true)}
            onViewReports={() => navigateTo("reports")}
          />
        )}

        {screen === "systems" && (
          <Systems
            requests={roleScopedRequests}
            systems={AVAILABLE_SYSTEMS}
            onViewSystemRequests={viewSystemRequests}
            permissions={permissions}
            now={now}
          />
        )}

        {screen === "users" && permissions.canViewUsers && (
          <Users
            requests={requests}
            onRequestPasswordReset={onRequestPasswordReset}
          />
        )}

        {screen === "reports" && permissions.canViewReports && (
          <Reports
            requests={requests}
            systems={AVAILABLE_SYSTEMS}
            developers={developers}
          />
        )}

        {screen === "settings" && permissions.canViewSettings && (
          <Settings
            onResetData={handleResetDemoData}
            user={user}
            roleLabel={roleLabel}
          />
        )}
      </main>

      {permissions.canCreateRequest && (
        <NewRequestModal
          key={user.fullName}
          isOpen={isModalOpen}
          onClose={() => setIsModalOpen(false)}
          onAdd={handleAddRequest}
          systems={AVAILABLE_SYSTEMS}
          nextId={nextRequestId}
          defaultRequester={user.fullName}
        />
      )}
    </div>
  );
}

function WorkspaceGate() {
  const { user, isAuthenticated, logout, requestPasswordReset } = useAuth();
  const [logoutError, setLogoutError] = useState("");

  async function handleLogout() {
    setLogoutError("");
    try {
      await logout();
    } catch (error) {
      setLogoutError(
        error instanceof Error ? error.message : "Unable to sign out.",
      );
    }
  }

  if (!isAuthenticated) {
    return <AuthPage />;
  }

  return (
    <Workspace
      user={user}
      onLogout={handleLogout}
      logoutError={logoutError}
      onRequestPasswordReset={requestPasswordReset}
    />
  );
}

export default function App() {
  return (
    <AuthProvider>
      <WorkspaceGate />
    </AuthProvider>
  );
}