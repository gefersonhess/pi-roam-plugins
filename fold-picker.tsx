// The Fold on open row in Your settings: which headings a note starts with folded.
import { useMessages } from "@earendil-works/pi-roam/v1/web";
import {
	PreferenceChoice,
	type PreferenceControlProps,
	usePreference,
} from "@earendil-works/pi-roam/v1/web/preferences";
import { messages } from "./messages.ts";
import { FoldOnOpen } from "./preferences.ts";

/** Fold on open's control, for all of this person's pages; a pick is saved at once, a refusal under it. */
export function FoldPicker(named: PreferenceControlProps) {
	const [level, set] = usePreference(FoldOnOpen);
	const { t } = useMessages(messages);
	return (
		<PreferenceChoice
			data={{ "data-preference-choice": FoldOnOpen.name }}
			onPick={set}
			options={[
				{ value: "off", label: t("foldOff") },
				{ value: "2", label: t("fold2") },
				{ value: "3", label: t("fold3") },
			]}
			value={level}
			{...named}
		/>
	);
}
