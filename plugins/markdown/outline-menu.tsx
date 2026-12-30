import { IconButton, Popover } from "@earendil-works/elanor-react";
import { ArrowDownwardIcon, ArrowUpwardIcon, MenuBookIcon } from "@earendil-works/pi-roam/v1/web";
import { type CSSProperties, useLayoutEffect, useRef, useState } from "react";
import styles from "./editor.module.css";
import { type Heading, neighbour } from "./outline.ts";
import { useSay } from "./say.ts";

type By = -1 | 1;

type Props = {
	readonly headings: readonly Heading[];
	readonly onGo: (heading: Heading) => void;
	/** Moves a section past its neighbour, and tells where its heading is now. */
	readonly onMove?: (index: number, by: By) => number | undefined;
};

/** The document's headings, to go to one, or in a draft to move all that is under it. */
export function OutlineMenu({ headings, onGo, onMove }: Props) {
	const { t } = useSay();
	const [isOpen, setIsOpen] = useState(false);
	const popup = useRef<HTMLDivElement>(null);
	const chosen = useRef<Heading | undefined>(undefined);
	const [moved, setMoved] = useState<{ readonly at: number; readonly by: By } | undefined>(undefined);
	// Before the paint: the popover takes the focus back from a button that goes away or is disabled.
	useLayoutEffect(() => {
		const index = headings.findIndex(({ at }) => at === moved?.at);
		if (moved === undefined || index === -1) return;
		const by = neighbour(headings, index, moved.by) === undefined ? -moved.by : moved.by;
		popup.current?.querySelector<HTMLElement>(`[data-move="${index}:${by}"]`)?.focus();
	}, [headings, moved]);
	if (headings.length === 0) return null;
	const top = Math.min(...headings.map(({ level }) => level));
	const move = (index: number, by: By) => {
		const at = onMove?.(index, by);
		if (at !== undefined) setMoved({ at, by });
	};
	return (
		<Popover.Root
			onOpenChange={(open) => {
				setIsOpen(open);
				setMoved(undefined);
			}}
			onOpenChangeComplete={(open) => {
				if (!open && chosen.current !== undefined) onGo(chosen.current);
				chosen.current = undefined;
			}}
			open={isOpen}
		>
			<Popover.Trigger render={<IconButton aria-label={t("outline")} title={t("outline")} />}>
				<MenuBookIcon />
			</Popover.Trigger>
			<Popover.Portal>
				<Popover.Positioner align="start">
					<Popover.Popup aria-label={t("outline")} className={styles.versions} ref={popup}>
						{headings.map((heading, index) => (
							<div
								className={styles.heading}
								// biome-ignore lint/suspicious/noArrayIndexKey: a moved section must not take the pressed button away
								key={index}
								style={{ "--depth": heading.level - top } as CSSProperties}
							>
								<button
									onClick={() => {
										chosen.current = heading;
										setIsOpen(false);
									}}
									type="button"
								>
									{heading.words || t("untitled")}
								</button>
								{onMove !== undefined &&
									([-1, 1] as const).map((by) => (
										<IconButton
											aria-label={t(by === -1 ? "moveSectionUp" : "moveSectionDown", heading.words)}
											data-move={`${index}:${by}`}
											disabled={neighbour(headings, index, by) === undefined}
											key={by}
											onClick={() => move(index, by)}
										>
											{by === -1 ? <ArrowUpwardIcon /> : <ArrowDownwardIcon />}
										</IconButton>
									))}
							</div>
						))}
					</Popover.Popup>
				</Popover.Positioner>
			</Popover.Portal>
		</Popover.Root>
	);
}
