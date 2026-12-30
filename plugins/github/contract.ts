// Shared contract across server, worker, and web facets of `gefersonhess.github`:
// - `GithubConfigKind` (`gefersonhess.github.config`): multi-host GitHub profiles (github.com, enterprise hosts),
//   per-host auth mode ("env" | "vault"), sanitized Vault status, and live rate-limit test results.
// - Raw PAT values NEVER appear in state or method responses; they stay server-side behind `contract.server.ts`.

import {
	admin,
	arr,
	bool,
	editor,
	type IdOf,
	int,
	method,
	nul,
	obj,
	oneOf,
	opt,
	type Static,
	str,
	viewer,
} from "@earendil-works/pi-roam/v1";
import { messages } from "./messages.ts";
import { githubPlugin } from "./plugin.ts";

export { messages } from "./messages.ts";

export const HostAuthMode = oneOf("env", "vault");
export type HostAuthMode = Static<typeof HostAuthMode>;

export const HostConnectionStatus = obj({
	ok: bool(),
	checkedAt: int({ min: 0 }),
	login: opt(str({ max: 120 })),
	remaining: opt(int({ min: 0 })),
	limit: opt(int({ min: 0 })),
	resetAt: opt(int({ min: 0 })),
	source: opt(oneOf("vault", "shell", "env")),
	error: opt(str({ max: 500 })),
});
export type HostConnectionStatus = Static<typeof HostConnectionStatus>;

/** Sanitized view of one configured GitHub host profile (never carries raw secret values). */
export const GithubHostProfile = obj({
	host: str({ min: 1, max: 200 }),
	authMode: HostAuthMode,
	envVar: opt(str({ max: 120 })),
	defaultOrg: opt(str({ max: 120 })),
	vaultConfigured: bool(),
	lastStatus: opt(HostConnectionStatus),
});
export type GithubHostProfile = Static<typeof GithubHostProfile>;

export const UpsertHostInput = obj({
	host: str({ min: 1, max: 200 }),
	authMode: HostAuthMode,
	envVar: opt(str({ max: 120 })),
	defaultOrg: opt(str({ max: 120 })),
});
export type UpsertHostInput = Static<typeof UpsertHostInput>;

export const SeedHostInput = obj({
	host: str({ min: 1, max: 200 }),
	authMode: HostAuthMode,
	envVar: opt(str({ max: 120 })),
	defaultOrg: opt(str({ max: 120 })),
});

export const GithubConfigInput = obj({
	hosts: opt(arr(SeedHostInput, { max: 30 })),
});
export type GithubConfigInput = Static<typeof GithubConfigInput>;

export const DEFAULT_GITHUB_HOSTS: readonly Static<typeof SeedHostInput>[] = [
	{ host: "github.concur.com", authMode: "env", envVar: "MENE_GITHUB_TOKEN" },
	{ host: "github.tools.sap", authMode: "env", envVar: "SAP_GITHUB_TOKEN" },
	{ host: "github.com", authMode: "env", envVar: "GITHUB_TOKEN" },
];

/**
 * `GithubConfigKind` (`gefersonhess.github.config`):
 * Seeded at Global (`override: true`), overridable per Profile, Workstream, or Project.
 */
export const GithubConfigKind = githubPlugin.thing("config", {
	version: 1,
	override: true,
	make: { atLeast: { people: editor, agents: admin } },
	input: GithubConfigInput,
	state: {
		hosts: arr(GithubHostProfile, { max: 30 }),
	},
	methods: {
		upsertHost: method(UpsertHostInput, GithubHostProfile),
		removeHost: method(obj({ host: str({ min: 1, max: 200 }) }), nul()),
		setHostToken: method(
			obj({ host: str({ min: 1, max: 200 }), token: str({ min: 1, max: 2000 }) }),
			GithubHostProfile,
		),
		clearHostToken: method(obj({ host: str({ min: 1, max: 200 }) }), GithubHostProfile),
		testHost: method(obj({ host: str({ min: 1, max: 200 }) }), HostConnectionStatus),
	},
	ticks: {
		read: {
			label: messages.message("tickRead"),
			gives: ["hosts"],
			atLeast: viewer,
		},
		edit: {
			label: messages.message("tickEdit"),
			gives: ["read", "upsertHost", "removeHost", "setHostToken", "clearHostToken", "testHost"],
			atLeast: { people: editor, agents: admin },
		},
	},
	seed: {
		name: "GitHub hosts",
		input: { hosts: [...DEFAULT_GITHUB_HOSTS] },
	},
});

export type GithubConfigId = IdOf<typeof GithubConfigKind>;
export const GithubConfigId = str<GithubConfigId>();
