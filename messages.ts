// The plugin's texts people read: the viewer's title and what the editor says about the file.

import { markdownPlugin } from "./plugin.ts";

const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

export const messages = markdownPlugin.messages({
	en: {
		viewer: "Editor",
		saved: "Saved",
		saving: "Saving…",
		unsaved: "Not saved yet",
		outside: "Changed outside the editor, shown here",
		merged: "Changed outside the editor too; merged with your typing and saved",
		mergedConflicts: (count: number) =>
			`Changed outside the editor on the same lines (${plural(count, "place")}): your text was kept and saved`,
		saveFailed: (error: string) => `Couldn't save: ${error}. Trying again.`,
		readOnly: "Read only: you may read this file, not change it",
		readOnlyWhere: "Read only: open it from a session's Files to edit it",
		tooLarge: "This file is too large or isn't text.",
	},
	de: {
		viewer: "Editor",
		saved: "Gespeichert",
		saving: "Wird gespeichert…",
		unsaved: "Noch nicht gespeichert",
		outside: "Außerhalb des Editors geändert, hier angezeigt",
		merged: "Auch außerhalb des Editors geändert; mit deinem Text zusammengeführt und gespeichert",
		mergedConflicts: (count: number) =>
			`Außerhalb des Editors in denselben Zeilen geändert (${count}): dein Text wurde behalten und gespeichert`,
		saveFailed: (error: string) => `Speichern fehlgeschlagen: ${error}. Neuer Versuch folgt.`,
		readOnly: "Nur lesen: du darfst diese Datei lesen, nicht ändern",
		readOnlyWhere: "Nur lesen: öffne sie über die Dateien einer Sitzung, um sie zu bearbeiten",
		tooLarge: "Diese Datei ist zu groß oder kein Text.",
	},
});
