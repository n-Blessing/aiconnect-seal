// MCP Tool Output Preflight tab: validates raw MCP JSON against all 5 TensorPass launch checks,
// including all 4 guard-parity edge cases found during our review of PR #1759, plus auto-repaired JSON.

import { useMemo, useState } from 'react';
import {
  MAX_MCP_RESULT_BYTES,
  MCP_PREFLIGHT_PRESETS,
  preflightMcpPayload,
} from '../lib/sealEngine';

export function McpPreflight() {
  const [selectedId, setSelectedId] = useState(MCP_PREFLIGHT_PRESETS[0].id);
  const [rawJson, setRawJson] = useState(MCP_PREFLIGHT_PRESETS[0].payload);
  const [denyPatterns, setDenyPatterns] = useState('internal_ledger, prod-db-eu-west');
  const [copiedRepair, setCopiedRepair] = useState(false);

  const report = useMemo(() => {
    const deny = denyPatterns.split(/[,\n]/).map((s) => s.trim()).filter(Boolean);
    return preflightMcpPayload(rawJson, { denyPatterns: deny });
  }, [rawJson, denyPatterns]);

  function loadPreset(id: string) {
    const preset = MCP_PREFLIGHT_PRESETS.find((item) => item.id === id);
    if (!preset) {
      return;
    }
    setSelectedId(preset.id);
    setRawJson(preset.payload);
  }

  function copyRepaired() {
    if (!report.repairedJson) {
      return;
    }
    navigator.clipboard?.writeText(report.repairedJson).catch(() => {});
    setCopiedRepair(true);
    window.setTimeout(() => setCopiedRepair(false), 1800);
  }

  return (
    <section aria-label="MCP Tool Output Preflight">
      <div className="preset-strip" role="group" aria-label="MCP preflight presets">
        {MCP_PREFLIGHT_PRESETS.map((preset) => (
          <button
            key={preset.id}
            id={`mcp-preset-${preset.id}`}
            type="button"
            className={`preset-btn ${selectedId === preset.id ? 'selected' : ''}`}
            onClick={() => loadPreset(preset.id)}
          >
            {preset.label}
          </button>
        ))}
      </div>

      <div className="release-note-bar" role="note">
        <span className="release-pill">v0.1.30</span>
        <span>
          Chat modules now use <code>foreignAddresses: &apos;text&apos;</code> (#1954), keeping unformatted addresses readable as plain text. Run this preflight when you want <strong>clickable</strong> verified links or use strict <code>stop</code> mode.
        </span>
      </div>

      <div className="checks-strip" aria-label="Five preflight gates">
        <div className="check-tile">
          <div className="check-tile-label">1. JSON Structure</div>
          <div className={`check-tile-value ${report.validJson ? 'pass' : 'fail'}`}>
            {report.validJson ? 'PASS' : 'INVALID JSON'}
          </div>
        </div>
        <div className="check-tile">
          <div className="check-tile-label">2. Guard-Parity Links</div>
          <div className={`check-tile-value ${report.heldAddresses.length === 0 ? 'pass' : 'fail'}`}>
            {report.heldAddresses.length === 0 ? 'PASS (0 held)' : `FAIL (${report.heldAddresses.length} held)`}
          </div>
        </div>
        <div className="check-tile">
          <div className="check-tile-label">3. Size Cap (20 KB)</div>
          <div className={`check-tile-value ${!report.exceedsMaxBytes ? 'pass' : 'fail'}`}>
            {report.byteLength.toLocaleString()} / {MAX_MCP_RESULT_BYTES.toLocaleString()} B
          </div>
        </div>
        <div className="check-tile">
          <div className="check-tile-label">4. Safe JS IDs</div>
          <div className={`check-tile-value ${report.longNumbers.length === 0 ? 'pass' : 'fail'}`}>
            {report.longNumbers.length === 0 ? 'PASS' : `FAIL (${report.longNumbers.length} rounded)`}
          </div>
        </div>
        <div className="check-tile">
          <div className="check-tile-label">5. Tool Leak Policy</div>
          <div className={`check-tile-value ${report.toolLeakVerdict.ok ? 'pass' : 'fail'}`}>
            {report.toolLeakVerdict.ok ? 'PASS' : `LEAK (${report.toolLeakVerdict.reason})`}
          </div>
        </div>
      </div>

      <div className="two-col">
        <div className="panel">
          <div className="panel-head">
            <div>
              <h2 className="panel-title">Raw MCP Tool Response</h2>
              <p className="panel-desc">
                Paste what your MCP tool returns before launch. Every finding is cross-verified against live{' '}
                <code>validateAnswer()</code>.
              </p>
            </div>
          </div>

          <div className="field">
            <label htmlFor="mcp-json-input">
              Tool JSON Payload <span>live check</span>
            </label>
            <textarea
              id="mcp-json-input"
              className="textarea mono"
              style={{ minHeight: 240 }}
              value={rawJson}
              onChange={(e) => setRawJson(e.target.value)}
            />
          </div>

          <div className="field" style={{ marginBottom: 0 }}>
            <label htmlFor="mcp-deny-input">
              Server denyPatterns <span>checked with checkToolResult()</span>
            </label>
            <input
              id="mcp-deny-input"
              className="input mono"
              value={denyPatterns}
              onChange={(e) => setDenyPatterns(e.target.value)}
            />
          </div>
        </div>

        <div className="panel" aria-live="polite">
          <div className={`verdict-banner ${report.sealed ? 'is-pass' : 'is-fail'}`}>
            <div>
              <h2 className="verdict-title">{report.sealed ? 'SEALED — Ready for Live Chat' : 'BROKEN SEAL — Preflight Caught Traps'}</h2>
              <p className="verdict-sub">{report.summary}</p>
            </div>
            <span className={`pill ${report.sealed ? 'passed' : 'held_back'}`}>
              {report.sealed ? 'SEALED' : 'FAIL'}
            </span>
          </div>

          {report.heldAddresses.length > 0 ? (
            <div style={{ marginBottom: 14 }}>
              <div className="compare-label" style={{ marginBottom: 8 }}>
                <span>Held Addresses &amp; PR #1759 Parity Catches</span>
                <span>{report.heldAddresses.length} found</span>
              </div>
              {report.heldAddresses.map((finding, index) => (
                <div key={`${finding.field}-${index}`} className="finding-card">
                  <div className="finding-head">
                    <code style={{ fontFamily: 'var(--font-mono)', fontSize: 12.5 }}>{JSON.stringify(finding.field)}</code>
                    <span className="dept-chip">{finding.kind}</span>
                  </div>
                  <p style={{ margin: '0 0 6px', fontSize: 12.5, color: 'var(--text-secondary)' }}>
                    {finding.reason}
                  </p>
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: 11.5, color: 'var(--text-muted)' }}>
                    {finding.write ? (
                      <>
                        Write: <strong style={{ color: 'var(--pass)' }}>{finding.write}</strong>{' '}
                        {finding.guardAcceptsSuggestion ? '· Verified with validateAnswer() ✓' : ''}
                      </>
                    ) : (
                      <strong style={{ color: 'var(--fail)' }}>
                        No automatic rewrite safe: fix invalid host/port at the data source.
                      </strong>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : null}

          {report.longNumbers.length > 0 ? (
            <div className="finding-card">
              <div className="finding-head">
                <strong>Unsafe JavaScript Integers Detected</strong>
                <span className="dept-chip">longNumbers</span>
              </div>
              <p style={{ margin: 0, fontSize: 12.5, color: 'var(--text-secondary)' }}>
                <code>{report.longNumbers.join(', ')}</code> exceeds <code>Number.MAX_SAFE_INTEGER</code> and silently rounds in JS. Return IDs as strings instead.
              </p>
            </div>
          ) : null}

          {!report.toolLeakVerdict.ok ? (
            <div className="finding-card">
              <div className="finding-head">
                <strong>Server-Side Policy Match</strong>
                <span className="dept-chip">{report.toolLeakVerdict.reason}</span>
              </div>
              <p style={{ margin: 0, fontSize: 12.5, color: 'var(--text-secondary)' }}>
                <code>checkToolResult()</code> matched <code>{report.toolLeakVerdict.detail ?? 'policy pattern'}</code>. Filter this on the MCP server before responding.
              </p>
            </div>
          ) : null}

          {report.repairedJson ? (
            <div>
              <div className="compare-label" style={{ marginBottom: 4 }}>
                <span>Auto-Repaired Guard-Safe JSON</span>
                <button
                  id="mcp-copy-repaired"
                  type="button"
                  className="btn-secondary"
                  style={{ padding: '4px 9px', fontSize: 11.5 }}
                  onClick={copyRepaired}
                >
                  {copiedRepair ? 'Copied ✓' : 'Copy fixed JSON'}
                </button>
              </div>
              <pre className="code-block" style={{ maxHeight: 240 }}>{report.repairedJson}</pre>
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}
