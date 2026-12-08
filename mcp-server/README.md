# Decision Pinboard MCP Server

Connects VS Code, Cursor, or Claude Desktop directly to live pinned decisions stored in Jira Forge KVS.

## MCP Client Configuration

1. Generate your Forge WebTrigger URL:
   ```bash
   forge webtrigger create -f decision-mcp-trigger
   ```
2. Add this to your MCP config (e.g. `.vscode/mcp.json`, `.cursor/mcp.json`, or `claude_desktop_config.json`):

```json
{
  "mcpServers": {
    "jira-decision-pinboard": {
      "command": "node",
      "args": [
        "/path/to/decision-pinboard/mcp-server/index.js"
      ],
      "env": {
        "DECISION_PINBOARD_URL": "<YOUR_FORGE_WEBTRIGGER_URL>"
      }
    }
  }
}
```

## Available Tools
- `get_issue_decision(issueKey)` — Fetches the pinned decision, rationale, and rejected alternatives for a Jira ticket (e.g. `KAN-3`).
- `search_decisions(query)` — Searches or lists all pinned decisions across Jira tickets.
