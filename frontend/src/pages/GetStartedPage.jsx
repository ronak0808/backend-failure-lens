import { Link } from 'react-router-dom'

export default function GetStartedPage() {
  return (
    <div className="site-container page-pad">
      <div className="get-started-card">
        <p className="eyebrow mono">Get Started</p>
        <h1 className="page-title">Self-service onboarding is coming next</h1>
        <p className="hero-subtitle">
          Today, BFL runs locally from source checkouts while multi-user signup,
          project creation, and API key management UI are planned next.
        </p>

        <div className="page-cta-row">
          <Link to="/docs/getting-started/installation" className="btn btn-primary">
            Read Installation Guide
          </Link>
          <Link to="/demo" className="btn btn-secondary">
            Try the Product Demo
          </Link>
          <Link to="/app" className="btn btn-secondary">
            Open Existing Dashboard
          </Link>
        </div>
      </div>
    </div>
  )
}
