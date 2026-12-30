import { Link } from 'react-router-dom'
import CodeBlock from '../components/CodeBlock.jsx'

const FLOW = [
  { id: '01', title: 'Crash', sub: 'Real failure in Django' },
  { id: '02', title: 'Capture', sub: 'Sanitized evidence in BFL' },
  { id: '03', title: 'Generate', sub: 'Local pytest regression test' },
  { id: '04', title: 'Prove', sub: 'Reproduce → Fix → Catch return' },
]

const CLI_EXAMPLE = `bfl-local wizard --incident-id 15 --test-db sqlite
bfl-local verify --incident-id 15 --phase fixed --test-db sqlite
bfl-local verify --incident-id 15 --phase reintroduced --test-db sqlite`

export default function LandingPage() {
  return (
    <div className="site-container">
      <section className="hero-section hero-centered">
        <p className="eyebrow mono">Backend Failure Lens</p>
        <h1 className="hero-title">Your bug. Your test. Your proof.</h1>
        <p className="hero-subtitle">
          Turn real backend failures into local regression tests that prove your
          fix works and catch the bug if it ever returns.
        </p>
        <div className="hero-actions hero-actions-centered">
          <Link to="/demo" className="btn btn-primary btn-lg">
            Try the Product Demo
          </Link>
          <Link to="/docs" className="btn btn-secondary btn-lg">
            Read the Documentation
          </Link>
        </div>
      </section>

      <section className="visual-flow-section" aria-label="BFL workflow overview">
        <ol className="visual-flow">
          {FLOW.map((item, idx) => (
            <li key={item.id} className="visual-flow-node">
              <span className="story-number mono">{item.id}</span>
              <h2>{item.title}</h2>
              <p className="muted">{item.sub}</p>
              {idx < FLOW.length - 1 && (
                <span className="visual-flow-arrow" aria-hidden="true">
                  &rarr;
                </span>
              )}
            </li>
          ))}
        </ol>
      </section>

      <section className="home-spotlight" aria-labelledby="packages-heading">
        <p className="eyebrow mono">Published packages · GitHub Releases</p>
        <h2 id="packages-heading" style={{ margin: '0 0 16px' }}>
          Two small packages. One local loop.
        </h2>

        <div className="boundary-grid">
          <article className="boundary-col boundary-server">
            <p className="eyebrow mono">v0.1.0</p>
            <h3>BFL SDK (bfl-sdk)</h3>
            <p className="muted">
              Zero-dependency runtime capture for Django and DRF.
            </p>
            <div className="page-cta-row">
              <a
                href="https://github.com/ronak0808/bfl-sdk"
                className="btn btn-secondary btn-compact"
                target="_blank"
                rel="noopener noreferrer"
              >
                GitHub Repo &nearr;
              </a>
              <Link to="/docs/reference/sdk" className="text-link">
                SDK Reference &rarr;
              </Link>
            </div>
          </article>

          <article className="boundary-col boundary-local">
            <p className="eyebrow mono">v0.1.2</p>
            <h3>BFL Local (bfl-local)</h3>
            <p className="muted">
              Local Django analysis, interactive CLI wizard, deterministic
              pytest generation and verification.
            </p>
            <div className="page-cta-row">
              <a
                href="https://github.com/ronak0808/bfl-local"
                className="btn btn-secondary btn-compact"
                target="_blank"
                rel="noopener noreferrer"
              >
                GitHub Repo &nearr;
              </a>
              <Link to="/docs/reference/local-tooling" className="text-link">
                CLI Reference &rarr;
              </Link>
            </div>
          </article>
        </div>

        <div style={{ marginTop: '18px' }}>
          <CodeBlock
            badge="CLI"
            title="bfl-local v0.1.2 workflow"
            subtitle="runs locally"
            code={CLI_EXAMPLE}
          />
          <p className="muted" style={{ margin: '10px 0 0' }}>
            BFL Local currently runs on the developer&apos;s machine through its
            CLI wizard. Install wheels from GitHub Releases (not yet on PyPI).
          </p>
        </div>
      </section>

      <section className="home-spotlight" aria-labelledby="spotlight-heading">
        <div className="home-spotlight-card">
          <div>
            <p className="eyebrow mono">Featured walkthrough · BUG-01</p>
            <h2 id="spotlight-heading">Empty order &rarr; ZeroDivisionError &rarr; Verified test</h2>
            <p className="muted">
              Step through one real failure in under a minute. Your source code
              and tests never leave your machine.
            </p>
          </div>
          <div className="home-spotlight-actions">
            <Link to="/demo" className="btn btn-primary">
              Walk through BUG-01 &rarr;
            </Link>
            <Link to="/docs/benchmark/cases" className="text-link">
              All 10 benchmark cases in Docs
            </Link>
          </div>
        </div>
      </section>
    </div>
  )
}
