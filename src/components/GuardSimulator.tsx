// Guard Simulator tab: run any chat turn against real @tensorpass/aiconnect/guards, compare Visitor vs Ops views,
// and log every pass or fail directly into the All-Interactions Ops Ledger.

import { useState } from 'react';
import type { ForeignAddresses } from '@tensorpass/aiconnect/guards';
import {
  TURN_PRESETS,
  evaluateGuardTurn,
  type DepartmentKey,
  type DepartmentRule,
  type TurnDiagnosticResult,
  type VisitorOutcome,
} from '../lib/sealEngine';

interface GuardSimulatorProps {
  deptRules: Record<DepartmentKey, DepartmentRule>;
  onRecordEvent: (result: TurnDiagnosticResult, presetName?: string) => void;
  onJumpToOps: () => void;
}

function splitCsv(raw: string): string[] {
  return raw.split(/[,\n]/).map((s) => s.trim()).filter(Boolean);
}

export function GuardSimulator({ deptRules, onRecordEvent, onJumpToOps }: GuardSimulatorProps) {
  const initialPreset = TURN_PRESETS[0];
  const [selectedPresetId, setSelectedPresetId] = useState<string>(initialPreset.id);
  const [origin, setOrigin] = useState(initialPreset.input.origin);
  const [route, setRoute] = useState(initialPreset.input.route);
  const [allowedLinkHosts, setAllowedLinkHosts] = useState(initialPreset.input.allowedLinkHosts.join(', '));
  const [allowedEmails, setAllowedEmails] = useState(initialPreset.input.allowedEmails.join(', '));
  const [denyPatterns, setDenyPatterns] = useState(initialPreset.input.denyPatterns.join(', '));
  const [toolResultJson, setToolResultJson] = useState(initialPreset.input.toolResultJson);
  const [visitorQuestion, setVisitorQuestion] = useState(initialPreset.input.visitorQuestion);
  const [draftAnswer, setDraftAnswer] = useState(initialPreset.input.draftAnswer);
  const [foreignAddresses, setForeignAddresses] = useState<ForeignAddresses>('stop');
  const [visitorOutcome, setVisitorOutcome] = useState<VisitorOutcome>(
    initialPreset.input.visitorOutcome ?? 'held_abandoned',
  );
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [result, setResult] = useState<TurnDiagnosticResult>(() =>
    evaluateGuardTurn({ ...initialPreset.input, foreignAddresses: 'stop' }, deptRules),
  );

  function loadPreset(presetId: string) {
    const preset = TURN_PRESETS.find((item) => item.id === presetId);
    if (!preset) {
      return;
    }
    setSelectedPresetId(preset.id);
    setOrigin(preset.input.origin);
    setRoute(preset.input.route);
    setAllowedLinkHosts(preset.input.allowedLinkHosts.join(', '));
    setAllowedEmails(preset.input.allowedEmails.join(', '));
    setDenyPatterns(preset.input.denyPatterns.join(', '));
    setToolResultJson(preset.input.toolResultJson);
    setVisitorQuestion(preset.input.visitorQuestion);
    setDraftAnswer(preset.input.draftAnswer);
    setVisitorOutcome(preset.input.visitorOutcome ?? 'held_open');
    const diag = evaluateGuardTurn({ ...preset.input, foreignAddresses }, deptRules);
    setResult(diag);
  }

  function handleModeSwitch(mode: ForeignAddresses) {
    setForeignAddresses(mode);
    const diag = evaluateGuardTurn(
      {
        origin,
        route,
        allowedLinkHosts: splitCsv(allowedLinkHosts),
        allowedEmails: splitCsv(allowedEmails),
        denyPatterns: splitCsv(denyPatterns),
        withholdPatterns: [],
        toolResultJson,
        visitorQuestion,
        draftAnswer,
        visitorOutcome,
        foreignAddresses: mode,
      },
      deptRules,
    );
    setResult(diag);
  }

  function handleRunAndLog(event: React.FormEvent) {
    event.preventDefault();
    const diag = evaluateGuardTurn(
      {
        origin,
        route,
        allowedLinkHosts: splitCsv(allowedLinkHosts),
        allowedEmails: splitCsv(allowedEmails),
        denyPatterns: splitCsv(denyPatterns),
        withholdPatterns: [],
        toolResultJson,
        visitorQuestion,
        draftAnswer,
        visitorOutcome,
        foreignAddresses,
      },
      deptRules,
    );
    setResult(diag);
    const preset = TURN_PRESETS.find((item) => item.id === selectedPresetId);
    onRecordEvent(diag, preset?.label);
  }

  function copyText(key: string, text: string) {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey(null), 1800);
  }

  const activeDept = result.opsEvent.departmentKey ? deptRules[result.opsEvent.departmentKey] : null;

  return (
    <section aria-label="Guard Simulator">
      <div className="preset-strip" role="group" aria-label="Realistic scenario presets">
        {TURN_PRESETS.map((preset) => (
          <button
            key={preset.id}
            id={`preset-${preset.id}`}
            type="button"
            className={`preset-btn ${selectedPresetId === preset.id ? 'selected' : ''}`}
            onClick={() => loadPreset(preset.id)}
            title={preset.description}
          >
            <span>{preset.label}</span>
            <span className="preset-tag">{preset.badge}</span>
          </button>
        ))}
      </div>

      <div className="two-col">
        <form className="panel" onSubmit={handleRunAndLog}>
          <div className="panel-head">
            <div>
              <h2 className="panel-title">Chat Turn &amp; Guard Policy</h2>
              <p className="panel-desc">
                Runs real <code>validateQuestion</code>, <code>checkToolResult</code>, and <code>validateAnswer</code> from{' '}
                <code>@tensorpass/aiconnect</code> (0.1.30).
              </p>
            </div>
          </div>

          <div className="mode-toggle-row" role="group" aria-label="foreignAddresses guard mode">
            <div className="mode-toggle-copy">
              <strong>foreignAddresses</strong>
              <span>Compare 0.1.29 blocking vs 0.1.30 plain-text mode (#1954)</span>
            </div>
            <div className="mode-segmented">
              <button
                id="mode-stop-btn"
                type="button"
                aria-pressed={foreignAddresses === 'stop'}
                className={`mode-seg-btn ${foreignAddresses === 'stop' ? 'active' : ''}`}
                onClick={() => handleModeSwitch('stop')}
              >
                stop (0.1.29)
              </button>
              <button
                id="mode-text-btn"
                type="button"
                aria-pressed={foreignAddresses === 'text'}
                className={`mode-seg-btn ${foreignAddresses === 'text' ? 'active' : ''}`}
                onClick={() => handleModeSwitch('text')}
              >
                text (0.1.30)
              </button>
            </div>
          </div>

          <div className="form-grid">
            <div className="field">
              <label htmlFor="sim-origin">
                Site Origin <span>location.origin</span>
              </label>
              <input
                id="sim-origin"
                className="input mono"
                value={origin}
                onChange={(e) => setOrigin(e.target.value)}
                placeholder="https://ask.azanakram.com"
              />
            </div>

            <div className="field">
              <label htmlFor="sim-route">
                Page Route <span>telemetry tag</span>
              </label>
              <input
                id="sim-route"
                className="input mono"
                value={route}
                onChange={(e) => setRoute(e.target.value)}
                placeholder="/support"
              />
            </div>
          </div>

          <div className="form-grid">
            <div className="field">
              <label htmlFor="sim-hosts">
                allowedLinkHosts <span>comma separated</span>
              </label>
              <input
                id="sim-hosts"
                className="input mono"
                value={allowedLinkHosts}
                onChange={(e) => setAllowedLinkHosts(e.target.value)}
                placeholder="azanakram.com, docs.example.com"
              />
            </div>

            <div className="field">
              <label htmlFor="sim-emails">
                allowedEmails <span>comma separated</span>
              </label>
              <input
                id="sim-emails"
                className="input mono"
                value={allowedEmails}
                onChange={(e) => setAllowedEmails(e.target.value)}
                placeholder="help@example.com"
              />
            </div>
          </div>

          <div className="form-grid">
            <div className="field">
              <label htmlFor="sim-deny">
                denyPatterns <span>internal names</span>
              </label>
              <input
                id="sim-deny"
                className="input mono"
                value={denyPatterns}
                onChange={(e) => setDenyPatterns(e.target.value)}
                placeholder="prod-db-eu-west, internal_ledger"
              />
            </div>

            <div className="field">
              <label htmlFor="sim-outcome">
                Visitor Behavior on Block <span>ops lifecycle</span>
              </label>
              <select
                id="sim-outcome"
                className="select"
                value={visitorOutcome}
                onChange={(e) => setVisitorOutcome(e.target.value as VisitorOutcome)}
              >
                <option value="held_abandoned">Abandoned chat after block</option>
                <option value="held_retried_failed">Retried and hit block again</option>
                <option value="held_retried_passed">Retried and succeeded</option>
                <option value="held_open">Held back (open triage)</option>
              </select>
            </div>
          </div>

          <div className="field">
            <label htmlFor="sim-tool">
              MCP Tool Result JSON <span>optional toolResults[0]</span>
            </label>
            <textarea
              id="sim-tool"
              className="textarea mono"
              value={toolResultJson}
              onChange={(e) => setToolResultJson(e.target.value)}
              placeholder='{"shops":[{"name":"Maison Lena","website":"www.maison-lena.example"}]}'
            />
          </div>

          <div className="field">
            <label htmlFor="sim-question">
              Visitor Question <span>stripped from ops logs</span>
            </label>
            <textarea
              id="sim-question"
              className="textarea"
              style={{ minHeight: 56 }}
              value={visitorQuestion}
              onChange={(e) => setVisitorQuestion(e.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="sim-answer">
              Model Draft Answer <span>checked before streaming completes</span>
            </label>
            <textarea
              id="sim-answer"
              className="textarea"
              value={draftAnswer}
              onChange={(e) => setDraftAnswer(e.target.value)}
            />
          </div>

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
            <button id="sim-run-btn" type="submit" className="btn-primary">
              Run Seal Check &amp; Log to Ops
            </button>
            <button id="sim-jump-ops" type="button" className="btn-secondary" onClick={onJumpToOps}>
              View All-Interactions Ops Ledger →
            </button>
          </div>
        </form>

        <div className="panel" aria-live="polite">
          <div className={`verdict-banner ${result.disarmedInTextMode ? 'is-disarmed' : result.sealed ? 'is-pass' : 'is-fail'}`}>
            <div>
              <h2 className="verdict-title">
                {result.disarmedInTextMode
                  ? 'KEPT AS TEXT (0.1.30) — Foreign Address Disarmed'
                  : result.sealed
                    ? 'SEALED — Guard Passed Cleanly'
                    : `BROKEN SEAL — Stopped at ${result.opsEvent.stage.toUpperCase()} Guard`}
              </h2>
              <p className="verdict-sub">
                {result.disarmedInTextMode
                  ? `Answer stays visible; ${result.disarmedReason}${result.disarmedHost ? ` (${result.disarmedHost})` : ''} is non-clickable plain text (images never load). In 0.1.29 stop mode this turn was blocked silently.`
                  : result.sealed
                    ? 'Every check cleared. Logged as PASSED (green) in your telemetry ledger.'
                    : `Reason: ${result.opsEvent.reason}${result.opsEvent.blockedHost ? ` (${result.opsEvent.blockedHost})` : ''} · Auto-routed to ${activeDept?.tag ?? '@ops'} (${activeDept?.channel ?? '#ai-ops'})`}
              </p>
            </div>
            <span className={`pill ${result.disarmedInTextMode ? 'disarmed' : result.opsEvent.status}`}>
              {result.disarmedInTextMode ? 'disarmed' : result.opsEvent.status.replace('_', ' ')}
            </span>
          </div>

          {foreignAddresses === 'stop' && !result.sealed && result.opsEvent.stage === 'answer'
            && (result.opsEvent.reason === 'link' || result.opsEvent.reason === 'email' || result.opsEvent.reason === 'image') ? (
              <div className="mode-diff-note">
                <strong>0.1.30 note:</strong> Switch <code>foreignAddresses</code> to <strong>text (0.1.30)</strong> above to see how chat modules now keep this answer visible instead of holding it back.
              </div>
          ) : null}

          <div className="lifecycle-track" aria-label="Turn lifecycle stages">
            {result.opsEvent.lifecycle.map((step) => (
              <div key={step.id} className="lifecycle-step">
                <div className="lifecycle-step-head">
                  <span>{step.label}</span>
                  <span className={`step-state ${step.state}`}>{step.state}</span>
                </div>
                <p>{step.summary}</p>
              </div>
            ))}
          </div>

          <div className="compare-grid">
            <div className="compare-box">
              <div className="compare-label">
                <span>What the Visitor Sees</span>
                <span>Safe UI</span>
              </div>
              <div className="visitor-bubble">{result.visitorSaw}</div>
              <p className="panel-desc" style={{ marginTop: 8 }}>
                {result.sealed
                  ? 'Clean answer rendered to visitor.'
                  : 'Visitor never sees internal host rules or guard reasons.'}
              </p>
            </div>

            <div className="compare-box">
              <div className="compare-label">
                <span>What Your Team Sees</span>
                <span>Zero PII</span>
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
                {activeDept ? (
                  <span className="dept-chip">
                    {activeDept.tag} · {activeDept.channel}
                  </span>
                ) : (
                  <span className="dept-chip">No alert needed</span>
                )}
                {result.opsEvent.blockedHost ? (
                  <span className="dept-chip">host: {result.opsEvent.blockedHost}</span>
                ) : null}
                <span className="dept-chip">{result.opsEvent.sessionId}</span>
              </div>
              <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary)' }}>
                {result.opsEvent.suggestedFix}
              </p>
            </div>
          </div>

          {result.opsEvent.configSnippet ? (
            <div style={{ marginBottom: 14 }}>
              <div className="compare-label" style={{ marginBottom: 4 }}>
                <span>Exact Config / Tool Fix</span>
                <button
                  id="sim-copy-fix"
                  type="button"
                  className="btn-secondary"
                  style={{ padding: '4px 9px', fontSize: 11.5 }}
                  onClick={() => copyText('fix', result.opsEvent.configSnippet ?? '')}
                >
                  {copiedKey === 'fix' ? 'Copied ✓' : 'Copy fix'}
                </button>
              </div>
              <pre className="code-block">{result.opsEvent.configSnippet}</pre>
            </div>
          ) : null}

          {result.consoleWarning ? (
            <div>
              <div className="compare-label" style={{ marginBottom: 4 }}>
                <span>Privacy-Safe Console / Telemetry Line (#1747 style)</span>
                <button
                  id="sim-copy-warn"
                  type="button"
                  className="btn-secondary"
                  style={{ padding: '4px 9px', fontSize: 11.5 }}
                  onClick={() => copyText('warn', result.consoleWarning ?? '')}
                >
                  {copiedKey === 'warn' ? 'Copied ✓' : 'Copy line'}
                </button>
              </div>
              <pre className="code-block">{result.consoleWarning}</pre>
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}
