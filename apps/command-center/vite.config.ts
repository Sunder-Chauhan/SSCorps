import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path/posix';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

// CLO-006: every build ships THIRD-PARTY-NOTICES.txt listing each bundled npm package with its own
// licence text. A licence outside the allowlist fails the build (it needs a CLO decision first).
function thirdPartyNotices(): Plugin {
  return {
    name: 'sscorps-third-party-notices',
    apply: 'build',
    generateBundle(_options, bundle) {
      const pkgs = new Map<string, string>();
      for (const chunk of Object.values(bundle)) {
        if (chunk.type !== 'chunk') continue;
        for (const id of Object.keys(chunk.modules)) {
          const file = (id.replace(/^\0/, '').split('?')[0] ?? '').replace(/\\/g, '/');
          const i = file.lastIndexOf('/node_modules/');
          if (i < 0) continue;
          let dir = dirname(file);
          while (!existsSync(join(dir, 'package.json')) && dir.length > i) dir = dirname(dir);
          const pj = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) as { name: string; version: string; license?: string };
          if (pkgs.has(pj.name) || pj.name.startsWith('@sscorps/')) continue;
          const licence = pj.license ?? 'UNKNOWN';
          if (!/^(MIT|ISC|BSD-2-Clause|BSD-3-Clause|Apache-2\.0|0BSD)$/.test(licence)) {
            this.error(`bundled package ${pj.name} (${licence}) needs CLO review before it can ship`);
          }
          const lic = readdirSync(dir).find((f) => /^(licen[sc]e|copying)(\.|$)/i.test(f));
          const text = lic ? readFileSync(join(dir, lic), 'utf8').trim() : '(no licence file shipped)';
          pkgs.set(pj.name, `${'='.repeat(72)}\n${pj.name}@${pj.version} (${licence})\n${'='.repeat(72)}\n${text}\n`);
        }
      }
      const body = ['SSCorps Command Center: third-party software bundled in this build', '',
        ...[...pkgs.keys()].sort().map((k) => pkgs.get(k))].join('\n');
      this.emitFile({ type: 'asset', fileName: 'THIRD-PARTY-NOTICES.txt', source: body });
    },
  };
}

// CISO-008: the same CSP the control plane sends, so the dev server matches production.
// connect-src also allows the OIDC issuer's origin (discovery + token endpoints, D8), when one is set.
const IDP_ORIGIN = process.env.SSCORPS_OIDC_ISSUER ? new URL(process.env.SSCORPS_OIDC_ISSUER).origin : '';
const CONTENT_SECURITY_POLICY =
  `default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'${IDP_ORIGIN ? ` ${IDP_ORIGIN}` : ''}; ` +
  "object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";

/** Dev server only: stop when the sscorps supervisor is gone, so a killed supervisor leaves no UI behind (PILOT-002). */
function exitWithSupervisor(): Plugin {
  return {
    name: 'sscorps-exit-with-supervisor',
    configureServer() {
      const pid = Number(process.env.SSCORPS_SUPERVISOR_PID ?? 0);
      if (!(pid > 0)) return;
      setInterval(() => {
        try { process.kill(pid, 0); } catch (e) { if ((e as NodeJS.ErrnoException).code === 'ESRCH') process.exit(3); }
      }, 2000).unref();
    },
  };
}

export default defineConfig({
  plugins: [react(), thirdPartyNotices(), exitWithSupervisor()],
  server: {
    host: '127.0.0.1', port: 5173,
    // Dev only: Vite injects its client script and the CSS as inline elements. The built app (preview and
    // production) gets the strict policy, with the stylesheet as a file.
    headers: {
      'content-security-policy': CONTENT_SECURITY_POLICY.replace("script-src 'self'", "script-src 'self' 'unsafe-inline'")
        .replace("style-src 'self'", "style-src 'self' 'unsafe-inline'"),
      'x-frame-options': 'DENY',
    },
    proxy: { '/v1': 'http://127.0.0.1:8787', '/health': 'http://127.0.0.1:8787' },
  },
  preview: { headers: { 'content-security-policy': CONTENT_SECURITY_POLICY, 'x-frame-options': 'DENY' } },
});
