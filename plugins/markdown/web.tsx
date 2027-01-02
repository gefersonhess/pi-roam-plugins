// The Markdown plugin on the page: the editor as the viewer Markdown files open in, in Live (or the view the person chose), in the File pane (Pi
// Roam's rendered view and the text view stay choices; `first-viewer.ts` moves a file off the rendered one), its rows
// in Your settings (Open notes in, Vim mode and the rest), and its texts.
import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { command, KeyboardIcon, pageHold } from "@earendil-works/pi-roam/v1/web";
import { fileViewer } from "@earendil-works/pi-roam/v1/web/files";
import { preferenceSection, preferenceView } from "@earendil-works/pi-roam/v1/web/preferences";
import { choicePicker } from "./choice-picker.tsx";
import { ZenCommand } from "./commands.ts";
import { MarkdownEditor } from "./editor.tsx";
import { FirstViewerHold } from "./first-viewer.ts";
import { FoldPicker } from "./fold-picker.tsx";
import { messages } from "./messages.ts";
import { markdownPlugin } from "./plugin.ts";
import {
	FocusMode,
	FoldOnOpen,
	JustifyText,
	LocalLeader,
	OpenIn,
	ProseChecks,
	Typewriter,
	VimMode,
	ZenWhere,
} from "./preferences.ts";
import { ProsePicker } from "./prose-picker.tsx";
import { VimPicker } from "./vim-picker.tsx";
import { VimrcSection } from "./vimrc-section.tsx";
import { ZenHold } from "./zen.tsx";

export default defineFacet((_host, self) => {
	fileViewer(self, {
		viewer: markdownPlugin.id("editor"),
		title: messages.message("viewer"),
		extensions: ["md", "markdown", "mdown", "mkd"],
		holds: "text",
		component: MarkdownEditor,
	});
	preferenceView(self, {
		preference: OpenIn,
		title: messages.message("openInTitle"),
		group: messages.message("editorGroup"),
		description: messages.message("openInHint"),
		component: OPEN_IN_PICKER,
	});
	preferenceView(self, {
		preference: VimMode,
		title: messages.message("vimTitle"),
		group: messages.message("editorGroup"),
		description: messages.message("vimHint"),
		component: VimPicker,
	});
	preferenceView(self, {
		preference: LocalLeader,
		title: messages.message("localLeaderTitle"),
		group: messages.message("editorGroup"),
		description: messages.message("localLeaderHint"),
		component: LOCAL_LEADER_PICKER,
	});
	preferenceView(self, {
		preference: FoldOnOpen,
		title: messages.message("foldTitle"),
		group: messages.message("editorGroup"),
		description: messages.message("foldHint"),
		component: FoldPicker,
	});
	for (const [preference, title, description, component] of [
		[JustifyText, "justifyTitle", "justifyHint", JUSTIFY_PICKER],
		[Typewriter, "typewriterTitle", "typewriterHint", TYPEWRITER_PICKER],
		[FocusMode, "focusTitle", "focusHint", FOCUS_PICKER],
		[ZenWhere, "zenTitle", "zenHint", ZEN_PICKER],
	] as const)
		preferenceView(self, {
			preference,
			title: messages.message(title),
			group: messages.message("editorGroup"),
			description: messages.message(description),
			component,
		});
	preferenceView(self, {
		preference: ProseChecks,
		title: messages.message("proseTitle"),
		group: messages.message("editorGroup"),
		description: messages.message("proseHint"),
		component: ProsePicker,
	});
	preferenceSection(self, {
		name: "markdown-vim",
		title: messages.message("vimrcTitle"),
		icon: KeyboardIcon,
		component: VimrcSection,
	});
	command(self, ZenCommand);
	pageHold(self, ZenHold);
	pageHold(self, FirstViewerHold);
	self.contribute(Translations, messages.translations);
});

/** The rows of justified text and the writing modes: Off or On, and where zen mode writes. */
const JUSTIFY_PICKER = choicePicker(JustifyText, [
	{ value: "off", label: (t) => t("vimOff") },
	{ value: "on", label: (t) => t("vimOn") },
]);

/** The key that starts the note's own chords. */
const LOCAL_LEADER_PICKER = choicePicker(LocalLeader, [
	{ value: "vimrc", label: (t) => t("localLeaderVimrc") },
	{ value: "space", label: (t) => t("localLeaderSpace") },
	{ value: ",", label: (t) => t("localLeaderComma") },
	{ value: "\\", label: (t) => t("localLeaderBackslash") },
	{ value: ";", label: (t) => t("localLeaderSemicolon") },
]);

/** The view a note opens in. */
const OPEN_IN_PICKER = choicePicker(OpenIn, [
	{ value: "live", label: (t) => t("openInLive") },
	{ value: "read", label: (t) => t("openInRead") },
	{ value: "write", label: (t) => t("openInWrite") },
]);

/** The writing modes' rows: Off or On, and where zen mode writes. */
const TYPEWRITER_PICKER = choicePicker(Typewriter, [
	{ value: "off", label: (t) => t("vimOff") },
	{ value: "on", label: (t) => t("vimOn") },
]);
const FOCUS_PICKER = choicePicker(FocusMode, [
	{ value: "off", label: (t) => t("vimOff") },
	{ value: "on", label: (t) => t("vimOn") },
]);
const ZEN_PICKER = choicePicker(ZenWhere, [
	{ value: "pane", label: (t) => t("zenPane") },
	{ value: "screen", label: (t) => t("zenScreen") },
]);
