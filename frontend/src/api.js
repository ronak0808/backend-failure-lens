const INCIDENTS_ENDPOINT = '/api/incidents/'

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

export async function fetchIncidents(authHeader, url = INCIDENTS_ENDPOINT) {
  const targetUrl = toRelativeApiUrl(url) ?? INCIDENTS_ENDPOINT
  const response = await fetch(targetUrl, {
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

  if (!response.ok) {
    const error = new Error(`Failed to load incidents (HTTP ${response.status}).`)
    error.status = response.status
    throw error
  }

  return response.json()
}
