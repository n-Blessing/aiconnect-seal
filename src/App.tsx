import { useEffect, useMemo, useState } from 'react';
import { GuardSimulator } from './components/GuardSimulator';
import { LiveChatAssistant } from './components/LiveChatAssistant';
import { McpPreflight } from './components/McpPreflight';
import { OpsDashboard } from './components/OpsDashboard';
import {
  DEFAULT_DEPARTMENT_RULES,
  buildSeedOpsEvents,
  type DepartmentKey,
  type DepartmentRule,
  type InteractionStatus,
  type OpsEvent,
  type TurnDiagnosticResult,
} from './lib/sealEngine';

type TabKey = 'simulator' | 'ops' | 'preflight' | 'chat';

const STORAGE_EVENTS_KEY = 'aiconnect-seal.events.v1';
const STORAGE_RULES_KEY = 'aiconnect-seal.deptRules.v1';
const STORAGE_THEME_KEY = 'aiconnect-seal.theme.v1';

function loadSavedRules(): Record<DepartmentKey, DepartmentRule> {
  try {
    const raw = localStorage.getItem(STORAGE_RULES_KEY);
    if (!raw) {
      return DEFAULT_DEPARTMENT_RULES;
    }
    return { ...DEFAULT_DEPARTMENT_RULES, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_DEPARTMENT_RULES;
  }
}

function loadSavedEvents(rules: Record<DepartmentKey, DepartmentRule>): OpsEvent[] {
  try {
    const raw = localStorage.getItem(STORAGE_EVENTS_KEY);
    if (!raw) {
      return buildSeedOpsEvents(rules);
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : buildSeedOpsEvents(rules);
  } catch {
    return buildSeedOpsEvents(rules);
  }
}

export function App() {
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    try {
      return localStorage.getItem(STORAGE_THEME_KEY) === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });
  const [activeTab, setActiveTab] = useState<TabKey>('simulator');
  const [deptRules, setDeptRules] = useState<Record<DepartmentKey, DepartmentRule>>(loadSavedRules);
  const [events, setEvents] = useState<OpsEvent[]>(() => loadSavedEvents(loadSavedRules()));
  const [toast, setToast] = useState<{ title: string; detail: string; isPass: boolean } | null>(null);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem(STORAGE_THEME_KEY, theme);
    } catch {
      // Ignore storage quota / privacy mode errors.
    }
  }, [theme]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_EVENTS_KEY, JSON.stringify(events.slice(0, 120)));
    } catch {
      // Ignore storage errors.
    }
  }, [events]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_RULES_KEY, JSON.stringify(deptRules));
    } catch {
      // Ignore storage errors.
    }
  }, [deptRules]);

  const counts = useMemo(() => {
    let passed = 0;
    let held = 0;
    let attention = 0;
    let resolved = 0;
    for (const ev of events) {
      if (ev.status === 'passed') {
        passed += 1;
      } else if (ev.status === 'resolved') {
        resolved += 1;
      } else if (ev.status === 'abandoned' || ev.status === 'retried_passed') {
        attention += 1;
      } else {
        held += 1;
      }
    }
    return { total: events.length, passed, held, attention, resolved };
  }, [events]);

  function handleRecordEvent(result: TurnDiagnosticResult, presetName?: string) {
    const stamped: OpsEvent = {
      ...result.opsEvent,
      presetName,
    };
    setEvents((prev) => [stamped, ...prev].slice(0, 120));
    const dept = stamped.departmentKey ? deptRules[stamped.departmentKey] : null;
    setToast({
      isPass: result.sealed,
      title: result.sealed
        ? 'Logged PASSED turn to Ops Ledger'
        : `Alert fired → ${dept?.tag ?? '@ops'} (${dept?.channel ?? '#ai-ops'})`,
      detail: result.sealed
        ? `${stamped.originHost}${stamped.route} cleared all guards (${stamped.sessionId}).`
        : `${stamped.stage} stop (${stamped.reason}${stamped.blockedHost ? `: ${stamped.blockedHost}` : ''}) recorded with zero PII.`,
    });
    window.setTimeout(() => setToast(null), 4200);
  }

  function handleUpdateStatus(id: string, status: InteractionStatus) {
    setEvents((prev) => prev.map((ev) => (ev.id === id ? { ...ev, status } : ev)));
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark" aria-hidden="true">
            <svg width="24" height="24" viewBox="0 0 64 64">
              <circle cx="32" cy="32" r="24" fill="var(--seal)" />
              <circle cx="32" cy="32" r="18.5" fill="none" stroke="#F6F1E7" strokeWidth="2" strokeDasharray="3.5 2.5" opacity="0.78" />
              <path d="M24 32.5L29.5 38L40 26.5" fill="none" stroke="#F6F1E7" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
          <div>
            <div className="brand-title">
              <span>aiconnect</span>
              <span className="serif-accent">seal</span>
            </div>
            <p className="brand-sub">Guard Ops Ledger &amp; MCP Preflight for @tensorpass/aiconnect</p>
          </div>
        </div>

        <div className="topbar-right">
          <div className="telemetry-strip" aria-label="Live interaction summary">
            <span className="telemetry-item">
              <span className="dot pass" /> <strong>{counts.passed}</strong> pass
            </span>
            <span className="telemetry-item">
              <span className="dot fail" /> <strong>{counts.held}</strong> held
            </span>
            <span className="telemetry-item">
              <span className="dot warn" /> <strong>{counts.attention}</strong> retry/drop
            </span>
            <span className="telemetry-item">
              <span className="dot resolved" /> <strong>{counts.resolved}</strong> fixed
            </span>
          </div>

          <button
            id="theme-toggle-btn"
            type="button"
            className="icon-btn"
            onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
          >
            {theme === 'dark' ? 'Light Paper' : 'Dark Obsidian'}
          </button>

          <a
            id="github-repo-link"
            className="icon-btn"
            href="https://github.com/n-Blessing/aiconnect-seal"
            target="_blank"
            rel="noopener noreferrer"
          >
            GitHub ↗
          </a>
        </div>
      </header>

      <div className="intro-strip">
        <div className="intro-copy">
          <h1>
            See why a chat guard stopped, <em>without leaking</em> a visitor&apos;s prompt.
          </h1>
          <p>
            Test turns against TensorPass&apos;s real browser guards, catch malformed MCP tool fields before launch, and route every pass, block, retry, and abandonment to the right team with zero PII.
          </p>
        </div>
        <div className="sdk-meta">
          <div className="sdk-badge-live">v0.1.30 · #1954 ready</div>
          <div>@tensorpass/aiconnect 0.1.30</div>
          <div>@tensorpass/aiconnect-elements 0.1.30</div>
          <div>Built by Blessing Namara</div>
        </div>
      </div>

      <nav className="tab-bar" role="tablist" aria-label="Workspace sections">
        <button
          id="tab-simulator"
          role="tab"
          aria-selected={activeTab === 'simulator'}
          type="button"
          className={`tab-btn ${activeTab === 'simulator' ? 'active' : ''}`}
          onClick={() => setActiveTab('simulator')}
        >
          <span>Guard Simulator</span>
        </button>

        <button
          id="tab-ops"
          role="tab"
          aria-selected={activeTab === 'ops'}
          type="button"
          className={`tab-btn ${activeTab === 'ops' ? 'active' : ''}`}
          onClick={() => setActiveTab('ops')}
        >
          <span>All-Interactions Ops</span>
          <span className="tab-count">{counts.total}</span>
        </button>

        <button
          id="tab-preflight"
          role="tab"
          aria-selected={activeTab === 'preflight'}
          type="button"
          className={`tab-btn ${activeTab === 'preflight' ? 'active' : ''}`}
          onClick={() => setActiveTab('preflight')}
        >
          <span>MCP Preflight</span>
        </button>

        <button
          id="tab-chat"
          role="tab"
          aria-selected={activeTab === 'chat'}
          type="button"
          className={`tab-btn ${activeTab === 'chat' ? 'active' : ''}`}
          onClick={() => setActiveTab('chat')}
        >
          <span>Live &lt;aiconnect-chat&gt;</span>
        </button>
      </nav>

      <main>
        {activeTab === 'simulator' ? (
          <GuardSimulator
            deptRules={deptRules}
            onRecordEvent={handleRecordEvent}
            onJumpToOps={() => setActiveTab('ops')}
          />
        ) : null}

        {activeTab === 'ops' ? (
          <OpsDashboard
            events={events}
            deptRules={deptRules}
            onUpdateStatus={handleUpdateStatus}
            onUpdateDeptRules={setDeptRules}
            onResetSeed={() => setEvents(buildSeedOpsEvents(deptRules))}
            onClearAll={() => setEvents([])}
          />
        ) : null}

        {activeTab === 'preflight' ? <McpPreflight /> : null}

        {activeTab === 'chat' ? (
          <LiveChatAssistant
            events={events}
            deptRules={deptRules}
            onRecordEvent={handleRecordEvent}
          />
        ) : null}
      </main>

      <footer className="footer">
        <div>
          <strong>aiconnect-seal</strong> · Apache 2.0 · Owned by{' '}
          <a href="https://n-blessing.github.io/" target="_blank" rel="noopener noreferrer">
            Blessing Namara
          </a>
        </div>
        <div>
          Built on{' '}
          <a href="https://github.com/tensorpass/aiconnect" target="_blank" rel="noopener noreferrer">
            tensorpass/aiconnect
          </a>{' '}
          · Zero backend · Zero visitor PII stored
        </div>
      </footer>

      {toast ? (
        <div className="toast" role="status" aria-live="polite">
          <span className={`dot ${toast.isPass ? 'pass' : 'fail'}`} style={{ marginTop: 6, flexShrink: 0 }} />
          <div>
            <div style={{ fontWeight: 600, fontSize: 13 }}>{toast.title}</div>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>{toast.detail}</div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export default App;
