// @vitest-environment happy-dom
// Render tests for the Command Center (VER-P8-CQO-006): the real App component in a DOM, with the control
// plane and identity provider replaced by a scripted fetch. They check what a human sees and sends.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App.tsx';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const b64u = (o: unknown): string => btoa(JSON.stringify(o)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const exp = () => Math.floor(Date.now() / 1000) + 600;
const localSession = (claims: Record<string, unknown>): string => `${b64u({ kind: 'human', aud: 'sscorps-control', exp: exp(), ...claims })}.sig`;

interface Reply { status?: number; body: unknown }
type Handler = (init?: RequestInit) => Reply;
let calls: { url: string; init?: RequestInit }[] = [];

/** Routes: exact URL (method-qualified with "POST ") → reply. Unknown /v1 GETs return an empty listing. */
function scriptFetch(routes: Record<string, Reply | Handler>): void {
  calls = [];
  vi.stubGlobal('fetch', vi.fn((input: string, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, ...(init ? { init } : {}) });
    const method = init?.method ?? 'GET';
    const route = routes[`${method} ${url}`] ?? (method === 'GET' ? routes[url] : undefined);
    const reply = typeof route === 'function' ? route(init) : route
      ?? (method === 'GET' && url.startsWith('/v1/') ? { body: { source: 'telemetry', rows: [] } } : { status: 404, body: { error: 'NOT_FOUND', message: url } });
    return Promise.resolve(new Response(JSON.stringify(reply.body), { status: reply.status ?? 200, headers: { 'content-type': 'application/json' } }));
  }));
}

let container: HTMLDivElement;
let root: Root;
const settle = async () => { for (let i = 0; i < 4; i += 1) await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };
async function render(): Promise<void> {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => { root.render(<App />); });
  await settle();
}
const button = (label: string): HTMLButtonElement => {
  const b = [...container.querySelectorAll('button')].find((x) => x.textContent === label);
  if (!b) throw new Error(`no button "${label}" in: ${container.textContent ?? ''}`);
  return b;
};
const click = async (label: string) => { await act(async () => { button(label).click(); }); await settle(); };
const apiCalls = () => calls.filter((c) => c.url.startsWith('/v1/') && c.url !== '/v1/auth/config');

beforeEach(() => { sessionStorage.clear(); history.replaceState(null, '', '/'); });
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Command Center (local development sign-in)', () => {
  it('asks for a development session when signed out, and calls no data endpoint', async () => {
    scriptFetch({ '/v1/auth/config': { body: { mode: 'local' } } });
    await render();
    expect(container.querySelector('textarea[aria-label="Session token"]')).not.toBeNull();
    expect(apiCalls()).toEqual([]);
  });

  it('shows who is signed in and whether step-up is fresh, and sends the session on every call', async () => {
    const token = localSession({ sub: 'ceo', roles: ['human_ceo'], step_up_at: Date.now() });
    sessionStorage.setItem('sscorps.session', token);
    scriptFetch({ '/v1/auth/config': { body: { mode: 'local' } } });
    await render();
    expect(container.querySelector('.who')?.textContent).toContain('ceo · human_ceo');
    expect(container.querySelector('.who')?.textContent).toContain('step-up fresh');
    expect(apiCalls().length).toBeGreaterThan(0);
    for (const c of apiCalls()) expect((c.init?.headers as Record<string, string>).authorization).toBe(`Bearer ${token}`);
  });

  it('marks a stale session as having no step-up', async () => {
    sessionStorage.setItem('sscorps.session', localSession({ sub: 'dev', roles: ['developer'], step_up_at: Date.now() - 10 * 60_000 }));
    scriptFetch({ '/v1/auth/config': { body: { mode: 'local' } } });
    await render();
    expect(container.querySelector('.who .warn')?.textContent).toBe('no step-up');
  });

  it('labels AI-written columns as claims and sends task controls to the control plane (CQO-005)', async () => {
    sessionStorage.setItem('sscorps.session', localSession({ sub: 'ceo', roles: ['human_ceo'] }));
    scriptFetch({
      '/v1/auth/config': { body: { mode: 'local' } },
      '/v1/tasks': { body: { source: 'mixed', claim_fields: ['title'], rows: [{ id: 't1', title: 'Write the brief', state: 'READY' }] } },
      'POST /v1/tasks/t1/pause': { body: { state: 'PAUSED' } },
    });
    await render();
    await click('Tasks');
    const titleHeader = [...container.querySelectorAll('th')].find((th) => th.textContent?.startsWith('title'));
    expect(titleHeader?.querySelector('.badge.claim')).not.toBeNull();
    expect(container.querySelector('td.claim')?.textContent).toBe('Write the brief');
    expect(container.querySelector('h2 .badge')?.textContent).toBe('mixed');
    await click('Pause');
    expect(calls.some((c) => c.url === '/v1/tasks/t1/pause' && c.init?.method === 'POST')).toBe(true);
  });

  it('explains a step-up refusal instead of failing silently', async () => {
    sessionStorage.setItem('sscorps.session', localSession({ sub: 'ceo', roles: ['human_ceo'] }));
    scriptFetch({
      '/v1/auth/config': { body: { mode: 'local' } },
      '/v1/approvals': { body: { source: 'mixed', claim_fields: ['summary'], rows: [{ id: 'a1', kind: 'plan', tier: 4, summary: 'Ship it', status: 'pending' }] } },
      'POST /v1/approvals/a1/decision': { status: 403, body: { error: 'DENIED', message: 'Tier 4 needs a fresh step-up' } },
    });
    await render();
    await click('Approvals');
    await click('Approve');
    const sent = calls.find((c) => c.url === '/v1/approvals/a1/decision');
    expect(JSON.parse(String(sent?.init?.body))).toEqual({ decision: 'approved' });
    expect(container.querySelector('.notice')?.textContent).toContain('Step-up required');
  });
});

describe('Command Center (OIDC sign-in, D8)', () => {
  const ISSUER = 'http://127.0.0.1:18080/realms/sscorps';
  const discovery = { body: { authorization_endpoint: `${ISSUER}/auth`, token_endpoint: `${ISSUER}/token` } };
  const oidcConfig = { body: { mode: 'oidc', issuer: ISSUER, client_id: 'sscorps-command-center' } };

  it('redirects to the identity provider with PKCE (S256) and a state it remembers', async () => {
    scriptFetch({ '/v1/auth/config': oidcConfig, [`${ISSUER}/.well-known/openid-configuration`]: discovery });
    const assign = vi.spyOn(window.location, 'assign').mockImplementation(() => undefined);
    await render();
    expect(container.querySelector('textarea')).toBeNull();
    await click('Sign in');
    const url = new URL(String(assign.mock.calls[0]?.[0]));
    const saved = JSON.parse(sessionStorage.getItem('sscorps.pkce') ?? '{}') as { verifier: string; state: string };
    expect(url.origin + url.pathname).toBe(`${ISSUER}/auth`);
    expect(Object.fromEntries(url.searchParams)).toMatchObject({ response_type: 'code', client_id: 'sscorps-command-center', code_challenge_method: 'S256', state: saved.state });
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(saved.verifier));
    const challenge = btoa(String.fromCharCode(...new Uint8Array(digest))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    expect(url.searchParams.get('code_challenge')).toBe(challenge);
    expect(url.searchParams.get('prompt')).toBeNull();
  });

  it('redeems the code with the verifier, removes it from the URL, and signs in', async () => {
    sessionStorage.setItem('sscorps.pkce', JSON.stringify({ verifier: 'v'.repeat(43), state: 'st-1' }));
    history.replaceState(null, '', '/?code=abc&state=st-1');
    const access = `${b64u({ alg: 'RS256' })}.${b64u({ sub: 'u1', preferred_username: 'chauhan', exp: exp(), auth_time: Math.floor(Date.now() / 1000), realm_access: { roles: ['human_ceo', 'offline_access', 'default-roles-sscorps'] } })}.sig`;
    scriptFetch({
      '/v1/auth/config': oidcConfig,
      [`${ISSUER}/.well-known/openid-configuration`]: discovery,
      [`POST ${ISSUER}/token`]: { body: { access_token: access } },
    });
    await render();
    const form = new URLSearchParams(String(calls.find((c) => c.url === `${ISSUER}/token`)?.init?.body));
    expect(Object.fromEntries(form)).toMatchObject({ grant_type: 'authorization_code', code: 'abc', code_verifier: 'v'.repeat(43), client_id: 'sscorps-command-center' });
    expect(location.search).toBe('');
    expect(sessionStorage.getItem('sscorps.pkce')).toBeNull();
    expect(container.querySelector('.who')?.textContent).toContain('chauhan · human_ceo ·'); // IdP default roles not shown
  });

  it('refuses a callback whose state does not match, without calling the token endpoint', async () => {
    sessionStorage.setItem('sscorps.pkce', JSON.stringify({ verifier: 'v'.repeat(43), state: 'expected' }));
    history.replaceState(null, '', '/?code=abc&state=forged');
    scriptFetch({ '/v1/auth/config': oidcConfig, [`${ISSUER}/.well-known/openid-configuration`]: discovery });
    await render();
    expect(container.querySelector('[role="alert"]')?.textContent).toBe('sign-in state mismatch');
    expect(calls.some((c) => c.url.endsWith('/token'))).toBe(false);
    expect(container.querySelector('.who')).toBeNull();
  });
});
