import { Link, NavLink } from 'react-router-dom'
import ThemeToggle from './ThemeToggle.jsx'

const NAV_ITEMS = [
  { to: '/', label: 'Home', end: true },
  { to: '/demo', label: 'Product Demo' },
  { to: '/how-it-works', label: 'How It Works' },
  { to: '/get-started', label: 'Get Started' },
  { to: '/docs', label: 'Documentation' },
]

export default function PublicLayout({ children }) {
  return (
    <div className="site-shell">
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>

      <header className="site-header">
        <div className="site-container site-header-inner">
          <Link to="/" className="brand-link" aria-label="Backend Failure Lens home">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="11" cy="11" r="7" />
              <path d="M21 21l-4.35-4.35" />
              <path d="M8.5 11l1.8 1.8 3.2-3.6" />
            </svg>
            <span className="brand-name">Backend Failure Lens</span>
          </Link>

          <nav className="site-nav" aria-label="Primary">
            {NAV_ITEMS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `site-nav-link ${isActive ? 'site-nav-link-active' : ''}`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="site-header-actions">
            <ThemeToggle />
            <Link to="/app" className="btn btn-secondary btn-compact">
              Dashboard
            </Link>
          </div>
        </div>
      </header>

      <main id="main-content" className="site-main">
        {children}
      </main>

      <footer className="site-footer">
        <div className="site-container site-footer-inner">
          <p className="muted">
            Static product showcase using pre-recorded benchmark data. No live API,
            pytest, or AI calls run here.
          </p>
          <div className="site-footer-links">
            <Link to="/demo">Product Demo</Link>
            <Link to="/how-it-works">How It Works</Link>
            <Link to="/docs">Documentation</Link>
            <Link to="/app">Dashboard</Link>
          </div>
        </div>
      </footer>
    </div>
  )
}
