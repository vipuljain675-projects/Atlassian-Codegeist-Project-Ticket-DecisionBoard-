import React, { useEffect, useMemo, useState } from 'react';
import { events, invoke, router, view } from '@forge/bridge';
import './App.css';

const STATUS_OPTIONS = ['Approved', 'Needs Review', 'Superseded'];

function statusBadgeClass(status) {
  if (status === 'Needs Review') return 'dp-badge dp-badge-review';
  if (status === 'Superseded') return 'dp-badge dp-badge-superseded';
  return 'dp-badge dp-badge-approved';
}

function formatDate(iso) {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

function IssueDecisionPanel() {
  const [issueKey, setIssueKey] = useState('');
  const [issueSummary, setIssueSummary] = useState('');
  const [decisionData, setDecisionData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [error, setError] = useState('');

  const [form, setForm] = useState({
    decision: '',
    rationale: '',
    alternatives: '',
    status: 'Approved',
    decidedBy: '',
    tags: '',
  });

  const populateForm = (data) => {
    setForm({
      decision: data?.decision || '',
      rationale: data?.rationale || '',
      alternatives: data?.alternatives || '',
      status: data?.status || 'Approved',
      decidedBy: data?.decidedBy || '',
      tags: Array.isArray(data?.tags) ? data.tags.join(', ') : '',
    });
  };

  const loadIssueDecision = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await invoke('getIssueDecision');
      setIssueKey(res.issueKey || '');
      setIssueSummary(res.issueSummary || '');
      setDecisionData(res.decisionData || null);
      populateForm(res.decisionData);
      setEditing(false);
    } catch (err) {
      setError(err?.message || 'Failed to load decision for this issue.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadIssueDecision();
    const subPromise = events.on('JIRA_ISSUE_CHANGED', () => {
      loadIssueDecision();
    });
    return () => {
      subPromise.then((sub) => sub.unsubscribe());
    };
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.decision.trim()) {
      setError('Please enter the final decision.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const res = await invoke('saveIssueDecision', form);
      setDecisionData(res.decisionData);
      populateForm(res.decisionData);
      setEditing(false);
    } catch (err) {
      setError(err?.message || 'Failed to save decision.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    setSaving(true);
    setError('');
    try {
      await invoke('deleteIssueDecision');
      setDecisionData(null);
      populateForm(null);
      setEditing(false);
    } catch (err) {
      setError(err?.message || 'Failed to remove decision.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="dp-container">Loading Decision Pinboard...</div>;
  }

  return (
    <div className="dp-container">
      <div className="dp-header">
        <div className="dp-title-group">
          <h3 className="dp-title">Decision Pinboard</h3>
          {issueKey && <span className="dp-key-pill">{issueKey}</span>}
          {decisionData && !editing && (
            <span className={statusBadgeClass(decisionData.status)}>
              {decisionData.status}
            </span>
          )}
        </div>
        {decisionData && !editing && (
          <div className="dp-actions">
            <button
              type="button"
              className="dp-btn dp-btn-secondary"
              onClick={() => {
                populateForm(decisionData);
                setEditing(true);
              }}
            >
              Edit Decision
            </button>
            <button
              type="button"
              className="dp-btn dp-btn-danger"
              onClick={handleDelete}
              disabled={saving}
            >
              Unpin
            </button>
          </div>
        )}
      </div>

      {error && <div className="dp-error">{error}</div>}

      {!decisionData && !editing ? (
        <div className="dp-empty">
          <h4>No decision pinned on {issueKey || 'this ticket'} yet</h4>
          <p>
            Skip the 40-comment scroll. Pin the final technical or product decision
            so anyone opening this ticket sees it immediately.
          </p>
          <button
            type="button"
            className="dp-btn dp-btn-primary"
            onClick={() => {
              populateForm(null);
              setEditing(true);
            }}
          >
            + Pin Final Decision
          </button>
        </div>
      ) : null}

      {editing ? (
        <form className="dp-card dp-form" onSubmit={handleSave}>
          <div className="dp-field">
            <label className="dp-label">Final Decision *</label>
            <textarea
              className="dp-textarea"
              rows={2}
              placeholder="e.g., Use Razorpay with Redis retry queue for payment webhooks"
              value={form.decision}
              onChange={(e) => setForm({ ...form, decision: e.target.value })}
              required
            />
          </div>

          <div className="dp-form-row">
            <div className="dp-field">
              <label className="dp-label">Why / Rationale</label>
              <textarea
                className="dp-textarea"
                rows={2}
                placeholder="e.g., Lower INR transaction fee + RBI compliance"
                value={form.rationale}
                onChange={(e) => setForm({ ...form, rationale: e.target.value })}
              />
            </div>

            <div className="dp-field">
              <label className="dp-label">Alternatives Rejected</label>
              <textarea
                className="dp-textarea"
                rows={2}
                placeholder="e.g., Stripe (higher fees), PayU (slow webhook)"
                value={form.alternatives}
                onChange={(e) =>
                  setForm({ ...form, alternatives: e.target.value })
                }
              />
            </div>
          </div>

          <div className="dp-form-row">
            <div className="dp-field">
              <label className="dp-label">Status</label>
              <select
                className="dp-select"
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
              >
                {STATUS_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>

            <div className="dp-field">
              <label className="dp-label">Decided By</label>
              <input
                className="dp-input"
                type="text"
                placeholder="e.g., Vipul & Aditya"
                value={form.decidedBy}
                onChange={(e) => setForm({ ...form, decidedBy: e.target.value })}
              />
            </div>

            <div className="dp-field">
              <label className="dp-label">Tags (comma-separated)</label>
              <input
                className="dp-input"
                type="text"
                placeholder="e.g., architecture, payments"
                value={form.tags}
                onChange={(e) => setForm({ ...form, tags: e.target.value })}
              />
            </div>
          </div>

          <div className="dp-actions">
            <button
              type="submit"
              className="dp-btn dp-btn-primary"
              disabled={saving}
            >
              {saving ? 'Pinning...' : 'Save & Pin Decision'}
            </button>
            <button
              type="button"
              className="dp-btn dp-btn-secondary"
              onClick={() => {
                setEditing(false);
                setError('');
              }}
            >
              Cancel
            </button>
          </div>
        </form>
      ) : null}

      {decisionData && !editing ? (
        <div className="dp-card dp-pinned-banner">
          {issueSummary && (
            <div className="dp-subtitle">Ticket: {issueSummary}</div>
          )}
          <div className="dp-decision-text">{decisionData.decision}</div>

          {(decisionData.rationale || decisionData.alternatives) && (
            <div className="dp-meta-grid">
              {decisionData.rationale && (
                <div className="dp-meta-block">
                  <div className="dp-meta-label">Why / Rationale</div>
                  <div className="dp-meta-value">{decisionData.rationale}</div>
                </div>
              )}
              {decisionData.alternatives && (
                <div className="dp-meta-block">
                  <div className="dp-meta-label">Alternatives Rejected</div>
                  <div className="dp-meta-value">
                    {decisionData.alternatives}
                  </div>
                </div>
              )}
            </div>
          )}

          {Array.isArray(decisionData.tags) && decisionData.tags.length > 0 && (
            <div className="dp-tags">
              {decisionData.tags.map((tag) => (
                <span key={tag} className="dp-tag">
                  #{tag}
                </span>
              ))}
            </div>
          )}

          <div className="dp-footer">
            <span>
              Decided by <strong>{decisionData.decidedBy}</strong> · Updated{' '}
              {formatDate(decisionData.updatedAt)}
            </span>
            {Array.isArray(decisionData.history) &&
              decisionData.history.length > 0 && (
                <button
                  type="button"
                  className="dp-btn dp-btn-secondary"
                  onClick={() => setShowHistory(!showHistory)}
                >
                  {showHistory
                    ? 'Hide History'
                    : `History (${decisionData.history.length})`}
                </button>
              )}
          </div>

          {showHistory &&
            Array.isArray(decisionData.history) &&
            decisionData.history.length > 0 && (
              <div className="dp-history">
                <div className="dp-meta-label">Previous Revisions</div>
                {decisionData.history.map((rev, idx) => (
                  <div key={idx} className="dp-history-item">
                    <div>
                      <strong>{rev.decision}</strong> ({rev.status})
                    </div>
                    <div className="dp-subtitle">
                      {rev.decidedBy} · {formatDate(rev.updatedAt)}
                    </div>
                  </div>
                ))}
              </div>
            )}
        </div>
      ) : null}
    </div>
  );
}

function GlobalDecisionLog() {
  const [decisions, setDecisions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');

  const loadAll = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await invoke('getAllDecisions');
      setDecisions(res?.decisions || []);
    } catch (err) {
      setError(err?.message || 'Failed to load decision log.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const stats = useMemo(() => {
    return {
      total: decisions.length,
      approved: decisions.filter((d) => d.status === 'Approved').length,
      review: decisions.filter((d) => d.status === 'Needs Review').length,
      superseded: decisions.filter((d) => d.status === 'Superseded').length,
    };
  }, [decisions]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return decisions.filter((item) => {
      if (statusFilter !== 'All' && item.status !== statusFilter) return false;
      if (!q) return true;
      const haystack = [
        item.issueKey,
        item.issueSummary,
        item.decision,
        item.rationale,
        item.alternatives,
        item.decidedBy,
        ...(item.tags || []),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [decisions, search, statusFilter]);

  const openTicket = (issueKey) => {
    router.navigate(`/browse/${issueKey}`);
  };

  return (
    <div className="dp-global-container">
      <div className="dp-header">
        <div>
          <h1 className="dp-global-title">Project Decision Log</h1>
          <p className="dp-subtitle">
            Every pinned engineering & product decision across your Jira tickets —
            searchable in one place.
          </p>
        </div>
        <button
          type="button"
          className="dp-btn dp-btn-secondary"
          onClick={loadAll}
        >
          Refresh
        </button>
      </div>

      <div className="dp-stats-row">
        <div className="dp-stat-card">
          <div className="dp-stat-num">{stats.total}</div>
          <div className="dp-stat-label">Total Pinned Decisions</div>
        </div>
        <div className="dp-stat-card">
          <div className="dp-stat-num">{stats.approved}</div>
          <div className="dp-stat-label">Approved</div>
        </div>
        <div className="dp-stat-card">
          <div className="dp-stat-num">{stats.review}</div>
          <div className="dp-stat-label">Needs Review</div>
        </div>
        <div className="dp-stat-card">
          <div className="dp-stat-num">{stats.superseded}</div>
          <div className="dp-stat-label">Superseded</div>
        </div>
      </div>

      <div className="dp-toolbar">
        <input
          className="dp-input dp-search"
          type="text"
          placeholder="Search decisions, ticket keys (e.g. KAN-1), tags, or owners..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <div className="dp-filter-pills">
          {['All', ...STATUS_OPTIONS].map((status) => (
            <button
              key={status}
              type="button"
              className={`dp-pill ${statusFilter === status ? 'active' : ''}`}
              onClick={() => setStatusFilter(status)}
            >
              {status}
            </button>
          ))}
        </div>
      </div>

      {error && <div className="dp-error">{error}</div>}

      {loading ? (
        <div className="dp-card">Loading decisions...</div>
      ) : filtered.length === 0 ? (
        <div className="dp-empty">
          <h4>No matching decisions found</h4>
          <p>
            Open any Jira ticket, click Apps → Decision Pinboard, and pin a
            decision to see it appear here automatically.
          </p>
        </div>
      ) : (
        <div className="dp-global-list">
          {filtered.map((item) => (
            <div key={item.issueKey} className="dp-card dp-pinned-banner">
              <div className="dp-header">
                <div className="dp-title-group">
                  <button
                    type="button"
                    className="dp-key-pill"
                    onClick={() => openTicket(item.issueKey)}
                    title={`Open ${item.issueKey}`}
                  >
                    {item.issueKey} ↗
                  </button>
                  <span className="dp-subtitle">{item.issueSummary}</span>
                </div>
                <span className={statusBadgeClass(item.status)}>
                  {item.status}
                </span>
              </div>

              <div className="dp-decision-text">{item.decision}</div>

              {(item.rationale || item.alternatives) && (
                <div className="dp-meta-grid">
                  {item.rationale && (
                    <div className="dp-meta-block">
                      <div className="dp-meta-label">Why / Rationale</div>
                      <div className="dp-meta-value">{item.rationale}</div>
                    </div>
                  )}
                  {item.alternatives && (
                    <div className="dp-meta-block">
                      <div className="dp-meta-label">Alternatives Rejected</div>
                      <div className="dp-meta-value">{item.alternatives}</div>
                    </div>
                  )}
                </div>
              )}

              <div className="dp-footer">
                <span>
                  Decided by <strong>{item.decidedBy}</strong> ·{' '}
                  {formatDate(item.updatedAt)}
                </span>
                {Array.isArray(item.tags) && item.tags.length > 0 && (
                  <div className="dp-tags">
                    {item.tags.map((tag) => (
                      <span key={tag} className="dp-tag">
                        #{tag}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function DashboardGadget() {
  const [decisions, setDecisions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('All');

  const loadGadget = async () => {
    setLoading(true);
    try {
      const res = await invoke('getAllDecisions');
      setDecisions(res?.decisions || []);
    } catch (err) {
      console.error('Gadget load failed:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadGadget();
    const subPromise = events.on('JIRA_DASHBOARD_GADGET_REFRESH', loadGadget);
    return () => {
      subPromise.then((sub) => sub.unsubscribe());
    };
  }, []);

  const visible = useMemo(() => {
    return decisions
      .filter((d) => statusFilter === 'All' || d.status === statusFilter)
      .slice(0, 5);
  }, [decisions, statusFilter]);

  const approvedCount = decisions.filter((d) => d.status === 'Approved').length;
  const reviewCount = decisions.filter((d) => d.status === 'Needs Review').length;

  return (
    <div className="dp-gadget-container">
      <div className="dp-header">
        <div className="dp-gadget-stats">
          <span className="dp-gadget-stat">Total: {decisions.length}</span>
          <span className="dp-gadget-stat">Approved: {approvedCount}</span>
          <span className="dp-gadget-stat">Needs Review: {reviewCount}</span>
        </div>
        <button
          type="button"
          className="dp-btn dp-btn-secondary"
          onClick={loadGadget}
        >
          Refresh
        </button>
      </div>

      <div className="dp-filter-pills" style={{ marginBottom: 10 }}>
        {['All', ...STATUS_OPTIONS].map((status) => (
          <button
            key={status}
            type="button"
            className={`dp-pill ${statusFilter === status ? 'active' : ''}`}
            onClick={() => setStatusFilter(status)}
          >
            {status}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="dp-subtitle">Loading recent decisions...</div>
      ) : visible.length === 0 ? (
        <div className="dp-empty">
          <h4>No pinned decisions yet</h4>
          <p>Open any Jira ticket and pin a decision to see it here.</p>
        </div>
      ) : (
        <div className="dp-gadget-list">
          {visible.map((item) => (
            <div key={item.issueKey} className="dp-gadget-item">
              <div className="dp-gadget-item-top">
                <button
                  type="button"
                  className="dp-key-pill"
                  onClick={() => router.navigate(`/browse/${item.issueKey}`)}
                >
                  {item.issueKey} ↗
                </button>
                <span className={statusBadgeClass(item.status)}>
                  {item.status}
                </span>
              </div>
              <div className="dp-gadget-decision">{item.decision}</div>
              <div className="dp-subtitle">
                {item.decidedBy} · {formatDate(item.updatedAt)}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function App() {
  const [moduleType, setModuleType] = useState(null);

  useEffect(() => {
    view
      .getContext()
      .then((ctx) => {
        setModuleType(ctx?.extension?.type || 'jira:issuePanel');
      })
      .catch(() => {
        setModuleType('jira:issuePanel');
      });
  }, []);

  if (!moduleType) {
    return <div className="dp-container">Loading...</div>;
  }

  if (moduleType === 'jira:globalPage') {
    return <GlobalDecisionLog />;
  }

  if (moduleType === 'jira:dashboardGadget') {
    return <DashboardGadget />;
  }

  return <IssueDecisionPanel />;
}

export default App;
