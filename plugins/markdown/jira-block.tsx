// A ```jira block in the preview: its Jira wiki markup drawn as Jira shows it (`jira.ts`), under a line naming it, with
// Copy for the markup itself, to paste into Jira. Every other code block is Elanor's own.
import { Markdown, type MarkdownCodeBlockProps, markdownComponents } from "@earendil-works/elanor-markdown/react";
import { CopyButton } from "@earendil-works/elanor-react";
import { useMemo } from "react";
import styles from "./editor.module.css";
import { jiraToMarkdown } from "./jira.ts";
import { useSay } from "./say.ts";

/** The preview's code blocks: ```jira drawn, the others as Elanor draws them. */
export function CodeBlock(props: MarkdownCodeBlockProps) {
	const Default = markdownComponents.codeBlock;
	return props.language?.trim().toLowerCase() === "jira" ? <JiraBlock code={props.code} /> : <Default {...props} />;
}

/** A Jira block (see the file's head). */
function JiraBlock({ code }: { readonly code: string }) {
	const { t } = useSay();
	const markdown = useMemo(() => jiraToMarkdown(code), [code]);
	return (
		<section aria-label={t("jiraBlock")} className={styles.jira} data-markdown-jira="">
			<div className={styles.jiraBar}>
				<span>{t("jiraBlock")}</span>
				<CopyButton aria-label={t("jiraCopy")} value={code}>
					{t("jiraCopyShort")}
				</CopyButton>
			</div>
			<Markdown text={markdown} />
		</section>
	);
}

/** The preview's components: only code blocks differ. Kept outside the view, so the preview doesn't draw again. */
export const PREVIEW_COMPONENTS = { codeBlock: CodeBlock };
