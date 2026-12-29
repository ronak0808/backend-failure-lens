import { formatTimestamp } from '../utils.js'
import IncidentFilters from './IncidentFilters.jsx'

function getCurrentPage(url) {
  if (!url) {
    return 1
  }
  const parsed = new URL(url, window.location.origin)
  const page = Number(parsed.searchParams.get('page'))
  return Number.isInteger(page) && page > 0 ? page : 1
}

export default function IncidentList({
  data,
  currentUrl,
  isLoading,
  error,
  filters,
  projects,
  fieldErrors,
  hasActiveFilters,
  onFilterChange,
  onProjectFilterChange,
  onApplyFilters,
  onClearFilters,
  onSelectIncident,
  onPageChange,
  onRetry,
}) {
  const results = data?.results ?? []
  const totalCount = data?.count ?? 0
  const hasPrevious = Boolean(data?.previous)
  const hasNext = Boolean(data?.next)
  const currentPage = getCurrentPage(currentUrl)

  return (
    <section className="panel" aria-labelledby="incidents-heading">
      <div className="panel-header">
        <div>
          <h2 id="incidents-heading">Captured Incidents</h2>
          <p className="muted">
            {totalCount === 1 ? '1 incident recorded' : `${totalCount} incidents recorded`}
          </p>
        </div>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={onRetry}
          disabled={isLoading}
        >
          {isLoading ? 'Loading...' : 'Refresh'}
        </button>
      </div>

      <IncidentFilters
        filters={filters}
        projects={projects}
        fieldErrors={fieldErrors}
        hasActiveFilters={hasActiveFilters}
        isLoading={isLoading}
        onChange={onFilterChange}
        onProjectChange={onProjectFilterChange}
        onApply={onApplyFilters}
        onClear={onClearFilters}
      />

      {error && (
        <div className="alert alert-error list-alert" role="alert">
          <p>{error}</p>
        </div>
      )}

      {isLoading && results.length === 0 ? (
        <p className="state-message">Loading incidents...</p>
      ) : !error && results.length === 0 ? (
        <p className="state-message">
          {hasActiveFilters
            ? 'No incidents match the active filters.'
            : 'No incidents have been captured yet.'}
        </p>
      ) : results.length > 0 ? (
        <div className="table-wrapper">
          <table className="incident-table">
            <thead>
              <tr>
                <th scope="col">ID</th>
                <th scope="col">Project</th>
                <th scope="col">Exception Type</th>
                <th scope="col">Method</th>
                <th scope="col">Route</th>
                <th scope="col">Occurred At</th>
                <th scope="col">Action</th>
              </tr>
            </thead>
            <tbody>
              {results.map((incident) => (
                <tr key={incident.id}>
                  <td className="mono">{incident.id}</td>
                  <td>
                    {incident.project?.name ? (
                      <span className="project-badge">{incident.project.name}</span>
                    ) : (
                      <span className="project-badge project-badge-local">Local</span>
                    )}
                  </td>
                  <td className="exception-cell">
                    <button
                      type="button"
                      className="link-button exception-cell"
                      onClick={() => onSelectIncident(incident.id)}
                    >
                      {incident.exception_type}
                    </button>
                  </td>
                  <td>
                    <span className="method-badge">{incident.method}</span>
                  </td>
                  <td className="mono route-cell">{incident.route || 'unknown'}</td>
                  <td className="timestamp-cell">{formatTimestamp(incident.occurred_at)}</td>
                  <td>
                    <button
                      type="button"
                      className="btn btn-secondary btn-compact"
                      onClick={() => onSelectIncident(incident.id)}
                    >
                      Inspect
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      <div className="pagination">
        <span className="muted">
          Page {currentPage} &middot; Total {totalCount}
        </span>
        <div className="pagination-controls">
          <button
            type="button"
            className="btn btn-secondary"
            disabled={!hasPrevious || isLoading}
            onClick={() => onPageChange(data.previous)}
          >
            Previous
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={!hasNext || isLoading}
            onClick={() => onPageChange(data.next)}
          >
            Next
          </button>
        </div>
      </div>
    </section>
  )
}
