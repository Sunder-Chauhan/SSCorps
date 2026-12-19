// Local development only: give the NOLOGIN application roles a login password taken from the
// role-specific connection URLs in .env. Refuses to run against anything but a loopback host.
import { fileURLToPath } from 'node:url';
import { createPool, requireEnv, usesPublicPassword } from './index.ts';

const ROLE_ENV: Record<string, string> = {
  sscorps_control: 'SSCORPS_CONTROL_DATABASE_URL',
  sscorps_runtime: 'SSCORPS_RUNTIME_DATABASE_URL',
  sscorps_gateway: 'SSCORPS_GATEWAY_DATABASE_URL',
  sscorps_verifier: 'SSCORPS_VERIFIER_DATABASE_URL',
};

export async function enableDevLogins(ownerUrl: string): Promise<void> {
  const host = new URL(ownerUrl).hostname;
  if (!['127.0.0.1', 'localhost', '[::1]'].includes(host)) throw new Error(`Refusing to set development passwords on non-local host ${host}`);
  // Published passwords are allowed only where explicitly opted in: CI's throwaway service container.
  // The opt-in counts only on a CI runner (VER-P8R-005b): a developer machine cannot switch it on.
  if (!(process.env.SSCORPS_ALLOW_PUBLIC_DEV_PASSWORDS === '1' && process.env.CI === 'true')) {
    const public_ = ['SSCORPS_DATABASE_URL', ...Object.values(ROLE_ENV)].filter((n) => usesPublicPassword(process.env[n] ?? ''));
    if (public_.length) throw new Error(`${public_.join(', ')} use a password published in this repository. Run \`sscorps init\` to generate your own, then \`sscorps install\`.`);
  }
  const pool = createPool(ownerUrl);
  try {
    for (const [role, envName] of Object.entries(ROLE_ENV)) {
      const password = decodeURIComponent(new URL(requireEnv(envName)).password);
      const quoted = (await pool.query<{ q: string }>('SELECT quote_literal($1) AS q', [password])).rows[0]?.q;
      if (!quoted) throw new Error('Could not quote password');
      await pool.query(`ALTER ROLE ${role} LOGIN PASSWORD ${quoted}`);
    }
  } finally {
    await pool.end();
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  await enableDevLogins(requireEnv('SSCORPS_DATABASE_URL'));
  console.log('Development logins enabled for application roles.');
}
