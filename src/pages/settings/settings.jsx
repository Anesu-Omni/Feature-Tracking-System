import { useEffect, useState } from "react";
import Icon from "../../components/Icon/Icon";
import "./settings.css";

const PREFERENCES_STORAGE_KEY = "fts.settings.preferences";
const DEFAULT_PREFERENCES = {
  requestUpdates: true,
  weeklySummary: false,
};

const SETTING_GROUPS = [
  {
    label: "Workspace",
    items: [
      { id: "general", label: "General", icon: "systems" },
      { id: "notifications", label: "Notifications", icon: "activity" },
      { id: "data", label: "Data & Storage", icon: "file" },
    ],
  },
  {
    label: "My Account",
    items: [{ id: "profile", label: "Profile", icon: "users" }],
  },
];

function PreferenceToggle({ checked, onChange, title, description }) {
  return (
    <div className="settings-preference">
      <div>
        <strong>{title}</strong>
        <p>{description}</p>
      </div>
      <button
        type="button"
        className={`settings-switch ${checked ? "is-on" : ""}`}
        role="switch"
        aria-checked={checked}
        aria-label={title}
        onClick={() => onChange(!checked)}
      >
        <span />
      </button>
    </div>
  );
}

function Settings({ onResetData, user, roleLabel }) {
  const [activeSection, setActiveSection] = useState("general");
  const [preferences, setPreferences] = useState(() => {
    const savedPreferences = localStorage.getItem(PREFERENCES_STORAGE_KEY);
    if (!savedPreferences) return DEFAULT_PREFERENCES;

    const parsedPreferences = JSON.parse(savedPreferences);
    if (!parsedPreferences || typeof parsedPreferences !== "object") {
      return DEFAULT_PREFERENCES;
    }

    return {
      requestUpdates:
        typeof parsedPreferences.requestUpdates === "boolean"
          ? parsedPreferences.requestUpdates
          : DEFAULT_PREFERENCES.requestUpdates,
      weeklySummary:
        typeof parsedPreferences.weeklySummary === "boolean"
          ? parsedPreferences.weeklySummary
          : DEFAULT_PREFERENCES.weeklySummary,
    };
  });

  useEffect(() => {
    localStorage.setItem(
      PREFERENCES_STORAGE_KEY,
      JSON.stringify(preferences),
    );
  }, [preferences]);

  const updatePreference = (key, value) => {
    setPreferences((current) => ({ ...current, [key]: value }));
  };

  const pageContent = {
    general: {
      title: "General",
      description: "An overview of your Feature Tracking workspace.",
      content: (
        <div className="settings-info-card">
          <span className="settings-info-icon">
            <Icon name="systems" />
          </span>
          <div>
            <strong>Feature Tracking System</strong>
            <p>Workspace for tracking requests, systems, and team activity.</p>
          </div>
          <span className="settings-status">Active</span>
        </div>
      ),
    },
    notifications: {
      title: "Notifications",
      description: "Choose which updates you want to see in this workspace.",
      content: (
        <div className="settings-card">
          <PreferenceToggle
            checked={preferences.requestUpdates}
            onChange={(value) => updatePreference("requestUpdates", value)}
            title="Request updates"
            description="Keep me informed about changes to feature requests."
          />
          <PreferenceToggle
            checked={preferences.weeklySummary}
            onChange={(value) => updatePreference("weeklySummary", value)}
            title="Weekly summary"
            description="Show a weekly overview of request and team activity."
          />
          <p className="settings-note">
            Preferences are saved in this browser; email delivery is not
            connected.
          </p>
        </div>
      ),
    },
    profile: {
      title: "Profile",
      description: "Your account details for this workspace.",
      content: (
        <div className="settings-card settings-profile-card">
          <div className="settings-profile-avatar">
            {(user?.fullName || "U")
              .split(" ")
              .filter(Boolean)
              .slice(0, 2)
              .map((part) => part[0].toUpperCase())
              .join("")}
          </div>
          <div className="settings-profile-details">
            <div>
              <span>Name</span>
              <strong>{user?.fullName || "User"}</strong>
            </div>
            <div>
              <span>Email</span>
              <strong>{user?.email || "Not provided"}</strong>
            </div>
            <div>
              <span>Role</span>
              <strong>{roleLabel || user?.role || "Member"}</strong>
            </div>
          </div>
          <p className="settings-note">
            Profile details are managed by your account and can’t be edited here.
          </p>
        </div>
      ),
    },
    data: {
      title: "Data & Storage",
      description: "Manage the sample data saved in this browser.",
      content: (
        <div className="settings-card settings-data-card">
          <div>
            <strong>Restore sample data</strong>
            <p>
              Replace the current request list with the built-in demo records.
              This action can’t be undone.
            </p>
          </div>
          <button
            type="button"
            className="view-all secondary"
            onClick={onResetData}
          >
            Reset to Default Sample Data
          </button>
        </div>
      ),
    },
  };

  const selectedPage = pageContent[activeSection];

  return (
    <section className="settings-page" aria-label="Settings">
      <aside className="settings-sidebar" aria-label="Settings categories">
        <div className="settings-sidebar-heading">
          <span>Settings</span>
          <p>Manage your workspace</p>
        </div>
        {SETTING_GROUPS.map((group) => (
          <nav className="settings-nav-group" key={group.label}>
            <h3>{group.label}</h3>
            {group.items.map((item) => (
              <button
                type="button"
                key={item.id}
                className={`settings-nav-item ${
                  activeSection === item.id ? "is-active" : ""
                }`}
                aria-current={activeSection === item.id ? "page" : undefined}
                onClick={() => setActiveSection(item.id)}
              >
                <Icon name={item.icon} />
                <span>{item.label}</span>
              </button>
            ))}
          </nav>
        ))}
      </aside>

      <div className="settings-content">
        <header className="settings-content-heading">
          <h2>{selectedPage.title}</h2>
          <p>{selectedPage.description}</p>
        </header>
        {selectedPage.content}
      </div>
    </section>
  );
}

export default Settings;
