// The plugin's texts for its components: one hook, so the editor's parts taken from Marginalia read theirs as they did.
import { useMessages } from "@earendil-works/pi-roam/v1/web";
import { messages } from "./messages.ts";

/** The texts in the reader's language. */
export function useSay() {
	return useMessages(messages);
}

/** The texts' function `useSay` gives. */
export type Say = ReturnType<typeof useSay>["t"];
