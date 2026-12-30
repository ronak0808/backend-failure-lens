import { FLAT_DOC_ITEMS } from '../data/docsNav.js'

export function normalizeDocSlug(rawSlug) {
  return String(rawSlug || '').trim().replace(/^\/+|\/+$/g, '')
}

export function findDocItem(rawSlug) {
  const normalized = normalizeDocSlug(rawSlug)
  return FLAT_DOC_ITEMS.find((item) => item.slug === normalized) || null
}

export function getAdjacentDocs(rawSlug) {
  const normalized = normalizeDocSlug(rawSlug)
  const index = FLAT_DOC_ITEMS.findIndex((item) => item.slug === normalized)
  if (index === -1) {
    return { prev: null, next: null }
  }
  return {
    prev: index > 0 ? FLAT_DOC_ITEMS[index - 1] : null,
    next: index < FLAT_DOC_ITEMS.length - 1 ? FLAT_DOC_ITEMS[index + 1] : null,
  }
}
