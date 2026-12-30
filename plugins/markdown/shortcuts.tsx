import { IconButton, KeyboardKey, KeyboardShortcut, Popover } from "@earendil-works/elanor-react";
import { KeyboardIcon } from "@earendil-works/pi-roam/v1/web";
import styles from "./editor.module.css";
import { useSay } from "./say.ts";

const IS_MAC = /Mac|iP(hone|ad)/.test(navigator.platform);
const SIGNS: Readonly<Record<string, string>> = IS_MAC ? { Mod: "⌘", Alt: "⌥", Shift: "⇧" } : { Mod: "Ctrl" };

const ROWS = [
	{ name: "saveNow", keys: ["Mod", "S"] },
	{ name: "zen", keys: ["Mod", "Alt", "Z"] },
	{ name: "findAndReplace", keys: ["Mod", "F"] },
	{ name: "insertMenu", keys: ["/"] },
	{ name: "bold", keys: ["Mod", "B"] },
	{ name: "italic", keys: ["Mod", "I"] },
	{ name: "link", keys: ["Mod", "K"] },
	{ name: "nestOrNext", keys: ["Tab"] },
	{ name: "outOrPrevious", keys: ["Shift", "Tab"] },
	{ name: "moveLine", keys: ["Alt", "↑↓"] },
	{ name: "duplicateLine", keys: ["Shift", "Alt", "↑↓"] },
	{ name: "deleteLine", keys: ["Mod", "Shift", "K"] },
	{ name: "undo", keys: ["Mod", "Z"] },
	{ name: "redo", keys: IS_MAC ? ["Mod", "Shift", "Z"] : ["Mod", "Y"] },
] as const satisfies readonly { readonly name: string; readonly keys: readonly string[] }[];

/** The keys that work while typing, which nothing else on the page tells. */
export function Shortcuts() {
	const { t } = useSay();
	return (
		<Popover.Root>
			<Popover.Trigger
				render={<IconButton aria-label={t("shortcuts")} className={styles.shortcuts} title={t("shortcuts")} />}
			>
				<KeyboardIcon />
			</Popover.Trigger>
			<Popover.Portal>
				<Popover.Positioner align="end">
					<Popover.Popup aria-label={t("shortcuts")} className={styles.versions}>
						<dl className={styles.keys}>
							{ROWS.map(({ name, keys }) => (
								<div key={name}>
									<dt>{t(name)}</dt>
									<dd>
										<KeyboardShortcut>
											{keys.map((key) => (
												<KeyboardKey key={key}>{SIGNS[key] ?? key}</KeyboardKey>
											))}
										</KeyboardShortcut>
									</dd>
								</div>
							))}
						</dl>
					</Popover.Popup>
				</Popover.Positioner>
			</Popover.Portal>
		</Popover.Root>
	);
}
