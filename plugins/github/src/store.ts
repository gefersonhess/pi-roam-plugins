// Chord store for `gefersonhess.github`: persists per-thing host profiles, opaque Vault token refs, and last status.

import {
	arr,
	eq,
	type FacetHost,
	json,
	method,
	nul,
	obj,
	opt,
	type PiRoamPrincipal,
	query,
	type Static,
	str,
	ThingId,
	union,
} from "@earendil-works/pi-roam/v1";
import {
	type GithubHostProfile,
	HostAuthMode,
	type HostConnectionStatus,
	HostConnectionStatus as HostConnectionStatusSchema,
	UpsertHostInput,
} from "../contract.ts";
import { githubPlugin } from "../plugin.ts";

const HostRowData = obj({
	authMode: HostAuthMode,
	envVar: opt(str({ max: 120 })),
	defaultOrg: opt(str({ max: 120 })),
	vaultToken: opt(str({ max: 200 })),
	lastStatus: opt(HostConnectionStatusSchema),
});
type HostRowData = Static<typeof HostRowData>;

const HostsTable = githubPlugin.table("hosts", {
	version: 1,
	columns: {
		thing: ThingId,
		host: str(),
		data: json(HostRowData, { version: 1 }),
	},
	key: ["thing", "host"],
});

export const StoredHostRecord = obj({
	host: str(),
	authMode: HostAuthMode,
	envVar: opt(str({ max: 120 })),
	defaultOrg: opt(str({ max: 120 })),
	vaultToken: opt(str({ max: 200 })),
	lastStatus: opt(HostConnectionStatusSchema),
});
export type StoredHostRecord = Static<typeof StoredHostRecord>;

export function toPublicHostProfile(row: StoredHostRecord): GithubHostProfile {
	return {
		host: row.host,
		authMode: row.authMode,
		...(row.envVar ? { envVar: row.envVar } : {}),
		...(row.defaultOrg ? { defaultOrg: row.defaultOrg } : {}),
		vaultConfigured: Boolean(row.vaultToken),
		...(row.lastStatus ? { lastStatus: row.lastStatus } : {}),
	};
}

export const GithubStore = githubPlugin.local("store", {
	version: 1,
	params: {},
	members: {
		listByThing: method(obj({ thing: ThingId }), arr(StoredHostRecord)),
		getHost: method(obj({ thing: ThingId, host: str() }), union([nul(), StoredHostRecord])),
		upsertHost: method(obj({ thing: ThingId, input: UpsertHostInput }), StoredHostRecord),
		removeHost: method(obj({ thing: ThingId, host: str() }), union([nul(), str()])),
		setVaultToken: method(obj({ thing: ThingId, host: str(), vaultToken: str() }), StoredHostRecord),
		clearVaultToken: method(obj({ thing: ThingId, host: str() }), union([nul(), StoredHostRecord])),
		setStatus: method(
			obj({ thing: ThingId, host: str(), status: HostConnectionStatusSchema }),
			union([nul(), StoredHostRecord]),
		),
		deleteThing: method(obj({ thing: ThingId }), arr(str())),
	},
});

export function serveGithubStore(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(GithubStore, (_params, self) => {
		const table = self.table(HostsTable);

		return {
			listByThing: ({ thing }, ctx) =>
				self.tx(async (tx) => {
					const page = await tx.page(
						table,
						query(HostsTable)
							.where((row) => eq(row.thing, thing))
							.orderBy((row) => row.host, "asc"),
						100,
					);
					return page.items.map((r) => ({ host: r.host, ...r.data }));
				}, ctx),

			getHost: ({ thing, host: hostName }, ctx) =>
				self.tx(async (tx) => {
					const row = await tx.get(table, { thing, host: hostName });
					return row === undefined ? null : { host: row.host, ...row.data };
				}, ctx),

			upsertHost: ({ thing, input }, ctx) =>
				self.tx(async (tx) => {
					const existing = await tx.get(table, { thing, host: input.host });
					const next: HostRowData = {
						authMode: input.authMode,
						...(input.envVar?.trim() ? { envVar: input.envVar.trim() } : {}),
						...(input.defaultOrg?.trim() ? { defaultOrg: input.defaultOrg.trim() } : {}),
						...(existing?.data.vaultToken ? { vaultToken: existing.data.vaultToken } : {}),
						...(existing?.data.lastStatus ? { lastStatus: existing.data.lastStatus } : {}),
					};
					tx.put(table, { thing, host: input.host, data: next });
					return { host: input.host, ...next };
				}, ctx),

			removeHost: ({ thing, host: hostName }, ctx) =>
				self.tx(async (tx) => {
					const existing = await tx.get(table, { thing, host: hostName });
					tx.delete(table, { thing, host: hostName });
					return existing?.data.vaultToken ?? null;
				}, ctx),

			setVaultToken: ({ thing, host: hostName, vaultToken }, ctx) =>
				self.tx(async (tx) => {
					const existing = await tx.get(table, { thing, host: hostName });
					const next: HostRowData = {
						authMode: "vault",
						...(existing?.data.envVar ? { envVar: existing.data.envVar } : {}),
						...(existing?.data.defaultOrg ? { defaultOrg: existing.data.defaultOrg } : {}),
						vaultToken,
						...(existing?.data.lastStatus ? { lastStatus: existing.data.lastStatus } : {}),
					};
					tx.put(table, { thing, host: hostName, data: next });
					return { host: hostName, ...next };
				}, ctx),

			clearVaultToken: ({ thing, host: hostName }, ctx) =>
				self.tx(async (tx) => {
					const existing = await tx.get(table, { thing, host: hostName });
					if (existing === undefined) return null;
					const next: HostRowData = {
						authMode: existing.data.envVar ? "env" : existing.data.authMode,
						...(existing.data.envVar ? { envVar: existing.data.envVar } : {}),
						...(existing.data.defaultOrg ? { defaultOrg: existing.data.defaultOrg } : {}),
						...(existing.data.lastStatus ? { lastStatus: existing.data.lastStatus } : {}),
					};
					tx.put(table, { thing, host: hostName, data: next });
					return { host: hostName, ...next };
				}, ctx),

			setStatus: ({ thing, host: hostName, status }, ctx) =>
				self.tx(async (tx) => {
					const existing = await tx.get(table, { thing, host: hostName });
					if (existing === undefined) return null;
					const next: HostRowData = {
						...existing.data,
						lastStatus: status as HostConnectionStatus,
					};
					tx.put(table, { thing, host: hostName, data: next });
					return { host: hostName, ...next };
				}, ctx),

			deleteThing: ({ thing }, ctx) =>
				self.tx(async (tx) => {
					const page = await tx.page(
						table,
						query(HostsTable).where((row) => eq(row.thing, thing)),
						100,
					);
					const tokens: string[] = [];
					for (const row of page.items) {
						if (row.data.vaultToken) tokens.push(row.data.vaultToken);
						tx.delete(table, { thing, host: row.host });
					}
					return tokens;
				}, ctx),
		};
	});
}
