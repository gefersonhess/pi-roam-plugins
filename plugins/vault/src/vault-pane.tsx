// The Vault pane: the dashboard beside a session's chat. A note opens in the File pane next to it (in the person's
// Markdown viewer); a note's chat opens as its own session.
import { ErrorLine, useLinks, useMessages } from "@earendil-works/pi-roam/v1/web";
import { FilePane } from "@earendil-works/pi-roam/v1/web/files";
import { type SidePartProps, useSessionSide } from "@earendil-works/pi-roam/v1/web/transcript";
import type { ReactNode } from "react";
import { messages } from "../messages.ts";
import { VaultDashboard } from "./dashboard.tsx";
import styles from "./vault.module.css";
import { openChat } from "./vault-app.tsx";
import { useVaultWhere } from "./where.ts";

export function VaultPaneView({ session }: SidePartProps<undefined>): ReactNode {
	const { t } = useMessages(messages);
	const where = useVaultWhere(session);
	const side = useSessionSide();
	const links = useLinks();
	// A chat goes beside this session: in the place it is in.
	switch (where.kind) {
		case "loading":
			return <div className={styles.pane}>{t("loading")}</div>;
		case "none":
			return (
				<div className={styles.pane}>
					<ErrorLine text={where.why ?? t("noMachine")} />
				</div>
			);
		case "ready":
			return (
				<div className={styles.pane} data-vault-pane="">
					<VaultDashboard
						layout="pane"
						onOpen={(note) =>
							side?.open(FilePane, { machine: where.machine, path: note.fullPath }, { pending: true })
						}
						onSession={(chat) => openChat(links, where.machine, chat)}
						parent={where.parent ?? where.workspace}
						where={where}
					/>
				</div>
			);
	}
}
