import { useEffect, useState } from 'react'
import { Link, NavLink, useParams } from 'react-router-dom'
import CodeBlock from '../components/CodeBlock.jsx'
import {
  BenchmarkCasesBlock,
  BenchmarkResultsBlock,
  CommitsBlock,
  NegativeControlsBlock,
} from '../components/DocBenchmarkBlocks.jsx'
import { DOC_ARTICLES } from '../data/docsContent.js'
import { DOC_SECTIONS } from '../data/docsNav.js'
import {
  findDocItem,
  getAdjacentDocs,
  normalizeDocSlug,
} from '../lib/docsHelpers.js'

function DocBlock({ block }) {
  switch (block.type) {
    case 'p':
      return <p className="docs-p">{block.text}</p>
    case 'h2':
      return <h2 className="docs-h2">{block.text}</h2>
    case 'list': {
      const ListTag = block.ordered ? 'ol' : 'ul'
      return (
        <ListTag className="docs-list">
          {block.items.map((item, idx) => (
            <li key={idx}>{item}</li>
          ))}
        </ListTag>
      )
    }
    case 'code':
      return (
        <div className="docs-code-wrap">
          <CodeBlock title={block.title} code={block.code} badge={block.badge} />
        </div>
      )
    case 'table':
      return (
        <div className="docs-table-wrap">
          <table className="docs-table">
            <thead>
              <tr>
                {block.headers.map((header) => (
                  <th key={header}>{header}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row, rIdx) => (
                <tr key={rIdx}>
                  {row.map((cell, cIdx) => (
                    <td key={cIdx}>{cell}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )
    case 'callout':
      return (
        <aside
          className={`docs-callout docs-callout-${block.tone === 'warn' ? 'warn' : 'info'}`}
          role="note"
        >
          <p className="docs-callout-title">{block.title}</p>
          <p className="docs-callout-body">{block.text}</p>
        </aside>
      )
    case 'negativeControls':
      return <NegativeControlsBlock />
    case 'benchmarkCases':
      return <BenchmarkCasesBlock />
    case 'benchmarkResults':
      return <BenchmarkResultsBlock />
    case 'commits':
      return <CommitsBlock />
    default:
      return null
  }
}

export default function DocsPage() {
  const params = useParams()
  const slug = normalizeDocSlug(params['*'])
  const item = findDocItem(slug)
  const article = item ? DOC_ARTICLES[slug] : null
  const { prev, next } = getAdjacentDocs(slug)

  const [mobileOpen, setMobileOpen] = useState(false)
  const [expandedSections, setExpandedSections] = useState(() =>
    Object.fromEntries(
      DOC_SECTIONS.map((section) => [section.id, true]),
    ),
  )

  useEffect(() => {
    setMobileOpen(false)
    if (item) {
      setExpandedSections((current) =>
        current[item.sectionId]
          ? current
          : { ...current, [item.sectionId]: true },
      )
    }
    window.scrollTo({ top: 0, behavior: 'auto' })
  }, [slug, item])

  function toggleSection(sectionId) {
    setExpandedSections((current) => ({
      ...current,
      [sectionId]: !current[sectionId],
    }))
  }

  return (
    <div className="site-container docs-shell">
      <div className="docs-mobile-bar">
        <button
          type="button"
          className="btn btn-secondary btn-compact"
          aria-expanded={mobileOpen}
          aria-controls="docs-sidebar-nav"
          onClick={() => setMobileOpen((open) => !open)}
        >
          {mobileOpen ? 'Close navigation' : 'Docs navigation'}
        </button>
        {item && <span className="muted docs-mobile-current">{item.title}</span>}
      </div>

      <aside
        id="docs-sidebar-nav"
        className={`docs-sidebar ${mobileOpen ? 'docs-sidebar-open' : ''}`}
        aria-label="Documentation sections"
      >
        <nav className="docs-sidebar-inner">
          {DOC_SECTIONS.map((section) => {
            const isExpanded = Boolean(expandedSections[section.id])
            return (
              <div key={section.id} className="docs-section-group">
                <button
                  type="button"
                  className="docs-section-toggle"
                  aria-expanded={isExpanded}
                  aria-controls={`docs-group-${section.id}`}
                  onClick={() => toggleSection(section.id)}
                >
                  <span>{section.title}</span>
                  <span
                    className={`docs-chevron ${isExpanded ? 'docs-chevron-open' : ''}`}
                    aria-hidden="true"
                  >
                    &#9656;
                  </span>
                </button>
                {isExpanded && (
                  <ul id={`docs-group-${section.id}`} className="docs-nav-list">
                    {section.items.map((navItem) => (
                      <li key={navItem.path}>
                        <NavLink
                          to={navItem.path}
                          end
                          className={({ isActive }) =>
                            `docs-nav-link ${isActive ? 'docs-nav-link-active' : ''}`
                          }
                        >
                          {navItem.title}
                        </NavLink>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )
          })}
        </nav>
      </aside>

      <article className="docs-article">
        {article && item ? (
          <>
            <nav className="docs-breadcrumbs" aria-label="Breadcrumb">
              <Link to="/docs">Docs</Link>
              <span aria-hidden="true">/</span>
              <span>{item.sectionTitle}</span>
              {slug !== '' && (
                <>
                  <span aria-hidden="true">/</span>
                  <span aria-current="page">{item.title}</span>
                </>
              )}
            </nav>

            <header className="docs-article-header">
              <h1>{article.title}</h1>
              {article.lead && <p className="docs-lead">{article.lead}</p>}
            </header>

            <div className="docs-article-body">
              {article.blocks.map((block, idx) => (
                <DocBlock key={idx} block={block} />
              ))}
            </div>

            <nav className="docs-pager" aria-label="Adjacent documentation articles">
              {prev ? (
                <Link to={prev.path} className="docs-pager-link docs-pager-prev">
                  <span className="docs-pager-label">&larr; Previous</span>
                  <span className="docs-pager-title">{prev.title}</span>
                </Link>
              ) : (
                <span />
              )}
              {next ? (
                <Link to={next.path} className="docs-pager-link docs-pager-next">
                  <span className="docs-pager-label">Next &rarr;</span>
                  <span className="docs-pager-title">{next.title}</span>
                </Link>
              ) : (
                <span />
              )}
            </nav>
          </>
        ) : (
          <div className="empty-state docs-not-found">
            <p className="eyebrow mono">404</p>
            <h1>Documentation page not found</h1>
            <p className="muted">
              No reference article matches{' '}
              <code className="mono">/docs/{slug}</code>.
            </p>
            <div className="page-cta-row">
              <Link to="/docs" className="btn btn-primary">
                Documentation home
              </Link>
              <Link to="/demo" className="btn btn-secondary">
                Product Demo
              </Link>
            </div>
          </div>
        )}
      </article>
    </div>
  )
}
