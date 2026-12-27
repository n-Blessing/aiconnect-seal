// All-Interactions Ops Dashboard: logs every Passed, Held Back, Abandoned, Retried, and Resolved turn with
// stage-by-stage trace, customizable department routing tags, and zero-PII webhook/Slack/GitHub alert export.

import { useMemo, useState } from 'react';
import {
  formatAlertPayload,
  type DepartmentKey,
  type DepartmentRule,
  type InteractionStatus,
  type OpsEvent,
} from '../lib/sealEngine';

interface OpsDashboardProps {
  events: OpsEvent[];
  deptRules: Record<DepartmentKey, DepartmentRule>;
  onUpdateStatus: (id: string, status: InteractionStatus) => void;
  onUpdateDeptRules: (rules: Record<DepartmentKey, DepartmentRule>) => void;
  onResetSeed: () => void;
  onClearAll: () => void;
}

const STATUS_FILTERS: Array<{ key: 'all' | InteractionStatus; label: string }> = [
  { key: 'all', label: 'All Interactions' },
  { key: 'passed', label: 'Passed' },
  { key: 'held_back', label: 'Held Back' },
  { key: 'abandoned', label: 'Abandoned' },
  { key: 'retried_failed', label: 'Retried (Failed)' },
  { key: 'retried_passed', label: 'Retried (Passed)' },
  { key: 'resolved', label: 'Resolved' },
];

function formatTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function OpsDashboard({
  events,
  deptRules,
  onUpdateStatus,
  onUpdateDeptRules,
  onResetSeed,
  onClearAll,
}: OpsDashboardProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | InteractionStatus>('all');
  const [deptFilter, setDeptFilter] = useState<'all' | DepartmentKey>('all');
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(events[0]?.id ?? null);
  const [alertFormat, setAlertFormat] = useState<'webhook' | 'slack' | 'github'>('webhook');
  const [showRoutingConfig, setShowRoutingConfig] = useState(false);
  const [copied, setCopied] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return events.filter((event) => {
      if (statusFilter !== 'all' && event.status !== statusFilter) {
        return false;
      }
      if (deptFilter !== 'all' && event.departmentKey !== deptFilter) {
        return false;
      }
      if (!q) {
        return true;
      }
      const haystack = [
        event.route,
        event.originHost,
        event.sessionId,
        event.reason,
        event.blockedHost ?? '',
        event.departmentTag ?? '',
        event.presetName ?? '',
      ].join(' ').toLowerCase();
      return haystack.includes(q);
    });
  }, [events, statusFilter, deptFilter, query]);

  const activeEvent = filtered.find((e) => e.id === selectedId) ?? filtered[0] ?? null;

  const alertPayload = useMemo(
    () => (activeEvent ? formatAlertPayload(activeEvent, alertFormat, deptRules) : ''),
    [activeEvent, alertFormat, deptRules],
  );

  function handleRuleChange(key: DepartmentKey, field: 'tag' | 'channel', value: string) {
    onUpdateDeptRules({
      ...deptRules,
      [key]: { ...deptRules[key], [field]: value },
    });
  }

  function handleCopyAlert() {
    if (!alertPayload) {
      return;
    }
    navigator.clipboard?.writeText(alertPayload).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  }

  return (
    <section aria-label="All-Interactions Guard Ops Dashboard">
      <div className="panel" style={{ marginBottom: 16 }}>
        <div className="filter-bar">
          <div className="filter-pills" role="group" aria-label="Filter by status">
            {STATUS_FILTERS.map((f) => (
              <button
                key={f.key}
                id={`ops-filter-status-${f.key}`}
                type="button"
                className={`btn-secondary ${statusFilter === f.key ? 'active' : ''}`}
                onClick={() => setStatusFilter(f.key)}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              id="ops-toggle-routing"
              type="button"
              className={`btn-secondary ${showRoutingConfig ? 'active' : ''}`}
              onClick={() => setShowRoutingConfig((prev) => !prev)}
            >
              {showRoutingConfig ? 'Hide Department Rules' : 'Customize Tags & Channels'}
            </button>
            <button id="ops-reset-seed" type="button" className="btn-secondary" onClick={onResetSeed}>
              Reset Samples
            </button>
            <button id="ops-clear-all" type="button" className="btn-secondary" onClick={onClearAll}>
              Clear Log
            </button>
          </div>
        </div>

        <div className="filter-bar" style={{ marginBottom: showRoutingConfig ? 14 : 0 }}>
          <div className="filter-pills" role="group" aria-label="Filter by department tag">
            <button
              id="ops-dept-all"
              type="button"
              className={`btn-secondary ${deptFilter === 'all' ? 'active' : ''}`}
              onClick={() => setDeptFilter('all')}
            >
              All Teams
            </button>
            {(Object.values(deptRules) as DepartmentRule[]).map((rule) => (
              <button
                key={rule.key}
                id={`ops-dept-${rule.key}`}
                type="button"
                className={`btn-secondary ${deptFilter === rule.key ? 'active' : ''}`}
                onClick={() => setDeptFilter(rule.key)}
              >
                {rule.tag}
              </button>
            ))}
          </div>

          <input
            id="ops-search"
            className="input mono"
            style={{ maxWidth: 280 }}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter route, host, session..."
            aria-label="Filter ops events"
          />
        </div>

        {showRoutingConfig ? (
          <div
            style={{
              marginTop: 12,
              paddingTop: 14,
              borderTop: '1px solid var(--border)',
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))',
              gap: 12,
            }}
          >
            {(Object.values(deptRules) as DepartmentRule[]).map((rule) => (
              <div key={rule.key} className="compare-box" style={{ padding: 12 }}>
                <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 4 }}>{rule.label}</div>
                <p className="panel-desc" style={{ margin: '0 0 8px' }}>
                  {rule.description}
                </p>
                <div className="field" style={{ marginBottom: 8 }}>
                  <label htmlFor={`rule-tag-${rule.key}`}>Department Tag</label>
                  <input
                    id={`rule-tag-${rule.key}`}
                    className="input mono"
                    value={rule.tag}
                    onChange={(e) => handleRuleChange(rule.key, 'tag', e.target.value)}
                  />
                </div>
                <div className="field" style={{ marginBottom: 0 }}>
                  <label htmlFor={`rule-chan-${rule.key}`}>Alert Channel</label>
                  <input
                    id={`rule-chan-${rule.key}`}
                    className="input mono"
                    value={rule.channel}
                    onChange={(e) => handleRuleChange(rule.key, 'channel', e.target.value)}
                  />
                </div>
              </div>
            ))}
          </div>
        ) : null}
      </div>

      <div className="ops-grid">
        <div className="panel">
          <div className="panel-head">
            <div>
              <h2 className="panel-title">All-Interactions Ledger ({filtered.length})</h2>
              <p className="panel-desc">
                Persisted locally in your browser so engineers see every pass, block, retry, and abandonment when they come online.
              </p>
            </div>
          </div>

          {filtered.length === 0 ? (
            <p className="panel-desc" style={{ padding: '18px 0' }}>
              No interactions match this filter. Run a check in Guard Simulator or click Reset Samples.
            </p>
          ) : (
            <div className="event-list">
              {filtered.map((event) => {
                const liveTag = event.departmentKey ? deptRules[event.departmentKey].tag : null;
                return (
                  <button
                    key={event.id}
                    id={`ops-row-${event.id}`}
                    type="button"
                    className={`event-row ${activeEvent?.id === event.id ? 'selected' : ''}`}
                    onClick={() => setSelectedId(event.id)}
                  >
                    <div className="event-row-top">
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <span className={`pill ${event.status}`}>{event.status.replace('_', ' ')}</span>
                        <span style={{ fontWeight: 600, fontSize: 13.5 }}>
                          {event.stage === 'none'
                            ? 'Guard Passed'
                            : `${event.stage} stop · ${event.reason}`}
                        </span>
                      </div>
                      {liveTag ? <span className="dept-chip">{liveTag}</span> : <span className="dept-chip">clean</span>}
                    </div>

                    <div className="event-row-meta">
                      <span>{formatTime(event.timestamp)}</span>
                      <span>{event.originHost}{event.route}</span>
                      <span>{event.sessionId}</span>
                      {event.blockedHost ? <span>host: {event.blockedHost}</span> : null}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="panel">
          {activeEvent ? (
            <>
              <div className="panel-head">
                <div>
                  <h2 className="panel-title">Interaction Trace &amp; Privacy-Safe Alert</h2>
                  <p className="panel-desc">
                    {activeEvent.originHost}{activeEvent.route} · {activeEvent.sessionId} · {formatTime(activeEvent.timestamp)}
                  </p>
                </div>

                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {activeEvent.status !== 'resolved' && activeEvent.status !== 'passed' ? (
                    <button
                      id="ops-mark-resolved"
                      type="button"
                      className="btn-primary"
                      style={{ padding: '6px 12px', fontSize: 12.5 }}
                      onClick={() => onUpdateStatus(activeEvent.id, 'resolved')}
                    >
                      Mark Resolved ✓
                    </button>
                  ) : null}
                  {activeEvent.status === 'resolved' ? (
                    <button
                      id="ops-reopen"
                      type="button"
                      className="btn-secondary"
                      onClick={() => onUpdateStatus(activeEvent.id, 'held_back')}
                    >
                      Reopen
                    </button>
                  ) : null}
                </div>
              </div>

              <div className="privacy-callout">
                <span>
                  <strong>Zero-PII Verified:</strong> Raw visitor questions, personal emails, and full URL paths/query strings are never stored. Only anonymized session ID, route, guard stage/reason, and blocked hostname are recorded.
                </span>
              </div>

              <div className="lifecycle-track" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
                {activeEvent.lifecycle.map((step) => (
                  <div key={step.id} className="lifecycle-step">
                    <div className="lifecycle-step-head">
                      <span>{step.label}</span>
                      <span className={`step-state ${step.state}`}>{step.state}</span>
                    </div>
                    <p>{step.summary}</p>
                  </div>
                ))}
              </div>

              <div className="compare-box" style={{ marginBottom: 14 }}>
                <div className="compare-label">
                  <span>Diagnosis &amp; Routing</span>
                  <span>
                    {activeEvent.departmentKey
                      ? `${deptRules[activeEvent.departmentKey].tag} → ${deptRules[activeEvent.departmentKey].channel}`
                      : 'No escalation'}
                  </span>
                </div>
                <p style={{ margin: 0, fontSize: 13 }}>{activeEvent.suggestedFix}</p>
                {activeEvent.configSnippet ? <pre className="code-block">{activeEvent.configSnippet}</pre> : null}
              </div>

              <div>
                <div className="filter-bar" style={{ marginBottom: 8 }}>
                  <div className="filter-pills">
                    {(['webhook', 'slack', 'github'] as const).map((fmt) => (
                      <button
                        key={fmt}
                        id={`ops-alert-fmt-${fmt}`}
                        type="button"
                        className={`btn-secondary ${alertFormat === fmt ? 'active' : ''}`}
                        onClick={() => setAlertFormat(fmt)}
                      >
                        {fmt === 'webhook' ? 'Webhook JSON' : fmt === 'slack' ? 'Slack Alert' : 'GitHub Issue'}
                      </button>
                    ))}
                  </div>
                  <button
                    id="ops-copy-alert"
                    type="button"
                    className="btn-secondary"
                    onClick={handleCopyAlert}
                  >
                    {copied ? 'Copied Alert ✓' : 'Copy Alert Payload'}
                  </button>
                </div>
                <pre className="code-block" style={{ maxHeight: 260 }}>{alertPayload}</pre>
              </div>
            </>
          ) : (
            <p className="panel-desc">Select an interaction on the left to inspect its full stage trace and alert payload.</p>
          )}
        </div>
      </div>
    </section>
  );
}
