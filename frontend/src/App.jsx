import { BrowserRouter, Link, Navigate, Route, Routes, useParams } from 'react-router-dom'
import DashboardApp from './components/DashboardApp.jsx'
import PublicLayout from './components/PublicLayout.jsx'
import DocsPage from './pages/DocsPage.jsx'
import GetStartedPage from './pages/GetStartedPage.jsx'
import HowItWorksPage from './pages/HowItWorksPage.jsx'
import LandingPage from './pages/LandingPage.jsx'
import ProductDemoPage from './pages/ProductDemoPage.jsx'

function LegacyLabBugRedirect() {
  const { bugId } = useParams()
  const target =
    String(bugId || '').toUpperCase() === 'BUG-01'
      ? '/demo'
      : '/docs/benchmark/cases'
  return <Navigate to={target} replace />
}

function NotFoundPage() {
  return (
    <div className="site-container page-pad">
      <div className="empty-state">
        <p className="eyebrow mono">404</p>
        <h1>Page not found</h1>
        <p className="muted">That route does not exist.</p>
        <div className="page-cta-row">
          <Link to="/" className="btn btn-primary">
            Go home
          </Link>
          <Link to="/demo" className="btn btn-secondary">
            Product Demo
          </Link>
          <Link to="/docs" className="btn btn-secondary">
            Documentation
          </Link>
        </div>
      </div>
    </div>
  )
}

function PublicRoute({ children }) {
  return <PublicLayout>{children}</PublicLayout>
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route
          path="/"
          element={
            <PublicRoute>
              <LandingPage />
            </PublicRoute>
          }
        />
        <Route
          path="/demo"
          element={
            <PublicRoute>
              <ProductDemoPage />
            </PublicRoute>
          }
        />
        <Route
          path="/how-it-works"
          element={
            <PublicRoute>
              <HowItWorksPage />
            </PublicRoute>
          }
        />
        <Route
          path="/get-started"
          element={
            <PublicRoute>
              <GetStartedPage />
            </PublicRoute>
          }
        />
        <Route
          path="/docs/*"
          element={
            <PublicRoute>
              <DocsPage />
            </PublicRoute>
          }
        />

        {/* Preserve old M24 showcase links via clean redirects */}
        <Route path="/lab" element={<Navigate to="/demo" replace />} />
        <Route path="/lab/:bugId" element={<LegacyLabBugRedirect />} />
        <Route path="/benchmark" element={<Navigate to="/docs/benchmark/results" replace />} />
        <Route path="/decisions" element={<Navigate to="/docs/decisions/local-execution" replace />} />

        <Route path="/app/*" element={<DashboardApp />} />
        <Route
          path="*"
          element={
            <PublicRoute>
              <NotFoundPage />
            </PublicRoute>
          }
        />
      </Routes>
    </BrowserRouter>
  )
}
