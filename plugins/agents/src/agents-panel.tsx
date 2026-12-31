import { Tooltip } from "@earendil-works/elanor-react";
import { oneOf } from "@earendil-works/pi-roam/v1";
import { ErrorLine, plugin, useAction, useLinks, useMessages, usePageSlot } from "@earendil-works/pi-roam/v1/web";
import { useRoute } from "@earendil-works/pi-roam/v1/web/kit";
import { WorkingMark } from "@earendil-works/pi-roam/v1/web/transcript";
import { messages } from "../messages.ts";
import { agentsPlugin } from "../plugin.ts";
import styles from "./agents.module.css";
import { type Agent, type AgentOrder, type AgentState, orderAgents } from "./agents.ts";
import { useAgents } from "./use-agents.ts";

const Order = plugin(agentsPlugin.name).pageSlot<AgentOrder>("order", {
	initial: "grouped",
	stored: { version: 1, schema: oneOf("grouped", "priority") },
});

const GLYPHS = { blocked: "●", failed: "×", done: "✓", idle: "○" } as const;

export function AgentsPanel({ compact }: { readonly compact: boolean }) {
	const { t } = useMessages(messages);
	const agents = useAgents();
	const [order, setOrder] = usePageSlot(Order);
	const more = useAction();
	const route = useRoute();
	const shown = route.kind === "target" || route.kind === "at" ? route.target.workspace : undefined;
	if (agents.kind === "unavailable") return null;
	return (
		<section aria-label={t("agents")} className={styles["panel"]} data-agents-panel={compact ? "compact" : "full"}>
			{compact ? null : (
				<div className={styles["header"]}>
					<span>{t("agents")}</span>
					<button
						aria-label={t("order", t(order))}
						onClick={() => setOrder(order === "grouped" ? "priority" : "grouped")}
						type="button"
					>
						{t(order)}
					</button>
				</div>
			)}
			{agents.kind === "failed" ? <ErrorLine text={agents.error} /> : null}
			{agents.kind === "ready" ? (
				<ul className={styles["list"]}>
					{orderAgents(agents.rows, order).map((agent) => (
						<li key={agent.session}>
							<AgentLink agent={agent} compact={compact} current={agent.session === shown} />
						</li>
					))}
					{agents.rows.length === 0 && !compact ? <li className={styles["none"]}>{t("none")}</li> : null}
					{agents.moreAfter && !compact ? (
						<li>
							<button
								className={styles["more"]}
								disabled={more.pending}
								onClick={() => more.run((ctx) => agents.more(ctx))}
								type="button"
							>
								{t("more")}
							</button>
							<ErrorLine text={more.error} />
						</li>
					) : null}
				</ul>
			) : null}
		</section>
	);
}

function AgentLink({
	agent: { session, name, place, state },
	compact,
	current,
}: {
	readonly agent: Agent;
	readonly compact: boolean;
	readonly current: boolean;
}) {
	const { t } = useMessages(messages);
	const links = useLinks();
	const href = links.href({ kind: "workspace", workspace: session });
	const link = {
		"aria-current": current ? ("page" as const) : undefined,
		className: styles["agent"],
		"data-agent-state": state,
	};
	if (!compact) {
		return (
			<a {...link} href={href}>
				<StateMark state={state} />
				<span className={styles["name"]}>{name}</span>
				<span className={styles["detail"]}>
					<span className={styles["state"]}>{t(state)}</span>
					{place === "" ? null : ` · ${place}`}
				</span>
			</a>
		);
	}
	const label = `${name} · ${t(state)}`;
	return (
		<Tooltip.Root>
			<Tooltip.Trigger
				render={
					<a {...link} aria-label={label} href={href}>
						<StateMark state={state} />
					</a>
				}
			/>
			<Tooltip.Portal>
				<Tooltip.Positioner side="inline-end">
					<Tooltip.Popup>{label}</Tooltip.Popup>
				</Tooltip.Positioner>
			</Tooltip.Portal>
		</Tooltip.Root>
	);
}

function StateMark({ state }: { readonly state: AgentState }) {
	return (
		<span aria-hidden="true" className={styles["mark"]}>
			{state === "working" ? <WorkingMark working /> : GLYPHS[state]}
		</span>
	);
}
