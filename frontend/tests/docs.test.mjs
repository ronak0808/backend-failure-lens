import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { DOC_ARTICLES } from '../src/data/docsContent.js'
import { DOC_SECTIONS, FLAT_DOC_ITEMS } from '../src/data/docsNav.js'
import {
  findDocItem,
  getAdjacentDocs,
  normalizeDocSlug,
} from '../src/lib/docsHelpers.js'

const ALLOWED_BLOCK_TYPES = new Set([
  'p',
  'h2',
  'list',
  'code',
  'table',
  'callout',
  'negativeControls',
  'benchmarkCases',
  'benchmarkResults',
  'commits',
])

const rawDocsContent = readFileSync(
  new URL('../src/data/docsContent.js', import.meta.url),
  'utf8',
)

describe('docs navigation & content integrity', () => {
  it('defines 6 sections with unique slugs and paths', () => {
    assert.equal(DOC_SECTIONS.length, 6)
    const slugs = FLAT_DOC_ITEMS.map((item) => item.slug)
    const paths = FLAT_DOC_ITEMS.map((item) => item.path)
    assert.equal(new Set(slugs).size, slugs.length)
    assert.equal(new Set(paths).size, paths.length)
  })

  it('has a matching article for every nav item and no orphan articles', () => {
    const navSlugs = new Set(FLAT_DOC_ITEMS.map((item) => item.slug))
    const articleSlugs = new Set(Object.keys(DOC_ARTICLES))

    for (const slug of navSlugs) {
      assert.ok(articleSlugs.has(slug), `Missing article for nav slug "${slug}"`)
      const article = DOC_ARTICLES[slug]
      assert.ok(article.title, `Missing title for "${slug}"`)
      assert.ok(Array.isArray(article.blocks) && article.blocks.length > 0)
      for (const block of article.blocks) {
        assert.ok(
          ALLOWED_BLOCK_TYPES.has(block.type),
          `Unknown block type "${block.type}" in "${slug}"`,
        )
      }
    }

    for (const slug of articleSlugs) {
      assert.ok(navSlugs.has(slug), `Orphan article slug "${slug}"`)
    }
  })

  it('excludes real secrets, local paths, and BUG-10 raw fake secret from docs content', () => {
    assert.ok(!rawDocsContent.includes('sk_test_fake_0000_not_real'))
    assert.ok(!rawDocsContent.includes('/Users/'))
    assert.ok(!rawDocsContent.includes('AIza'))
    assert.ok(!/bfl_pk_[A-Za-z0-9_-]{8,}/.test(rawDocsContent))
  })
})

describe('docsHelpers', () => {
  it('normalizes leading/trailing slashes and whitespace', () => {
    assert.equal(normalizeDocSlug(''), '')
    assert.equal(normalizeDocSlug('/getting-started/what-is-bfl/'), 'getting-started/what-is-bfl')
    assert.equal(normalizeDocSlug('  benchmark/cases/ '), 'benchmark/cases')
  })

  it('finds known doc items and returns null for unknown slugs', () => {
    assert.equal(findDocItem('').title, 'Introduction')
    assert.equal(findDocItem('/benchmark/cases/').title, 'All 10 benchmark cases')
    assert.equal(findDocItem('does/not-exist'), null)
  })

  it('computes adjacent prev/next links at boundaries, middle, and unknown slugs', () => {
    const first = getAdjacentDocs('')
    assert.equal(first.prev, null)
    assert.equal(first.next.slug, FLAT_DOC_ITEMS[1].slug)

    const middle = getAdjacentDocs(FLAT_DOC_ITEMS[3].slug)
    assert.equal(middle.prev.slug, FLAT_DOC_ITEMS[2].slug)
    assert.equal(middle.next.slug, FLAT_DOC_ITEMS[4].slug)

    const lastSlug = FLAT_DOC_ITEMS[FLAT_DOC_ITEMS.length - 1].slug
    const last = getAdjacentDocs(lastSlug)
    assert.equal(last.prev.slug, FLAT_DOC_ITEMS[FLAT_DOC_ITEMS.length - 2].slug)
    assert.equal(last.next, null)

    const unknown = getAdjacentDocs('unknown/slug')
    assert.equal(unknown.prev, null)
    assert.equal(unknown.next, null)
  })
})
