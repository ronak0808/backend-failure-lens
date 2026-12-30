export function findBugById(bugs, bugId) {
  if (!Array.isArray(bugs) || bugs.length === 0) {
    return null
  }
  if (!bugId) {
    return bugs[0]
  }
  const normalized = String(bugId).trim().toLowerCase()
  return bugs.find((bug) => bug.id.toLowerCase() === normalized) || null
}

export function getPhaseById(bug, phaseId) {
  if (!bug || !Array.isArray(bug.phases) || bug.phases.length === 0) {
    return null
  }
  return bug.phases.find((phase) => phase.id === phaseId) || bug.phases[0]
}

export function getTestModeForPhase(phase) {
  return phase?.testFile === 'reproduce' ? 'reproduce' : 'regression'
}

export function getAdjacentBugId(bugs, currentId, offset) {
  if (!Array.isArray(bugs) || bugs.length === 0) {
    return null
  }
  const idx = bugs.findIndex((b) => b.id === currentId)
  if (idx === -1) {
    return bugs[0].id
  }
  const next = (idx + offset + bugs.length) % bugs.length
  return bugs[next].id
}
