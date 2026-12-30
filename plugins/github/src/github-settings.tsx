// Settings face for `GithubConfigKind` (`gefersonhess.github.config`):
// - Lists configured GitHub hosts with auth source (Env var vs Vault PAT) and live rate-limit status.
// - Supports adding/editing any host (github.com, github.concur.com, github.tools.sap, etc.),
//   sealing/clearing a Vault PAT, removing a host, and testing connectivity.

import { Button, Input, Stack, Text } from "@earendil-works/elanor-react";
import { ErrorLine, type ThingSettingsProps, useAction } from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useState } from "react";
import type { GithubConfigKind, GithubHostProfile, HostAuthMode } from "../contract.ts";
import styles from "./github.module.css";

export const GITHUB_CONFIG_READ = ["hosts"] as const;

function statusSummary(profile: GithubHostProfile): {
	readonly label: string;
	readonly tone: "pass" | "fail" | "muted";
} {
	const s = profile.lastStatus;
	if (!s) return { label: "Idle", tone: "muted" };
	if (!s.ok) return { label: s.error ? `Error: ${s.error}` : "Error", tone: "fail" };
	const rl = s.limit !== undefined && s.limit > 0 ? ` · ${String(s.remaining ?? 0)} / ${String(s.limit)}` : "";
	const who = s.login ? ` (${s.login})` : "";
	return { label: `Connected${who}${rl}`, tone: "pass" };
}

function authSummary(profile: GithubHostProfile): string {
	if (profile.authMode === "vault" && profile.vaultConfigured) {
		return profile.envVar ? `Vault PAT (fallback: $${profile.envVar})` : "Vault PAT (sealed)";
	}
	if (profile.envVar) {
		return `Env var: $${profile.envVar}${profile.vaultConfigured ? " · Vault PAT also sealed" : ""}`;
	}
	return profile.vaultConfigured ? "Vault PAT (sealed)" : "No credential configured";
}

export function GithubSettings({
	held,
	readOnly,
}: ThingSettingsProps<typeof GithubConfigKind, typeof GITHUB_CONFIG_READ>): ReactNode {
	const action = useAction(held);
	const { hosts } = held.data;
	const edit = readOnly ? undefined : held.can.edit;

	const [hostInput, setHostInput] = useState("github.concur.com");
	const [authMode, setAuthMode] = useState<HostAuthMode>("env");
	const [envVarInput, setEnvVarInput] = useState("MENE_GITHUB_TOKEN");
	const [defaultOrgInput, setDefaultOrgInput] = useState("");
	const [patInput, setPatInput] = useState("");
	const [notice, setNotice] = useState<string | null>(null);

	const selectHost = (profile: GithubHostProfile) => {
		setHostInput(profile.host);
		setAuthMode(profile.authMode);
		setEnvVarInput(profile.envVar ?? "");
		setDefaultOrgInput(profile.defaultOrg ?? "");
		setPatInput("");
		setNotice(null);
	};

	const onSaveHost = () => {
		if (edit === undefined || !hostInput.trim()) return;
		setNotice(null);
		void action.run(async (ctx) => {
			const saved = await edit.upsertHost(
				{
					host: hostInput.trim(),
					authMode,
					...(envVarInput.trim() ? { envVar: envVarInput.trim() } : {}),
					...(defaultOrgInput.trim() ? { defaultOrg: defaultOrgInput.trim() } : {}),
				},
				ctx,
			);
			setNotice(`Saved host ${saved.host}.`);
		});
	};

	const onSealPat = () => {
		if (edit === undefined || !hostInput.trim() || !patInput.trim()) return;
		setNotice(null);
		void action.run(async (ctx) => {
			const saved = await edit.setHostToken({ host: hostInput.trim(), token: patInput.trim() }, ctx);
			setPatInput("");
			setAuthMode("vault");
			setNotice(`Sealed Vault PAT for ${saved.host}.`);
		});
	};

	const onClearPat = (host: string) => {
		if (edit === undefined) return;
		setNotice(null);
		void action.run(async (ctx) => {
			await edit.clearHostToken({ host }, ctx);
			setNotice(`Cleared Vault PAT for ${host}.`);
		});
	};

	const onTestHost = (host: string) => {
		if (edit === undefined) return;
		setNotice(null);
		void action.run(async (ctx) => {
			const res = await edit.testHost({ host }, ctx);
			setNotice(
				res.ok
					? `${host}: authenticated as ${res.login ?? "ok"} (${String(res.remaining ?? 0)}/${String(res.limit ?? 0)} remaining, via ${res.source ?? "env"}).`
					: `${host}: ${res.error ?? "connection failed"}.`,
			);
		});
	};

	const onRemoveHost = (host: string) => {
		if (edit === undefined) return;
		setNotice(null);
		void action.run(async (ctx) => {
			await edit.removeHost({ host }, ctx);
			setNotice(`Removed host ${host}.`);
		});
	};

	return (
		<div className={styles["pane"]} data-github-settings="">
			<div className={styles["section"]}>
				<div className={styles["sectionHead"]}>
					<span>Configured GitHub hosts ({hosts.length})</span>
				</div>
				<Text>Shared by Mene and Zane. Tokens remain server-only behind contract.server.ts.</Text>

				{notice ? <Text data-github-notice="">{notice}</Text> : null}
				<ErrorLine text={action.error} />

				<div className={styles["list"]}>
					{hosts.map((profile) => {
						const st = statusSummary(profile);
						return (
							<div className={styles["row"]} data-github-host={profile.host} key={profile.host}>
								<div className={styles["rowInfo"]}>
									<div className={styles["hostTitle"]}>
										<span className={styles["mono"]}>{profile.host}</span>
										<span className={styles["badge"]} data-tone={st.tone}>
											{st.label}
										</span>
									</div>
									<div className={styles["sub"]}>{authSummary(profile)}</div>
								</div>
								{edit !== undefined ? (
									<div className={styles["actions"]}>
										<Button hierarchy="tertiary" onClick={() => selectHost(profile)} pending={action.pending}>
											Edit
										</Button>
										<Button
											hierarchy="secondary"
											onClick={() => onTestHost(profile.host)}
											pending={action.pending}
										>
											Test
										</Button>
										{profile.vaultConfigured ? (
											<Button
												hierarchy="tertiary"
												onClick={() => onClearPat(profile.host)}
												pending={action.pending}
											>
												Clear PAT
											</Button>
										) : null}
										<Button
											hierarchy="tertiary"
											onClick={() => onRemoveHost(profile.host)}
											pending={action.pending}
										>
											Remove
										</Button>
									</div>
								) : null}
							</div>
						);
					})}
				</div>
			</div>

			{edit !== undefined ? (
				<div className={styles["card"]} data-github-editor="">
					<div className={styles["sectionHead"]}>
						<span>Add or edit host profile</span>
					</div>
					<Stack gap="small">
						<Input
							data-github-host-input=""
							onValueChange={setHostInput}
							placeholder="github.com, github.concur.com, github.tools.sap"
							value={hostInput}
						/>
						<div className={styles["actions"]}>
							<Button
								hierarchy={authMode === "env" ? "primary" : "secondary"}
								onClick={() => setAuthMode("env")}
							>
								Env var (login shell)
							</Button>
							<Button
								hierarchy={authMode === "vault" ? "primary" : "secondary"}
								onClick={() => setAuthMode("vault")}
							>
								Vault PAT
							</Button>
						</div>
						<Input
							data-github-env-input=""
							onValueChange={setEnvVarInput}
							placeholder="Environment variable name (e.g. MENE_GITHUB_TOKEN)"
							value={envVarInput}
						/>
						<Input
							data-github-org-input=""
							onValueChange={setDefaultOrgInput}
							placeholder="Default org (optional, e.g. strat)"
							value={defaultOrgInput}
						/>
						<div className={styles["actions"]}>
							<Button hierarchy="primary" onClick={onSaveHost} pending={action.pending}>
								Save host
							</Button>
						</div>
						{authMode === "vault" ? (
							<div className={styles["actions"]}>
								<Input
									data-github-pat-input=""
									onValueChange={setPatInput}
									placeholder="Paste personal access token to seal in Pi Roam Vault"
									type="password"
									value={patInput}
								/>
								<Button hierarchy="secondary" onClick={onSealPat} pending={action.pending}>
									Seal PAT
								</Button>
							</div>
						) : null}
					</Stack>
				</div>
			) : null}
		</div>
	);
}
