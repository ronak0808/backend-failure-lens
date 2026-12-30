export default function PhaseStepper({ phases, activePhaseId, onSelectPhase, idPrefix = '' }) {
  const prefix = idPrefix ? `${idPrefix}-` : ''
  return (
    <div className="phase-stepper" role="tablist" aria-label="Verification phases">
      {phases.map((phase, index) => {
        const isActive = phase.id === activePhaseId
        return (
          <button
            key={phase.id}
            type="button"
            role="tab"
            id={`${prefix}phase-tab-${phase.id}`}
            aria-selected={isActive}
            aria-controls={`${prefix}phase-panel-${phase.id}`}
            className={`phase-step ${isActive ? 'phase-step-active' : ''}`}
            onClick={() => onSelectPhase(phase.id)}
          >
            <span className="phase-step-top">
              <span className="phase-step-index mono">0{index + 1}</span>
              <span className={`status-pill status-${phase.result}`}>
                {phase.result}
              </span>
            </span>
            <span className="phase-step-label">{phase.label}</span>
            <span className="phase-step-sub">{phase.state}</span>
          </button>
        )
      })}
    </div>
  )
}
