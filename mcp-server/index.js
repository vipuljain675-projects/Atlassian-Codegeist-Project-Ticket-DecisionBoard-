import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';

const WEBTRIGGER_URL = process.env.DECISION_PINBOARD_URL || '';

async function fetchFromForge(params) {
  if (!WEBTRIGGER_URL) {
    throw new Error(
      'Missing DECISION_PINBOARD_URL env var. Run `forge webtrigger create` and set it in your MCP config.'
    );
  }
  const url = new URL(WEBTRIGGER_URL);
  for (const [k, v] of Object.entries(params)) {
    if (v) url.searchParams.set(k, v);
  }
  const res = await fetch(url.toString());
  if (!res.ok) {
    throw new Error(`Forge webtrigger returned HTTP ${res.status}`);
  }
  return res.json();
}

const server = new Server(
  { name: 'jira-decision-pinboard', version: '1.0.0' },
  { capabilities: { tools: {} } }
);

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: [
    {
      name: 'get_issue_decision',
      description:
        'Get the pinned engineering or product decision, rationale, and rejected alternatives for a Jira ticket key (e.g. KAN-1).',
      inputSchema: {
        type: 'object',
        properties: {
          issueKey: {
            type: 'string',
            description: 'Jira issue key such as KAN-1',
          },
        },
        required: ['issueKey'],
      },
    },
    {
      name: 'search_decisions',
      description:
        'Search or list all pinned engineering/product decisions across Jira tickets.',
      inputSchema: {
        type: 'object',
        properties: {
          query: {
            type: 'string',
            description: 'Optional keyword, tag, or status filter (Approved, Needs Review, Superseded)',
          },
        },
      },
    },
  ],
}));

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;
  try {
    if (name === 'get_issue_decision') {
      const issueKey = String(args?.issueKey || '').trim().toUpperCase();
      const data = await fetchFromForge({ issueKey });
      return {
        content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
      };
    }

    if (name === 'search_decisions') {
      const query = String(args?.query || '').trim();
      const data = await fetchFromForge({ query });
      return {
        content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
      };
    }

    throw new Error(`Unknown tool: ${name}`);
  } catch (err) {
    return {
      isError: true,
      content: [{ type: 'text', text: err?.message || 'MCP tool failed' }],
    };
  }
});

const transport = new StdioServerTransport();
await server.connect(transport);
