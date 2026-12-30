// A preference's row in Your settings as a choice among a few values: one control for the editor's simple settings
// (typewriter, focus, zen), each value with its words.
import type { JsonValue } from "@earendil-works/pi-roam/v1";
import {
	PreferenceChoice,
	type PreferenceControlProps,
	usePreference,
} from "@earendil-works/pi-roam/v1/web/preferences";
import type { ComponentType } from "react";
import { type Say, useSay } from "./say.ts";

/** What `usePreference` takes. */
type Preference<T extends JsonValue> = Parameters<typeof usePreference<T>>[0];

/** A choice row for `preference` among `options`, each value with its words. */
export function choicePicker<T extends string>(
	preference: Preference<T>,
	options: readonly { readonly value: T; readonly label: (t: Say) => string }[],
): ComponentType<PreferenceControlProps> {
	return function ChoicePicker(named: PreferenceControlProps) {
		const [value, set] = usePreference<T>(preference);
		const { t } = useSay();
		return (
			<PreferenceChoice
				data={{ "data-preference-choice": preference.name }}
				onPick={set}
				options={options.map((option) => ({ value: option.value, label: option.label(t) }))}
				value={value}
				{...named}
			/>
		);
	};
}
