// The Prose checks row in Your settings: off, or filler words, the passive, doubled words and clichés underlined.
import { useMessages } from "@earendil-works/pi-roam/v1/web";
import {
	PreferenceChoice,
	type PreferenceControlProps,
	usePreference,
} from "@earendil-works/pi-roam/v1/web/preferences";
import { messages } from "./messages.ts";
import { ProseChecks } from "./preferences.ts";

/** Prose checks' control, for all of this person's pages; a pick is saved at once, a refusal under it. */
export function ProsePicker(named: PreferenceControlProps) {
	const [mode, set] = usePreference(ProseChecks);
	const { t } = useMessages(messages);
	return (
		<PreferenceChoice
			data={{ "data-preference-choice": ProseChecks.name }}
			onPick={set}
			options={[
				{ value: "off", label: t("proseOff") },
				{ value: "on", label: t("proseOn") },
			]}
			value={mode}
			{...named}
		/>
	);
}
