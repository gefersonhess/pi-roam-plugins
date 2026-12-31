// The Vault plugin on the page: the Vault app (and its tile on Home), the Vault pane in a session's "+" menu, the
// vault's folder and machine in Your settings, the Open Vault command, and its texts.
import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import {
	appView,
	command,
	homePath,
	InputRow,
	MenuBookIcon,
	navigate,
	pageHold,
	useAction,
	useCommand,
	useMessages,
} from "@earendil-works/pi-roam/v1/web";
import type { HomeTileProps, PixelGlyph } from "@earendil-works/pi-roam/v1/web/home";
import { homePart } from "@earendil-works/pi-roam/v1/web/home";
import { type PreferenceControlProps, preferenceView, usePreference } from "@earendil-works/pi-roam/v1/web/preferences";
import { SessionParts, sidePart } from "@earendil-works/pi-roam/v1/web/transcript";
import { useLayoutEffect, useState } from "react";
import { VaultApp } from "./contract.ts";
import { OpenVault, VaultPane } from "./contract.web.ts";
import { messages } from "./messages.ts";
import { vaultPlugin } from "./plugin.ts";
import { VaultMachine, VaultRootPath } from "./preferences.ts";
import { VaultAppView } from "./src/vault-app.tsx";
import { VaultPaneView } from "./src/vault-pane.tsx";

export default defineFacet((_host, self) => {
	appView(self, {
		id: VaultApp,
		title: messages.message("appTitle"),
		icon: MenuBookIcon,
		component: VaultAppView,
	});
	homePart(self, { slot: "tile", part: vaultPlugin.id("tile"), component: VaultTile });
	self.contribute(SessionParts, [
		sidePart({
			token: VaultPane,
			title: messages.message("paneTitle"),
			icon: MenuBookIcon,
			component: VaultPaneView,
			placement: "beside",
		}),
	]);
	preferenceView(self, {
		preference: VaultRootPath,
		title: messages.message("rootTitle"),
		group: messages.message("vaultGroup"),
		description: messages.message("rootHint"),
		component: RootRow,
	});
	preferenceView(self, {
		preference: VaultMachine,
		title: messages.message("machineTitle"),
		group: messages.message("vaultGroup"),
		description: messages.message("machineHint"),
		component: MachineRow,
	});
	command(self, OpenVault);
	pageHold(self, VaultCommands);
	self.contribute(Translations, messages.translations);
});

/** An open book on the brand's pixel grid. */
const BOOK: PixelGlyph = {
	columns: 5,
	cells: [
		[0, 0, "blue"],
		[0, 1, "blue"],
		[0, 3, "cyan"],
		[0, 4, "cyan"],
		[1, 0, "blue"],
		[1, 2, "yellow"],
		[1, 4, "cyan"],
		[2, 0, "blue"],
		[2, 2, "yellow"],
		[2, 4, "cyan"],
		[3, 0, "blue"],
		[3, 2, "yellow"],
		[3, 4, "cyan"],
		[4, 1, "blue"],
		[4, 2, "yellow"],
		[4, 3, "cyan"],
	],
};

function VaultTile({ onTile }: HomeTileProps) {
	const { t } = useMessages(messages);
	const title = t("appTitle");
	useLayoutEffect(() => {
		onTile({ title, glyph: BOOK, path: homePath([], VaultApp) });
	}, [onTile, title]);
	return null;
}

/** Open Vault, from anywhere: the app at home. */
function VaultCommands() {
	useCommand(OpenVault, () => {
		navigate(homePath([], VaultApp));
	});
	return null;
}

/** A text preference's row: typed in place, saved with Enter or Save. */
function textRow(preference: typeof VaultRootPath, data: string) {
	return function TextPreferenceRow({ label, description }: PreferenceControlProps) {
		const [value, set] = usePreference(preference);
		const [draft, setDraft] = useState<string | undefined>(undefined);
		const save = useAction();
		const { t } = useMessages(messages);
		const shown = draft ?? value;
		const submit = () => {
			if (draft === undefined || draft === value) return;
			void save
				.run((ctx) => set(draft.trim(), ctx))
				.then((result) => {
					if (result.kind === "done") setDraft(undefined);
				});
		};
		return (
			<InputRow
				data={{ [data]: "" }}
				description={save.error ?? description}
				end={
					draft === undefined || draft === value ? null : (
						<button disabled={save.pending} onClick={submit} type="button">
							{t("save")}
						</button>
					)
				}
				label={label}
				onChange={setDraft}
				onSubmit={submit}
				value={shown}
			/>
		);
	};
}

const RootRow = textRow(VaultRootPath, "data-vault-root");
const MachineRow = textRow(VaultMachine, "data-vault-machine");
