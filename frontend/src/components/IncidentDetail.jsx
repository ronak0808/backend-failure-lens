import { useState } from 'react'
import { formatTimestamp } from '../utils.js'

export default function IncidentDetail({
  incidentId,
  incident,
  isLoading,
  error,
  errorStatus,
  onBack,
  onRetry,
}) {
  const [copyStatus, setCopyStatus] = useState('')

  async function handleCopyRequestId() {
    if (!incident?.request_id) {
      return
    }
    try {
      await navigator.clipboard.writeText(incident.request_id)
      setCopyStatus('Copied!')
      setTimeout(() => setCopyStatus(''), 2000)
    } catch {
      setCopyStatus('Copy failed')
    }
  }

  return (
    <section className="panel" aria-labelledby="incident-detail-heading">
      <div className="panel-header">
        <div>
          <button type="button" className="btn btn-secondary btn-back" onClick={onBack}>
            &larr; Back to incidents
          </button>
          <h2 id="incident-detail-heading" className="detail-heading">
            Incident #{incident?.id ?? incidentId}
          </h2>
        </div>

        {error && errorStatus !== 404 && (
          <button
            type="button"
            className="btn btn-secondary"
            onClick={onRetry}
            disabled={isLoading}
          >
            Retry
          </button>
        )}
      </div>

      {isLoading ? (
        <p className="state-message">Loading incident details...</p>
      ) : error ? (
        <div className="alert alert-error" role="alert">
          <p>
            {errorStatus === 404
              ? `Incident #${incidentId} was not found.`
              : error}
          </p>
        </div>
      ) : incident ? (
        <div className="detail-body">
          <dl className="detail-meta">
            <div>
              <dt>ID</dt>
              <dd className="mono">{incident.id}</dd>
            </div>
            <div>
              <dt>Exception Type</dt>
              <dd className="exception-cell">{incident.exception_type}</dd>
            </div>
            <div>
              <dt>HTTP Method</dt>
              <dd>
                <span className="method-badge">{incident.method}</span>
              </dd>
            </div>
            <div>
              <dt>Occurred At</dt>
              <dd className="timestamp-cell">{formatTimestamp(incident.occurred_at)}</dd>
            </div>
            <div className="detail-span-full">
              <dt>Route</dt>
              <dd className="mono route-cell">{incident.route || 'unknown'}</dd>
            </div>
            <div className="detail-span-full">
              <dt>Request ID</dt>
              <dd className="request-id-row">
                {incident.request_id ? (
                  <>
                    <span className="mono request-id-value">{incident.request_id}</span>
                    <button
                      type="button"
                      className="btn btn-secondary btn-compact"
                      onClick={handleCopyRequestId}
                    >
                      Copy
                    </button>
                    {copyStatus && <span className="muted">{copyStatus}</span>}
                  </>
                ) : (
                  <span className="muted">Not recorded</span>
                )}
              </dd>
            </div>
          </dl>

          <div className="detail-section">
            <h3>Exception Message</h3>
            {incident.exception_message ? (
              <pre className="detail-pre">{incident.exception_message}</pre>
            ) : (
              <p className="muted">No exception message recorded.</p>
            )}
          </div>

          <div className="detail-section">
            <h3>Stack Trace</h3>
            {incident.stack_trace ? (
              <pre className="detail-pre">{incident.stack_trace}</pre>
            ) : (
              <p className="muted">No stack trace available.</p>
            )}
          </div>
        </div>
      ) : null}
    </section>
  )
}
