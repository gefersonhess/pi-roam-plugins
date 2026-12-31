// The Vault plugin's names on the page: its side entry in a session's area and its commands.
import { type Command, MenuBookIcon, plugin } from "@earendil-works/pi-roam/v1/web";
import { messages } from "./messages.ts";
import { vaultPlugin } from "./plugin.ts";

const vaultWeb = plugin(vaultPlugin.name);

/** The vault's dashboard beside a session's chat: a note opens in the File pane next to it. */
export const VaultPane = vaultWeb.sidePart<undefined>("pane");

/** Opens the Vault app. */
export const OpenVault: Command = {
	id: vaultPlugin.id("open"),
	title: messages.message("cmdOpen"),
	icon: MenuBookIcon,
};
