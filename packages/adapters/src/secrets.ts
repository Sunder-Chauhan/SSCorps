// SecretAdapter (ADR-ARC-008 / OQ-ARC-05). Only the gateway and control plane hold secrets.
// The production vault is an open decision; LocalSecretAdapter is for local development only
// and refuses to start when SSCORPS_ENV is 'production'.
export interface SecretAdapter {
  /** Returns the secret value or throws; values are never logged. */
  get(name: string): Promise<string>;
}

export class LocalSecretAdapter implements SecretAdapter {
  private readonly values: ReadonlyMap<string, string>;

  constructor(values: Record<string, string>, env: string | undefined = process.env.SSCORPS_ENV) {
    if (env === 'production') throw new Error('LocalSecretAdapter is not permitted in production (OQ-ARC-05 vault required)');
    this.values = new Map(Object.entries(values));
  }

  async get(name: string): Promise<string> {
    const value = this.values.get(name);
    if (value === undefined || value.length === 0) throw new Error(`Secret ${name} is not configured`);
    return value;
  }
}
