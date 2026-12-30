// Vim settings in Your settings: the person's vimrc for the Markdown editor, saved with their account, and what of it
// applies here: how many mappings and commands were read, the lines left out and the commands with nothing in Pi yet.
import { Button, Text, TextArea } from "@earendil-works/elanor-react";
import { ErrorLine, useAction, useMessages } from "@earendil-works/pi-roam/v1/web";
import { usePreference } from "@earendil-works/pi-roam/v1/web/preferences";
import { useEffect, useMemo, useState } from "react";
import { resolve } from "./actions.ts";
import styles from "./editor.module.css";
import { messages } from "./messages.ts";
import { VimMode, VimRc } from "./preferences.ts";
import { readVimrc } from "./vimrc.ts";

/** The section (see the file's head). */
export function VimrcSection() {
	const { t } = useMessages(messages);
	const [saved, save] = usePreference(VimRc);
	const [mode] = usePreference(VimMode);
	const [draft, setDraft] = useState(saved);
	const [touched, setTouched] = useState(false);
	const action = useAction();
	// What was saved elsewhere shows here until this draft is changed.
	useEffect(() => {
		if (!touched) setDraft(saved);
	}, [saved, touched]);
	const read = useMemo(() => readVimrc(draft), [draft]);
	const unmatched = read.exmaps.flatMap(({ name, action: ex }) => {
		const resolved = resolve(ex);
		return resolved.kind === "none" ? [{ name, why: resolved.why }] : [];
	});
	const isChanged = draft !== saved;
	return (
		<div className={styles.vimrc}>
			<Text className={styles.hint}>{t("vimrcIntro")}</Text>
			{mode !== "vim" && <Text className={styles.hint}>{t("vimrcOff")}</Text>}
			<TextArea
				aria-label={t("vimrcLabel")}
				className={styles.vimrcField}
				monospace
				onChange={(event) => {
					setDraft(event.target.value);
					setTouched(true);
				}}
				spellCheck={false}
				value={draft}
			/>
			<div className={styles.vimrcActions}>
				<Button
					disabled={!isChanged}
					onClick={() =>
						void action
							.run((ctx) => save(draft, ctx))
							.then((done) => {
								if (done.kind === "done") setTouched(false);
							})
					}
					pending={action.pending}
				>
					{t("vimrcSave")}
				</Button>
				{isChanged ? (
					<Button
						hierarchy="tertiary"
						onClick={() => {
							setDraft(saved);
							setTouched(false);
						}}
					>
						{t("vimrcRevert")}
					</Button>
				) : (
					saved !== "" && <Text className={styles.hint}>{t("vimrcSaved")}</Text>
				)}
			</div>
			<ErrorLine text={action.error} />
			<Text>{t("vimrcRead", read.maps.length, read.exmaps.length - unmatched.length)}</Text>
			{unmatched.length > 0 && (
				<details className={styles.vimrcList}>
					<summary>{t("vimrcUnmatched", unmatched.length)}</summary>
					<ul>
						{unmatched.map(({ name, why }) => (
							<li key={name}>
								<code>{name}</code>: {why}
							</li>
						))}
					</ul>
				</details>
			)}
			{read.skipped.length > 0 && (
				<details className={styles.vimrcList}>
					<summary>{t("vimrcSkipped", read.skipped.length)}</summary>
					<ul>
						{read.skipped.map(({ line, text, why }) => (
							<li key={line}>
								{t("vimrcLine", line)}: <code>{text}</code>: {why}
							</li>
						))}
					</ul>
				</details>
			)}
		</div>
	);
}
