# Ticket DecisionBoard (Decision Pinboard for Jira)

**Atlassian Codegeist Hackathon Project** — Built on **Atlassian Forge** (`nodejs24.x`, Custom UI React, `@forge/kvs`, Rovo Agent, Dashboard Gadget, and MCP).

## Problem
Engineering and product decisions often get buried inside 40+ comments on a Jira ticket. Weeks later, new developers or managers waste time reading entire comment threads just to understand *what* was decided, *why*, and *which alternatives were rejected*.

## Solution
**Decision Pinboard** brings structured, searchable decision tracking directly into Jira and your IDE:

1. **Jira Issue Panel (`jira:issuePanel`):** Pin the final decision, rationale, rejected alternatives, status (`Approved`, `Needs Review`, `Superseded`), owner, and tags directly on any Jira ticket — with automatic **Revision History**.
2. **Project Decision Log (`jira:globalPage`):** A centralized, searchable dashboard of all pinned decisions across tickets with status filters and one-click ticket navigation.
3. **Jira Dashboard Gadget (`jira:dashboardGadget`):** Compact **"Recent Pinned Decisions"** widget for Jira Dashboards.
4. **Rovo AI Agent (`rovo:agent` + `action`):** **Decision Advisor** agent & actions (`get-decision-by-ticket`, `search-all-decisions`) for querying pinned decisions inside Rovo-enabled Jira sites.
5. **Live MCP Server (`mcp-server/` + `webtrigger`):** Connects VS Code / Cursor / Claude Desktop directly to live Forge KVS decisions via Model Context Protocol.

## Project Structure
- `manifest.yml` — Forge modules (`issuePanel`, `globalPage`, `dashboardGadget`, `rovo:agent`, `action`, `webtrigger`)
- `src/index.js` — Forge backend resolvers, Rovo actions, and WebTrigger handler using `@forge/kvs`
- `static/hello-world/` — React Custom UI for Issue Panel, Global Decision Log, and Dashboard Gadget
- `mcp-server/` — Node.js stdio MCP server (`get_issue_decision`, `search_decisions`)

## Quick Setup
```bash
# 1. Install backend & frontend dependencies
npm install
cd static/hello-world && npm install --legacy-peer-deps && npm run build && cd ../..

# 2. Deploy & install on your Jira Cloud site
forge deploy
forge install

# 3. (Optional) Generate WebTrigger URL for the MCP server
forge webtrigger create -f decision-mcp-trigger
```
