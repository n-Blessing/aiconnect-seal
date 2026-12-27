# aiconnect-seal

**Privacy-safe Guard Ops Ledger, MCP Tool Output Preflight, and Live AI Connect Workbench** built directly on [`@tensorpass/aiconnect`](https://github.com/tensorpass/aiconnect) (`0.1.27`).

**Live app:** https://n-blessing.github.io/aiconnect-seal/

## Why I built this

When a website ships [TensorPass AI Connect](https://tensorpass.app), its browser-side guards (`validateQuestion`, `validateAnswer`, and server-side `checkToolResult`) protect visitors from phishing links, prompt injections, and internal data leaks. That protection is strict by design, which creates two real developer pain points:

1. **Silent guard stops (`#1747`):** Visitors rightly see a safe generic message (*"This answer was held back because it broke the site's rules"*), while site owners have no visibility into *which* guard stopped, *which* host was missing from `allowedLinkHosts`, or whether visitors retried or abandoned the chat.
2. **MCP tool / guard drift (`#1758`, PR `#1759`):** Normal database strings like `"www.maison-lena.example"`, `" hello@shop.example "`, `mailto:` links with queries, lone JSON strings, or unparseable ports pass naive checks and then trip `answerLinks.ts` at runtime.

`aiconnect-seal` solves both in one static, zero-backend workbench while keeping TensorPass's privacy model intact: **zero raw visitor questions, personal emails, or full URLs are ever stored in telemetry or alerts.**

## What is inside

| Tab | What it does |
| :--- | :--- |
| **Guard Simulator** | Run any chat turn against real `validateQuestion`, `checkToolResult`, and `validateAnswer` from `@tensorpass/aiconnect/guards`. Compares **What the Visitor Sees** beside **What Your Team Sees**, generates the exact 1-line config/tool fix, and logs every pass or fail live. |
| **All-Interactions Ops** | Persistent telemetry ledger (`localStorage`) tracking every **Passed**, **Held Back**, **Abandoned**, **Retried**, and **Resolved** turn with a 4-stage lifecycle trace (`Question Guard -> MCP Tool -> Answer Guard -> Visitor Outcome`), customizable department routing tags (`@web-team`, `@security-ops`, `@sec-alerts`, `@support-ux`), and zero-PII **Webhook JSON / Slack / GitHub Issue** alert exports. |
| **MCP Preflight** | Runs 5 pre-launch checks on any raw MCP tool JSON: guard-parity address scanner (catching bare `www.`, uppercase schemes, padded URLs & plain emails, `mailto:` queries, lone JSON strings, and invalid ports validated with `new URL()`), 20 KB payload cap, unsafe JS integer IDs (`> Number.MAX_SAFE_INTEGER`), server-side `checkToolResult()` leak check, and auto-repaired JSON. |
| **Live `<aiconnect-chat>`** | Embeds the real `@tensorpass/aiconnect-elements` Web Component wired to 3 client-side Seal tools (`inspect_guard_turn`, `preflight_mcp_output`, `list_ops_incidents`) with safe DOM `renderToolResults` cards (`document.createElement` + `textContent` only). |

## Architecture

```mermaid
flowchart LR
    U["Site Owner / Ops"] --> S["Guard Simulator & MCP Preflight"]
    S --> G["@tensorpass/aiconnect/guards (validateQuestion, checkToolResult, validateAnswer)"]
    G --> R["Zero-PII Redactor (host-only + anon session ID)"]
    R --> O["All-Interactions Ops Ledger + Department Router (@web-team / @security-ops / @sec-alerts / @support-ux)"]
    O --> A["Webhook JSON / Slack / GitHub Alert"]
    C["Live <aiconnect-chat> Web Component"] --> S
    C --> O
```

## Run locally

Requires Node.js 26+ (uses `node:test` with native TypeScript execution).

```bash
npm install
npm test
npm run build
npm run dev
```

## AI models disclosure

- `Gemini 4 Neon (Extra)`: helped design, scaffold, implement, and test `aiconnect-seal` under Blessing Namara's direction and review.

## License

Apache License 2.0 — see [LICENSE](LICENSE). Built and owned by [Blessing Namara](https://n-blessing.github.io/).
