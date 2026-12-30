import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import {
  findBugById,
  getAdjacentBugId,
  getPhaseById,
  getTestModeForPhase,
} from '../src/lib/bugLabHelpers.js'

const rawJson = readFileSync(
  new URL('../src/data/bugLabData.json', import.meta.url),
  'utf8',
)
const data = JSON.parse(rawJson)

describe('bugLabData.json sanitization & accuracy', () => {
  it('contains all 10 bugs and 3 negative controls', () => {
    assert.equal(data.bugs.length, 10)
    assert.equal(data.negativeControls.length, 3)
    assert.equal(data.summary.verificationPhases, 30)
    assert.equal(data.summary.passedPhases, 30)
  })

  it('excludes real secrets, local paths, and BUG-10 raw fake secret', () => {
    assert.ok(!rawJson.includes('sk_test_fake_0000_not_real'))
    assert.ok(!rawJson.includes('bfl_pk_'))
    assert.ok(!rawJson.includes('/Users/'))
    assert.ok(!rawJson.includes('AIza'))
  })

  it('clearly distinguishes reproduce vs regression files and labels hashes accurately', () => {
    for (const bug of data.bugs) {
      assert.equal(bug.phases.length, 3)
      assert.ok(bug.tests.reproduce.code.includes('pytest'))
      assert.ok(bug.tests.regression.code.includes('pytest'))
      assert.ok(bug.tests.regression.verifiedSha256Prefix)
      assert.equal(bug.tests.reproduce.verifiedSha256Prefix, undefined)
      assert.equal(bug.phases[0].testFile, 'reproduce')
      assert.equal(bug.phases[1].testFile, 'regression')
      assert.equal(bug.phases[2].testFile, 'regression')
      assert.equal(bug.aiHypothesisExample.isUnverified, true)
    }
  })
})

describe('bugLabHelpers', () => {
  it('finds bugs case-insensitively and returns null for unknown IDs', () => {
    assert.equal(findBugById(data.bugs, undefined).id, 'BUG-01')
    assert.equal(findBugById(data.bugs, 'bug-09').id, 'BUG-09')
    assert.equal(findBugById(data.bugs, 'BUG-999'), null)
  })

  it('maps phases to their exact test mode and wraps adjacent IDs', () => {
    const bug = findBugById(data.bugs, 'BUG-01')
    assert.equal(getTestModeForPhase(getPhaseById(bug, 'reproduction')), 'reproduce')
    assert.equal(getTestModeForPhase(getPhaseById(bug, 'fixed')), 'regression')
    assert.equal(getTestModeForPhase(getPhaseById(bug, 'reintroduced')), 'regression')
    assert.equal(getAdjacentBugId(data.bugs, 'BUG-01', -1), 'BUG-10')
    assert.equal(getAdjacentBugId(data.bugs, 'BUG-10', 1), 'BUG-01')
  })
})
