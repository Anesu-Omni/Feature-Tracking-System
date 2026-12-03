import Icon from "../../components/Icon/Icon";
import RequestTable from "../../components/RequestTable/RequestTable";
import AdminRequests from "./AdminRequests";
import DeveloperRequests from "./DeveloperRequests";
import { exportToCSV } from "../../utils/requestHelpers";
import "./requests.css";

function Requests({
  requests,
  allRequests,
  permissions,
  requestView,
  slaFilter,
  onSlaFilterChange,
  periodLabel,
  systems,
  developers,
  developerWorkloads,
  now,
  availableMonths,
  searchQuery,
  onSearchChange,
  monthFilter,
  onMonthChange,
  systemFilter,
  onSystemChange,
  onFilterChange,
  onBack,
  onStatusChange,
  onAssignDeveloper,
  onDelete,
  onProgressChange,
  onAddComment,
  onCreateRequest,
  onViewReports,
}) {
  if (permissions.isDev) {
    return (
      <DeveloperRequests
        requests={requests}
        allRequests={allRequests}
        requestView={requestView}
        onFilterChange={onFilterChange}
        periodLabel={periodLabel}
        availableMonths={availableMonths}
        monthFilter={monthFilter}
        onMonthChange={onMonthChange}
        slaFilter={slaFilter}
        onSlaFilterChange={onSlaFilterChange}
        permissions={permissions}
        onStatusChange={onStatusChange}
        onProgressChange={onProgressChange}
        onAddComment={onAddComment}
        now={now}
      />
    );
  }

  if (permissions.canViewAllRequests) {
    return (
      <AdminRequests
        requests={requests}
        allRequests={allRequests}
        permissions={permissions}
        requestView={requestView}
        periodLabel={periodLabel}
        systems={systems}
        developers={developers}
        developerWorkloads={developerWorkloads}
        now={now}
        availableMonths={availableMonths}
        searchQuery={searchQuery}
        onSearchChange={onSearchChange}
        monthFilter={monthFilter}
        onMonthChange={onMonthChange}
        systemFilter={systemFilter}
        onSystemChange={onSystemChange}
        onFilterChange={onFilterChange}
        slaFilter={slaFilter}
        onSlaFilterChange={onSlaFilterChange}
        onStatusChange={onStatusChange}
        onAssignDeveloper={onAssignDeveloper}
        onDelete={onDelete}
        onCreateRequest={onCreateRequest}
        onViewReports={onViewReports}
      />
    );
  }

  return (
    <section className="content-card all-requests-section">
      <div className="section-header">
        <div>
          <h2>{requestView.title}</h2>
          <p>
            Showing {requests.length} requests for {periodLabel}
            {systemFilter === "All" ? "" : ` in ${systemFilter}`}
          </p>
        </div>
        <div className="request-actions">
          <button
            className="view-all secondary btn-with-icon"
            type="button"
            onClick={() => exportToCSV(requests)}
          >
            <Icon name="download" /> Export CSV
          </button>
          <button className="view-all" type="button" onClick={onBack}>
            Back to Dashboard
          </button>
        </div>
      </div>

      <div className="request-filters six-col">
        <label className="filter-field" htmlFor="searchFilter">
          <span>Search</span>
          <div className="search-input-wrap">
            <Icon name="search" />
            <input
              id="searchFilter"
              type="search"
              placeholder="ID or keyword..."
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
            />
          </div>
        </label>

        <label className="filter-field" htmlFor="monthFilter">
          <span>Month</span>
          <select id="monthFilter" value={monthFilter} onChange={(e) => onMonthChange(e.target.value)}>
            <option value="all">All months</option>
            {availableMonths.map((month) => (
              <option key={month.value} value={month.value}>
                {month.label}
              </option>
            ))}
          </select>
        </label>

        <label className="filter-field" htmlFor="systemFilter">
          <span>System</span>
          <select id="systemFilter" value={systemFilter} onChange={(e) => onSystemChange(e.target.value)}>
            <option value="All">All systems</option>
            {systems.map((system) => (
              <option key={system} value={system}>
                {system}
              </option>
            ))}
          </select>
        </label>

        <label className="filter-field" htmlFor="statusFilter">
          <span>Status</span>
          <select
            id="statusFilter"
            value={requestView.status}
            onChange={(e) => onFilterChange("status", e.target.value)}
          >
            <option value="All">All statuses</option>
            <option value="Pending">Pending</option>
            <option value="Approved">Approved</option>
            <option value="In Progress">In Progress</option>
            <option value="In Testing">In Testing</option>
            <option value="Completed">Completed</option>
          </select>
        </label>

        <label className="filter-field" htmlFor="priorityFilterRequests">
          <span>Priority</span>
          <select
            id="priorityFilterRequests"
            value={requestView.priority}
            onChange={(e) => onFilterChange("priority", e.target.value)}
          >
            <option value="All">All priorities</option>
            <option value="High">High</option>
            <option value="Medium">Medium</option>
            <option value="Low">Low</option>
          </select>
        </label>

        <label className="filter-field" htmlFor="slaFilterRequests">
          <span>SLA</span>
          <select
            id="slaFilterRequests"
            value={slaFilter}
            onChange={(e) => onSlaFilterChange(e.target.value)}
          >
            <option value="All">All deadlines</option>
            <option value="Overdue">Overdue only</option>
          </select>
        </label>
      </div>

      <RequestTable
        requests={requests}
        permissions={permissions}
        developers={developers}
        developerWorkloads={developerWorkloads}
        now={now}
        onStatusChange={onStatusChange}
        onAssignDeveloper={onAssignDeveloper}
        onDelete={onDelete}
      />
    </section>
  );
}

export default Requests;
