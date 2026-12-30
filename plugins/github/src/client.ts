// Multi-host GitHub REST v3 client (github.com + GitHub Enterprise hosts).
// Uses native `fetch` with transient retry/backoff on network errors and 502/503/504 responses.

export interface RepoRef {
	readonly host: string;
	readonly owner: string;
	readonly name: string;
}

export interface MergedPr {
	readonly number: number;
	readonly title: string;
	readonly author: string;
	readonly mergedAt: string;
	readonly url: string;
	readonly labels: readonly string[];
	readonly baseRef?: string;
}

export interface OpenPr {
	readonly number: number;
	readonly title: string;
	readonly body: string;
	readonly author: string;
	readonly draft: boolean;
	readonly baseRef: string;
	readonly headSha: string;
	readonly updatedAt: string;
	readonly url: string;
	readonly labels: readonly string[];
}

export interface CreatedPr {
	readonly number: number;
	readonly url: string;
}

export interface HostVerification {
	readonly login: string;
	readonly remaining: number;
	readonly limit: number;
	readonly resetAt: number;
}

export type PrStatus = "open" | "merged" | "closed" | "ready";

/** Normalizes a GitHub host string (strips scheme, trailing slashes, lowercases). */
export function normalizeHost(raw: string): string {
	return raw
		.trim()
		.replace(/^https?:\/\//i, "")
		.replace(/\/.*$/, "")
		.toLowerCase();
}

/** Validates a hostname such as `github.com` or `github.concur.com`. */
export function isValidHost(host: string): boolean {
	return /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/.test(host);
}

/** Parses `"github.concur.com/org/repo"` (or with `https://` / `.git`) into host/owner/name. */
export function parseRepoUrl(repoStr: string): RepoRef {
	const cleaned = repoStr
		.trim()
		.replace(/^https?:\/\//i, "")
		.replace(/\.git$/i, "")
		.replace(/\/+$/, "");
	const parts = cleaned.split("/");
	if (parts.length < 3 || !parts[0] || !parts[1] || !parts[2]) {
		throw new Error(`Invalid repo URL '${repoStr}': expected host/owner/repo`);
	}
	return { host: normalizeHost(parts[0]), owner: parts[1], name: parts[2] };
}

/** Builds the web PR URL for a `host/owner/repo` and PR number. */
export function prUrlOf(repo: string, number: number): string {
	const ref = parseRepoUrl(repo);
	return `https://${ref.host}/${ref.owner}/${ref.name}/pull/${String(number)}`;
}

/** REST v3 base URL: `https://api.github.com` for github.com, `https://<host>/api/v3` for enterprise hosts. */
export function apiBaseUrl(hostOrRef: string | RepoRef): string {
	const host = typeof hostOrRef === "string" ? normalizeHost(hostOrRef) : normalizeHost(hostOrRef.host);
	return host === "github.com" ? "https://api.github.com" : `https://${host}/api/v3`;
}

interface GhPull {
	number: number;
	title: string;
	body?: string | null;
	html_url?: string | null;
	user?: { login: string } | null;
	merged_at?: string | null;
	updated_at?: string | null;
	base?: { ref: string } | null;
	head?: { ref: string; sha: string } | null;
	labels?: { name: string }[];
	state?: string | null;
	merged?: boolean | null;
	draft?: boolean | null;
}

export class GitHubClient {
	readonly #baseUrl: string;
	readonly #token: string;
	readonly #fetchImpl: typeof fetch;
	readonly #retryDelayMs: number;

	constructor(
		token: string,
		hostOrRef: string | RepoRef,
		options?: { readonly fetchImpl?: typeof fetch; readonly retryDelayMs?: number },
	) {
		if (!token.trim()) {
			throw new Error("GitHub token is empty");
		}
		this.#token = token.trim();
		this.#baseUrl = apiBaseUrl(hostOrRef);
		this.#fetchImpl = options?.fetchImpl ?? fetch;
		this.#retryDelayMs = options?.retryDelayMs ?? 1000;
	}

	async request(
		path: string,
		options: { readonly method?: string; readonly accept?: string; readonly body?: unknown } = {},
	): Promise<Response> {
		const url = `${this.#baseUrl}${path}`;
		const method = options.method ?? "GET";
		const headers: Record<string, string> = {
			Authorization: `token ${this.#token}`,
			"User-Agent": "gefersonhess-github-roam/0.1",
			Accept: options.accept ?? "application/vnd.github.v3+json",
		};
		if (options.body !== undefined) {
			headers["Content-Type"] = "application/json";
		}

		const attempts = method === "GET" ? 3 : 1;
		let lastError: unknown;
		for (let attempt = 0; attempt < attempts; attempt += 1) {
			try {
				const resp = await this.#fetchImpl(url, {
					method,
					headers,
					...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
					signal: AbortSignal.timeout(30_000),
				});
				if (attempt + 1 < attempts && (resp.status === 502 || resp.status === 503 || resp.status === 504)) {
					await new Promise((resolve) => setTimeout(resolve, this.#retryDelayMs * 2 ** attempt));
					continue;
				}
				return resp;
			} catch (error) {
				lastError = error;
				if (attempt + 1 < attempts) {
					await new Promise((resolve) => setTimeout(resolve, this.#retryDelayMs * 2 ** attempt));
				}
			}
		}
		throw new Error(
			`GitHub HTTP request failed: ${lastError instanceof Error ? lastError.message : String(lastError)}`,
		);
	}

	/** Verifies the token against `/user` and reads core rate-limit headers or `/rate_limit`. */
	async verifyAndRateLimit(): Promise<HostVerification> {
		const userResp = await this.request("/user");
		if (!userResp.ok) {
			throw new Error(`GitHub authentication failed (${String(userResp.status)})`);
		}
		const user = (await userResp.json()) as { login?: string };
		const headerRemaining = Number.parseInt(userResp.headers.get("x-ratelimit-remaining") ?? "", 10);
		const headerLimit = Number.parseInt(userResp.headers.get("x-ratelimit-limit") ?? "", 10);
		const headerReset = Number.parseInt(userResp.headers.get("x-ratelimit-reset") ?? "", 10);

		if (Number.isFinite(headerRemaining) && Number.isFinite(headerLimit)) {
			return {
				login: user.login ?? "",
				remaining: headerRemaining,
				limit: headerLimit,
				resetAt: Number.isFinite(headerReset) ? headerReset * 1000 : 0,
			};
		}

		const rlResp = await this.request("/rate_limit");
		if (rlResp.ok) {
			const rl = (await rlResp.json()) as {
				resources?: { core?: { remaining?: number; limit?: number; reset?: number } };
			};
			const core = rl.resources?.core;
			return {
				login: user.login ?? "",
				remaining: core?.remaining ?? 0,
				limit: core?.limit ?? 0,
				resetAt: (core?.reset ?? 0) * 1000,
			};
		}

		return { login: user.login ?? "", remaining: 0, limit: 0, resetAt: 0 };
	}

	async listOpenPrs(owner: string, repo: string): Promise<OpenPr[]> {
		const resp = await this.request(`/repos/${owner}/${repo}/pulls?state=open&per_page=100`);
		if (!resp.ok) {
			throw new Error(`GitHub API error (${String(resp.status)}): ${await resp.text()}`);
		}
		const prs = (await resp.json()) as GhPull[];
		return prs.map((pr) => ({
			number: pr.number,
			title: pr.title,
			body: pr.body ?? "",
			author: pr.user?.login ?? "",
			draft: pr.draft === true,
			baseRef: pr.base?.ref ?? "",
			headSha: pr.head?.sha ?? "",
			updatedAt: pr.updated_at ?? "",
			url: pr.html_url ?? "",
			labels: (pr.labels ?? []).map((l) => l.name),
		}));
	}

	async listMergedPrsSince(owner: string, repo: string, since: string, baseBranch?: string): Promise<MergedPr[]> {
		const all: MergedPr[] = [];
		let page = 1;
		for (;;) {
			let path = `/repos/${owner}/${repo}/pulls?state=closed&sort=updated&direction=desc&per_page=100&page=${String(page)}`;
			if (baseBranch) path += `&base=${encodeURIComponent(baseBranch)}`;
			const resp = await this.request(path);
			if (!resp.ok) {
				throw new Error(`GitHub API error (${String(resp.status)}): ${await resp.text()}`);
			}
			const prs = (await resp.json()) as GhPull[];
			if (prs.length === 0) break;

			let foundOlder = false;
			for (const pr of prs) {
				if (pr.merged_at) {
					if (pr.merged_at <= since) {
						foundOlder = true;
						break;
					}
					all.push({
						number: pr.number,
						title: pr.title,
						author: pr.user?.login ?? "",
						mergedAt: pr.merged_at,
						url: pr.html_url ?? "",
						labels: (pr.labels ?? []).map((l) => l.name),
						...(pr.base?.ref ? { baseRef: pr.base.ref } : {}),
					});
				}
			}
			if (foundOlder || prs.length < 100) break;
			page += 1;
		}
		return all;
	}
}
