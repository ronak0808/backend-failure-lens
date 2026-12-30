import { Link } from 'react-router-dom'
import { useEffect, useRef, useState } from 'react'
import {
  buildIncidentsUrl,
  encodeBasicAuth,
  fetchIncidentDetail,
  fetchIncidentInvestigation,
  fetchIncidents,
  fetchProjects,
  fetchRegressionTestDraft,
} from '../api.js'
import IncidentDetail from './IncidentDetail.jsx'
import IncidentList from './IncidentList.jsx'
import LoginForm from './LoginForm.jsx'

const INITIAL_URL = '/api/incidents/'
const EMPTY_FILTERS = {
  project: '',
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
  const [projects, setProjects] = useState([])

  const [selectedIncidentId, setSelectedIncidentId] = useState(null)
  const [incidentDetail, setIncidentDetail] = useState(null)
  const [isDetailLoading, setIsDetailLoading] = useState(false)
  const [detailError, setDetailError] = useState('')
  const [detailErrorStatus, setDetailErrorStatus] = useState(null)

  const [regressionDraft, setRegressionDraft] = useState(null)
  const [isDraftLoading, setIsDraftLoading] = useState(false)
  const [draftError, setDraftError] = useState('')

  const [investigation, setInvestigation] = useState(null)
  const [isInvestigating, setIsInvestigating] = useState(false)
  const [investigationError, setInvestigationError] = useState('')

  const isMountedRef = useRef(true)
  const nextRequestIdRef = useRef(0)
  const detailRequestRef = useRef(null)
  const draftRequestRef = useRef(null)
  const investigationRequestRef = useRef(null)
  const projectsRequestRef = useRef(null)

  function cancelRequest(ref) {
    const active = ref.current
    if (active) {
      ref.current = null
      active.controller.abort()
    }
  }

  function startRequest(ref) {
    cancelRequest(ref)
    nextRequestIdRef.current += 1
    const request = {
      id: nextRequestIdRef.current,
      controller: new AbortController(),
    }
    ref.current = request
    return request
  }

  function isRequestActive(ref, request) {
    return (
      isMountedRef.current &&
      !request.controller.signal.aborted &&
      ref.current?.id === request.id
    )
  }

  function isAbortError(err, request) {
    return request.controller.signal.aborted || err?.name === 'AbortError'
  }

  useEffect(() => {
    isMountedRef.current = true
    return () => {
      isMountedRef.current = false
      cancelRequest(detailRequestRef)
      cancelRequest(draftRequestRef)
      cancelRequest(investigationRequestRef)
      cancelRequest(projectsRequestRef)
    }
  }, [])

  function resetDraftState() {
    cancelRequest(draftRequestRef)
    setRegressionDraft(null)
    setIsDraftLoading(false)
    setDraftError('')
  }

  function resetInvestigationState() {
    cancelRequest(investigationRequestRef)
    setInvestigation(null)
    setIsInvestigating(false)
    setInvestigationError('')
  }

  function resetAllState() {
    cancelRequest(detailRequestRef)
    cancelRequest(projectsRequestRef)
    setSession(null)
    setIncidentData(null)
    setCurrentUrl(INITIAL_URL)
    setDraftFilters(EMPTY_FILTERS)
    setAppliedFilters(EMPTY_FILTERS)
    setFieldErrors(null)
    setProjects([])
    setSelectedIncidentId(null)
    setIncidentDetail(null)
    setIsDetailLoading(false)
    setDetailError('')
    setDetailErrorStatus(null)
    resetDraftState()
    resetInvestigationState()
  }

  function handleSessionExpired() {
    resetAllState()
    setError('Session expired or credentials were rejected. Please sign in again.')
  }

  async function loadProjects(authHeader) {
    const request = startRequest(projectsRequestRef)
    try {
      const data = await fetchProjects(authHeader, {
        signal: request.controller.signal,
      })
      if (!isRequestActive(projectsRequestRef, request)) {
        return
      }
      setProjects(Array.isArray(data) ? data : [])
    } catch (err) {
      if (isAbortError(err, request) || !isRequestActive(projectsRequestRef, request)) {
        return
      }
      if (err.status === 401 || err.status === 403) {
        handleSessionExpired()
      } else {
        setProjects([])
      }
    } finally {
      if (isRequestActive(projectsRequestRef, request)) {
        projectsRequestRef.current = null
      }
    }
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
      loadProjects(authHeader)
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

  function handleProjectFilterChange(value) {
    const nextFilters = { ...draftFilters, project: value }
    setDraftFilters(nextFilters)
    loadPage(buildIncidentsUrl(nextFilters), nextFilters)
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
    const request = startRequest(detailRequestRef)
    setSelectedIncidentId(id)
    setIncidentDetail(null)
    setIsDetailLoading(true)
    setDetailError('')
    setDetailErrorStatus(null)
    resetDraftState()
    resetInvestigationState()

    try {
      const detail = await fetchIncidentDetail(session.authHeader, id, {
        signal: request.controller.signal,
      })
      if (!isRequestActive(detailRequestRef, request)) {
        return
      }
      setIncidentDetail(detail)
    } catch (err) {
      if (isAbortError(err, request) || !isRequestActive(detailRequestRef, request)) {
        return
      }
      if (err.status === 401 || err.status === 403) {
        handleSessionExpired()
      } else {
        setDetailErrorStatus(err.status ?? null)
        setDetailError(err.message || 'Unable to load incident details.')
      }
    } finally {
      if (isRequestActive(detailRequestRef, request)) {
        detailRequestRef.current = null
        setIsDetailLoading(false)
      }
    }
  }

  async function loadRegressionTestDraft(id) {
    if (!session || draftRequestRef.current) {
      return
    }
    const request = startRequest(draftRequestRef)
    setIsDraftLoading(true)
    setDraftError('')

    try {
      const draft = await fetchRegressionTestDraft(session.authHeader, id, {
        signal: request.controller.signal,
      })
      if (!isRequestActive(draftRequestRef, request)) {
        return
      }
      setRegressionDraft(draft)
    } catch (err) {
      if (isAbortError(err, request) || !isRequestActive(draftRequestRef, request)) {
        return
      }
      if (err.status === 401 || err.status === 403) {
        handleSessionExpired()
      } else {
        setDraftError(err.message || 'Unable to generate regression test draft.')
      }
    } finally {
      if (isRequestActive(draftRequestRef, request)) {
        draftRequestRef.current = null
        setIsDraftLoading(false)
      }
    }
  }

  async function runIncidentInvestigation(id) {
    if (!session || investigationRequestRef.current) {
      return
    }
    const request = startRequest(investigationRequestRef)
    setIsInvestigating(true)
    setInvestigationError('')

    try {
      const result = await fetchIncidentInvestigation(session.authHeader, id, {
        signal: request.controller.signal,
      })
      if (!isRequestActive(investigationRequestRef, request)) {
        return
      }
      setInvestigation(result)
    } catch (err) {
      if (
        isAbortError(err, request) ||
        !isRequestActive(investigationRequestRef, request)
      ) {
        return
      }
      if (err.status === 401 || err.status === 403) {
        handleSessionExpired()
      } else {
        setInvestigationError(err.message || 'Unable to run AI investigation.')
      }
    } finally {
      if (isRequestActive(investigationRequestRef, request)) {
        investigationRequestRef.current = null
        setIsInvestigating(false)
      }
    }
  }

  function handleBackToList() {
    cancelRequest(detailRequestRef)
    setSelectedIncidentId(null)
    setIncidentDetail(null)
    setIsDetailLoading(false)
    setDetailError('')
    setDetailErrorStatus(null)
    resetDraftState()
    resetInvestigationState()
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
          <Link to="/" className="dashboard-back-link">&larr; Public showcase</Link>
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
            investigation={investigation}
            isInvestigating={isInvestigating}
            investigationError={investigationError}
            onInvestigate={() => runIncidentInvestigation(selectedIncidentId)}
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
            projects={projects}
            fieldErrors={fieldErrors}
            hasActiveFilters={hasActiveFilters}
            onFilterChange={handleFilterChange}
            onProjectFilterChange={handleProjectFilterChange}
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
