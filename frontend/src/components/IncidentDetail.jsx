import { useState } from 'react'
import { formatTimestamp } from '../utils.js'

const PHASE_OUTCOME_CAPTIONS = {
  reproduction: {
    passed: 'Original bug successfully reproduced.',
    failed: 'Original bug was not reproduced.',
    blocked: 'Reproduction run could not complete.',
  },
  fixed: {
    passed: 'Regression test passed on the fixed app.',
    failed: 'Regression test failed on the fixed app.',
    blocked: 'Fixed-state run could not complete.',
  },
  reintroduced: {
    passed: 'Bug caught again (pytest failure is expected).',
    failed: 'Returning bug was not detected as expected.',
    blocked: 'Reintroduced-state run could not complete.',
  },
}

function getPhaseOutcomeCaption(phase, result) {
  return PHASE_OUTCOME_CAPTIONS[phase]?.[result] || ''
}

export default function IncidentDetail({
  incidentId,
  incident,
  isLoading,
  error,
  errorStatus,
  regressionDraft,
  isDraftLoading,
  draftError,
  onGenerateDraft,
  investigation,
  isInvestigating,
  investigationError,
  onInvestigate,
  onBack,
  onRetry,
}) {
  const [copyStatus, setCopyStatus] = useState('')
  const [codeCopyStatus, setCodeCopyStatus] = useState('')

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

  function handleGenerateClick() {
    setCodeCopyStatus('')
    onGenerateDraft()
  }

  async function handleCopyCode() {
    if (!regressionDraft?.code) {
      return
    }
    try {
      await navigator.clipboard.writeText(regressionDraft.code)
      setCodeCopyStatus('Copied!')
      setTimeout(() => setCodeCopyStatus(''), 2000)
    } catch {
      setCodeCopyStatus('Copy failed')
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
              <dt>Project</dt>
              <dd className="project-detail-meta">
                {incident.project?.name ? (
                  <>
                    <span className="project-badge">{incident.project.name}</span>
                    <span className="mono muted">{incident.project.slug}</span>
                  </>
                ) : (
                  <span className="project-badge project-badge-local">
                    Local incident
                  </span>
                )}
              </dd>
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

          <div className="detail-section draft-section">
            <div className="draft-header">
              <div>
                <h3>Regression Verification</h3>
                <p className="muted">
                  Local pytest verification reports submitted for this incident. No
                  application or test source code is uploaded to BFL.
                </p>
              </div>
              <span
                className={`verification-status-badge ${
                  incident.verification_summary?.has_verified_test
                    ? 'verification-present'
                    : 'verification-missing'
                }`}
              >
                {incident.verification_summary?.has_verified_test
                  ? 'Test verified locally'
                  : 'No verification reported'}
              </span>
            </div>

            {!incident.verification_summary?.has_verified_test ? (
              <p className="muted">
                No generated regression-test verification has been submitted yet.
              </p>
            ) : (
              <div className="verification-body">
                <div className="verification-phases">
                  {['reproduction', 'fixed', 'reintroduced'].map((phase) => {
                    const entry = incident.verification_summary?.latest_by_phase?.[phase]
                    const outcomeCaption = entry
                      ? getPhaseOutcomeCaption(phase, entry.result)
                      : ''
                    return (
                      <article key={phase} className="verification-phase-card">
                        <div className="verification-phase-header">
                          <h4 className="verification-phase-title">{phase}</h4>
                          {entry ? (
                            <span
                              className={`verification-badge verification-${entry.result}`}
                            >
                              {entry.result}
                            </span>
                          ) : (
                            <span className="verification-badge verification-none">
                              not run
                            </span>
                          )}
                        </div>
                        {outcomeCaption && (
                          <p
                            className={`verification-outcome-note ${
                              phase === 'reintroduced' && entry.result === 'passed'
                                ? 'verification-outcome-expected'
                                : ''
                            }`}
                          >
                            {outcomeCaption}
                          </p>
                        )}
                        {entry ? (
                          <dl className="verification-meta">
                            <div>
                              <dt>Hash</dt>
                              <dd className="mono">{entry.test_sha256.slice(0, 12)}</dd>
                            </div>
                            <div>
                              <dt>Verified</dt>
                              <dd>{formatTimestamp(entry.verified_at)}</dd>
                            </div>
                            {entry.failure_category && entry.failure_category !== 'none' && (
                              <div>
                                <dt>Category</dt>
                                <dd className="mono">{entry.failure_category}</dd>
                              </div>
                            )}
                            {entry.failure_summary && (
                              <div className="detail-span-full">
                                <dt>Summary</dt>
                                <dd className="analysis-text">{entry.failure_summary}</dd>
                              </div>
                            )}
                          </dl>
                        ) : (
                          <p className="muted">No report submitted for this phase.</p>
                        )}
                      </article>
                    )
                  })}
                </div>

                {incident.verification_summary?.history?.length > 1 && (
                  <div className="verification-history">
                    <h4>Recent Verification History</h4>
                    <ul className="draft-list">
                      {incident.verification_summary.history.map((item) => (
                        <li key={item.id}>
                          <span className="mono">{item.phase}</span>:{' '}
                          <span className={`verification-badge verification-${item.result}`}>
                            {item.result}
                          </span>{' '}
                          <span className="mono muted">
                            ({item.test_sha256.slice(0, 12)})
                          </span>{' '}
                          <span className="muted">{formatTimestamp(item.verified_at)}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="detail-section draft-section">
            <div className="draft-header">
              <div>
                <h3>Regression Test Draft</h3>
                <p className="muted">
                  Generates an unexecuted pytest draft for manual review.
                </p>
              </div>
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleGenerateClick}
                disabled={isDraftLoading}
              >
                {isDraftLoading ? 'Generating...' : 'Generate Regression Test'}
              </button>
            </div>

            {draftError && (
              <div className="alert alert-error" role="alert">
                <p>{draftError}</p>
              </div>
            )}

            {regressionDraft && (
              <div className="draft-content">
                <div className="alert alert-warning">
                  Draft only — complete all TODOs, verify assumptions, and remove{' '}
                  <code>pytest.skip(...)</code> before running manually.
                </div>

                <dl className="detail-meta">
                  <div>
                    <dt>Filename</dt>
                    <dd className="mono route-cell">{regressionDraft.filename}</dd>
                  </div>
                  <div>
                    <dt>Reproducibility</dt>
                    <dd>
                      <span className="reproducibility-badge">
                        {regressionDraft.reproducibility}
                      </span>
                    </dd>
                  </div>
                </dl>

                {regressionDraft.assumptions?.length > 0 && (
                  <div>
                    <h4>Assumptions</h4>
                    <ul className="draft-list">
                      {regressionDraft.assumptions.map((item, index) => (
                        <li key={index}>{item}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {regressionDraft.missing_data?.length > 0 && (
                  <div>
                    <h4>Missing Information</h4>
                    <ul className="draft-list">
                      {regressionDraft.missing_data.map((item, index) => (
                        <li key={index}>{item}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <div>
                  <div className="code-header">
                    <h4>Generated Python Draft</h4>
                    <div className="request-id-row">
                      {codeCopyStatus && <span className="muted">{codeCopyStatus}</span>}
                      <button
                        type="button"
                        className="btn btn-secondary btn-compact"
                        onClick={handleCopyCode}
                      >
                        Copy Code
                      </button>
                    </div>
                  </div>
                  <pre className="detail-pre code-block">
                    <code>{regressionDraft.code}</code>
                  </pre>
                </div>
              </div>
            )}
          </div>

          <div className="detail-section draft-section">
            <div className="draft-header">
              <div>
                <h3>AI Incident Investigation</h3>
                <p className="muted">
                  Sanitized incident evidence will be sent to Google Gemini for analysis.
                  AI-generated explanations are hypotheses and are not independently
                  verified.
                </p>
              </div>
              <button
                type="button"
                className="btn btn-primary"
                onClick={onInvestigate}
                disabled={isInvestigating}
              >
                {isInvestigating ? 'Investigating...' : 'Investigate with AI'}
              </button>
            </div>

            {isInvestigating && (
              <p className="muted">Sending sanitized evidence to Gemini...</p>
            )}

            {investigationError && (
              <div className="alert alert-error investigation-error-row" role="alert">
                <p>{investigationError}</p>
                <button
                  type="button"
                  className="btn btn-secondary btn-compact"
                  onClick={onInvestigate}
                  disabled={isInvestigating}
                >
                  Retry
                </button>
              </div>
            )}

            {investigation && (
              <div className="investigation-results">
                <section
                  className="investigation-panel observed-panel"
                  aria-labelledby="observed-evidence-heading"
                >
                  <div className="investigation-panel-header">
                    <h4 id="observed-evidence-heading">Observed Evidence</h4>
                    <span className="evidence-badge">From stored incident</span>
                  </div>

                  <dl className="detail-meta">
                    <div>
                      <dt>HTTP Method</dt>
                      <dd>
                        <span className="method-badge">
                          {investigation.observed_evidence?.method || 'unknown'}
                        </span>
                      </dd>
                    </div>
                    <div>
                      <dt>Exception Type</dt>
                      <dd className="exception-cell">
                        {investigation.observed_evidence?.exception_type || 'unknown'}
                      </dd>
                    </div>
                    <div className="detail-span-full">
                      <dt>Route</dt>
                      <dd className="mono route-cell">
                        {investigation.observed_evidence?.route || 'unknown'}
                      </dd>
                    </div>
                  </dl>

                  <div>
                    <h5>Exception Message</h5>
                    {investigation.observed_evidence?.exception_message ? (
                      <pre className="detail-pre">
                        {investigation.observed_evidence.exception_message}
                      </pre>
                    ) : (
                      <p className="muted">No exception message included.</p>
                    )}
                  </div>

                  <div>
                    <h5>Stack-Trace Frames</h5>
                    {investigation.observed_evidence?.stack_trace?.length > 0 ? (
                      <pre className="detail-pre code-block">
                        {investigation.observed_evidence.stack_trace.join('\n')}
                      </pre>
                    ) : (
                      <p className="muted">No stack-trace frames included.</p>
                    )}
                  </div>
                </section>

                <section
                  className="investigation-panel analysis-panel"
                  aria-labelledby="ai-analysis-heading"
                >
                  <div className="investigation-panel-header">
                    <h4 id="ai-analysis-heading">AI-Generated Analysis &mdash; Unverified</h4>
                    <div className="request-id-row">
                      {investigation.model && (
                        <span className="mono muted model-tag">{investigation.model}</span>
                      )}
                      <span className="reproducibility-badge">Unverified</span>
                    </div>
                  </div>

                  <div>
                    <h5>Summary</h5>
                    <p className="analysis-text">{investigation.analysis?.summary}</p>
                  </div>

                  {investigation.analysis?.possible_causes?.length > 0 && (
                    <div>
                      <h5>Possible Causes</h5>
                      <div className="causes-list">
                        {investigation.analysis.possible_causes.map((item, index) => (
                          <article key={index} className="cause-card">
                            <div className="cause-header">
                              <h6>{item.cause}</h6>
                              <span
                                className={`confidence-badge confidence-${item.confidence}`}
                              >
                                {item.confidence} confidence
                              </span>
                            </div>
                            <p className="analysis-text">{item.reasoning}</p>
                            {item.supporting_evidence?.length > 0 && (
                              <div className="supporting-evidence">
                                <span className="supporting-label">Supporting evidence</span>
                                <ul className="draft-list">
                                  {item.supporting_evidence.map((ev, evIndex) => (
                                    <li key={evIndex}>
                                      <span className="mono evidence-field">{ev.field}</span>:{' '}
                                      {ev.observation}
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            )}
                          </article>
                        ))}
                      </div>
                    </div>
                  )}

                  {investigation.analysis?.investigation_steps?.length > 0 && (
                    <div>
                      <h5>Investigation Steps</h5>
                      <ol className="draft-list">
                        {investigation.analysis.investigation_steps.map((step, index) => (
                          <li key={index}>{step}</li>
                        ))}
                      </ol>
                    </div>
                  )}

                  {investigation.analysis?.limitations?.length > 0 && (
                    <div>
                      <h5>Limitations</h5>
                      <ul className="draft-list">
                        {investigation.analysis.limitations.map((item, index) => (
                          <li key={index}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </section>
              </div>
            )}
          </div>
        </div>
      ) : null}
    </section>
  )
}
