// SSCorps Command Center (SSC-PLAN-001 Phase 7). Every number on screen comes from the control
// plane's database. AI-authored text is always shown as a claim, never as fact. Approvals, hold
// releases and stop lifts are human actions; the UI asks for step-up when the PDP requires it.
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { api, ApiError, authConfig, beginLogin, completeLogin, session, splitBySource, whoAmI, type AuthConfig, type Listing, type Row } from './api.ts';

const TABS = ['Overview', 'Approvals', 'Tasks', 'Activity', 'SOC', 'Audit', 'Budget', 'AI CEO', 'Controls'] as const;
type Tab = (typeof TABS)[number];

function useListing(path: string, tick: number): { rows: Row[]; source: string; claimFields: string[]; error: string } {
  const [state, setState] = useState({ rows: [] as Row[], source: '', claimFields: [] as string[], error: '' });
  useEffect(() => {
    let live = true;
    api<Listing>('GET', path).then(
      (l) => { if (live) setState({ rows: l.rows, source: l.source, claimFields: l.claim_fields ?? [], error: '' }); },
      (e: unknown) => { if (live) setState((s) => ({ ...s, error: e instanceof Error ? e.message : String(e) })); },
    );
    return () => { live = false; };
  }, [path, tick]);
  return state;
}

const fmt = (v: unknown): string => {
  if (v === null || v === undefined) return '—';
  if (typeof v === 'object') return JSON.stringify(v);
  const s = String(v);
  return /^\d{4}-\d\d-\d\dT/.test(s) ? new Date(s).toLocaleString() : s;
};
const short = (v: unknown): string => (typeof v === 'string' && /^[0-9a-f-]{36}$/.test(v) ? v.slice(0, 8) : fmt(v));

function Table({ rows, cols, actions, claimCols = [] }: { rows: Row[]; cols: string[]; actions?: (r: Row) => ReactNode; claimCols?: string[] }) {
  if (!rows.length) return <p className="empty">Nothing to show.</p>;
  return (
    <div className="table-wrap">
      <table>
        <thead><tr>{cols.map((c) => <th key={c}>{c.replace(/_/g, ' ')}{claimCols.includes(c) && <span className="badge claim" title="Written by an AI employee; not a recorded fact">claim</span>}</th>)}{actions && <th />}</tr></thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={String(r.id ?? r.event_id ?? i)}>
              {cols.map((c) => <td key={c} className={c === 'state' || c === 'status' ? `pill s-${String(r[c])}` : claimCols.includes(c) ? 'claim' : ''}>{short(r[c])}</td>)}
              {actions && <td className="actions">{actions(r)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Section({ title, source, children }: { title: string; source?: string; children: ReactNode }) {
  return (
    <section>
      <h2>{title}{source && <span className={`badge ${source}`}>{source}</span>}</h2>
      {children}
    </section>
  );
}

export function App() {
  const [token, setToken] = useState(session.get());
  const [tab, setTab] = useState<Tab>('Overview');
  const [tick, setTick] = useState(0);
  const [notice, setNotice] = useState('');
  const [auth, setAuth] = useState<AuthConfig | null>(null);
  const [loginError, setLoginError] = useState('');
  const me = whoAmI(token);

  // OIDC (D8): learn the sign-in mode, and finish a login when the identity provider redirects back.
  useEffect(() => {
    void authConfig().then(async (cfg) => {
      setAuth(cfg);
      if (cfg.mode === 'oidc' && await completeLogin(cfg).catch((e: unknown) => { setLoginError(String(e instanceof Error ? e.message : e)); return false; })) {
        setToken(session.get());
      }
    });
  }, []);

  useEffect(() => {
    const t = setInterval(() => setTick((n) => n + 1), 3000);
    return () => clearInterval(t);
  }, []);

  const act = useCallback(async (label: string, method: 'POST', path: string, body?: unknown) => {
    try {
      const res = await api(method, path, body);
      setNotice(`${label}: ${JSON.stringify(res)}`);
    } catch (e) {
      const msg = e instanceof ApiError && e.message.includes('step-up') ? 'Step-up required: sign in again with a step-up session.' : String(e instanceof Error ? e.message : e);
      setNotice(`${label} refused — ${msg}`);
    }
    setTick((n) => n + 1);
  }, []);

  if (!me) {
    return (
      <main className="login">
        <h1>SSCorps Command Center</h1>
        {auth?.mode === 'oidc' ? (
          <>
            <p>Sign in with your organisation&apos;s identity provider. The session stays in this tab only.</p>
            <button onClick={() => void beginLogin(auth).catch((e: unknown) => setLoginError(String(e instanceof Error ? e.message : e)))}>Sign in</button>
          </>
        ) : (
          <>
            <p>Paste a local development session (from <code>sscorps session</code>). Sessions stay in this tab only.</p>
            <form onSubmit={(e) => { e.preventDefault(); const v = new FormData(e.currentTarget).get('t'); session.set(String(v ?? '')); setToken(session.get()); }}>
              <textarea name="t" rows={4} aria-label="Session token" />
              <button type="submit">Sign in</button>
            </form>
          </>
        )}
        {loginError && <p className="error" role="alert">{loginError}</p>}
        {token && <p className="error">That session is invalid or expired.</p>}
      </main>
    );
  }

  return (
    <div className="shell">
      <header>
        <strong>SSCorps Command Center</strong>
        <nav>{TABS.map((t) => <button key={t} className={t === tab ? 'on' : ''} onClick={() => setTab(t)}>{t}</button>)}</nav>
        <span className="who">
          {me.id} · {me.roles.join(', ')} · <span className={me.stepUpFresh ? 'ok' : 'warn'}>{me.stepUpFresh ? 'step-up fresh' : 'no step-up'}</span>
          {auth?.mode === 'oidc' && !me.stepUpFresh && <button onClick={() => void beginLogin(auth, true)}>Step up</button>}
          <button onClick={() => { session.clear(); setToken(''); }}>Sign out</button>
        </span>
      </header>
      {notice && <p className="notice" role="status">{notice}<button onClick={() => setNotice('')} aria-label="Dismiss">×</button></p>}
      <main>
        {tab === 'Overview' && <Overview tick={tick} />}
        {tab === 'Approvals' && <Approvals tick={tick} act={act} />}
        {tab === 'Tasks' && <Tasks tick={tick} act={act} />}
        {tab === 'Activity' && <Activity tick={tick} />}
        {tab === 'SOC' && <Soc tick={tick} act={act} />}
        {tab === 'Audit' && <Audit tick={tick} />}
        {tab === 'Budget' && <Budget tick={tick} />}
        {tab === 'AI CEO' && <Chat act={act} tick={tick} />}
        {tab === 'Controls' && <Controls tick={tick} act={act} />}
      </main>
    </div>
  );
}

type Act = (label: string, method: 'POST', path: string, body?: unknown) => Promise<void>;

function Overview({ tick }: { tick: number }) {
  const tasks = useListing('/v1/tasks', tick);
  const approvals = useListing('/v1/approvals', tick);
  const holds = useListing('/v1/holds', tick);
  const stops = useListing('/v1/runtime-control', tick);
  const count = (rows: Row[], f: (r: Row) => boolean) => rows.filter(f).length;
  const byState = tasks.rows.reduce<Record<string, number>>((m, r) => ({ ...m, [String(r.state)]: (m[String(r.state)] ?? 0) + 1 }), {});
  return (
    <Section title="Company status" source="telemetry">
      <div className="cards">
        <div className="card"><b>{count(approvals.rows, (r) => r.status === 'pending')}</b>approvals waiting</div>
        <div className="card"><b>{count(holds.rows, (r) => !r.released_at)}</b>active holds</div>
        <div className="card"><b>{count(stops.rows, (r) => r.stopped === true)}</b>emergency stops</div>
        <div className="card"><b>{tasks.rows.length}</b>tasks</div>
      </div>
      <Table rows={Object.entries(byState).map(([state, n]) => ({ state, tasks: n }))} cols={['state', 'tasks']} />
      <h3>Directives</h3>
      <Directives tick={tick} />
    </Section>
  );
}

function Directives({ tick }: { tick: number }) {
  const d = useListing('/v1/directives', tick);
  return <Table rows={d.rows} cols={['id', 'objective', 'status', 'plan_approved_by', 'budget_ceiling', 'created_at']} />;
}

function Approvals({ tick, act }: { tick: number; act: Act }) {
  const { rows, source, claimFields, error } = useListing('/v1/approvals', tick);
  return (
    <Section title="Approval queue" source={source}>
      {error && <p className="error">{error}</p>}
      <p className="hint">Each decision binds to the subject digest shown. Tier 4 and assurance clearances need a fresh step-up session; an office can clear only its own gate.</p>
      <Table rows={rows} claimCols={claimFields} cols={['id', 'kind', 'office', 'tier', 'summary', 'subject_digest', 'status', 'requested_by']}
        actions={(r) => r.status === 'pending' && (
          <>
            <button onClick={() => void act('Approve', 'POST', `/v1/approvals/${String(r.id)}/decision`, { decision: 'approved' })}>Approve</button>
            <button onClick={() => void act('Request changes', 'POST', `/v1/approvals/${String(r.id)}/decision`, { decision: 'changes_requested' })}>Changes</button>
            <button className="danger" onClick={() => void act('Reject', 'POST', `/v1/approvals/${String(r.id)}/decision`, { decision: 'rejected' })}>Reject</button>
          </>
        )} />
    </Section>
  );
}

function Tasks({ tick, act }: { tick: number; act: Act }) {
  const { rows, source, claimFields } = useListing('/v1/tasks', tick);
  return (
    <Section title="Tasks" source={source}>
      <Table rows={rows} claimCols={claimFields} cols={['id', 'title', 'department_id', 'state', 'maker_id', 'senior_reviewer_id', 'verifier_id', 'attempts', 'last_error']}
        actions={(r) => (
          <>
            {['READY', 'RUNNING'].includes(String(r.state)) && <button onClick={() => void act('Pause', 'POST', `/v1/tasks/${String(r.id)}/pause`)}>Pause</button>}
            {r.state === 'PAUSED' && <button onClick={() => void act('Resume', 'POST', `/v1/tasks/${String(r.id)}/resume`)}>Resume</button>}
            {r.state === 'FAILED' && <button onClick={() => void act('Retry', 'POST', `/v1/tasks/${String(r.id)}/retry`)}>Retry</button>}
            {!['COMPLETED', 'CANCELLED', 'EXECUTING_EFFECTS', 'RECONCILING'].includes(String(r.state)) &&
              <button className="danger" onClick={() => { if (confirm('Cancel (kill) this task?')) void act('Cancel', 'POST', `/v1/tasks/${String(r.id)}/cancel`); }}>Kill</button>}
          </>
        )} />
    </Section>
  );
}

function Activity({ tick }: { tick: number }) {
  const { rows } = useListing('/v1/events', tick);
  const { telemetry, claims } = splitBySource(rows);
  const cols = ['created_at', 'event_type', 'actor_id', 'stream_id', 'seq'];
  return (
    <div className="split">
      <Section title="Platform telemetry (recorded facts)" source="telemetry"><Table rows={telemetry} cols={cols} /></Section>
      <Section title="AI claims (unverified until verified)" source="claim"><Table rows={claims} cols={cols} /></Section>
    </div>
  );
}

function Soc({ tick, act }: { tick: number; act: Act }) {
  const soc = useListing('/v1/soc', tick);
  const holds = useListing('/v1/holds', tick);
  return (
    <>
      <Section title="Security operations: refusals, stops, holds, effect dispatches" source="telemetry">
        <Table rows={soc.rows} cols={['created_at', 'action', 'actor_id', 'subject_id', 'decision', 'detail']} />
      </Section>
      <Section title="Holds" source="telemetry">
        <Table rows={holds.rows} cols={['id', 'hold_type', 'placed_by_office', 'subject_type', 'subject_id', 'reason', 'tasks', 'placed_at', 'released_at']}
          actions={(r) => !r.released_at && <button onClick={() => void act('Release hold', 'POST', `/v1/holds/${String(r.id)}/release`)}>Release</button>} />
        <HoldForm act={act} />
      </Section>
    </>
  );
}

function HoldForm({ act }: { act: Act }) {
  return (
    <form className="inline" onSubmit={(e) => {
      e.preventDefault();
      const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
      void act('Place hold', 'POST', '/v1/holds', f);
    }}>
      <select name="office" aria-label="Office"><option>CISO</option><option>CLO</option><option>CQO</option><option>HUMAN_CEO</option></select>
      <select name="hold_type" aria-label="Hold type"><option>security</option><option>legal</option><option>quality</option></select>
      <select name="subject_type" aria-label="Subject type"><option>task</option><option>project</option></select>
      <input name="subject_id" placeholder="subject id" required />
      <input name="project_id" placeholder="project id (optional; derived from the subject)" />
      <input name="reason" placeholder="reason" required />
      <button type="submit">Place hold</button>
    </form>
  );
}

function Audit({ tick }: { tick: number }) {
  const { rows, source } = useListing('/v1/audit', tick);
  return <Section title="Audit trail" source={source}><Table rows={rows} cols={['created_at', 'actor_kind', 'actor_id', 'action', 'subject_type', 'subject_id', 'decision']} /></Section>;
}

function Budget({ tick }: { tick: number }) {
  const budget = useListing('/v1/budget', tick);
  const usage = useListing('/v1/usage', tick);
  return (
    <>
      <Section title="Budgets" source="telemetry"><Table rows={budget.rows} cols={['project_id', 'ceiling', 'spent', 'tokens']} /></Section>
      <Section title="Usage by AI employee (provider-reported)" source="telemetry">
        <Table rows={usage.rows} cols={['employee_id', 'model_id', 'calls', 'input_tokens', 'output_tokens', 'cost']} />
      </Section>
    </>
  );
}

function Chat({ act, tick }: { act: Act; tick: number }) {
  const directives = useListing('/v1/directives', tick);
  const [log, setLog] = useState<{ q: string; a?: Row; err?: string }[]>([]);
  const project = String(directives.rows[0]?.project_id ?? '');
  return (
    <Section title="AI CEO">
      <p className="hint">The AI CEO explains and proposes. Its words are a claim; the facts panel comes from the platform record. Directives you create here still need your plan approval.</p>
      <form className="inline" onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget); const q = String(f.get('q') ?? ''); const pid = String(f.get('p') || project);
        e.currentTarget.reset();
        api('POST', '/v1/chat', { project_id: pid, message: q }).then((a) => setLog((l) => [...l, { q, a }]), (err: unknown) => setLog((l) => [...l, { q, err: String(err) }]));
      }}>
        <input name="p" placeholder={project ? `project ${project.slice(0, 8)}…` : 'project id'} />
        <input name="q" placeholder="Ask the AI CEO" required className="grow" />
        <button type="submit">Send</button>
      </form>
      <form className="inline" onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        void act('New directive', 'POST', '/v1/directives', { project_id: String(f.get('p') || project), objective: String(f.get('o')), budget: Number(f.get('b') || 5) });
      }}>
        <input name="p" placeholder="project id" />
        <input name="o" placeholder="New directive objective" required className="grow" />
        <input name="b" placeholder="budget" type="number" min="0" step="0.5" />
        <button type="submit">Propose plan</button>
      </form>
      {log.map((m, i) => (
        <div className="chat" key={i}>
          <p className="q">You: {m.q}</p>
          {m.err && <p className="error">{m.err}</p>}
          {m.a && <>
            <p className="claim"><span className="badge claim">claim</span> AI CEO: {fmt((m.a.reply as Row).text)}</p>
            <pre className="facts"><span className="badge telemetry">telemetry</span> {JSON.stringify(m.a.facts, null, 2)}</pre>
          </>}
        </div>
      ))}
    </Section>
  );
}

function Controls({ tick, act }: { tick: number; act: Act }) {
  const stops = useListing('/v1/runtime-control', tick);
  const effects = useListing('/v1/side-effects', tick);
  return (
    <>
      <Section title="Emergency stop" source="telemetry">
        <p className="hint">Any authorized human may stop. Lifting a global stop is Human CEO only, with step-up. Paused work resumes only by a human.</p>
        <div className="row">
          <button className="danger big" onClick={() => { if (confirm('Stop ALL AI work now?')) void act('Emergency stop', 'POST', '/v1/emergency-stop', { scope: 'global', stopped: true, reason: 'Command Center emergency stop' }); }}>EMERGENCY STOP (global)</button>
          <button onClick={() => void act('Lift global stop', 'POST', '/v1/emergency-stop', { scope: 'global', stopped: false, reason: 'Lifted from Command Center' })}>Lift global stop</button>
          <button onClick={() => void act('Reconcile', 'POST', '/v1/reconcile')}>Settle effects now</button>
        </div>
        <Table rows={stops.rows} cols={['scope', 'scope_id', 'stopped', 'changed_by', 'reason', 'changed_at']} />
      </Section>
      <Section title="Side-effect ledger" source="telemetry">
        <Table rows={effects.rows} cols={['id', 'task_id', 'effect_type', 'target', 'status', 'external_ref', 'resolved_by']}
          actions={(r) => r.status === 'UNKNOWN' && (
            <button onClick={() => {
              const evidence = prompt('Evidence (at least 10 characters) for this resolution:') ?? '';
              const committed = confirm('Did the effect happen? OK = COMMITTED, Cancel = NOT_COMMITTED');
              void act('Resolve effect', 'POST', `/v1/side-effects/${String(r.id)}/resolve`, { resolution: committed ? 'COMMITTED' : 'NOT_COMMITTED', evidence });
            }}>Resolve</button>
          )} />
      </Section>
    </>
  );
}
