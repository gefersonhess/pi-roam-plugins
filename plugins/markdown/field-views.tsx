import { SegmentedControl } from "@earendil-works/elanor-react";
import styles from "./editor.module.css";
import { useSay } from "./say.ts";
import { Shortcuts } from "./shortcuts.tsx";

/** The note as written, as it reads with the text editable (Live), both side by side, or as it reads. */
export type FieldView = "write" | "live" | "both" | "read";

type Props = { readonly value: FieldView; readonly onChange: (value: FieldView) => void };

/** Shows the Markdown, the Markdown drawn as it reads (Live), how it reads, or both. */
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
				<SegmentedControl.Item title={t("writeHint")} value="write">
					{t("writeView")}
				</SegmentedControl.Item>
				<SegmentedControl.Item title={t("liveHint")} value="live">
					{t("liveView")}
				</SegmentedControl.Item>
				<SegmentedControl.Item value="both">{t("bothView")}</SegmentedControl.Item>
				<SegmentedControl.Item value="read">{t("readView")}</SegmentedControl.Item>
			</SegmentedControl.Root>
			<Shortcuts />
		</div>
	);
}
