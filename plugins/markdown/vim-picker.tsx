// The Vim mode row in Your settings: off, or Vim's keys in the Markdown editor.
import { useMessages } from "@earendil-works/pi-roam/v1/web";
import {
	PreferenceChoice,
	type PreferenceControlProps,
	usePreference,
} from "@earendil-works/pi-roam/v1/web/preferences";
import { messages } from "./messages.ts";
import { VimMode } from "./preferences.ts";

/** The key mode's control, for all of this person's pages; a pick is saved at once, a refusal under it. */
export function VimPicker(named: PreferenceControlProps) {
	const [mode, set] = usePreference(VimMode);
	const { t } = useMessages(messages);
	return (
		<PreferenceChoice
			data={{ "data-preference-choice": VimMode.name }}
			onPick={set}
			options={[
				{ value: "off", label: t("vimOff") },
				{ value: "vim", label: t("vimOn") },
			]}
			value={mode}
			{...named}
		/>
	);
}
