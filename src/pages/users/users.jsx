import { useMemo, useState } from "react";
import Icon from "../../components/Icon/Icon";
import { isAllowedEmail, readAccounts } from "../../context/authStorage";
import { getSlaInfo } from "../../utils/requestWorkflow";
import "./Users.css";

const USERS_STORAGE_KEY = "fts.users.directory";
const ACTIVITY_STORAGE_KEY = "fts.users.activity";
const PAGE_SIZE = 5;

const DEVELOPER_NAMES = [
  "Hellington Vunganayi",
  "Eunice",
  "Tension",
  "Remedy",
  "Collins",
  "McDonald",
  "Ashell",
  "Kundai",
  "Tino",
  "Donald",
  "Mutsa",
];

const ADMINISTRATORS = [
  { fullName: "Anesu", position: "Project Leader" },
  { fullName: "Tarisai Shumba", position: "Supervisor" },
  { fullName: "Boss Waraidzo", position: "Project Manager" },
];

const DEFAULT_USERS = [
  ...DEVELOPER_NAMES.map((fullName) => ({
    id: `developer-${toId(fullName)}`,
    fullName,
    email: "",
    role: "Developer",
    position: "Developer",
    status: "Active",
  })),
  ...ADMINISTRATORS.map(({ fullName, position }) => ({
    id: `admin-${toId(fullName)}`,
    fullName,
    email: "",
    role: "Admin",
    position,
    status: "Active",
  })),
];

function toId(value) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function getRosterUser(user) {
  const name = user.fullName?.trim().toLowerCase();
  return DEFAULT_USERS.find((rosterUser) => {
    const rosterName = rosterUser.fullName.toLowerCase();
    return (
      name === rosterName ||
      (!rosterName.includes(" ") && name?.startsWith(`${rosterName} `))
    );
  });
}

function matchesRosterUser(user) {
  return Boolean(getRosterUser(user));
}

function normalizeUsers(users) {
  const normalizedUsers = [];

  users.forEach((user) => {
    const rosterUser = getRosterUser(user);
    const normalizedUser = rosterUser
      ? {
          ...rosterUser,
          ...user,
          id: rosterUser.id,
          fullName: rosterUser.fullName,
        }
      : user;
    const duplicateIndex = normalizedUsers.findIndex(
      (existingUser) =>
        existingUser.id === normalizedUser.id ||
        (normalizedUser.email &&
          existingUser.email?.toLowerCase() ===
            normalizedUser.email.toLowerCase()),
    );

    if (duplicateIndex === -1) {
      normalizedUsers.push(normalizedUser);
      return;
    }

    const existingUser = normalizedUsers[duplicateIndex];
    normalizedUsers[duplicateIndex] = {
      ...existingUser,
      ...normalizedUser,
      id: rosterUser?.id || existingUser.id,
      fullName: rosterUser?.fullName || existingUser.fullName,
      email: normalizedUser.email || existingUser.email || "",
    };
  });

  return normalizedUsers;
}

function loadInitialState() {
  let users = DEFAULT_USERS;
  let activity = [];
  const errors = [];

  try {
    const savedUsers = window.localStorage.getItem(USERS_STORAGE_KEY);
    if (savedUsers !== null) {
      const parsed = JSON.parse(savedUsers);
      if (!Array.isArray(parsed)) throw new Error("Saved users must be a list.");
      users = parsed;
    }
    users = normalizeUsers(users);
  } catch (error) {
    errors.push(
      error instanceof Error ? error.message : "Unable to load saved users.",
    );
  }

  try {
    const accounts = readAccounts();
    users = users.filter(
      (user) =>
        !accounts.some(
          (account) =>
            account.id === user.id ||
            `account-${toId(account.fullName)}` === user.id,
        ) ||
        matchesRosterUser(user),
    );
    accounts.forEach((account) => {
      const existingIndex = users.findIndex(
        (user) => {
          const userName = user.fullName?.toLowerCase();
          const accountName = account.fullName?.toLowerCase();
          return (
            user.email?.toLowerCase() === account.email?.toLowerCase() ||
            userName === accountName ||
            (userName &&
              !userName.includes(" ") &&
              accountName?.startsWith(`${userName} `))
          );
        },
      );
      const role = account.role === "Developer" ? "Developer" : "Admin";
      const accountUser = {
        id: account.id || `account-${toId(account.fullName)}`,
        fullName: account.fullName,
        email: account.email,
        role,
        position:
          role === "Developer"
            ? "Developer"
            : account.position || account.role,
        status: account.status || "Active",
      };

      if (existingIndex >= 0) {
        users[existingIndex] = {
          ...accountUser,
          ...users[existingIndex],
          email: account.email,
        };
      }
    });
    users = normalizeUsers(users);
  } catch (error) {
    errors.push(
      error instanceof Error ? error.message : "Unable to load saved users.",
    );
  }

  try {
    const savedActivity = window.localStorage.getItem(ACTIVITY_STORAGE_KEY);
    if (savedActivity !== null) {
      const parsed = JSON.parse(savedActivity);
      if (!Array.isArray(parsed)) throw new Error("Saved activity log is invalid.");
      activity = parsed;
    }
  } catch (error) {
    errors.push(
      error instanceof Error
        ? error.message
        : "Unable to load the user activity log.",
    );
  }

  return { users, activity, error: errors.join(" ") };
}

function getAssignedRequests(user, requests) {
  return requests.filter(
    (request) => request.assignedDeveloper === user.fullName,
  );
}

function UserForm({ user, onSave, onClose }) {
  const [fullName, setFullName] = useState(user?.fullName || "");
  const [email, setEmail] = useState(user?.email || "");
  const [role, setRole] = useState(user?.role || "Developer");
  const [position, setPosition] = useState(user?.position || "Developer");
  const [status, setStatus] = useState(user?.status || "Active");
  const [error, setError] = useState("");

  const handleSubmit = (event) => {
    event.preventDefault();
    const cleanName = fullName.trim();
    const cleanEmail = email.trim().toLowerCase();

    if (!cleanName) {
      setError("Enter the user's name.");
      return;
    }
    if (cleanEmail && !isAllowedEmail(cleanEmail)) {
      setError("Use a valid @omnicontact.biz or @econet.co.zw email address.");
      return;
    }

    const saveError = onSave({
      ...(user || {}),
      id: user?.id || `user-${crypto.randomUUID()}`,
      fullName: cleanName,
      email: cleanEmail,
      role,
      position: role === "Developer" ? "Developer" : position,
      status,
    });
    if (saveError) setError(saveError);
  };

  return (
    <form className="users-form" onSubmit={handleSubmit}>
      <label>
        Name
        <input
          autoFocus
          required
          value={fullName}
          onChange={(event) => setFullName(event.target.value)}
          placeholder="Full name"
        />
      </label>
      <label>
        Email
        <input
          type="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="name@omnicontact.biz"
        />
      </label>
      <div className="users-form-row">
        <label>
          Role
          <select
            value={role}
            onChange={(event) => {
              const nextRole = event.target.value;
              setRole(nextRole);
              if (nextRole === "Developer") setPosition("Developer");
              else if (position === "Developer") setPosition("Project Leader");
            }}
          >
            <option value="Developer">Developer</option>
            <option value="Admin">Admin</option>
          </select>
        </label>
        <label>
          Position
          <select
            value={role === "Developer" ? "Developer" : position}
            disabled={role === "Developer"}
            onChange={(event) => setPosition(event.target.value)}
          >
            <option value="Developer">Developer</option>
            <option value="Project Leader">Project Leader</option>
            <option value="Supervisor">Supervisor</option>
            <option value="Project Manager">Project Manager</option>
          </select>
        </label>
      </div>
      <label>
        Status
        <select value={status} onChange={(event) => setStatus(event.target.value)}>
          <option value="Active">Active</option>
          <option value="Inactive">Inactive</option>
        </select>
      </label>
      {error && <p className="users-message users-message-error">{error}</p>}
      <div className="users-modal-actions">
        <button type="button" className="users-button users-button-light" onClick={onClose}>
          Cancel
        </button>
        <button type="submit" className="users-button users-button-primary">
          {user ? "Save Changes" : "Add User"}
        </button>
      </div>
    </form>
  );
}

function Modal({ title, subtitle, onClose, children, className = "" }) {
  return (
    <div className="users-modal-backdrop" onMouseDown={onClose}>
      <section
        className={`users-modal ${className}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="users-modal-header">
          <div>
            <h2>{title}</h2>
            {subtitle && <p>{subtitle}</p>}
          </div>
          <button
            type="button"
            className="users-modal-close"
            aria-label="Close dialog"
            onClick={onClose}
          >
            ×
          </button>
        </header>
        {children}
      </section>
    </div>
  );
}

function Users({ requests = [], onRequestPasswordReset }) {
  const [directoryState, setDirectoryState] = useState(loadInitialState);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("All");
  const [positionFilter, setPositionFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState("All");
  const [page, setPage] = useState(1);
  const [dialog, setDialog] = useState(null);
  const [menuUserId, setMenuUserId] = useState("");
  const [resetEmail, setResetEmail] = useState("");
  const [resetMessage, setResetMessage] = useState("");
  const [resetBusy, setResetBusy] = useState(false);

  const { users, activity, error } = directoryState;
  const developers = users.filter((user) => user.role === "Developer");
  const admins = users.filter((user) => user.role === "Admin");
  const activeUsers = users.filter((user) => user.status === "Active").length;
  const positionOptions = useMemo(
    () => [...new Set(users.map((user) => user.position).filter(Boolean))].sort(),
    [users],
  );

  const filteredUsers = useMemo(() => {
    const query = search.trim().toLowerCase();
    return users.filter((user) => {
      const matchesSearch =
        !query ||
        user.fullName.toLowerCase().includes(query) ||
        user.email?.toLowerCase().includes(query);
      return (
        matchesSearch &&
        (roleFilter === "All" || user.role === roleFilter) &&
        (positionFilter === "All" || user.position === positionFilter) &&
        (statusFilter === "All" || user.status === statusFilter)
      );
    });
  }, [users, search, roleFilter, positionFilter, statusFilter]);

  const pageCount = Math.max(1, Math.ceil(filteredUsers.length / PAGE_SIZE));
  const visibleUsers = filteredUsers.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const addActivity = (message) => {
    const nextActivity = [
      { id: crypto.randomUUID(), message, occurredAt: new Date().toISOString() },
      ...directoryState.activity,
    ].slice(0, 100);
    try {
      window.localStorage.setItem(ACTIVITY_STORAGE_KEY, JSON.stringify(nextActivity));
      setDirectoryState((current) => ({ ...current, activity: nextActivity }));
      return "";
    } catch (storageError) {
      return storageError instanceof Error
        ? `Action completed, but the activity log could not be saved: ${storageError.message}`
        : "Action completed, but the activity log could not be saved.";
    }
  };

  const saveUsers = (nextUsers, activityMessage) => {
    try {
      window.localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(nextUsers));
      const logError = addActivity(activityMessage);
      setDirectoryState((current) => ({ ...current, users: nextUsers, error: logError }));
      setDialog(null);
      setMenuUserId("");
    } catch (storageError) {
      const message =
        storageError instanceof Error
          ? storageError.message
          : "Unable to save the user directory.";
      setDirectoryState((current) => ({
        ...current,
        error: message,
      }));
      return message;
    }
  };

  const handleSaveUser = (savedUser) => {
    const duplicate = users.find(
      (user) =>
        user.id !== savedUser.id &&
        ((savedUser.email &&
          user.email?.toLowerCase() === savedUser.email.toLowerCase()) ||
          user.fullName.toLowerCase() === savedUser.fullName.toLowerCase()),
    );
    if (duplicate) {
      return "A user with that name or email is already in the directory.";
    }

    const isEditing = users.some((user) => user.id === savedUser.id);
    const nextUsers = isEditing
      ? users.map((user) => (user.id === savedUser.id ? savedUser : user))
      : [...users, savedUser];
    return saveUsers(
      nextUsers,
      `${isEditing ? "Updated" : "Added"} user ${savedUser.fullName}`,
    );
  };

  const handleToggleStatus = (user) => {
    const updatedUser = {
      ...user,
      status: user.status === "Active" ? "Inactive" : "Active",
    };
    saveUsers(
      users.map((entry) => (entry.id === user.id ? updatedUser : entry)),
      `${updatedUser.status === "Active" ? "Activated" : "Deactivated"} ${user.fullName}`,
    );
  };

  const handleResetPassword = async (event) => {
    event.preventDefault();
    if (!resetEmail) {
      setResetMessage("Select a user with an email address to continue.");
      return;
    }
    setResetBusy(true);
    setResetMessage("");
    try {
      await onRequestPasswordReset({ email: resetEmail });
      setResetMessage("Password reset request sent. Check the user's email.");
      const target = users.find((user) => user.email === resetEmail);
      const logError = addActivity(`Requested a password reset for ${target?.fullName || resetEmail}`);
      if (logError) setDirectoryState((current) => ({ ...current, error: logError }));
    } catch (resetError) {
      setResetMessage(
        resetError instanceof Error
          ? resetError.message
          : "Unable to request a password reset.",
      );
    } finally {
      setResetBusy(false);
    }
  };

  const openResetDialog = () => {
    setResetEmail(users.find((user) => user.email && user.status === "Active")?.email || "");
    setResetMessage("");
    setDialog({ type: "reset" });
  };

  const resettableUsers = users.filter((user) => user.email);

  return (
    <section className="users-page">
      <header className="users-page-heading">
        <div className="users-heading-icon"><Icon name="users" /></div>
        <div>
          <h1>Users Management</h1>
          <p>Manage system users, roles and developer workload</p>
        </div>
      </header>

      {error && <p className="users-message users-message-error" role="alert">{error}</p>}

      <div className="users-stat-grid">
        <StatCard title="Total Users" value={users.length} note="All registered accounts" tone="blue" icon="users" />
        <StatCard title="Active Users" value={activeUsers} note={`${users.length ? Math.round((activeUsers / users.length) * 100) : 0}% of total`} tone="green" icon="check" />
        <StatCard title="Inactive Users" value={users.length - activeUsers} note={`${users.length ? Math.round(((users.length - activeUsers) / users.length) * 100) : 0}% of total`} tone="red" icon="pause" />
        <StatCard title="Developers" value={developers.length} note={`${users.length ? Math.round((developers.length / users.length) * 100) : 0}% of users`} tone="purple" icon="code" />
        <StatCard title="Administrators" value={admins.length} note={`${users.length ? Math.round((admins.length / users.length) * 100) : 0}% of users`} tone="orange" icon="shield" />
      </div>

      <section className="users-panel users-directory">
        <div className="users-directory-toolbar">
          <h2><Icon name="menu" /> User Directory</h2>
          <div className="users-directory-filters">
            <label className="users-search">
              <Icon name="search" />
              <input
                type="search"
                placeholder="Search by name or email..."
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setPage(1);
                }}
                aria-label="Search users by name or email"
              />
            </label>
            <select aria-label="Filter by role" value={roleFilter} onChange={(event) => {
              setRoleFilter(event.target.value);
              setPage(1);
            }}>
              <option value="All">All Roles</option>
              <option value="Admin">Admin</option>
              <option value="Developer">Developer</option>
            </select>
            <select aria-label="Filter by position" value={positionFilter} onChange={(event) => {
              setPositionFilter(event.target.value);
              setPage(1);
            }}>
              <option value="All">All Positions</option>
              {positionOptions.map((position) => <option key={position} value={position}>{position}</option>)}
            </select>
            <select aria-label="Filter by status" value={statusFilter} onChange={(event) => {
              setStatusFilter(event.target.value);
              setPage(1);
            }}>
              <option value="All">All Status</option>
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
            </select>
            <button type="button" className="users-button users-button-primary" onClick={() => setDialog({ type: "add" })}>
              <Icon name="plus" /> Add New User
            </button>
          </div>
        </div>
        <div className="users-table-scroll">
          <table className="users-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Name</th>
                <th>Email</th>
                <th>Role</th>
                <th>Position</th>
                <th>Assigned Requests</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {visibleUsers.map((user, index) => (
                <tr key={user.id}>
                  <td>{(page - 1) * PAGE_SIZE + index + 1}</td>
                  <td className="users-name-cell">{user.fullName}</td>
                  <td>{user.email || <span className="users-muted">Not provided</span>}</td>
                  <td><span className={`users-role-badge ${user.role === "Admin" ? "is-admin" : ""}`}>{user.role}</span></td>
                  <td>{user.position}</td>
                  <td>{getAssignedRequests(user, requests).length}</td>
                  <td><span className={`users-status ${user.status === "Active" ? "is-active" : "is-inactive"}`}>{user.status}</span></td>
                  <td>
                    <div className="users-row-actions">
                      <button type="button" onClick={() => setDialog({ type: "view", user })}>View</button>
                      <button type="button" onClick={() => setDialog({ type: "edit", user })}>Edit</button>
                      <div className="users-more-wrap">
                        <button
                          type="button"
                          className="users-more"
                          aria-label={`More actions for ${user.fullName}`}
                          aria-expanded={menuUserId === user.id}
                          onClick={() => setMenuUserId(menuUserId === user.id ? "" : user.id)}
                        >
                          ...
                        </button>
                        {menuUserId === user.id && (
                          <div className="users-action-menu">
                            <button type="button" onClick={() => handleToggleStatus(user)}>
                              Mark {user.status === "Active" ? "Inactive" : "Active"}
                            </button>
                            <button
                              type="button"
                              disabled={!user.email || !onRequestPasswordReset}
                              onClick={() => {
                                setResetEmail(user.email);
                                setResetMessage("");
                                setDialog({ type: "reset" });
                                setMenuUserId("");
                              }}
                            >
                              Reset Password
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </td>
                </tr>
              ))}
              {!visibleUsers.length && (
                <tr><td className="users-empty" colSpan="8">No users match these filters.</td></tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="users-pagination">
          <span>
            Showing {filteredUsers.length ? (page - 1) * PAGE_SIZE + 1 : 0}–
            {Math.min(page * PAGE_SIZE, filteredUsers.length)} of {filteredUsers.length} users
          </span>
          <div className="users-page-buttons" aria-label="User directory pages">
            <button type="button" aria-label="Previous page" disabled={page === 1} onClick={() => setPage((value) => value - 1)}>‹</button>
            {Array.from({ length: pageCount }, (_, index) => index + 1).map((pageNumber) => (
              <button
                type="button"
                key={pageNumber}
                aria-current={pageNumber === page ? "page" : undefined}
                className={pageNumber === page ? "is-current" : ""}
                onClick={() => setPage(pageNumber)}
              >
                {pageNumber}
              </button>
            ))}
            <button type="button" aria-label="Next page" disabled={page === pageCount} onClick={() => setPage((value) => value + 1)}>›</button>
          </div>
        </div>
      </section>

      <div className="users-lower-grid">
        <section className="users-panel users-workload">
          <div className="users-panel-heading">
            <h2><Icon name="reports" /> Developer Workload</h2>
          </div>
          <div className="users-table-scroll">
            <table className="users-table users-workload-table">
              <thead>
                <tr>
                  <th>Developer</th>
                  <th>Assigned</th>
                  <th>In Progress</th>
                  <th>In Testing</th>
                  <th>Completed</th>
                  <th>Overdue</th>
                  <th>Performance</th>
                </tr>
              </thead>
              <tbody>
                {developers.map((developer) => {
                  const assigned = getAssignedRequests(developer, requests);
                  const completed = assigned.filter((request) => request.status === "Completed").length;
                  const inProgress = assigned.filter((request) => request.status === "In Progress").length;
                  const inTesting = assigned.filter((request) => request.status === "In Testing").length;
                  const overdue = assigned.filter((request) => getSlaInfo(request)?.overdue).length;
                  const performance = assigned.length
                    ? Math.round((completed / assigned.length) * 100)
                    : 0;
                  return (
                    <tr key={developer.id}>
                      <td><span className="users-avatar">{developer.fullName.split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase()}</span>{developer.fullName}</td>
                      <td>{assigned.length}</td>
                      <td>{inProgress}</td>
                      <td>{inTesting}</td>
                      <td>{completed}</td>
                      <td className={overdue ? "users-overdue" : ""}>{overdue}</td>
                      <td>
                        <span className="users-performance">
                          <span><i style={{ width: `${performance}%` }} /></span>
                          {performance}%
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <button
            type="button"
            className="users-text-link"
            onClick={() => {
              setRoleFilter("Developer");
              setPositionFilter("All");
              setStatusFilter("All");
              setSearch("");
              setPage(1);
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
          >
            View All Developers <span aria-hidden="true">→</span>
          </button>
        </section>

        <section className="users-panel users-quick-actions">
          <div className="users-panel-heading"><h2><Icon name="users" /> Quick Actions</h2></div>
          <div className="users-quick-grid">
            <button type="button" onClick={() => setDialog({ type: "add" })}>
              <span className="users-quick-icon">＋</span><strong>Add New User</strong><small>Register a system user</small>
            </button>
            <button type="button" onClick={() => setDialog({ type: "roles" })}>
              <span className="users-quick-icon">♟</span><strong>Manage Roles</strong><small>Set permissions</small>
            </button>
            <button type="button" onClick={() => setDialog({ type: "activity" })}>
              <span className="users-quick-icon">▥</span><strong>View Activity Logs</strong><small>Track user actions</small>
            </button>
            <button type="button" onClick={openResetDialog} disabled={!onRequestPasswordReset}>
              <span className="users-quick-icon">✓</span><strong>Reset Password</strong><small>Send a reset request</small>
            </button>
          </div>
        </section>
      </div>

      {dialog?.type === "add" && (
        <Modal title="Add New User" subtitle="Create a user directory entry." onClose={() => setDialog(null)}>
          <UserForm onSave={handleSaveUser} onClose={() => setDialog(null)} />
        </Modal>
      )}
      {dialog?.type === "edit" && (
        <Modal title="Edit User" subtitle={`Update ${dialog.user.fullName}'s details.`} onClose={() => setDialog(null)}>
          <UserForm key={dialog.user.id} user={dialog.user} onSave={handleSaveUser} onClose={() => setDialog(null)} />
        </Modal>
      )}
      {dialog?.type === "view" && (
        <Modal title={dialog.user.fullName} subtitle="User profile and assigned work." onClose={() => setDialog(null)}>
          <div className="users-profile">
            <dl>
              <div><dt>Email</dt><dd>{dialog.user.email || "Not provided"}</dd></div>
              <div><dt>Role</dt><dd>{dialog.user.role}</dd></div>
              <div><dt>Position</dt><dd>{dialog.user.position}</dd></div>
              <div><dt>Status</dt><dd>{dialog.user.status}</dd></div>
              <div><dt>Assigned requests</dt><dd>{getAssignedRequests(dialog.user, requests).length}</dd></div>
            </dl>
            <h3>Assigned Requests</h3>
            {getAssignedRequests(dialog.user, requests).length ? (
              <ul>
                {getAssignedRequests(dialog.user, requests).map((request) => (
                  <li key={request.id}><strong>{request.title}</strong><span>{request.status}</span></li>
                ))}
              </ul>
            ) : <p className="users-muted">No requests are assigned to this user.</p>}
          </div>
        </Modal>
      )}
      {dialog?.type === "roles" && (
        <Modal title="Manage Roles" subtitle="Roles and positions used in the user directory." onClose={() => setDialog(null)}>
          <div className="users-role-list">
            <div><span className="users-role-badge">Developer</span><p>Developer position; eligible for assigned feature requests.</p></div>
            <div><span className="users-role-badge is-admin">Admin</span><p>Project Leader, Supervisor, or Project Manager position.</p></div>
            <p className="users-muted">Change a user's role or position using Edit in the User Directory.</p>
          </div>
        </Modal>
      )}
      {dialog?.type === "activity" && (
        <Modal title="User Activity Logs" subtitle="Recent changes made in this browser." onClose={() => setDialog(null)}>
          <div className="users-activity-list">
            {activity.length ? activity.map((entry) => (
              <article key={entry.id}>
                <p>{entry.message}</p>
                <time dateTime={entry.occurredAt}>{new Date(entry.occurredAt).toLocaleString()}</time>
              </article>
            )) : <p className="users-muted">No user management actions have been recorded yet.</p>}
          </div>
        </Modal>
      )}
      {dialog?.type === "reset" && (
        <Modal title="Reset Password" subtitle="Send a password reset request to a user." onClose={() => setDialog(null)}>
          <form className="users-form" onSubmit={handleResetPassword}>
            <label>
              User
              <select value={resetEmail} onChange={(event) => setResetEmail(event.target.value)} required>
                <option value="">Select a user</option>
                {resettableUsers.map((user) => <option key={user.id} value={user.email}>{user.fullName} — {user.email}</option>)}
              </select>
            </label>
            {!resettableUsers.length && <p className="users-message">Add an email address to a user before requesting a reset.</p>}
            {resetMessage && <p className={`users-message ${resetMessage.startsWith("Password reset request sent") ? "users-message-success" : "users-message-error"}`} role="status">{resetMessage}</p>}
            <div className="users-modal-actions">
              <button type="button" className="users-button users-button-light" onClick={() => setDialog(null)}>Close</button>
              <button type="submit" className="users-button users-button-primary" disabled={resetBusy || !resettableUsers.length}>
                {resetBusy ? "Sending..." : "Send Reset Request"}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </section>
  );
}

function StatCard({ title, value, note, tone, icon }) {
  return (
    <article className={`users-stat-card tone-${tone}`}>
      <span className="users-stat-icon">
        {icon === "users" ? <Icon name="users" /> : icon === "check" ? "✓" : icon === "pause" ? "Ⅱ" : icon === "code" ? "</>" : "⬟"}
      </span>
      <div className="users-stat-copy">
        <h2>{title}</h2>
        <strong>{value}</strong>
        <p>{note}</p>
      </div>
    </article>
  );
}

export default Users;
