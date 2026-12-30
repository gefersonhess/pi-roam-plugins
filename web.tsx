// The Markdown plugin on the page: the editor as the first viewer of Markdown files in the File pane (Pi Roam's
// rendered view and the text view stay choices after it), and its texts.
import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { fileViewer } from "@earendil-works/pi-roam/v1/web/files";
import { MarkdownEditor } from "./editor.tsx";
import { messages } from "./messages.ts";
import { markdownPlugin } from "./plugin.ts";

export default defineFacet((_host, self) => {
	fileViewer(self, {
		viewer: markdownPlugin.id("editor"),
		title: messages.message("viewer"),
		extensions: ["md", "markdown", "mdown", "mkd"],
		holds: "text",
		component: MarkdownEditor,
	});
	self.contribute(Translations, messages.translations);
});
