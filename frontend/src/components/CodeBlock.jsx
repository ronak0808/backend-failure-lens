import { useState } from 'react'

export default function CodeBlock({ title, subtitle, code, badge }) {
  const [copyState, setCopyState] = useState('idle')

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(code)
      setCopyState('copied')
      window.setTimeout(() => setCopyState('idle'), 1800)
    } catch {
      setCopyState('failed')
      window.setTimeout(() => setCopyState('idle'), 2200)
    }
  }

  return (
    <div className="code-frame">
      <div className="code-frame-header">
        <div className="code-frame-title-group">
          {badge && <span className="code-frame-badge">{badge}</span>}
          <span className="code-frame-title mono">{title}</span>
          {subtitle && <span className="code-frame-subtitle">{subtitle}</span>}
        </div>
        <button
          type="button"
          className="btn-copy-inline"
          onClick={handleCopy}
          aria-label={`Copy ${title}`}
        >
          {copyState === 'copied'
            ? 'Copied'
            : copyState === 'failed'
              ? 'Copy failed'
              : 'Copy'}
        </button>
      </div>
      <pre className="code-frame-pre">
        <code>{code}</code>
      </pre>
    </div>
  )
}
