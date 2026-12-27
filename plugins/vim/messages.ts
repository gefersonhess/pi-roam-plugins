import { vimPlugin } from "./plugin.ts";

export const messages = vimPlugin.messages({
	en: {
		switchSession: "Switch session across all projects…",
		waitingSessionsGroup: "Waiting for you",
		workingSessionsGroup: "Working",
		allSessionsGroup: "Recent sessions",
		switchProject: "Switch project, workstream or repo…",
		allProjectsGroup: "Projects, workstreams & repos",
		errorText: (error: string) => `Could not load items: ${error}`,
		toggleChanges: "Toggle Changes pane",
		toggleTerminal: "Toggle Terminal pane",
		toggleFiles: "Toggle Files pane",
		toggleTrail: "Toggle Trail review pane",
		toggleInfo: "Toggle Session Info pane",
		focusComposer: "Focus composer",
		jumpHints: "Jump to element with hints",
		yankCode: "Yank latest code block",
		yankAnswer: "Yank latest answer",
		modeNormal: "NORMAL",
		modeInsert: "INSERT",
		modeVisual: "VISUAL",
		modeVisualLine: "V-LINE",
		whichKeyTitle: "Leader",
		yankedCode: "Yanked code block",
		yankedAnswer: "Yanked answer",
	},
});
