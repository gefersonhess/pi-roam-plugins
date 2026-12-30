// Server facet of `gefersonhess.github`:
// - Serves `GithubStore` (per-thing host configs + opaque Vault token refs + rate-limit status).
// - Keeps reactive sanitized host list in `StoredHosts` (`thingValue`) so every page/worker sees updates live.
// - Follows common GitHub env vars in the login shell via `ShellVariableFollowers`.
// - Serves `GithubTokenService` (`contract.server.ts`) for server-only token resolution by `mene` & `zane`.

import {
	arr,
	type Ctx,
	defineFacet,
	invalid,
	type PiRoamPrincipal,
	type ThingId,
	until,
} from "@earendil-works/pi-roam/v1";
import { OneThing, thingServer } from "@earendil-works/pi-roam/v1/server";
import { Secrets, withSecret } from "@earendil-works/pi-roam/v1/server/secrets";
import { ShellVariableFollowers } from "@earendil-works/pi-roam/v1/server/shell-env";
import { readVaultSecretString, resolveSecret, ShellEnvCache } from "@gefersonhess/roam-ops-kit/secrets";
import { GithubTokenService } from "./contract.server.ts";
import {
	DEFAULT_GITHUB_HOSTS,
	GithubConfigKind,
	type GithubHostProfile,
	GithubHostProfile as GithubHostProfileSchema,
	type HostConnectionStatus,
} from "./contract.ts";
import { messages } from "./messages.ts";
import { githubPlugin } from "./plugin.ts";
import { GitHubClient, isValidHost, normalizeHost } from "./src/client.ts";
import { GithubStore, type StoredHostRecord, serveGithubStore, toPublicHostProfile } from "./src/store.ts";

const DEFAULT_FOLLOWED_ENV_VARS = [
	"GITHUB_TOKEN",
	"GH_TOKEN",
	"MENE_GITHUB_TOKEN",
	"CONCUR_GITHUB_TOKEN",
	"SAP_GITHUB_TOKEN",
] as const;

const StoredHosts = githubPlugin.thingValue(GithubConfigKind, "hosts-value", {
	version: 1,
	schema: arr(GithubHostProfileSchema, { max: 30 }),
	empty: [],
});

export interface ServeGithubOptions {
	readonly fetchImpl?: typeof fetch;
	readonly retryDelayMs?: number;
	readonly env?: Readonly<Record<string, string | undefined>>;
}

export function createGithubServerFacet(options: ServeGithubOptions = {}) {
	return defineFacet((host, facet) => {
		serveGithubStore(host);

		const shellEnv = new ShellEnvCache();
		facet.contribute(ShellVariableFollowers, [
			shellEnv.follower(githubPlugin.id("env-tokens"), DEFAULT_FOLLOWED_ENV_VARS),
		]);

		const resolveHostAuth = async (
			thing: ThingId,
			hostName: string,
			fallbackEnvVar: string | undefined,
			ctx: Ctx<PiRoamPrincipal>,
		): Promise<{
			readonly host: string;
			readonly token: string;
			readonly source: "vault" | "shell" | "env";
		} | null> => {
			const store = await ctx.get(GithubStore, {});
			const normalized = normalizeHost(hostName);
			const row: StoredHostRecord | null = await store.getHost({ thing, host: normalized }, ctx);

			const readVault =
				row?.vaultToken !== undefined
					? async () => {
							const token = row.vaultToken;
							if (!token) return null;
							return readVaultSecretString(async () => {
								const secrets = await ctx.get(Secrets, {});
								return withSecret(secrets, { thing, token }, (bytes) => new Uint8Array(bytes), ctx);
							});
						}
					: undefined;

			const envVar = row?.envVar ?? fallbackEnvVar;
			const resolved = await resolveSecret({
				...(row?.authMode === "vault" || row?.vaultToken ? { readVault } : {}),
				shellCache: shellEnv,
				...(envVar ? { envVar } : {}),
				...(options.env ? { env: options.env } : {}),
			});

			if (!resolved) return null;
			return { host: normalized, token: resolved.value, source: resolved.source };
		};

		host.serve(GithubTokenService, (_params, _self) => ({
			resolveToken: async ({ host: rawHost, configThing, fallbackEnvVar }, ctx) => {
				let targetThing = configThing;
				if (!targetThing) {
					const one = await ctx.get(OneThing, { kind: GithubConfigKind.name });
					const found = await until(one.thing, (v) => v !== undefined, ctx);
					if (!found) return null;
					targetThing = found;
				}
				return resolveHostAuth(targetThing, rawHost, fallbackEnvVar, ctx);
			},
		}));

		thingServer(host, GithubConfigKind, {
			values: [StoredHosts],
			making: async ({ thing, input }, ctx) => {
				const store = await ctx.get(GithubStore, {});
				const seedHosts = input.hosts ?? DEFAULT_GITHUB_HOSTS;
				const profiles: GithubHostProfile[] = [];
				for (const entry of seedHosts) {
					const normalized = normalizeHost(entry.host);
					if (!isValidHost(normalized)) continue;
					const saved = await store.upsertHost(
						{
							thing: thing as ThingId,
							input: {
								host: normalized,
								authMode: entry.authMode,
								...(entry.envVar ? { envVar: entry.envVar } : {}),
								...(entry.defaultOrg ? { defaultOrg: entry.defaultOrg } : {}),
							},
						},
						ctx,
					);
					profiles.push(toPublicHostProfile(saved));
				}
				profiles.sort((a, b) => a.host.localeCompare(b.host));
				await StoredHosts.start(thing, profiles, ctx);
			},
			deleted: async (thing, ctx) => {
				const store = await ctx.get(GithubStore, {});
				const tokens = await store.deleteThing({ thing: thing as ThingId }, ctx);
				if (tokens.length > 0) {
					const secrets = await ctx.get(Secrets, {});
					for (const token of tokens) {
						try {
							await secrets.remove({ thing: thing as ThingId, token }, ctx);
						} catch {
							// Best-effort secret cleanup on thing deletion.
						}
					}
				}
			},
			implement: ({ thing, self }) => {
				const store = self.get(GithubStore, {});
				const hostsVal = StoredHosts.at(self, thing);

				const syncHosts = async (ctx: Ctx<PiRoamPrincipal>) => {
					const rows = await store.listByThing({ thing: thing as ThingId }, ctx);
					const next = rows.map(toPublicHostProfile);
					await hostsVal.update(() => next, ctx);
				};

				return {
					hosts: () => hostsVal.value,

					upsertHost: async (input, ctx) => {
						const normalized = normalizeHost(input.host);
						if (!isValidHost(normalized)) {
							throw invalid("args", `invalid GitHub host '${input.host}'`, {
								message: messages.message("invalidHost"),
							});
						}
						const saved = await store.upsertHost(
							{
								thing: thing as ThingId,
								input: {
									host: normalized,
									authMode: input.authMode,
									...(input.envVar ? { envVar: input.envVar } : {}),
									...(input.defaultOrg ? { defaultOrg: input.defaultOrg } : {}),
								},
							},
							ctx,
						);
						await syncHosts(ctx);
						return toPublicHostProfile(saved);
					},

					removeHost: async ({ host: rawHost }, ctx) => {
						const normalized = normalizeHost(rawHost);
						const oldVaultToken = await store.removeHost({ thing: thing as ThingId, host: normalized }, ctx);
						if (oldVaultToken) {
							const secrets = await ctx.get(Secrets, {});
							try {
								await secrets.remove({ thing: thing as ThingId, token: oldVaultToken }, ctx);
							} catch {
								// Best-effort secret removal.
							}
						}
						await syncHosts(ctx);
						return null;
					},

					setHostToken: async ({ host: rawHost, token }, ctx) => {
						const normalized = normalizeHost(rawHost);
						if (!isValidHost(normalized)) {
							throw invalid("args", `invalid GitHub host '${rawHost}'`, {
								message: messages.message("invalidHost"),
							});
						}
						const trimmed = token.trim();
						if (!trimmed) {
							throw invalid("args", "empty token", { message: messages.message("emptyToken") });
						}

						const existing = await store.getHost({ thing: thing as ThingId, host: normalized }, ctx);
						const secrets = await ctx.get(Secrets, {});
						const sealedToken = await secrets.put(
							{ thing: thing as ThingId, value: new TextEncoder().encode(trimmed) },
							ctx,
						);
						if (existing?.vaultToken && existing.vaultToken !== sealedToken) {
							try {
								await secrets.remove({ thing: thing as ThingId, token: existing.vaultToken }, ctx);
							} catch {
								// Best-effort cleanup of replaced secret.
							}
						}
						const updated = await store.setVaultToken(
							{ thing: thing as ThingId, host: normalized, vaultToken: sealedToken },
							ctx,
						);
						await syncHosts(ctx);
						return toPublicHostProfile(updated);
					},

					clearHostToken: async ({ host: rawHost }, ctx) => {
						const normalized = normalizeHost(rawHost);
						const existing = await store.getHost({ thing: thing as ThingId, host: normalized }, ctx);
						if (!existing) {
							throw invalid("args", `unknown host '${normalized}'`, {
								message: messages.message("hostNotFound"),
							});
						}
						if (existing.vaultToken) {
							const secrets = await ctx.get(Secrets, {});
							try {
								await secrets.remove({ thing: thing as ThingId, token: existing.vaultToken }, ctx);
							} catch {
								// Best-effort secret removal.
							}
						}
						const updated = await store.clearVaultToken({ thing: thing as ThingId, host: normalized }, ctx);
						await syncHosts(ctx);
						if (!updated) {
							throw invalid("args", `unknown host '${normalized}'`, {
								message: messages.message("hostNotFound"),
							});
						}
						return toPublicHostProfile(updated);
					},

					testHost: async ({ host: rawHost }, ctx) => {
						const normalized = normalizeHost(rawHost);
						const existing = await store.getHost({ thing: thing as ThingId, host: normalized }, ctx);
						if (!existing) {
							throw invalid("args", `unknown host '${normalized}'`, {
								message: messages.message("hostNotFound"),
							});
						}

						const now = Date.now();
						const auth = await resolveHostAuth(thing as ThingId, normalized, existing.envVar, ctx);
						let status: HostConnectionStatus;
						if (!auth) {
							status = {
								ok: false,
								checkedAt: now,
								error: "No PAT sealed in Vault and no configured environment variable is set.",
							};
						} else {
							try {
								const client = new GitHubClient(auth.token, normalized, {
									...(options.fetchImpl ? { fetchImpl: options.fetchImpl } : {}),
									...(options.retryDelayMs !== undefined ? { retryDelayMs: options.retryDelayMs } : {}),
								});
								const verified = await client.verifyAndRateLimit();
								status = {
									ok: true,
									checkedAt: now,
									login: verified.login,
									remaining: verified.remaining,
									limit: verified.limit,
									resetAt: verified.resetAt,
									source: auth.source,
								};
							} catch (error) {
								status = {
									ok: false,
									checkedAt: now,
									source: auth.source,
									error: error instanceof Error ? error.message : String(error),
								};
							}
						}

						await store.setStatus({ thing: thing as ThingId, host: normalized, status }, ctx);
						await syncHosts(ctx);
						return status;
					},
				};
			},
		});
	});
}

export default createGithubServerFacet();
