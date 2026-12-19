import { useState } from 'react'
import { encodeBasicAuth, fetchIncidents } from './api.js'
import IncidentList from './components/IncidentList.jsx'
import LoginForm from './components/LoginForm.jsx'

const INITIAL_URL = '/api/incidents/'

export default function App() {
  // Credentials live in React memory only and are never persisted.
  const [session, setSession] = useState(null)
  const [incidentData, setIncidentData] = useState(null)
  const [currentUrl, setCurrentUrl] = useState(INITIAL_URL)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState('')

  async function handleLogin(username, password) {
    setIsLoading(true)
    setError('')
    const authHeader = encodeBasicAuth(username, password)

    try {
      const data = await fetchIncidents(authHeader, INITIAL_URL)
      setSession({ username, authHeader })
      setIncidentData(data)
      setCurrentUrl(INITIAL_URL)
    } catch (err) {
      setSession(null)
      setIncidentData(null)
      setError(err.message || 'Unable to reach the backend API.')
    } finally {
      setIsLoading(false)
    }
  }

  async function loadPage(url) {
    if (!session) {
      return
    }
    setIsLoading(true)
    setError('')

    try {
      const data = await fetchIncidents(session.authHeader, url)
      setIncidentData(data)
      setCurrentUrl(url)
    } catch (err) {
      if (err.status === 401 || err.status === 403) {
        setSession(null)
        setIncidentData(null)
        setCurrentUrl(INITIAL_URL)
        setError('Session expired or credentials were rejected. Please sign in again.')
      } else {
        setError(err.message || 'Unable to load incidents.')
      }
    } finally {
      setIsLoading(false)
    }
  }

  function handleLogout() {
    setSession(null)
    setIncidentData(null)
    setCurrentUrl(INITIAL_URL)
    setError('')
  }

  return (
    <div className="app-shell">
      <header className="app-header">
        <div>
          <h1>Backend Failure Lens</h1>
          <p className="subtitle">Django incident overview</p>
        </div>

        {session && (
          <div className="session-controls">
            <span className="muted">Signed in as {session.username}</span>
            <button type="button" className="btn btn-secondary" onClick={handleLogout}>
              Log out
            </button>
          </div>
        )}
      </header>

      <main className="app-main">
        {session ? (
          <IncidentList
            data={incidentData}
            currentUrl={currentUrl}
            isLoading={isLoading}
            error={error}
            onPageChange={loadPage}
            onRetry={() => loadPage(currentUrl)}
          />
        ) : (
          <LoginForm onLogin={handleLogin} isSubmitting={isLoading} error={error} />
        )}
      </main>
    </div>
  )
}
