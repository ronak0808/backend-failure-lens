import { useState } from 'react'
import bugLabData from '../data/bugLabData.json'
import { getPhaseById, getTestModeForPhase } from '../lib/bugLabHelpers.js'
import CodeBlock from './CodeBlock.jsx'
import PhaseStepper from './PhaseStepper.jsx'

export function NegativeControlsBlock() {
  return (
    <div className="controls-list">
      {bugLabData.negativeControls.map((ctrl) => (
        <div key={ctrl.id} className="control-row">
          <span className="mono preview-row-id">{ctrl.id}</span>
          <span className={`method-tag method-${ctrl.method.toLowerCase()}`}>
            {ctrl.method}
          </span>
          <code className="mono preview-row-route">{ctrl.route}</code>
          <span className="status-pill status-neutral">
            HTTP {ctrl.expectedStatus} · 0 incidents
          </span>
        </div>
      ))}
    </div>
  )
}

function BenchmarkCaseCard({ bug, defaultOpen = false }) {
  const [activeTestMode, setActiveTestMode] = useState('regression')
  const [activePhaseId, setActivePhaseId] = useState('reproduction')
  const activePhase = getPhaseById(bug, activePhaseId)
  const activeTest = bug.tests[activeTestMode]

  function handleSelectPhase(phaseId) {
    setActivePhaseId(phaseId)
    setActiveTestMode(getTestModeForPhase(getPhaseById(bug, phaseId)))
  }

  return (
    <details className="docs-case-card" open={defaultOpen}>
      <summary className="docs-case-summary">
        <span className="docs-case-id mono">{bug.id}</span>
        <span className={`method-tag method-${bug.method.toLowerCase()}`}>
          {bug.method}
        </span>
        <span className="docs-case-title">{bug.title}</span>
        <span className="docs-case-exc mono">{bug.exceptionType}</span>
        <span className="status-pill status-passed">3/3 passed</span>
      </summary>

      <div className="docs-case-body">
        <div className="docs-case-meta">
          <code className="mono">{bug.route}</code>
          <span className="capture-tag">
            {bug.capturePath === 'middleware' ? 'Django middleware' : 'DRF 5xx handler'}
          </span>
          <span className="mono muted">
            HTTP {bug.preFixStatus} &rarr; {bug.postFixStatus}
          </span>
        </div>

        <p className="docs-p">{bug.plainSummary}</p>

        <div className="docs-case-grid">
          <div className="docs-case-subcard">
            <h3>Root cause</h3>
            <p>{bug.rootCause}</p>
          </div>
          <div className="docs-case-subcard">
            <h3>Expected fixed behavior</h3>
            <p>{bug.expectedFix}</p>
          </div>
        </div>

        <CodeBlock
          badge="buggy handler"
          title={`${bug.method} ${bug.route}`}
          subtitle={bug.exceptionType}
          code={bug.buggyCodeSnippet}
        />

        <div className="docs-case-test-head">
          <h3>Generated pytest file</h3>
          <div className="segmented-toggle" role="group" aria-label={`Test mode for ${bug.id}`}>
            <button
              type="button"
              className={`seg-btn ${activeTestMode === 'reproduce' ? 'seg-btn-active' : ''}`}
              aria-pressed={activeTestMode === 'reproduce'}
              onClick={() => setActiveTestMode('reproduce')}
            >
              Reproduce
            </button>
            <button
              type="button"
              className={`seg-btn ${activeTestMode === 'regression' ? 'seg-btn-active' : ''}`}
              aria-pressed={activeTestMode === 'regression'}
              onClick={() => setActiveTestMode('regression')}
            >
              Regression
            </button>
          </div>
        </div>

        <p className="docs-case-note muted">
          {activeTest.note}
          {activeTest.verifiedSha256Prefix && (
            <>
              {' '}
              Verified SHA-256 prefix:{' '}
              <code className="mono">{activeTest.verifiedSha256Prefix}</code>.
            </>
          )}
        </p>

        <CodeBlock
          badge={activeTestMode}
          title={activeTest.filename}
          subtitle={bug.id}
          code={activeTest.code}
        />

        <h3>Recorded 3-phase verification</h3>
        <PhaseStepper
          phases={bug.phases}
          activePhaseId={activePhase.id}
          onSelectPhase={handleSelectPhase}
          idPrefix={bug.id}
        />
        <div
          id={`${bug.id}-phase-panel-${activePhase.id}`}
          role="tabpanel"
          aria-labelledby={`${bug.id}-phase-tab-${activePhase.id}`}
          className="phase-detail-panel"
        >
          <div className="phase-detail-meta">
            <span className={`status-pill status-${activePhase.result}`}>
              {activePhase.result}
            </span>
            <span className="mono phase-meta-item">
              pytest exit: {activePhase.exitCode}
            </span>
            <span className="mono phase-meta-item">
              category: {activePhase.category}
            </span>
            <span className="mono phase-meta-item">
              file: {bug.tests[activePhase.testFile].filename}
            </span>
          </div>
          <p className="phase-proves">
            <strong>What this proves:</strong> {activePhase.whatItProves}
          </p>
          <p className="muted">{activePhase.observedOutcome}</p>
          <p className="phase-hash-note mono">{activePhase.shaNote}</p>
        </div>
      </div>
    </details>
  )
}

export function BenchmarkCasesBlock() {
  return (
    <div className="docs-cases-stack">
      {bugLabData.bugs.map((bug, index) => (
        <BenchmarkCaseCard key={bug.id} bug={bug} defaultOpen={index === 0} />
      ))}
    </div>
  )
}

export function BenchmarkResultsBlock() {
  const { summary, bugs, independentValidation } = bugLabData

  return (
    <div className="docs-results-stack">
      <dl className="hero-metrics docs-metrics">
        <div>
          <dt>Approved recipes</dt>
          <dd className="mono">
            {summary.approvedRecipes} / {summary.seededBugs}
          </dd>
        </div>
        <div>
          <dt>Verification phases</dt>
          <dd className="mono">
            {summary.passedPhases} / {summary.verificationPhases}
          </dd>
        </div>
        <div>
          <dt>Negative controls</dt>
          <dd className="mono">{summary.negativeControls} / 3 clean</dd>
        </div>
        <div>
          <dt>Automated tests</dt>
          <dd className="mono">
            {summary.benchmarkSuiteTests + summary.localToolTests + summary.sdkTests}
          </dd>
        </div>
      </dl>

      <div className="docs-table-wrap">
        <table className="docs-table">
          <thead>
            <tr>
              <th>Bug</th>
              <th>Exception</th>
              <th>Capture path</th>
              <th>Status</th>
              <th>Regression SHA-256</th>
              <th>Phases</th>
            </tr>
          </thead>
          <tbody>
            {bugs.map((bug) => (
              <tr key={bug.id}>
                <td className="mono">{bug.id}</td>
                <td className="mono">{bug.exceptionType}</td>
                <td>{bug.capturePath === 'middleware' ? 'Middleware' : 'DRF 5xx'}</td>
                <td className="mono">
                  {bug.preFixStatus} &rarr; {bug.postFixStatus}
                </td>
                <td className="mono">{bug.tests.regression.verifiedSha256Prefix}</td>
                <td>
                  <span className="status-pill status-passed">3/3 passed</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <section className="docs-validation-card" aria-labelledby="indep-val-heading">
        <p className="eyebrow mono">Independent validation</p>
        <h2 id="indep-val-heading">{independentValidation.label}</h2>
        <p className="docs-p">{independentValidation.summary}</p>
        <p className="mono docs-env-line">{independentValidation.environment}</p>
        <p className="docs-p">
          <strong>Finding:</strong> {independentValidation.finding}
        </p>
        <ul className="docs-phase-list">
          {independentValidation.phases.map((item) => (
            <li key={item.phase} className="docs-phase-row">
              <span className="mono docs-phase-name">{item.phase}</span>
              <span className={`status-pill status-${item.result}`}>
                {item.result}
              </span>
              <span className="muted">{item.detail}</span>
            </li>
          ))}
        </ul>
        <p className="muted docs-case-note">{independentValidation.note}</p>
      </section>
    </div>
  )
}

export function CommitsBlock() {
  const rows = [
    ['backend-failure-lens', bugLabData.commits.bfl],
    ['bfl-sdk', bugLabData.commits.sdk],
    ['bfl-local', bugLabData.commits.local],
    ['bfl-benchmark-app', bugLabData.commits.benchmark],
  ]

  return (
    <div className="docs-table-wrap">
      <table className="docs-table">
        <thead>
          <tr>
            <th>Repository</th>
            <th>Verified commit</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([repo, sha]) => (
            <tr key={repo}>
              <td className="mono">{repo}</td>
              <td className="mono">{sha}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
