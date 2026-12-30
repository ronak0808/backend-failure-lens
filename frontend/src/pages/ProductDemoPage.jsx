import { useState } from 'react'
import { Link } from 'react-router-dom'
import CodeBlock from '../components/CodeBlock.jsx'
import {
  BUG_01_CAPTURE,
  BUG_01_CRASH,
  BUG_01_PROOF,
  BUG_01_TESTS,
  DEMO_STEPS,
  INVESTIGATE_EXPLANATION,
} from '../data/demo/demoBug01.js'
import testRegressionCode from '../data/demo/test_regression_bug_01.py?raw'
import testReproduceCode from '../data/demo/test_reproduce_bug_01.py?raw'

export default function ProductDemoPage() {
  const [stepIndex, setStepIndex] = useState(0)
  const [selectedTestMode, setSelectedTestMode] = useState('regression')

  const currentStep = DEMO_STEPS[stepIndex]
  const previewFrames = BUG_01_CAPTURE.stackTraceFrames.slice(
    -BUG_01_CAPTURE.previewFrameCount,
  )
  const omittedFrameCount =
    BUG_01_CAPTURE.stackTraceFrames.length - previewFrames.length

  const activeTestMeta = BUG_01_TESTS[selectedTestMode]
  const activeTestCode =
    selectedTestMode === 'reproduce' ? testReproduceCode : testRegressionCode

  return (
    <div className="site-container page-pad">
      <header className="page-header-row">
        <div>
          <p className="eyebrow mono">Product Demo · {BUG_01_CRASH.id}</p>
          <h1 className="page-title">{BUG_01_CRASH.title}</h1>
          <p className="muted">
            Interactive walkthrough using pre-recorded benchmark data. No live
            requests, tests, or AI calls run here.
          </p>
        </div>
        <Link to="/docs/benchmark/cases" className="text-link">
          See all 10 cases in Docs &rarr;
        </Link>
      </header>

      <nav className="demo-stepper demo-stepper-5" aria-label="Demo steps">
        {DEMO_STEPS.map((step, idx) => (
          <button
            key={step.id}
            type="button"
            className={`demo-step-btn ${idx === stepIndex ? 'demo-step-btn-active' : ''} ${idx < stepIndex ? 'demo-step-btn-done' : ''}`}
            aria-current={idx === stepIndex ? 'step' : undefined}
            onClick={() => setStepIndex(idx)}
          >
            <span className="demo-step-num mono">{step.number}</span>
            <span>{step.label}</span>
          </button>
        ))}
      </nav>

      <section className="demo-stage" aria-live="polite">
        {currentStep.id === 'bug' && (
          <div className="demo-panel">
            <h2>1. Empty order crashes the API</h2>
            <p className="muted">{BUG_01_CRASH.plainProblem}</p>

            <div className="demo-visual-cards">
              <div className="demo-mini-card">
                <span className="demo-mini-label">Request</span>
                <div className="demo-inline-req">
                  <span className="method-tag method-get">{BUG_01_CRASH.method}</span>
                  <code className="mono demo-wrap-code">{BUG_01_CRASH.displayRoute}</code>
                </div>
                <span className="muted">Order has 0 items (total quantity: 0)</span>
              </div>
              <div className="demo-mini-card demo-mini-card-fail">
                <span className="demo-mini-label">Result</span>
                <div className="demo-inline-req">
                  <span className="status-pill status-failed">HTTP {BUG_01_CRASH.status}</span>
                  <strong className="mono">{BUG_01_CRASH.exceptionType}</strong>
                </div>
                <span className="muted">Expected: {BUG_01_CRASH.expectedBehavior}</span>
              </div>
            </div>

            <div className="demo-crash-line">
              <span className="demo-mini-label mono">{BUG_01_CRASH.crashingFile}</span>
              <pre className="demo-scroll-pre">
                <code>{BUG_01_CRASH.crashingLine}</code>
              </pre>
            </div>

            <details className="demo-details">
              <summary>View handler snippet &amp; benchmark details</summary>
              <div className="demo-details-body">
                <p className="muted demo-details-note">
                  Seed record identifier: <code className="mono">{BUG_01_CRASH.seedKey}</code>
                </p>
                <CodeBlock
                  badge="buggy handler"
                  title={`${BUG_01_CRASH.method} ${BUG_01_CRASH.routeTemplate}`}
                  subtitle={`HTTP ${BUG_01_CRASH.status} · ${BUG_01_CRASH.exceptionType}`}
                  code={BUG_01_CRASH.handlerSnippet}
                />
              </div>
            </details>
          </div>
        )}

        {currentStep.id === 'capture' && (
          <div className="demo-panel">
            <h2>2. BFL captures only sanitized failure evidence</h2>
            <p className="muted">
              Only the fields needed to understand the crash are recorded.
            </p>

            <div className="demo-capture-grid">
              <div className="demo-incident-card">
                <span className="demo-mini-label">Captured evidence</span>
                <div className="workbench-badges demo-capture-badges">
                  <span className="method-tag method-get">{BUG_01_CAPTURE.method}</span>
                  <code className="mono demo-wrap-code">{BUG_01_CAPTURE.route}</code>
                </div>
                <dl className="demo-capture-kv">
                  <div>
                    <dt>Exception</dt>
                    <dd className="mono">{BUG_01_CAPTURE.exceptionType}</dd>
                  </div>
                  <div>
                    <dt>Message</dt>
                    <dd className="mono">{BUG_01_CAPTURE.exceptionMessage}</dd>
                  </div>
                </dl>

                <div className="demo-trace-box">
                  <span className="demo-mini-label">
                    Stack trace (last {previewFrames.length} of {BUG_01_CAPTURE.stackTraceFrames.length} frames, sanitized)
                  </span>
                  <pre className="demo-scroll-pre demo-trace-pre">
                    <code>
                      {omittedFrameCount > 0
                        ? `... ${omittedFrameCount} earlier frames hidden\n`
                        : ''}
                      {previewFrames.join('\n')}
                    </code>
                  </pre>
                </div>

                <details className="demo-details">
                  <summary>
                    View all {BUG_01_CAPTURE.stackTraceFrames.length} sanitized frames
                  </summary>
                  <div className="demo-details-body">
                    <pre className="demo-scroll-pre demo-trace-pre">
                      <code>{BUG_01_CAPTURE.stackTraceFrames.join('\n')}</code>
                    </pre>
                    <p className="muted demo-details-note">
                      Capture path: {BUG_01_CAPTURE.captureSource} · Source: {BUG_01_CAPTURE.incidentLabel}
                    </p>
                  </div>
                </details>
              </div>

              <div className="demo-excluded-card">
                <span className="demo-mini-label">Not collected by BFL</span>
                <ul className="demo-excluded-list">
                  {BUG_01_CAPTURE.notCollected.map((item) => (
                    <li key={item}>
                      <span className="demo-excluded-mark" aria-hidden="true">&times;</span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
                <p className="muted demo-excluded-note">
                  Host filesystem paths are removed before evidence leaves your app or is displayed here.
                </p>
              </div>
            </div>
          </div>
        )}

        {currentStep.id === 'investigate' && (
          <div className="demo-panel demo-panel-compact">
            <h2>3. Investigate (optional)</h2>
            <div className="demo-investigate-note" role="note">
              <p>{INVESTIGATE_EXPLANATION}</p>
            </div>
          </div>
        )}

        {currentStep.id === 'generate' && (
          <div className="demo-panel">
            <h2>4. Two focused tests are generated</h2>
            <p className="muted">
              A reproduction test confirms the bug exists today. A regression test
              guards the expected behaviour after the fix.
            </p>

            <div className="demo-assertion-grid">
              <div
                className={`demo-assertion-card ${selectedTestMode === 'reproduce' ? 'demo-assertion-card-active' : ''}`}
              >
                <div className="demo-assertion-head">
                  <strong>{BUG_01_TESTS.reproduce.label}</strong>
                  <span className="capture-tag">Before fix</span>
                </div>
                <p className="muted">{BUG_01_TESTS.reproduce.purpose}</p>
                <pre className="demo-scroll-pre">
                  <code>{BUG_01_TESTS.reproduce.coreAssertion}</code>
                </pre>
              </div>

              <div
                className={`demo-assertion-card ${selectedTestMode === 'regression' ? 'demo-assertion-card-active' : ''}`}
              >
                <div className="demo-assertion-head">
                  <strong>{BUG_01_TESTS.regression.label}</strong>
                  <span className="status-pill status-passed">After fix</span>
                </div>
                <p className="muted">{BUG_01_TESTS.regression.purpose}</p>
                <pre className="demo-scroll-pre">
                  <code>{BUG_01_TESTS.regression.coreAssertion}</code>
                </pre>
              </div>
            </div>

            <p className="demo-provenance-note muted">
              {BUG_01_TESTS.provenanceLabel}
            </p>

            <details className="demo-details">
              <summary>View full generated test files</summary>
              <div className="demo-details-body">
                <div className="demo-test-toggle-row">
                  <div className="segmented-toggle" role="group" aria-label="Full test file selector">
                    <button
                      type="button"
                      className={`seg-btn ${selectedTestMode === 'reproduce' ? 'seg-btn-active' : ''}`}
                      aria-pressed={selectedTestMode === 'reproduce'}
                      onClick={() => setSelectedTestMode('reproduce')}
                    >
                      Reproduction test
                    </button>
                    <button
                      type="button"
                      className={`seg-btn ${selectedTestMode === 'regression' ? 'seg-btn-active' : ''}`}
                      aria-pressed={selectedTestMode === 'regression'}
                      onClick={() => setSelectedTestMode('regression')}
                    >
                      Regression test
                    </button>
                  </div>
                  <span className="mono demo-hash-chip">
                    SHA-256: {activeTestMeta.displayedSha256Prefix}
                  </span>
                </div>

                <CodeBlock
                  badge={selectedTestMode}
                  title={activeTestMeta.filename}
                  subtitle="sanitized benchmark snapshot"
                  code={activeTestCode}
                />

                <p className="muted demo-details-note">
                  This SHA-256 prefix is computed from the exact sanitized{' '}
                  <code className="mono">{activeTestMeta.filename}</code> bytes shown above.
                  Hashes vary across incidents and generation runs whenever header metadata or
                  test content differs.
                </p>
              </div>
            </details>
          </div>
        )}

        {currentStep.id === 'prove' && (
          <div className="demo-panel">
            <h2>5. Proof across all three app states</h2>
            <p className="muted">
              Each phase runs against an isolated copy of the app so the bug is confirmed,
              the fix is checked, and regressions are caught automatically.
            </p>

            <ol className="demo-proof-grid" aria-label="Three verification outcomes">
              {BUG_01_PROOF.outcomes.map((outcome, index) => (
                <li key={outcome.id} className="demo-proof-card">
                  <div className="demo-proof-top">
                    <span className="demo-proof-step mono">0{index + 1}</span>
                    <span className={`status-pill status-${outcome.tone}`}>
                      {outcome.badge}
                    </span>
                  </div>
                  <p className="demo-proof-state">{outcome.appState}</p>
                  <h3>&rarr; {outcome.headline}</h3>
                  <p className="muted">{outcome.plainDetail}</p>
                </li>
              ))}
            </ol>

            <div className="demo-expected-fail-note" role="note">
              <p>{BUG_01_PROOF.reintroducedNote}</p>
            </div>

            <details className="demo-details">
              <summary>Technical details (exit codes, categories &amp; hashes)</summary>
              <div className="demo-details-body">
                <div className="docs-table-wrap">
                  <table className="docs-table">
                    <thead>
                      <tr>
                        <th>Phase</th>
                        <th>Test file</th>
                        <th>Pytest exit</th>
                        <th>Category</th>
                        <th>Notes</th>
                      </tr>
                    </thead>
                    <tbody>
                      {BUG_01_PROOF.outcomes.map((outcome) => (
                        <tr key={outcome.id}>
                          <td>{outcome.appState}</td>
                          <td className="mono">{outcome.testFilename}</td>
                          <td className="mono">{outcome.exitCode}</td>
                          <td className="mono">{outcome.category}</td>
                          <td>{outcome.note}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="muted demo-details-note">
                  Displayed sanitized regression file SHA-256 prefix:{' '}
                  <code className="mono">{BUG_01_TESTS.regression.displayedSha256Prefix}</code>.
                  Recorded M19–M22 benchmark verification receipt prefix (with original run header metadata):{' '}
                  <code className="mono">{BUG_01_TESTS.regression.benchmarkRunSha256Prefix}</code>.
                  Hashes are specific to each exact generated file and are not universal across incidents or runs.
                </p>
              </div>
            </details>
          </div>
        )}

        <div className="demo-nav-footer">
          <button
            type="button"
            className="btn btn-secondary"
            disabled={stepIndex === 0}
            onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
          >
            &larr; Previous
          </button>
          <span className="mono muted">
            Step {stepIndex + 1} / {DEMO_STEPS.length}
          </span>
          {stepIndex < DEMO_STEPS.length - 1 ? (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setStepIndex((i) => Math.min(DEMO_STEPS.length - 1, i + 1))}
            >
              Next &rarr;
            </button>
          ) : (
            <Link to="/docs/benchmark/cases" className="btn btn-primary">
              Browse all 10 cases &rarr;
            </Link>
          )}
        </div>
      </section>
    </div>
  )
}
