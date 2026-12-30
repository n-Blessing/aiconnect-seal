// Live AI Connect Assistant tab: mounts the real <aiconnect-chat variant="inline"> Web Component
// wired to client-side Seal tools + safe DOM renderToolResults cards (document.createElement + textContent only).

import { useEffect, useRef, useState } from 'react';
import {
  evaluateGuardTurn,
  preflightMcpPayload,
  type DepartmentKey,
  type DepartmentRule,
  type OpsEvent,
  type TurnDiagnosticResult,
} from '../lib/sealEngine';

interface LiveChatAssistantProps {
  events: OpsEvent[];
  deptRules: Record<DepartmentKey, DepartmentRule>;
  onRecordEvent: (result: TurnDiagnosticResult, presetName?: string) => void;
}

interface ToolCallEntry {
  name?: string;
  result?: string;
}

interface AiConnectTurn {
  tools?: ToolCallEntry[];
}

interface AiConnectChatElement extends HTMLElement {
  tools?: {
    listTools: () => Promise<Array<{
      name: string;
      description: string;
      annotations?: { readOnlyHint?: boolean };
      inputSchema: Record<string, unknown>;
    }>>;
    callTool: (name: string, args: Record<string, unknown>) => Promise<string>;
  };
  renderToolResults?: (turn: AiConnectTurn) => HTMLElement | null;
}

const SEAL_TOOL_DEFINITIONS = [
  {
    name: 'inspect_guard_turn',
    description: 'Check a site origin, allowedLinkHosts, optional MCP tool JSON, question, and draft answer against @tensorpass/aiconnect guards and log a privacy-safe event.',
    annotations: { readOnlyHint: true },
    inputSchema: {
      type: 'object',
      required: ['origin', 'draftAnswer'],
      properties: {
        origin: { type: 'string', maxLength: 200, description: 'Site origin such as https://ask.azanakram.com' },
        route: { type: 'string', maxLength: 120, description: 'Page path such as /support' },
        allowedLinkHosts: {
          type: 'array',
          maxItems: 20,
          items: { type: 'string', maxLength: 120 },
          description: 'Allowed external hostnames',
        },
        toolResultJson: { type: 'string', maxLength: 10000, description: 'Optional raw MCP tool JSON result' },
        visitorQuestion: { type: 'string', maxLength: 2000, description: 'Sample visitor question' },
        draftAnswer: { type: 'string', maxLength: 4000, description: 'Model answer to verify against answerGuard' },
      },
    },
  },
  {
    name: 'preflight_mcp_output',
    description: 'Run the 5 aiconnect-seal preflight checks on an MCP tool JSON response, catching bare www., padded emails, mailto queries, lone strings, unsafe integers, and 20 KB limits.',
    annotations: { readOnlyHint: true },
    inputSchema: {
      type: 'object',
      required: ['payloadJson'],
      properties: {
        payloadJson: { type: 'string', maxLength: 25000, description: 'Raw JSON string returned by an MCP tool' },
      },
    },
  },
  {
    name: 'list_ops_incidents',
    description: 'Return recent privacy-safe Guard Ops ledger entries filtered by status or department tag.',
    annotations: { readOnlyHint: true },
    inputSchema: {
      type: 'object',
      properties: {
        status: {
          type: 'string',
          enum: ['all', 'passed', 'held_back', 'abandoned', 'retried_failed', 'retried_passed', 'resolved'],
          description: 'Optional status filter',
        },
      },
    },
  },
];

// Renders Seal Pass/Fail cards inside <aiconnect-chat> using only safe DOM nodes and textContent (zero innerHTML).
function renderSealCards(turn: AiConnectTurn): HTMLElement | null {
  const toolCalls = (turn.tools ?? []).filter((entry) => typeof entry.result === 'string');
  if (toolCalls.length === 0) {
    return null;
  }
  const container = document.createElement('div');
  for (const call of toolCalls) {
    let parsed: Record<string, unknown> | null = null;
    try {
      const val = JSON.parse(call.result ?? '');
      if (typeof val === 'object' && val !== null) {
        parsed = val as Record<string, unknown>;
      }
    } catch {
      continue;
    }
    if (!parsed) {
      continue;
    }
    const card = document.createElement('div');
    card.className = 'seal-tool-card';

    const head = document.createElement('div');
    head.className = 'seal-tool-card-head';

    const title = document.createElement('span');
    title.textContent = call.name ? `Seal Tool: ${call.name}` : 'Seal Diagnostic';

    const badge = document.createElement('span');
    const isPass = parsed.sealed === true || parsed.status === 'passed';
    badge.className = `seal-tool-card-badge ${isPass ? 'pass' : 'fail'}`;
    badge.textContent = isPass ? 'SEALED' : 'CHECK';

    head.appendChild(title);
    head.appendChild(badge);
    card.appendChild(head);

    const body = document.createElement('div');
    const summaryText = typeof parsed.summary === 'string'
      ? parsed.summary
      : typeof parsed.suggestedFix === 'string'
        ? parsed.suggestedFix
        : `Events returned: ${String(parsed.count ?? 0)}`;
    body.textContent = summaryText;
    card.appendChild(body);

    container.appendChild(card);
  }
  return container.childElementCount > 0 ? container : null;
}

export function LiveChatAssistant({ events, deptRules, onRecordEvent }: LiveChatAssistantProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const eventsRef = useRef(events);
  const deptRulesRef = useRef(deptRules);
  const recordRef = useRef(onRecordEvent);
  const [directOutput, setDirectOutput] = useState<string>('');
  const [elementDefined, setElementDefined] = useState<boolean>(
    () => typeof customElements !== 'undefined' && Boolean(customElements.get('aiconnect-chat')),
  );

  useEffect(() => {
    eventsRef.current = events;
    deptRulesRef.current = deptRules;
    recordRef.current = onRecordEvent;
  }, [events, deptRules, onRecordEvent]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) {
      return;
    }
    const chatEl = document.createElement('aiconnect-chat') as AiConnectChatElement;
    chatEl.setAttribute('variant', 'inline');
    chatEl.setAttribute('heading', 'aiconnect-seal Assistant');
    chatEl.setAttribute('intro', 'Ask about guard blocks, MCP preflight traps, or open incidents in your ledger.');
    chatEl.setAttribute(
      'system',
      'You are the aiconnect-seal diagnostic assistant. Always call the local tools inspect_guard_turn, preflight_mcp_output, or list_ops_incidents before answering. Explain guard rules and exact config fixes concisely.',
    );
    chatEl.setAttribute(
      'suggestions',
      JSON.stringify([
        'List my open guard incidents',
        'Why did ask.azanakram.com block https://azanakram.com/contact?',
        'Preflight {"website":"www.maison-lena.example","email":" hello@shop.example "}',
      ]),
    );

    chatEl.tools = {
      listTools: async () => SEAL_TOOL_DEFINITIONS,
      callTool: async (name, args) => {
        if (name === 'inspect_guard_turn') {
          const diag = evaluateGuardTurn(
            {
              origin: String(args.origin ?? 'https://example.com'),
              route: String(args.route ?? '/'),
              allowedLinkHosts: Array.isArray(args.allowedLinkHosts) ? args.allowedLinkHosts.map(String) : [],
              allowedEmails: [],
              denyPatterns: [],
              withholdPatterns: [],
              toolResultJson: String(args.toolResultJson ?? ''),
              visitorQuestion: String(args.visitorQuestion ?? 'Check this turn'),
              draftAnswer: String(args.draftAnswer ?? ''),
            },
            deptRulesRef.current,
          );
          recordRef.current(diag, 'Live Chat Tool Check');
          return JSON.stringify({
            sealed: diag.sealed,
            stage: diag.opsEvent.stage,
            reason: diag.opsEvent.reason,
            blockedHost: diag.opsEvent.blockedHost,
            departmentTag: diag.opsEvent.departmentTag,
            suggestedFix: diag.opsEvent.suggestedFix,
            configSnippet: diag.opsEvent.configSnippet,
          });
        }
        if (name === 'preflight_mcp_output') {
          const report = preflightMcpPayload(String(args.payloadJson ?? ''));
          return JSON.stringify({
            sealed: report.sealed,
            summary: report.summary,
            heldAddresses: report.heldAddresses.map(({ field, kind, write }) => ({ field, kind, write })),
            longNumbers: report.longNumbers,
            byteLength: report.byteLength,
          });
        }
        if (name === 'list_ops_incidents') {
          const wanted = String(args.status ?? 'all');
          const matches = wanted === 'all'
            ? eventsRef.current
            : eventsRef.current.filter((e) => e.status === wanted);
          return JSON.stringify({
            count: matches.length,
            incidents: matches.slice(0, 10).map((e) => ({
              status: e.status,
              stage: e.stage,
              reason: e.reason,
              route: e.route,
              blockedHost: e.blockedHost,
              departmentTag: e.departmentTag,
              timestamp: e.timestamp,
            })),
          });
        }
        throw new Error(`Unknown tool: ${name}`);
      },
    };
    chatEl.renderToolResults = renderSealCards;

    host.replaceChildren(chatEl);

    if (typeof customElements !== 'undefined') {
      customElements.whenDefined('aiconnect-chat').then(() => setElementDefined(true));
    }

    return () => {
      host.replaceChildren();
    };
  }, []);

  function runLocalToolSmokeTest() {
    const sample = preflightMcpPayload(
      JSON.stringify({
        shops: [{ name: 'Maison Lena', website: 'www.maison-lena.example', email: ' hello@maison-lena.example ' }],
      }),
    );
    setDirectOutput(
      JSON.stringify(
        {
          tool: 'preflight_mcp_output',
          sealed: sample.sealed,
          summary: sample.summary,
          heldAddresses: sample.heldAddresses.map(({ field, kind, write, guardAcceptsSuggestion }) => ({
            field,
            kind,
            write,
            guardAcceptsSuggestion,
          })),
        },
        null,
        2,
      ),
    );
  }

  return (
    <section aria-label="Live AI Connect Chat Widget" className="two-col">
      <div className="panel">
        <div className="panel-head">
          <div>
            <h2 className="panel-title">Live &lt;aiconnect-chat&gt; Web Component</h2>
            <p className="panel-desc">
              Real <code>@tensorpass/aiconnect-elements@0.1.30</code> inline chat wired to 3 client-side Seal tools and safe DOM{' '}
              <code>renderToolResults</code> cards.
            </p>
          </div>
          <span className={`pill ${elementDefined ? 'passed' : 'abandoned'}`}>
            {elementDefined ? 'SDK Loaded' : 'Loading SDK'}
          </span>
        </div>

        <div className="chat-host-wrap" ref={hostRef} id="aiconnect-chat-mount" />
      </div>

      <div className="panel">
        <div className="panel-head">
          <div>
            <h2 className="panel-title">Registered Client-Side Tools ({SEAL_TOOL_DEFINITIONS.length})</h2>
            <p className="panel-desc">
              Works immediately with AI Wallet (or OpenRouter sign-in) on static GitHub Pages without a backend server.
            </p>
          </div>
        </div>

        {SEAL_TOOL_DEFINITIONS.map((tool) => (
          <div key={tool.name} className="finding-card">
            <div className="finding-head">
              <code style={{ fontFamily: 'var(--font-mono)', fontWeight: 600 }}>{tool.name}</code>
              <span className="dept-chip">readOnlyHint: true</span>
            </div>
            <p style={{ margin: 0, fontSize: 12.5, color: 'var(--text-secondary)' }}>{tool.description}</p>
          </div>
        ))}

        <div style={{ marginTop: 14 }}>
          <button
            id="chat-test-tool-btn"
            type="button"
            className="btn-secondary"
            onClick={runLocalToolSmokeTest}
          >
            Run Tool Locally (No Wallet Required)
          </button>
          {directOutput ? <pre className="code-block">{directOutput}</pre> : null}
        </div>
      </div>
    </section>
  );
}
