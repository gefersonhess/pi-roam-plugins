import type { FacetSelf } from "@earendil-works/pi-roam/v1";
import {
	ArrowDownwardIcon,
	ArrowUpwardIcon,
	BoltIcon,
	CallSplitIcon,
	ChatBubbleIcon,
	CodeIcon,
	type Command,
	command,
	DescriptionIcon,
	EditIcon,
	FolderIcon,
	FolderOpenIcon,
	HowToVoteIcon,
	InfoIcon,
	KeyboardIcon,
	TerminalIcon,
	ViewAgendaIcon,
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

export type PaneDirection = "left" | "right" | "up" | "down";

export interface PaneBox {
	readonly pane: PaneId;
	readonly left: number;
	readonly top: number;
	readonly right: number;
	readonly bottom: number;
}

/** Switch session across all projects and workstreams. */
export const SwitchAllSessions: Command = {
	id: vimPlugin.id("switch-session"),
	title: messages.message("switchSession"),
	priority: 2,
	icon: ChatBubbleIcon,
	keys: ["ctrl+space space", "space space"],
};

/** Switch project, workstream, or repo across the entire Pi. */
export const SwitchProject: Command = {
	id: vimPlugin.id("switch-project"),
	title: messages.message("switchProject"),
	priority: 2,
	icon: FolderOpenIcon,
	keys: ["ctrl+space w", "space w", "ctrl+space .", "space ."],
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

/** Focus the newest unanswered agent request or approval in the conversation. */
export const FocusRequest: Command = {
	id: vimPlugin.id("focus-request"),
	title: messages.message("focusRequest"),
	icon: HowToVoteIcon,
	keys: ["g r", "ctrl+space q", "space q"],
};

/** Show home-row jump hints on visible interactive elements. */
export const JumpHints: Command = {
	id: vimPlugin.id("jump-hints"),
	title: messages.message("jumpHints"),
	icon: BoltIcon,
	keys: ["f", "ctrl+space o", "space o"],
};

/** Toggle Annotate's Pinpoint block-selection mode in the session transcript. */
export const TogglePinpoint: Command = {
	id: vimPlugin.id("toggle-pinpoint"),
	title: messages.message("togglePinpoint"),
	icon: ViewAgendaIcon,
	keys: ["m", "ctrl+space d", "space d"],
};

/** Open Annotate's queued Notes review popover. */
export const ReviewNotes: Command = {
	id: vimPlugin.id("review-notes"),
	title: messages.message("reviewNotes"),
	icon: ChatBubbleIcon,
	keys: ["ctrl+space shift+d", "space shift+d"],
};

/** Annotate the active selection or Pinpoint block as a Comment. */
export const AnnotateComment: Command = {
	id: vimPlugin.id("annotate-comment"),
	title: messages.message("annotateComment"),
	icon: ChatBubbleIcon,
	keys: ["c"],
};

/** Annotate the active selection or Pinpoint block as a Replacement. */
export const AnnotateReplace: Command = {
	id: vimPlugin.id("annotate-replace"),
	title: messages.message("annotateReplace"),
	icon: EditIcon,
	keys: ["r"],
};

/** Annotate the active selection or Pinpoint block for Removal. */
export const AnnotateRemove: Command = {
	id: vimPlugin.id("annotate-remove"),
	title: messages.message("annotateRemove"),
	icon: DescriptionIcon,
	keys: ["d", "x"],
};

/** Annotate the active selection or Pinpoint block as a Question. */
export const AnnotateQuestion: Command = {
	id: vimPlugin.id("annotate-question"),
	title: messages.message("annotateQuestion"),
	icon: InfoIcon,
	keys: ["q", "shift+/"],
};

/** Scroll the active transcript or side pane down one line. */
export const ScrollDown: Command = {
	id: vimPlugin.id("scroll-down"),
	title: messages.message("scrollDown"),
	icon: ArrowDownwardIcon,
	keys: ["j"],
	repeats: true,
};

/** Scroll the active transcript or side pane up one line. */
export const ScrollUp: Command = {
	id: vimPlugin.id("scroll-up"),
	title: messages.message("scrollUp"),
	icon: ArrowUpwardIcon,
	keys: ["k"],
	repeats: true,
};

/** Scroll the active transcript or side pane down half a page. */
export const ScrollHalfDown: Command = {
	id: vimPlugin.id("scroll-half-down"),
	title: messages.message("scrollHalfDown"),
	icon: ArrowDownwardIcon,
	keys: ["ctrl+d"],
	repeats: true,
};

/** Scroll the active transcript or side pane up half a page. */
export const ScrollHalfUp: Command = {
	id: vimPlugin.id("scroll-half-up"),
	title: messages.message("scrollHalfUp"),
	icon: ArrowUpwardIcon,
	keys: ["ctrl+u"],
	repeats: true,
};

/** Scroll the active transcript or side pane to the top. */
export const ScrollTop: Command = {
	id: vimPlugin.id("scroll-top"),
	title: messages.message("scrollTop"),
	icon: ArrowUpwardIcon,
	keys: ["g g"],
};

/** Scroll the active transcript or side pane to the bottom. */
export const ScrollBottom: Command = {
	id: vimPlugin.id("scroll-bottom"),
	title: messages.message("scrollBottom"),
	icon: ArrowDownwardIcon,
	keys: ["shift+g"],
};

/** Jump to the previous message in the conversation. */
export const PrevMessage: Command = {
	id: vimPlugin.id("prev-message"),
	title: messages.message("prevMessage"),
	icon: ArrowUpwardIcon,
	keys: ["shift+["],
	repeats: true,
};

/** Jump to the next message in the conversation. */
export const NextMessage: Command = {
	id: vimPlugin.id("next-message"),
	title: messages.message("nextMessage"),
	icon: ArrowDownwardIcon,
	keys: ["shift+]"],
	repeats: true,
};

/** Leave the terminal and return to Normal mode on the pane (`Ctrl+\ Ctrl+n`). */
export const LeaveTerminal: Command = {
	id: vimPlugin.id("leave-terminal"),
	title: messages.message("leaveTerminal"),
	icon: TerminalIcon,
	keys: ["ctrl+\\ ctrl+n"],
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

/** Open Pi Roam's Keyboard Shortcuts settings page filtered to Vim commands. */
export const EditVimKeybindings: Command = {
	id: vimPlugin.id("edit-keybindings"),
	title: messages.message("editVimKeybindings"),
	icon: KeyboardIcon,
	keys: ["ctrl+space shift+/", "space shift+/"],
};

export const VIM_COMMANDS: readonly Command[] = [
	SwitchAllSessions,
	SwitchProject,
	ToggleChanges,
	ToggleTerminal,
	ToggleFiles,
	ToggleTrail,
	ToggleInfo,
	FocusComposer,
	FocusRequest,
	JumpHints,
	TogglePinpoint,
	ReviewNotes,
	AnnotateComment,
	AnnotateReplace,
	AnnotateRemove,
	AnnotateQuestion,
	ScrollDown,
	ScrollUp,
	ScrollHalfDown,
	ScrollHalfUp,
	ScrollTop,
	ScrollBottom,
	PrevMessage,
	NextMessage,
	LeaveTerminal,
	YankCode,
	YankAnswer,
	EditVimKeybindings,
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
	const existing = tabs.views.find(
		(view) => view.pane === exactPane || view.pane.startsWith(prefix),
	);
	if (existing !== undefined) {
		tabs.close([existing.pane]);
		return "closed";
	}
	tabs.open({ kind: "part", part });
	return "opened";
}

export function resolveNextTabPane(
	tabs: Pick<SessionTabs, "views" | "shown">,
	currentPane: PaneId | undefined,
	delta: -1 | 1,
): PaneId | undefined {
	const { views } = tabs;
	if (views.length <= 1) return undefined;
	const active = currentPane ?? tabs.shown;
	const idx = views.findIndex((v) => v.pane === active);
	const start = idx === -1 ? 0 : idx;
	const nextIndex = (start + delta + views.length) % views.length;
	return views[nextIndex]?.pane;
}

export function resolveNthTabPane(
	tabs: Pick<SessionTabs, "views">,
	index1Based: number,
): PaneId | undefined {
	if (index1Based < 1 || index1Based > tabs.views.length) return undefined;
	return tabs.views[index1Based - 1]?.pane;
}

export function chooseNeighbourPane(
	boxes: readonly PaneBox[],
	currentPane: PaneId | undefined,
	direction: PaneDirection,
): PaneId | undefined {
	if (boxes.length <= 1) return undefined;
	const current = boxes.find((b) => b.pane === currentPane) ?? boxes[0];
	if (current === undefined) return undefined;
	const cx = (current.left + current.right) / 2;
	const cy = (current.top + current.bottom) / 2;

	let best: PaneBox | undefined;
	let bestScore = Number.POSITIVE_INFINITY;

	for (const candidate of boxes) {
		if (candidate.pane === current.pane) continue;
		const tx = (candidate.left + candidate.right) / 2;
		const ty = (candidate.top + candidate.bottom) / 2;
		const dx = tx - cx;
		const dy = ty - cy;

		if (direction === "left" && dx >= -4) continue;
		if (direction === "right" && dx <= 4) continue;
		if (direction === "up" && dy >= -4) continue;
		if (direction === "down" && dy <= 4) continue;

		const primary =
			direction === "left" || direction === "right"
				? Math.abs(dx)
				: Math.abs(dy);
		const ortho =
			direction === "left" || direction === "right"
				? Math.abs(dy)
				: Math.abs(dx);
		const score = primary + ortho * 2;
		if (score < bestScore) {
			bestScore = score;
			best = candidate;
		}
	}

	return best?.pane;
}

export type SessionStatusKind = "waiting" | "failed" | "working" | "idle";

export function resolveSessionStatus(
	workspace: string,
	attention: "failed" | "needs-you" | "none" | "working" | undefined,
	waitingWorkspaces: ReadonlySet<string>,
): SessionStatusKind {
	if (waitingWorkspaces.has(workspace) || attention === "needs-you")
		return "waiting";
	if (attention === "failed") return "failed";
	if (attention === "working") return "working";
	return "idle";
}

export function sessionStatusPriority(status: SessionStatusKind): number {
	switch (status) {
		case "waiting":
			return 0;
		case "failed":
			return 1;
		case "working":
			return 2;
		case "idle":
			return 3;
	}
}

export function sessionStatusBadge(
	status: SessionStatusKind,
): string | undefined {
	switch (status) {
		case "waiting":
			return "Waiting";
		case "failed":
			return "Failed";
		case "working":
			return "Working";
		case "idle":
			return undefined;
	}
}
