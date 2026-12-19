import { useState } from 'react'
import {
  buildIncidentsUrl,
  encodeBasicAuth,
  fetchIncidentDetail,
  fetchIncidents,
  fetchRegressionTestDraft,
} from './api.js'
import IncidentDetail from './components/IncidentDetail.jsx'
import IncidentList from './components/IncidentList.jsx'
import LoginForm from './components/LoginForm.jsx'

const INITIAL_URL = '/api/incidents/'
const EMPTY_FILTERS = {
  request_id: '',
  exception_type: '',
  method: '',
  occurred_after: '',
  occurred_before: '',
}

export default function App() {
  // Credentials live in React memory only and are never persisted.
  const [session, setSession] = useState(null)
  const [incidentData, setIncidentData] = useState(null)
  const [currentUrl, setCurrentUrl] = useState(INITIAL_URL)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState('')

  const [draftFilters, setDraftFilters] = useState(EMPTY_FILTERS)
  const [appliedFilters, setAppliedFilters] = useState(EMPTY_FILTERS)
  const [fieldErrors, setFieldErrors] = useState(null)

  const [selectedIncidentId, setSelectedIncidentId] = useState(null)
  const [incidentDetail, setIncidentDetail] = useState(null)
  const [isDetailLoading, setIsDetailLoading] = useState(false)
  const [detailError, setDetailError] = useState('')
  const [detailErrorStatus, setDetailErrorStatus] = useState(null)

  const [regressionDraft, setRegressionDraft] = useState(null)
  const [isDraftLoading, setIsDraftLoading] = useState(false)
  const [draftError, setDraftError] = useState('')

  function resetDraftState() {
    setRegressionDraft(null)
    setIsDraftLoading(false)
    setDraftError('')
  }

  function resetAllState() {
    setSession(null)
    setIncidentData(null)
    setCurrentUrl(INITIAL_URL)
    setDraftFilters(EMPTY_FILTERS)
    setAppliedFilters(EMPTY_FILTERS)
    setFieldErrors(null)
    setSelectedIncidentId(null)
    setIncidentDetail(null)
    setIsDetailLoading(false)
    setDetailError('')
    setDetailErrorStatus(null)
    resetDraftState()
  }

  function handleSessionExpired() {
    resetAllState()
    setError('Session expired or credentials were rejected. Please sign in again.')
  }

  async function handleLogin(username, password) {
    setIsLoading(true)
    setError('')
    setFieldErrors(null)
    const authHeader = encodeBasicAuth(username, password)

    try {
      const data = await fetchIncidents(authHeader, INITIAL_URL)
      setSession({ username, authHeader })
      setIncidentData(data)
      setCurrentUrl(INITIAL_URL)
      setDraftFilters(EMPTY_FILTERS)
      setAppliedFilters(EMPTY_FILTERS)
    } catch (err) {
      resetAllState()
      setError(err.message || 'Unable to reach the backend API.')
    } finally {
      setIsLoading(false)
    }
  }

  async function loadPage(url, nextAppliedFilters = null) {
    if (!session) {
      return
    }
    setIsLoading(true)
    setError('')
    setFieldErrors(null)

    try {
      const data = await fetchIncidents(session.authHeader, url)
      setIncidentData(data)
      setCurrentUrl(url)
      if (nextAppliedFilters) {
        setAppliedFilters(nextAppliedFilters)
      }
    } catch (err) {
      if (err.status === 401 || err.status === 403) {
        handleSessionExpired()
      } else if (err.status === 400) {
        setFieldErrors(err.details)
        setError(err.message)
      } else {
        setError(err.message || 'Unable to load incidents.')
      }
    } finally {
      setIsLoading(false)
    }
  }

  function handleFilterChange(name, value) {
    setDraftFilters((prev) => ({ ...prev, [name]: value }))
    if (fieldErrors?.[name]) {
      setFieldErrors((prev) => {
        if (!prev) {
          return null
        }
        const next = { ...prev }
        delete next[name]
        return Object.keys(next).length > 0 ? next : null
      })
    }
  }

  function handleApplyFilters() {
    const nextUrl = buildIncidentsUrl(draftFilters)
    loadPage(nextUrl, { ...draftFilters })
  }

  function handleClearFilters() {
    setDraftFilters(EMPTY_FILTERS)
    loadPage(INITIAL_URL, EMPTY_FILTERS)
  }

  async function loadIncidentDetail(id) {
    if (!session) {
      return
    }
    setSelectedIncidentId(id)
    setIncidentDetail(null)
    setIsDetailLoading(true)
    setDetailError('')
    setDetailErrorStatus(null)
    resetDraftState()

    try {
      const detail = await fetchIncidentDetail(session.authHeader, id)
      setIncidentDetail(detail)
    } catch (err) {
      if (err.status === 401 || err.status === 403) {
        handleSessionExpired()
      } else {
        setDetailErrorStatus(err.status ?? null)
        setDetailError(err.message || 'Unable to load incident details.')
      }
    } finally {
      setIsDetailLoading(false)
    }
  }

  async function loadRegressionTestDraft(id) {
    if (!session || isDraftLoading) {
      return
    }
    setIsDraftLoading(true)
    setDraftError('')

    try {
      const draft = await fetchRegressionTestDraft(session.authHeader, id)
      setRegressionDraft(draft)
    } catch (err) {
      if (err.status === 401 || err.status === 403) {
        handleSessionExpired()
      } else {
        setDraftError(err.message || 'Unable to generate regression test draft.')
      }
    } finally {
      setIsDraftLoading(false)
    }
  }

  function handleBackToList() {
    setSelectedIncidentId(null)
    setIncidentDetail(null)
    setIsDetailLoading(false)
    setDetailError('')
    setDetailErrorStatus(null)
    resetDraftState()
  }

  function handleLogout() {
    resetAllState()
    setError('')
  }

  const hasActiveFilters = Object.values(appliedFilters).some(
    (value) => value.trim() !== '',
  )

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
        {!session ? (
          <LoginForm onLogin={handleLogin} isSubmitting={isLoading} error={error} />
        ) : selectedIncidentId !== null ? (
          <IncidentDetail
            incidentId={selectedIncidentId}
            incident={incidentDetail}
            isLoading={isDetailLoading}
            error={detailError}
            errorStatus={detailErrorStatus}
            regressionDraft={regressionDraft}
            isDraftLoading={isDraftLoading}
            draftError={draftError}
            onGenerateDraft={() => loadRegressionTestDraft(selectedIncidentId)}
            onBack={handleBackToList}
            onRetry={() => loadIncidentDetail(selectedIncidentId)}
          />
        ) : (
          <IncidentList
            data={incidentData}
            currentUrl={currentUrl}
            isLoading={isLoading}
            error={error}
            filters={draftFilters}
            fieldErrors={fieldErrors}
            hasActiveFilters={hasActiveFilters}
            onFilterChange={handleFilterChange}
            onApplyFilters={handleApplyFilters}
            onClearFilters={handleClearFilters}
            onSelectIncident={loadIncidentDetail}
            onPageChange={loadPage}
            onRetry={() => loadPage(currentUrl)}
          />
        )}
      </main>
    </div>
  )
}
