const INCIDENTS_ENDPOINT = '/api/incidents/'
const FILTER_KEYS = [
  'project',
  'request_id',
  'exception_type',
  'method',
  'occurred_after',
  'occurred_before',
]

export function encodeBasicAuth(username, password) {
  const bytes = new TextEncoder().encode(`${username}:${password}`)
  let binary = ''
  for (const byte of bytes) {
    binary += String.fromCharCode(byte)
  }
  return `Basic ${btoa(binary)}`
}

export function toRelativeApiUrl(url) {
  if (!url) {
    return null
  }
  // Keep pagination requests same-origin so they pass through Vite's /api proxy.
  const parsed = new URL(url, window.location.origin)
  return `${parsed.pathname}${parsed.search}`
}

export function buildIncidentsUrl(filters = {}) {
  const params = new URLSearchParams()
  for (const key of FILTER_KEYS) {
    const value = filters[key]?.trim()
    if (value) {
      params.set(key, value)
    }
  }
  const queryString = params.toString()
  return queryString ? `${INCIDENTS_ENDPOINT}?${queryString}` : INCIDENTS_ENDPOINT
}

async function parseErrorBody(response) {
  try {
    const contentType = response.headers.get('content-type') || ''
    if (contentType.includes('application/json')) {
      return await response.json()
    }
  } catch {
    return null
  }
  return null
}

async function requestJson(authHeader, url, fallbackMessage, options = {}) {
  const { method = 'GET', signal } = options
  const targetUrl = toRelativeApiUrl(url) ?? INCIDENTS_ENDPOINT
  const response = await fetch(targetUrl, {
    method,
    signal,
    headers: {
      Authorization: authHeader,
      Accept: 'application/json',
    },
  })

  if (response.status === 401 || response.status === 403) {
    const error = new Error('Invalid username or password.')
    error.status = response.status
    throw error
  }

  if (response.status === 400) {
    const body = await parseErrorBody(response)
    const error = new Error('Invalid filter values. Please check the highlighted fields.')
    error.status = 400
    error.details = body && typeof body === 'object' ? body : null
    throw error
  }

  if (response.status === 404) {
    const error = new Error('Incident not found.')
    error.status = 404
    throw error
  }

  if (!response.ok) {
    const body = await parseErrorBody(response)
    const safeDetail =
      typeof body?.detail === 'string' && body.detail.trim()
        ? body.detail.trim()
        : `${fallbackMessage} (HTTP ${response.status}).`
    const error = new Error(safeDetail)
    error.status = response.status
    throw error
  }

  return response.json()
}

export async function fetchIncidents(authHeader, url = INCIDENTS_ENDPOINT, options = {}) {
  return requestJson(authHeader, url, 'Failed to load incidents', {
    signal: options.signal,
  })
}

export async function fetchProjects(authHeader, options = {}) {
  const url = `${INCIDENTS_ENDPOINT}projects/`
  return requestJson(authHeader, url, 'Failed to load projects', {
    signal: options.signal,
  })
}

export async function fetchIncidentDetail(authHeader, id, options = {}) {
  const url = `${INCIDENTS_ENDPOINT}${encodeURIComponent(id)}/`
  return requestJson(authHeader, url, 'Failed to load incident details', {
    signal: options.signal,
  })
}

export async function fetchRegressionTestDraft(authHeader, id, options = {}) {
  const url = `${INCIDENTS_ENDPOINT}${encodeURIComponent(id)}/regression-test/`
  return requestJson(authHeader, url, 'Failed to generate regression test draft', {
    signal: options.signal,
  })
}

export async function fetchIncidentInvestigation(authHeader, id, options = {}) {
  const url = `${INCIDENTS_ENDPOINT}${encodeURIComponent(id)}/investigate/`
  return requestJson(
    authHeader,
    url,
    'Failed to run AI investigation',
    { method: 'POST', signal: options.signal },
  )
}
