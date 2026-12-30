// The plugin's commands on the page: Pi Roam's own kind, so they show in Cmd+K and their keys can be changed in
// Keyboard shortcuts. The open editor the focus is in handles them.
import type { Command } from "@earendil-works/pi-roam/v1/web";
import { messages } from "./messages.ts";
import { markdownPlugin } from "./plugin.ts";

/** Zen mode, in and out. */
export const ZenCommand: Command = {
	id: markdownPlugin.id("zen"),
	title: messages.message("zen"),
	keys: ["mod+alt+z"],
};
