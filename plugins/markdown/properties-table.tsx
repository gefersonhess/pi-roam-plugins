// The note's properties above the preview: the frontmatter as the editor draws it, or its YAML where it doesn't parse.
import styles from "./editor.module.css";
import { frontmatterOf, isChip, propertiesOf, toneOf } from "./properties.ts";

/** The properties of `markdown`'s frontmatter; nothing where it has none. */
export function PropertiesTable({ markdown }: { readonly markdown: string }) {
	const frontmatter = frontmatterOf(markdown);
	if (frontmatter === undefined) return null;
	const properties = propertiesOf(frontmatter);
	if (properties === undefined) return <pre className={styles.frontmatter}>{frontmatter.yaml}</pre>;
	if (properties.length === 0) return null;
	const chip = (key: string, words: string, index = 0) => (
		<span className={styles.chip} data-tone={toneOf(key, words)} key={`${index}-${words}`}>
			{words}
		</span>
	);
	return (
		<div className={styles.properties}>
			{properties.map(({ key, value, at }) => (
				<div className={styles.property} key={at}>
					<span className={styles.propertyKey} title={key}>
						{key}
					</span>
					<span className={styles.propertyValue}>
						{value.kind === "list"
							? value.items.map((item, index) => chip(key, item, index))
							: value.kind === "text"
								? isChip(key)
									? chip(key, value.text)
									: value.text
								: null}
					</span>
				</div>
			))}
		</div>
	);
}
