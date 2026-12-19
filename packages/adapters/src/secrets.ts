// SecretAdapter (ADR-ARC-008 / OQ-ARC-05). Only the gateway and control plane hold secrets.
// The production vault is an open decision; LocalSecretAdapter is for local development only
// and runs only when SSCORPS_ENV is 'development' or 'test'.
import { assertLocalEnvironment } from './environment.ts';

export interface SecretAdapter {
  /** Returns the secret value or throws; values are never logged. */
  get(name: string): Promise<string>;
}

export class LocalSecretAdapter implements SecretAdapter {
  private readonly values: ReadonlyMap<string, string>;

  constructor(values: Record<string, string>, env: string | undefined = process.env.SSCORPS_ENV) {
    assertLocalEnvironment('LocalSecretAdapter', 'OQ-ARC-05 vault', env);
    this.values = new Map(Object.entries(values));
  }

  async get(name: string): Promise<string> {
    const value = this.values.get(name);
    if (value === undefined || value.length === 0) throw new Error(`Secret ${name} is not configured`);
    return value;
  }
}
