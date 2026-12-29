const HTTP_METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS']

function getFieldError(fieldErrors, fieldName) {
  const value = fieldErrors?.[fieldName]
  if (!value) {
    return ''
  }
  return Array.isArray(value) ? value.join(' ') : String(value)
}

export default function IncidentFilters({
  filters,
  projects = [],
  fieldErrors,
  hasActiveFilters,
  isLoading,
  onChange,
  onProjectChange,
  onApply,
  onClear,
}) {
  function handleSubmit(event) {
    event.preventDefault()
    onApply()
  }

  function handleFieldChange(event) {
    onChange(event.target.name, event.target.value)
  }

  const hasDraftValues = Object.values(filters).some((value) => value.trim() !== '')
  const projectError = getFieldError(fieldErrors, 'project')
  const requestIdError = getFieldError(fieldErrors, 'request_id')
  const exceptionTypeError = getFieldError(fieldErrors, 'exception_type')
  const methodError = getFieldError(fieldErrors, 'method')
  const occurredAfterError = getFieldError(fieldErrors, 'occurred_after')
  const occurredBeforeError = getFieldError(fieldErrors, 'occurred_before')

  return (
    <form className="filters-form" onSubmit={handleSubmit} aria-label="Filter incidents">
      <div className="filters-grid">
        <label className="filter-field" htmlFor="filter-project">
          Project
          <select
            id="filter-project"
            name="project"
            value={filters.project}
            onChange={(event) => onProjectChange(event.target.value)}
            disabled={isLoading}
          >
            <option value="">All Projects</option>
            <option value="none">Local Incidents</option>
            {projects.map((project) => (
              <option key={project.slug} value={project.slug}>
                {project.name}
              </option>
            ))}
          </select>
          {projectError && (
            <span className="field-error" role="alert">
              {projectError}
            </span>
          )}
        </label>

        <label className="filter-field" htmlFor="filter-request-id">
          Request ID
          <input
            id="filter-request-id"
            name="request_id"
            type="text"
            value={filters.request_id}
            onChange={handleFieldChange}
            placeholder="UUID (exact match)"
            disabled={isLoading}
          />
          {requestIdError && (
            <span className="field-error" role="alert">
              {requestIdError}
            </span>
          )}
        </label>

        <label className="filter-field" htmlFor="filter-exception-type">
          Exception type
          <input
            id="filter-exception-type"
            name="exception_type"
            type="text"
            value={filters.exception_type}
            onChange={handleFieldChange}
            placeholder="e.g. RuntimeError"
            disabled={isLoading}
          />
          {exceptionTypeError && (
            <span className="field-error" role="alert">
              {exceptionTypeError}
            </span>
          )}
        </label>

        <label className="filter-field" htmlFor="filter-method">
          HTTP method
          <select
            id="filter-method"
            name="method"
            value={filters.method}
            onChange={handleFieldChange}
            disabled={isLoading}
          >
            <option value="">Any method</option>
            {HTTP_METHODS.map((method) => (
              <option key={method} value={method}>
                {method}
              </option>
            ))}
          </select>
          {methodError && (
            <span className="field-error" role="alert">
              {methodError}
            </span>
          )}
        </label>

        <label className="filter-field" htmlFor="filter-occurred-after">
          Occurred after
          <input
            id="filter-occurred-after"
            name="occurred_after"
            type="text"
            value={filters.occurred_after}
            onChange={handleFieldChange}
            placeholder="2026-12-19T10:00:00Z"
            disabled={isLoading}
          />
          <span className="field-hint">ISO 8601 datetime (UTC or offset)</span>
          {occurredAfterError && (
            <span className="field-error" role="alert">
              {occurredAfterError}
            </span>
          )}
        </label>

        <label className="filter-field" htmlFor="filter-occurred-before">
          Occurred before
          <input
            id="filter-occurred-before"
            name="occurred_before"
            type="text"
            value={filters.occurred_before}
            onChange={handleFieldChange}
            placeholder="2026-12-19T12:00:00Z"
            disabled={isLoading}
          />
          <span className="field-hint">ISO 8601 datetime (UTC or offset)</span>
          {occurredBeforeError && (
            <span className="field-error" role="alert">
              {occurredBeforeError}
            </span>
          )}
        </label>
      </div>

      <div className="filters-actions">
        <button type="submit" className="btn btn-primary" disabled={isLoading}>
          Apply filters
        </button>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={onClear}
          disabled={isLoading || (!hasDraftValues && !hasActiveFilters && !fieldErrors)}
        >
          Clear filters
        </button>
      </div>
    </form>
  )
}
