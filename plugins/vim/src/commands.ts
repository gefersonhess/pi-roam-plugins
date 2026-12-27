import type { FacetSelf } from "@earendil-works/pi-roam/v1";
import {
	BoltIcon,
	CallSplitIcon,
	ChatBubbleIcon,
	CodeIcon,
	type Command,
	command,
	DescriptionIcon,
	EditIcon,
	FolderIcon,
	InfoIcon,
	TerminalIcon,
} from "@earendil-works/pi-roam/v1/web";
import type { SessionTabs } from "@earendil-works/pi-roam/v1/web/coding";
import type { PaneId } from "@earendil-works/pi-roam/v1/web/layout";
import { messages } from "../messages.ts";
import { vimPlugin } from "../plugin.ts";

export const PART_CHANGES = "pi.vcs.changes";
export const PART_TERMINALS = "pi.terminals.pane";
export const PART_FILES = "pi.files.pane";
export const PART_TRAIL = "gefersonhess.trail.pane";
export const PART_INFO = "pi.debug.session-info";

/** Switch session across all projects and workstreams. */
export const SwitchAllSessions: Command = {
	id: vimPlugin.id("switch-session"),
	title: messages.message("switchSession"),
	priority: 2,
	icon: ChatBubbleIcon,
	keys: ["ctrl+space space", "space space"],
};

/** Toggle the Git Changes side pane. */
export const ToggleChanges: Command = {
	id: vimPlugin.id("toggle-changes"),
	title: messages.message("toggleChanges"),
	icon: CallSplitIcon,
	keys: ["ctrl+space g", "space g"],
};

/** Toggle the Terminal side pane. */
export const ToggleTerminal: Command = {
	id: vimPlugin.id("toggle-terminal"),
	title: messages.message("toggleTerminal"),
	icon: TerminalIcon,
	keys: ["ctrl+space t", "space t"],
};

/** Toggle the Files side pane. */
export const ToggleFiles: Command = {
	id: vimPlugin.id("toggle-files"),
	title: messages.message("toggleFiles"),
	icon: FolderIcon,
	keys: ["ctrl+space f", "space f"],
};

/** Toggle the Trail code review side pane. */
export const ToggleTrail: Command = {
	id: vimPlugin.id("toggle-trail"),
	title: messages.message("toggleTrail"),
	icon: CodeIcon,
	keys: ["ctrl+space v", "space v"],
};

/** Toggle the Session Info side pane. */
export const ToggleInfo: Command = {
	id: vimPlugin.id("toggle-info"),
	title: messages.message("toggleInfo"),
	icon: InfoIcon,
	keys: ["ctrl+space m", "space m"],
};

/** Focus the session composer in Insert mode. */
export const FocusComposer: Command = {
	id: vimPlugin.id("focus-composer"),
	title: messages.message("focusComposer"),
	icon: EditIcon,
	keys: ["i", "ctrl+space i", "space i"],
};

/** Show home-row jump hints on visible interactive elements. */
export const JumpHints: Command = {
	id: vimPlugin.id("jump-hints"),
	title: messages.message("jumpHints"),
	icon: BoltIcon,
	keys: ["f", "ctrl+space o", "space o"],
};

/** Copy the focused or latest code block in the transcript to the clipboard. */
export const YankCode: Command = {
	id: vimPlugin.id("yank-code"),
	title: messages.message("yankCode"),
	icon: CodeIcon,
	keys: ["ctrl+space y", "space y"],
};

/** Copy the focused or latest assistant answer in the transcript to the clipboard. */
export const YankAnswer: Command = {
	id: vimPlugin.id("yank-answer"),
	title: messages.message("yankAnswer"),
	icon: DescriptionIcon,
	keys: ["ctrl+space shift+y", "space shift+y"],
};

export const VIM_COMMANDS: readonly Command[] = [
	SwitchAllSessions,
	ToggleChanges,
	ToggleTerminal,
	ToggleFiles,
	ToggleTrail,
	ToggleInfo,
	FocusComposer,
	JumpHints,
	YankCode,
	YankAnswer,
];

/** Registers all Vim plugin commands from the web facet. */
export function registerVimCommands(self: FacetSelf): void {
	for (const each of VIM_COMMANDS) {
		command(self, each);
	}
}

/**
 * Toggles a session side part by its part identifier: closes it if already open in `tabs.views`, otherwise opens and
 * focuses it.
 */
export function toggleSidePart(
	tabs: Pick<SessionTabs, "views" | "close" | "open">,
	part: string,
): "closed" | "opened" {
	const exactPane = `side:${part}` as PaneId;
	const prefix = `side:${part}/`;
	const existing = tabs.views.find((view) => view.pane === exactPane || view.pane.startsWith(prefix));
	if (existing !== undefined) {
		tabs.close([existing.pane]);
		return "closed";
	}
	tabs.open({ kind: "part", part });
	return "opened";
}
