import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context, defineFacet, type SessionId, until } from "@earendil-works/pi-roam/v1";
import { Secrets } from "@earendil-works/pi-roam/v1/server/secrets";
import { kindServer, within } from "@earendil-works/pi-roam/v1/testing";
import { GithubConfigKind } from "../contract.ts";
import { githubPlugin } from "../plugin.ts";
import { createGithubServerFacet } from "../server.ts";
import { apiBaseUrl, GitHubClient, isValidHost, normalizeHost, parseRepoUrl } from "../src/client.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));

describe("GitHubClient helpers", () => {
	it("normalizes hosts and computes REST v3 base URLs for github.com and enterprise hosts", () => {
		assert.equal(normalizeHost("https://GitHub.Concur.com/"), "github.concur.com");
		assert.equal(isValidHost("github.concur.com"), true);
		assert.equal(isValidHost("not a host"), false);
		assert.equal(apiBaseUrl("github.com"), "https://api.github.com");
		assert.equal(apiBaseUrl("github.concur.com"), "https://github.concur.com/api/v3");
		assert.deepEqual(parseRepoUrl("https://github.tools.sap/I859511/mene.git"), {
			host: "github.tools.sap",
			owner: "I859511",
			name: "mene",
		});
	});

	it("retries transient 503 GETs and parses rate-limit headers", async () => {
		let calls = 0;
		const fakeFetch = (async () => {
			calls += 1;
			if (calls === 1) return new Response("unavailable", { status: 503 });
			return new Response(JSON.stringify({ login: "mene-serviceuser" }), {
				status: 200,
				headers: {
					"content-type": "application/json",
					"x-ratelimit-remaining": "4812",
					"x-ratelimit-limit": "5000",
					"x-ratelimit-reset": "1700003600",
				},
			});
		}) as unknown as typeof fetch;

		const client = new GitHubClient("tok", "github.concur.com", { fetchImpl: fakeFetch, retryDelayMs: 1 });
		const verified = await client.verifyAndRateLimit();
		assert.equal(calls, 2);
		assert.equal(verified.login, "mene-serviceuser");
		assert.equal(verified.remaining, 4812);
		assert.equal(verified.limit, 5000);
	});
});

describe("gefersonhess.github server", () => {
	it("supports multi-host env var and Vault PAT auth, tests connectivity, and enforces RBAC", async () => {
		const fakeFetch = (async (url: string | URL, init?: RequestInit) => {
			const headers = init?.headers as Record<string, string> | undefined;
			const auth = headers?.["Authorization"] ?? "";
			const target = String(url);
			if (target.startsWith("https://github.concur.com/api/v3/user") && auth === "token env-concur-tok") {
				return new Response(JSON.stringify({ login: "mene-serviceuser" }), {
					status: 200,
					headers: {
						"content-type": "application/json",
						"x-ratelimit-remaining": "4900",
						"x-ratelimit-limit": "5000",
						"x-ratelimit-reset": "1700003600",
					},
				});
			}
			if (target.startsWith("https://github.tools.sap/api/v3/user") && auth === "token vault-sap-pat") {
				return new Response(JSON.stringify({ login: "I859511" }), {
					status: 200,
					headers: {
						"content-type": "application/json",
						"x-ratelimit-remaining": "4980",
						"x-ratelimit-limit": "5000",
						"x-ratelimit-reset": "1700003600",
					},
				});
			}
			return new Response("unauthorized", { status: 401 });
		}) as unknown as typeof fetch;

		const vault = new Map<string, Uint8Array>();
		let seq = 0;
		const memorySecretsFacet = defineFacet((host) => {
			host.serve(Secrets, () => ({
				put: async ({ thing, value }) => {
					const token = `tok-${String(++seq)}`;
					vault.set(`${thing}:${token}`, new Uint8Array(value));
					return token;
				},
				get: async ({ thing, token }) => {
					const bytes = vault.get(`${thing}:${token}`);
					if (!bytes) throw Object.assign(new Error("not found"), { code: "not_found" });
					return new Uint8Array(bytes);
				},
				replace: async ({ thing, token, value }) => {
					vault.set(`${thing}:${token}`, new Uint8Array(value));
					return null;
				},
				remove: async ({ thing, token }) => {
					vault.delete(`${thing}:${token}`);
					return null;
				},
				keepOnly: async ({ thing, tokens }) => {
					const keep = new Set(tokens ?? []);
					for (const key of vault.keys()) {
						if (key.startsWith(`${thing}:`) && !keep.has(key.slice(thing.length + 1))) {
							vault.delete(key);
						}
					}
					return null;
				},
				seal: async () => {
					throw new Error("unused in test");
				},
				unseal: async () => {
					throw new Error("unused in test");
				},
				stageRecoveryKey: async () => null,
				unstageRecoveryKey: async () => null,
			}));
		});

		const k = await kindServer(
			{
				name: githubPlugin.name,
				root: ROOT,
				server: createGithubServerFacet({
					fetchImpl: fakeFetch,
					retryDelayMs: 1,
					env: { MENE_GITHUB_TOKEN: "env-concur-tok" },
				}),
			},
			GithubConfigKind,
			context,
			[{ name: "test.secrets", facet: memorySecretsFacet }],
		);

		try {
			const viewerUser = await k.person("ViewerUser");
			const editorUser = await k.person("EditorUser");
			const projectWs = await k.workspace("01a20000-0000-7000-8000-000000000001" as SessionId);
			const cfgThing = await k.thingIn(projectWs);

			await k.role(projectWs, cfgThing, { kind: "person", person: viewerUser.person }, "viewer");
			await k.role(projectWs, cfgThing, { kind: "person", person: editorUser.person }, "editor");

			await k.holding(editorUser, projectWs, cfgThing, async (ref, ctx) => {
				const initial = await until(ref.hosts!, (rows) => rows.length >= 3, within("seeded hosts", ctx));
				assert.ok(initial.some((h) => h.host === "github.concur.com"));

				// Env-var host test
				const concurRes = await ref.testHost!({ host: "github.concur.com" }, ctx);
				assert.equal(concurRes.ok, true);
				assert.equal(concurRes.login, "mene-serviceuser");
				assert.equal(concurRes.remaining, 4900);
				assert.equal(concurRes.source, "env");

				// Seal Vault PAT for github.tools.sap and verify zero leakage
				const sealed = await ref.setHostToken!({ host: "github.tools.sap", token: "vault-sap-pat" }, ctx);
				assert.equal(sealed.vaultConfigured, true);
				assert.equal(JSON.stringify(sealed).includes("vault-sap-pat"), false);

				const sapRes = await ref.testHost!({ host: "github.tools.sap" }, ctx);
				assert.equal(sapRes.ok, true);
				assert.equal(sapRes.login, "I859511");
				assert.equal(sapRes.source, "vault");

				// Add a custom fourth host
				const added = await ref.upsertHost!(
					{ host: "git.internal.corp", authMode: "env", envVar: "CORP_GH_TOKEN", defaultOrg: "platform" },
					ctx,
				);
				assert.equal(added.host, "git.internal.corp");

				// Clear PAT
				const cleared = await ref.clearHostToken!({ host: "github.tools.sap" }, ctx);
				assert.equal(cleared.vaultConfigured, false);
			});

			// Viewer can read sanitized profiles but has no edit methods
			await k.holding(viewerUser, projectWs, cfgThing, async (ref, ctx) => {
				assert.equal(ref.upsertHost, undefined);
				assert.equal(ref.setHostToken, undefined);
				assert.equal(ref.testHost, undefined);
				const rows = await until(ref.hosts!, (r) => r.length >= 4, within("viewer read", ctx));
				assert.equal(JSON.stringify(rows).includes("vault-sap-pat"), false);
				assert.equal(JSON.stringify(rows).includes("env-concur-tok"), false);
			});
		} finally {
			await k.close();
		}
	});
});
