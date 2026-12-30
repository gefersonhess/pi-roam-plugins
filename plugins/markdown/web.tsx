// The Markdown plugin on the page: the editor as the first viewer of Markdown files in the File pane (Pi Roam's
// rendered view and the text view stay choices after it), its Vim mode row in Your settings, and its texts.
import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { KeyboardIcon } from "@earendil-works/pi-roam/v1/web";
import { fileViewer } from "@earendil-works/pi-roam/v1/web/files";
import { preferenceSection, preferenceView } from "@earendil-works/pi-roam/v1/web/preferences";
import { MarkdownEditor } from "./editor.tsx";
import { FoldPicker } from "./fold-picker.tsx";
import { messages } from "./messages.ts";
import { markdownPlugin } from "./plugin.ts";
import { FoldOnOpen, ProseChecks, VimMode } from "./preferences.ts";
import { ProsePicker } from "./prose-picker.tsx";
import { VimPicker } from "./vim-picker.tsx";
import { VimrcSection } from "./vimrc-section.tsx";

export default defineFacet((_host, self) => {
	fileViewer(self, {
		viewer: markdownPlugin.id("editor"),
		title: messages.message("viewer"),
		extensions: ["md", "markdown", "mdown", "mkd"],
		holds: "text",
		component: MarkdownEditor,
	});
	preferenceView(self, {
		preference: VimMode,
		title: messages.message("vimTitle"),
		group: messages.message("editorGroup"),
		description: messages.message("vimHint"),
		component: VimPicker,
	});
	preferenceView(self, {
		preference: FoldOnOpen,
		title: messages.message("foldTitle"),
		group: messages.message("editorGroup"),
		description: messages.message("foldHint"),
		component: FoldPicker,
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
	self.contribute(Translations, messages.translations);
});
