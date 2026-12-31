import { IconButton, Sidebar, Tooltip } from "@earendil-works/elanor-react";
import { messages as codingMessages } from "@earendil-works/pi-roam/v1/coding";
import {
	DockToRightIcon,
	homePath,
	InboxIcon,
	PiMark,
	SettingsIcon,
	useLinkHref,
	useMessages,
} from "@earendil-works/pi-roam/v1/web";
import type { RailFootModel } from "@earendil-works/pi-roam/v1/web/coding";
import type { ReactElement, ReactNode } from "react";
import styles from "./agents.module.css";
import { AgentsPanel } from "./agents-panel.tsx";

const THINGS = {
	none: {
		next: "content",
		label: "showContent",
		icon: "M480 -216L144 -480L480 -744L816 -480ZM480 -308L698.9 -480L480 -652L261.1 -480Z",
	},
	content: {
		next: "all",
		label: "showAllThings",
		icon: "M480 -312L144 -576L480 -840L816 -576ZM480 -404L698.9 -576L480 -748L261.1 -576ZM480 -120L144 -384L202 -430L480 -211.6L758 -430L816 -384Z",
	},
	all: {
		next: "none",
		label: "hideThings",
		icon: "M480 -394L180 -630L480 -866L780 -630ZM480 -486L663.1 -630L480 -774L296.9 -630ZM480 -244L180 -480L238 -526L480 -335.6L722 -526L780 -480ZM480 -94L180 -330L238 -376L480 -185.6L722 -376L780 -330Z",
	},
} as const;

export function AgentsFoot({ model }: { readonly model: RailFootModel }) {
	const compact = model.frame.kind === "sidebar" && model.frame.collapsed;
	return (
		<div className={styles["foot"]} data-compact={compact ? "" : undefined}>
			<AgentsPanel compact={compact} />
			<Controls compact={compact} model={model} />
		</div>
	);
}

/** Pi's own foot row: replacing `RailFootView` replaces it too, and the token hands over no built-in view to reuse. */
function Controls({ compact, model }: { readonly compact: boolean; readonly model: RailFootModel }) {
	const { t } = useMessages(codingMessages);
	const href = useLinkHref();
	const { frame, inbox, settings, things } = model;
	const side = compact ? "inline-end" : "top";
	const turn = THINGS[things.shown];
	const home = (
		<Tip
			side={side}
			text={t("home")}
			trigger={
				<a aria-label={t("home")} className={styles["home"]} data-coding-pi-mark="" href={href(homePath([]))}>
					<PiMark size={20} />
				</a>
			}
		/>
	);
	const inboxButton =
		inbox === undefined ? null : (
			<Tip
				side={side}
				text={inbox.tip}
				trigger={
					<IconButton
						aria-current={inbox.pressed ? "page" : undefined}
						aria-label={inbox.label}
						aria-pressed={inbox.pressed}
						data-coding-inbox-entry=""
						density="compact"
						onClick={inbox.toggle}
					>
						<span className={styles["inbox"]} data-waiting={inbox.waiting ? "" : undefined}>
							<InboxIcon />
						</span>
					</IconButton>
				}
			/>
		);
	const settingsButton =
		settings === undefined ? null : (
			<Tip
				side={side}
				text={t("settings")}
				trigger={
					<IconButton
						aria-label={t("settings")}
						aria-pressed={settings.pressed}
						data-coding-pi-settings={settings.pressed ? "on" : "off"}
						density="compact"
						onClick={settings.toggle}
					>
						<SettingsIcon />
					</IconButton>
				}
			/>
		);
	return (
		<div className={styles["controls"]} data-coding-rail-foot="">
			{compact ? null : home}
			{compact ? inboxButton : null}
			{compact ? settingsButton : null}
			{frame.kind === "sidebar" ? (
				<Sidebar.Trigger
					aria-expanded={!compact}
					aria-label={t(compact ? "expandRail" : "collapseRail")}
					// biome-ignore lint/a11y/useValidAriaValues: undefined drops the toggle state Elanor sets; aria-expanded says it.
					aria-pressed={undefined}
					className={styles["collapse"]}
					data-coding-rail-collapse=""
				>
					<DockToRightIcon aria-hidden="true" />
				</Sidebar.Trigger>
			) : null}
			{compact ? home : null}
			{compact ? null : inboxButton}
			{compact ? null : (
				<Tip
					side={side}
					text={t(turn.label)}
					trigger={
						<IconButton
							aria-label={t(turn.label)}
							data-coding-things-switch={things.shown}
							density="compact"
							onClick={() => things.show(turn.next)}
						>
							<svg aria-hidden="true" fill="currentColor" height={20} viewBox="0 -960 960 960" width={20}>
								<path d={turn.icon} />
							</svg>
						</IconButton>
					}
				/>
			)}
			{compact ? null : settingsButton}
		</div>
	);
}

function Tip({
	side,
	text,
	trigger,
}: {
	readonly side: "top" | "inline-end";
	readonly text: ReactNode;
	readonly trigger: ReactElement;
}) {
	return (
		<Tooltip.Root>
			<Tooltip.Trigger render={trigger} />
			<Tooltip.Portal>
				<Tooltip.Positioner side={side}>
					<Tooltip.Popup data-coding-tip="">{text}</Tooltip.Popup>
				</Tooltip.Positioner>
			</Tooltip.Portal>
		</Tooltip.Root>
	);
}
