// Server-only API of `gefersonhess.github` for sibling plugins (`gefersonhess.mene`, `gefersonhess.zane`).
// Raw tokens are resolved strictly on the server host and never serialized to web or worker facets.

import { method, nul, obj, oneOf, opt, str, ThingId, union } from "@earendil-works/pi-roam/v1";
import { githubPlugin } from "./plugin.ts";

export const ResolvedHostAuth = obj({
	host: str({ min: 1, max: 200 }),
	token: str({ min: 1 }),
	source: oneOf("vault", "shell", "env"),
});

/**
 * Server-only local contract served by `gefersonhess.github`.
 * Callers pass a hostname (e.g. `"github.concur.com"` or `"github.com"`) and an optional `configThing` id
 * (omit to use the seeded Global `GithubConfigKind`).
 */
export const GithubTokenService = githubPlugin.local("token-service", {
	version: 1,
	params: {},
	members: {
		resolveToken: method(
			obj({
				host: str({ min: 1, max: 200 }),
				configThing: opt(ThingId),
				fallbackEnvVar: opt(str({ max: 120 })),
			}),
			union([nul(), ResolvedHostAuth]),
		),
	},
});
