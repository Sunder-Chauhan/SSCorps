/** Local adapters run only in an explicitly local environment (allow-list; anything else fails closed). */
const LOCAL_ENVIRONMENTS: ReadonlySet<string> = new Set(['development', 'test']);

export function assertLocalEnvironment(adapter: string, decision: string, env: string | undefined): void {
  if (!env || !LOCAL_ENVIRONMENTS.has(env)) {
    throw new Error(`${adapter} runs only when SSCORPS_ENV is development or test (got ${env ?? 'unset'}); ${decision} required`);
  }
}
