import { SegmentedControl } from "@earendil-works/elanor-react";
import styles from "./editor.module.css";
import { useSay } from "./say.ts";
import { Shortcuts } from "./shortcuts.tsx";

export type FieldView = "write" | "both" | "read";

type Props = { readonly value: FieldView; readonly onChange: (value: FieldView) => void };

/** Shows the Markdown, how it reads, or both. */
export function FieldViews({ value, onChange }: Props) {
	const { t } = useSay();
	return (
		<div className={styles.fieldViews}>
			<SegmentedControl.Root
				aria-label={t("writeOrRead")}
				density="compact"
				onValueChange={([to]) => to !== undefined && onChange(to as FieldView)}
				value={[value]}
			>
				<SegmentedControl.Item value="write">{t("writeView")}</SegmentedControl.Item>
				<SegmentedControl.Item value="both">{t("bothView")}</SegmentedControl.Item>
				<SegmentedControl.Item value="read">{t("readView")}</SegmentedControl.Item>
			</SegmentedControl.Root>
			<Shortcuts />
		</div>
	);
}
