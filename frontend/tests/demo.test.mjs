import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import {
  BUG_01_CAPTURE,
  BUG_01_PROOF,
  BUG_01_TESTS,
  DEMO_STEPS,
  INVESTIGATE_EXPLANATION,
} from '../src/data/demo/demoBug01.js'

const reproduceFile = readFileSync(
  new URL('../src/data/demo/test_reproduce_bug_01.py', import.meta.url),
  'utf8',
)
const regressionFile = readFileSync(
  new URL('../src/data/demo/test_regression_bug_01.py', import.meta.url),
  'utf8',
)
const demoPageSource = readFileSync(
  new URL('../src/pages/ProductDemoPage.jsx', import.meta.url),
  'utf8',
)
const demoMetaSource = readFileSync(
  new URL('../src/data/demo/demoBug01.js', import.meta.url),
  'utf8',
)

function sha256Prefix(text) {
  return createHash('sha256').update(text, 'utf8').digest('hex').slice(0, 12)
}

describe('BUG-01 demo walkthrough & hash verification', () => {
  it('uses the 5-step walkthrough: Bug -> Capture -> Investigate -> Generate -> Prove', () => {
    assert.deepEqual(
      DEMO_STEPS.map((s) => s.label),
      ['Bug', 'Capture', 'Investigate', 'Generate', 'Prove'],
    )
  })

  it('matches displayed SHA-256 prefixes to the exact stored test files', () => {
    assert.equal(
      BUG_01_TESTS.reproduce.displayedSha256Prefix,
      sha256Prefix(reproduceFile),
    )
    assert.equal(
      BUG_01_TESTS.regression.displayedSha256Prefix,
      sha256Prefix(regressionFile),
    )
  })

  it('renders the exact stored .py files and does not include removed AI quote or wrong provenance', () => {
    assert.ok(demoPageSource.includes("test_reproduce_bug_01.py?raw"))
    assert.ok(demoPageSource.includes("test_regression_bug_01.py?raw"))
    assert.equal(
      INVESTIGATE_EXPLANATION,
      'Optional AI investigation can suggest possible causes. These are hypotheses, not verified evidence.',
    )
    assert.ok(!demoPageSource.includes('Likely cause: division by zero'))
    assert.ok(!demoPageSource.includes('generated locally by bfl-local'))
    assert.ok(!demoPageSource.includes('setSelectedTestMode(') || !demoPageSource.includes('handleSelectPhase'))
  })

  it('exposes sanitized incident evidence without private paths or secrets', () => {
    assert.equal(BUG_01_CAPTURE.method, 'GET')
    assert.equal(BUG_01_CAPTURE.exceptionType, 'ZeroDivisionError')
    assert.equal(BUG_01_CAPTURE.exceptionMessage, 'float division by zero')
    assert.equal(BUG_01_CAPTURE.stackTraceFrames.length, 8)
    assert.equal(BUG_01_PROOF.outcomes.length, 3)

    const combined = [demoMetaSource, reproduceFile, regressionFile].join('\n')
    assert.ok(!combined.includes('/Users/'))
    assert.ok(!combined.includes('bfl_pk_'))
    assert.ok(!combined.includes('AIza'))
    assert.ok(!combined.includes('sk_test_fake_0000_not_real'))
  })
})
