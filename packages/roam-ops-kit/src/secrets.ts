// Unified secret resolution: Pi Roam Vault -> login shell (ShellVariableFollowers) -> process.env.
// Keeps secrets strictly server-side; never logs or returns raw secret values in error messages.

import { constant } from "@earendil-works/pi-roam/v1";

/** In-memory cache of login-shell environment variables kept fresh by `ShellVariableFollowers`. */
export class ShellEnvCache {
	readonly #values = new Map<string, string>();

	set(name: string, value: string | undefined): void {
		const trimmed = value?.trim();
		if (!trimmed) {
			this.#values.delete(name);
		} else {
			this.#values.set(name, trimmed);
		}
	}

	get(name: string): string | undefined {
		return this.#values.get(name);
	}

	has(name: string): boolean {
		return this.#values.has(name);
	}

	/** Creates a contribution entry compatible with Pi Roam's `ShellVariableFollowers` registry. */
	follower(followerId: string, varNames: readonly string[]) {
		return {
			follower: followerId,
			names: constant([...varNames]),
			changed: async (name: string, value: string | undefined) => {
				this.set(name, value);
			},
			notFollowed: async () => {},
		};
	}
}

/** True when a Chord error indicates a sealed secret token is no longer present in the Vault. */
export function isSecretUnavailableError(error: unknown): boolean {
	if (error === null || typeof error !== "object") return false;
	const code = (error as { code?: unknown }).code;
	return code === "not_found" || code === "unavailable" || code === "value_unavailable";
}

/** Decodes UTF-8 bytes returned by a Vault secret reader, returning `null` if absent. */
export async function readVaultSecretString(reader: () => Promise<Uint8Array>): Promise<string | null> {
	try {
		const bytes = await reader();
		return new TextDecoder().decode(bytes);
	} catch (error) {
		if (isSecretUnavailableError(error)) return null;
		throw error;
	}
}

export interface ResolveSecretOptions {
	/** Optional async Vault reader (checked first). */
	readonly readVault?: () => Promise<string | null>;
	/** Optional login-shell variable cache populated via `ShellVariableFollowers` (checked second). */
	readonly shellCache?: ShellEnvCache;
	/** Environment variable name to check in `shellCache` and `env` (checked second & third). */
	readonly envVar?: string;
	/** Process environment map (defaults to `process.env`). */
	readonly env?: Readonly<Record<string, string | undefined>>;
}

export interface ResolvedSecret {
	readonly value: string;
	readonly source: "vault" | "shell" | "env";
}

/**
 * Resolves a secret in strict precedence order:
 * 1. Pi Roam encrypted Vault (`readVault`)
 * 2. Login shell variable (`shellCache` via `ShellVariableFollowers`)
 * 3. Server process environment (`env` / `process.env`)
 */
export async function resolveSecret(options: ResolveSecretOptions): Promise<ResolvedSecret | null> {
	if (options.readVault) {
		const fromVault = (await options.readVault())?.trim();
		if (fromVault) return { value: fromVault, source: "vault" };
	}

	const envVar = options.envVar?.trim();
	if (envVar) {
		const fromShell = options.shellCache?.get(envVar)?.trim();
		if (fromShell) return { value: fromShell, source: "shell" };

		const envMap = options.env ?? process.env;
		const fromEnv = envMap[envVar]?.trim();
		if (fromEnv) return { value: fromEnv, source: "env" };
	}

	return null;
}
