export const DOC_SECTIONS = [
  {
    id: 'getting-started',
    title: 'Getting Started',
    items: [
      { slug: '', path: '/docs', title: 'Introduction' },
      { slug: 'getting-started/what-is-bfl', path: '/docs/getting-started/what-is-bfl', title: 'What is BFL?' },
      { slug: 'getting-started/installation', path: '/docs/getting-started/installation', title: 'Installation & setup' },
    ],
  },
  {
    id: 'architecture',
    title: 'Architecture',
    items: [
      { slug: 'architecture/system', path: '/docs/architecture/system', title: 'System architecture' },
      { slug: 'architecture/pipeline', path: '/docs/architecture/pipeline', title: 'SDK → Server → Local tooling' },
      { slug: 'architecture/security-boundaries', path: '/docs/architecture/security-boundaries', title: 'Security & data boundaries' },
    ],
  },
  {
    id: 'reference',
    title: 'Developer Reference',
    items: [
      { slug: 'reference/sdk', path: '/docs/reference/sdk', title: 'SDK reference' },
      { slug: 'reference/incident-capture', path: '/docs/reference/incident-capture', title: 'Incident capture' },
      { slug: 'reference/local-tooling', path: '/docs/reference/local-tooling', title: 'Local tooling (bfl-local)' },
      { slug: 'reference/analysis-generation', path: '/docs/reference/analysis-generation', title: 'Analysis & test generation' },
      { slug: 'reference/approval-verification', path: '/docs/reference/approval-verification', title: 'Approval & verification' },
    ],
  },
  {
    id: 'benchmark',
    title: 'Benchmark',
    items: [
      { slug: 'benchmark/overview', path: '/docs/benchmark/overview', title: 'Benchmark overview' },
      { slug: 'benchmark/cases', path: '/docs/benchmark/cases', title: 'All 10 benchmark cases' },
      { slug: 'benchmark/results', path: '/docs/benchmark/results', title: 'Verification results' },
      { slug: 'benchmark/methodology', path: '/docs/benchmark/methodology', title: 'Methodology & limits' },
    ],
  },
  {
    id: 'decisions',
    title: 'Engineering Decisions',
    items: [
      { slug: 'decisions/local-execution', path: '/docs/decisions/local-execution', title: 'Why tests execute locally' },
      { slug: 'decisions/ai-separation', path: '/docs/decisions/ai-separation', title: 'AI vs deterministic tests' },
      { slug: 'decisions/human-approval', path: '/docs/decisions/human-approval', title: 'Why human approval exists' },
      { slug: 'decisions/sanitization', path: '/docs/decisions/sanitization', title: 'Evidence sanitization' },
      { slug: 'decisions/verification', path: '/docs/decisions/verification', title: 'Verification methodology' },
    ],
  },
  {
    id: 'limitations',
    title: 'Limitations',
    items: [
      { slug: 'limitations/current-support', path: '/docs/limitations/current-support', title: 'Current support' },
      { slug: 'limitations/developer-input', path: '/docs/limitations/developer-input', title: 'What requires developer input' },
      { slug: 'limitations/roadmap', path: '/docs/limitations/roadmap', title: 'Known limitations & next steps' },
    ],
  },
]

export const FLAT_DOC_ITEMS = DOC_SECTIONS.flatMap((section) =>
  section.items.map((item) => ({
    ...item,
    sectionId: section.id,
    sectionTitle: section.title,
  })),
)
