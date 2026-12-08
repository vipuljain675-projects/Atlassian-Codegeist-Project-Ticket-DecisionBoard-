import Resolver from '@forge/resolver';
import api, { route } from '@forge/api';
import { kvs, WhereConditions } from '@forge/kvs';

const resolver = new Resolver();
const DECISION_PREFIX = 'decision:';
const VALID_STATUSES = ['Approved', 'Needs Review', 'Superseded'];

function storageKey(issueKey) {
  return `${DECISION_PREFIX}${String(issueKey || '').trim().toUpperCase()}`;
}

async function fetchIssueMeta(issueKey) {
  try {
    const res = await api
      .asUser()
      .requestJira(route`/rest/api/3/issue/${issueKey}?fields=summary,project`);
    if (!res.ok) {
      return { issueSummary: '', projectKey: issueKey.split('-')[0] || '' };
    }
    const data = await res.json();
    return {
      issueSummary: data?.fields?.summary || '',
      projectKey: data?.fields?.project?.key || issueKey.split('-')[0] || '',
    };
  } catch (err) {
    console.warn(`Failed to fetch issue metadata for ${issueKey}:`, err?.message);
    return { issueSummary: '', projectKey: issueKey.split('-')[0] || '' };
  }
}

async function listAllDecisions(query = '') {
  const response = await kvs
    .query()
    .where('key', WhereConditions.beginsWith(DECISION_PREFIX))
    .limit(50)
    .getMany();

  const q = String(query || '').trim().toLowerCase();
  return (response?.results || [])
    .map((entry) => entry.value)
    .filter((item) => item && item.issueKey && item.decision)
    .filter((item) => {
      if (!q) return true;
      const haystack = [
        item.issueKey,
        item.issueSummary,
        item.decision,
        item.rationale,
        item.alternatives,
        item.status,
        item.decidedBy,
        ...(item.tags || []),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    })
    .sort((a, b) => new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0));
}

resolver.define('getIssueDecision', async (req) => {
  const issueKey = req.context?.extension?.issue?.key;
  if (!issueKey) {
    throw new Error('Missing issue key in Forge context.');
  }

  const [meta, decisionData] = await Promise.all([
    fetchIssueMeta(issueKey),
    kvs.get(storageKey(issueKey)),
  ]);

  return {
    issueKey,
    issueSummary: meta.issueSummary,
    projectKey: meta.projectKey,
    decisionData: decisionData || null,
  };
});

resolver.define('saveIssueDecision', async (req) => {
  const issueKey = req.context?.extension?.issue?.key;
  if (!issueKey) {
    throw new Error('Missing issue key in Forge context.');
  }

  const payload = req.payload || {};
  const decision = String(payload.decision || '').trim();
  const rationale = String(payload.rationale || '').trim();
  const alternatives = String(payload.alternatives || '').trim();
  const decidedBy = String(payload.decidedBy || '').trim() || 'Team Member';
  const status = VALID_STATUSES.includes(payload.status) ? payload.status : 'Approved';
  const tags = Array.isArray(payload.tags)
    ? payload.tags.map((t) => String(t).trim()).filter(Boolean).slice(0, 8)
    : String(payload.tags || '')
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 8);

  if (!decision) {
    throw new Error('Decision text cannot be empty.');
  }

  const [meta, existing] = await Promise.all([
    fetchIssueMeta(issueKey),
    kvs.get(storageKey(issueKey)),
  ]);

  const now = new Date().toISOString();
  const history = Array.isArray(existing?.history) ? [...existing.history] : [];

  if (existing && existing.decision) {
    history.unshift({
      decision: existing.decision,
      rationale: existing.rationale || '',
      alternatives: existing.alternatives || '',
      status: existing.status || 'Approved',
      decidedBy: existing.decidedBy || 'Team Member',
      updatedAt: existing.updatedAt || now,
    });
  }

  const nextRecord = {
    issueKey,
    issueSummary: meta.issueSummary || existing?.issueSummary || '',
    projectKey: meta.projectKey || existing?.projectKey || '',
    decision,
    rationale,
    alternatives,
    status,
    tags,
    decidedBy,
    updatedAt: now,
    history: history.slice(0, 10),
  };

  await kvs.set(storageKey(issueKey), nextRecord);
  return { ok: true, decisionData: nextRecord };
});

resolver.define('deleteIssueDecision', async (req) => {
  const issueKey = req.context?.extension?.issue?.key;
  if (!issueKey) {
    throw new Error('Missing issue key in Forge context.');
  }

  await kvs.delete(storageKey(issueKey));
  return { ok: true };
});

resolver.define('getAllDecisions', async () => {
  const decisions = await listAllDecisions();
  return { decisions };
});

export const handler = resolver.getDefinitions();

// Rovo Agent Action: fetch decision for a specific Jira ticket
export async function rovoGetDecision(payload) {
  const issueKey = String(payload?.issueKey || '').trim().toUpperCase();
  if (!issueKey) {
    return { found: false, message: 'Please provide a Jira issue key (e.g. KAN-1).' };
  }
  const decision = await kvs.get(storageKey(issueKey));
  if (!decision) {
    return { found: false, issueKey, message: `No decision is pinned on ${issueKey} yet.` };
  }
  return { found: true, ...decision };
}

// Rovo Agent Action: search all pinned decisions
export async function rovoSearchDecisions(payload) {
  const query = String(payload?.query || '').trim();
  const decisions = await listAllDecisions(query);
  return {
    count: decisions.length,
    decisions: decisions.slice(0, 20),
  };
}

// Forge Web Trigger: live JSON endpoint consumed by the MCP Server
export async function mcpWebTrigger(request) {
  const params = request?.queryParameters || {};
  const issueKey = Array.isArray(params.issueKey) ? params.issueKey[0] : params.issueKey;
  const query = Array.isArray(params.query) ? params.query[0] : params.query;

  if (issueKey) {
    const item = await kvs.get(storageKey(issueKey));
    return {
      statusCode: 200,
      headers: { 'Content-Type': ['application/json'] },
      body: JSON.stringify({ found: Boolean(item), decision: item || null }),
    };
  }

  const decisions = await listAllDecisions(query || '');
  return {
    statusCode: 200,
    headers: { 'Content-Type': ['application/json'] },
    body: JSON.stringify({ count: decisions.length, decisions }),
  };
}
