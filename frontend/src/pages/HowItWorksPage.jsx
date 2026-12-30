import { Link } from 'react-router-dom'

const STAGES = [
  {
    step: '1',
    name: 'Capture',
    where: 'Host app → BFL',
    summary: 'Sanitized runtime failure evidence leaves your Django app.',
  },
  {
    step: '2',
    name: 'Investigate',
    where: 'BFL Server',
    summary: 'Review observed evidence and optional unverified AI context.',
  },
  {
    step: '3',
    name: 'Generate',
    where: 'Local machine',
    summary: 'bfl-local turns a reviewed JSON recipe into a deterministic pytest file.',
  },
  {
    step: '4',
    name: 'Verify',
    where: 'Local pytest → receipt',
    summary: 'Run Reproduction, Fixed, and Reintroduced locally and record the proof.',
  },
]

export default function HowItWorksPage() {
  return (
    <div className="site-container page-pad">
      <header className="page-header-stack">
        <p className="eyebrow mono">How It Works</p>
        <h1 className="page-title">One loop. Clear boundary.</h1>
        <p className="hero-subtitle">
          BFL tracks incidents and verification proof. Your code, fixtures, and
          tests stay on your machine.
        </p>
      </header>

      <ol className="workflow-timeline">
        {STAGES.map((stage) => (
          <li key={stage.step} className="workflow-row">
            <div className="workflow-step-badge mono">{stage.step}</div>
            <div className="workflow-row-body">
              <div className="workflow-row-head">
                <h2>{stage.name}</h2>
                <span className="boundary-pill mono">{stage.where}</span>
              </div>
              <p className="workflow-summary muted">{stage.summary}</p>
            </div>
          </li>
        ))}
      </ol>

      <section className="boundary-section" aria-labelledby="boundary-heading">
        <h2 id="boundary-heading">What stays local vs what goes to BFL</h2>
        <div className="boundary-grid">
          <div className="boundary-col boundary-local">
            <h3>Stays on your machine</h3>
            <ul>
              <li>Source code and models</li>
              <li>Database fixtures and seeds</li>
              <li>Bodies, headers, cookies, files</li>
              <li>Generated tests and execution</li>
            </ul>
          </div>
          <div className="boundary-col boundary-server">
            <h3>Sent to BFL</h3>
            <ul>
              <li>Method, route template, request ID</li>
              <li>Redacted exception &amp; frames</li>
              <li>Verification phase, result, SHA-256</li>
              <li>Short redacted summary</li>
            </ul>
          </div>
        </div>
      </section>

      <div className="page-cta-row">
        <Link to="/demo" className="btn btn-primary">
          Try the Product Demo
        </Link>
        <Link to="/docs/architecture/system" className="btn btn-secondary">
          Architecture Docs &rarr;
        </Link>
      </div>
    </div>
  )
}
