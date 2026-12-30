// Verified static demo metadata for BUG-01 (/demo).
// Exact displayed test source lives in test_reproduce_bug_01.py and test_regression_bug_01.py.
// Displayed SHA-256 prefixes are verified against those files by frontend/tests/demo.test.mjs.

export const DEMO_STEPS = [
  { id: 'bug', number: '1', label: 'Bug' },
  { id: 'capture', number: '2', label: 'Capture' },
  { id: 'investigate', number: '3', label: 'Investigate' },
  { id: 'generate', number: '4', label: 'Generate' },
  { id: 'prove', number: '5', label: 'Prove' },
]

export const INVESTIGATE_EXPLANATION =
  'Optional AI investigation can suggest possible causes. These are hypotheses, not verified evidence.'

export const BUG_01_CRASH = {
  id: 'BUG-01',
  title: 'Average unit price crashes on an empty order',
  method: 'GET',
  displayRoute: '/api/orders/{order_id}/unit-average/',
  routeTemplate: 'api/orders/<int:pk>/unit-average/',
  status: 500,
  exceptionType: 'ZeroDivisionError',
  crashingFile: 'shop_api/views.py:67',
  crashingLine: 'unit_average = float(subtotal) / total_quantity',
  plainProblem:
    'An order has zero items, so total quantity is 0. Dividing the subtotal by 0 crashes the API with a 500 error.',
  expectedBehavior:
    'Return HTTP 200 with unit_average: null when an order has no items.',
  seedKey: 'order-empty-no-discount',
  handlerSnippet: [
    'def get(self, request, pk):',
    "    order = get_object_or_404(Order.objects.prefetch_related('items'), pk=pk)",
    '    items = list(order.items.all())',
    '    subtotal = sum(',
    "        (item.unit_price * item.quantity for item in items),",
    "        Decimal('0.00'),",
    '    )',
    '    total_quantity = sum(item.quantity for item in items)',
    '    unit_average = float(subtotal) / total_quantity',
    '    return Response({',
    "        'order_id': order.id,",
    "        'unit_average': f'{unit_average:.2f}',",
    '    })',
  ].join('\n'),
}

// Verified read-only against local BFL Incident #3 (bfl-benchmark-app),
// normalized to remove host filesystem paths using the same prefix rules as incidents/investigation.py.
export const BUG_01_CAPTURE = {
  incidentLabel: 'Recorded benchmark incident (BUG-01)',
  captureSource: 'Django middleware',
  method: 'GET',
  route: 'api/orders/<int:pk>/unit-average/',
  exceptionType: 'ZeroDivisionError',
  exceptionMessage: 'float division by zero',
  stackTraceFrames: [
    '<site-packages>/django/core/handlers/base.py:199 in _get_response',
    '<site-packages>/django/views/decorators/csrf.py:64 in _view_wrapper',
    '<site-packages>/django/views/generic/base.py:105 in view',
    '<site-packages>/rest_framework/views.py:526 in dispatch',
    '<site-packages>/rest_framework/views.py:474 in handle_exception',
    '<site-packages>/rest_framework/views.py:485 in raise_uncaught_exception',
    '<site-packages>/rest_framework/views.py:523 in dispatch',
    'shop_api/views.py:67 in get',
  ],
  previewFrameCount: 3,
  notCollected: ['Request body', 'Headers', 'Cookies', 'Local variables'],
}

export const BUG_01_TESTS = {
  provenanceLabel:
    'Sanitized snapshot from bfl-benchmark-app regression contract generator (prior to standalone bfl-local extraction).',
  reproduce: {
    filename: 'test_reproduce_bug_01.py',
    label: 'Reproduction test',
    purpose: 'Confirms the original bug exists by expecting ZeroDivisionError.',
    coreAssertion: [
      'with pytest.raises(ZeroDivisionError):',
      '    client.get(url)',
    ].join('\n'),
    displayedSha256Prefix: '346a0e8b0053',
  },
  regression: {
    filename: 'test_regression_bug_01.py',
    label: 'Regression test',
    purpose: 'Checks the expected correct behaviour after the fix.',
    coreAssertion: [
      'response = client.get(url)',
      '',
      'assert response.status_code == 200',
      'assert response.data == {',
      "    'order_id': ctx['order_id'],",
      "    'unit_average': None,",
      '}',
    ].join('\n'),
    displayedSha256Prefix: '41b6b0ebdc99',
    benchmarkRunSha256Prefix: '9d0aa06249c1',
  },
}

export const BUG_01_PROOF = {
  reintroducedNote:
    'In the third scenario, pytest failing is expected: the regression test catches the returning ZeroDivisionError.',
  outcomes: [
    {
      id: 'reproduction',
      appState: 'Buggy app',
      headline: 'Bug reproduced',
      plainDetail: 'The reproduction test confirmed the API raises ZeroDivisionError.',
      badge: 'Verified',
      tone: 'passed',
      testFilename: 'test_reproduce_bug_01.py',
      exitCode: 0,
      category: 'original_bug',
      note: 'Separate reproduction-mode file (pytest.raises(ZeroDivisionError) exited 0).',
    },
    {
      id: 'fixed',
      appState: 'Fixed app',
      headline: 'Fix verified',
      plainDetail: 'The regression test passed: empty orders return HTTP 200 with unit_average: null.',
      badge: 'Verified',
      tone: 'passed',
      testFilename: 'test_regression_bug_01.py',
      exitCode: 0,
      category: 'none',
      note: 'Regression test passed cleanly (pytest exit 0).',
    },
    {
      id: 'reintroduced',
      appState: 'Bug restored',
      headline: 'Bug caught again',
      plainDetail: 'The same regression test failed with ZeroDivisionError, catching the returning bug.',
      badge: 'Caught',
      tone: 'passed',
      testFilename: 'test_regression_bug_01.py',
      exitCode: 1,
      category: 'original_bug',
      note: 'Pytest exited 1 (expected). Structured JUnit XML matched ZeroDivisionError.',
    },
  ],
}
