import { it } from "node:test";
import {
	type Attention,
	BACKGROUND_CONTEXT as context,
	type EpochMs,
	MyMarks,
	Question,
	type SessionId,
} from "@earendil-works/pi-roam/v1";
import { setRowFacts, Things } from "@earendil-works/pi-roam/v1/server";
import { ReadAt, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { agentAsks, ROOT_CONVERSATION } from "@earendil-works/pi-roam/v1/testing";
import { homeWith, stage, WINDOW } from "./stage.ts";

const ANSWER = [
	"The retry now backs off and gives up after five tries:",
	"",
	"- **Backoff:** waits 1, 2, 4 and 8 seconds between tries.",
	"- **Limit:** the fifth failure marks the payment as failed and tells the customer.",
].join("\n");

it("the agents panel, by project, by priority and in the collapsed sidebar", async (t) => {
	const at = await stage(t, "agents", { viewport: { ...WINDOW, width: 1120, height: 720 } });
	const webshop = await homeWith(at, "Webshop", [ANSWER]);
	const handbook = await homeWith(at, "Handbook", ["Done."]);
	const retry = await webshop.session("Payment retries");
	const search = await webshop.session("Search index");
	const release = await webshop.session("Release notes");
	const links = await handbook.session("Fix broken links");

	const report = async (session: SessionId, attention: Attention, answeredAt = 0): Promise<void> =>
		at.page.server.host.root(async (ctx) => {
			const summary = { run: "idle", busy: 0, answeredAt: answeredAt as EpochMs, main: ROOT_CONVERSATION } as const;
			const facts = { row: session, touchedAt: Date.now() as EpochMs, attention, summary };
			await setRowFacts(await ctx.get(Things, {}), SessionWorkspace, facts, ctx);
		}, context);

	await webshop.open(retry);
	await at.say("Make failed payments retry without hammering the bank.", "tells the customer.");
	await (await at.page.server.client(at.page.as, context)).root(async (ctx) => {
		const marks = await ctx.get(MyMarks, {});
		await marks.set({ workspace: links, row: links, mark: ReadAt.name, value: 1 }, ctx);
	}, context);
	await report(links, "none", 2);
	await report(search, "working");
	await agentAsks(
		at.page.server.host,
		release,
		Question,
		{ input: { question: "Publish the notes now?" }, why: "The release is tagged" },
		context,
	);
	for (const state of ["blocked", "working", "done", "idle"]) {
		await at.browser.wait(`document.querySelector('[data-agent-state="${state}"]')`);
	}
	await at.shot("agents");

	await at.press('[data-agents-panel] button[aria-label="Order: grouped"]');
	await at.browser.wait(`document.querySelector("[data-agent-state]").dataset.agentState === "blocked"`);
	await at.press('[data-agents-panel] button[aria-label="Prioritize Webshop"]');
	await at.browser.wait(`document.querySelectorAll("[data-prioritized]").length === 3`);
	await at.shot("priority", "[data-agents-panel]");

	await at.press("[data-coding-rail-collapse]");
	await at.browser.wait(`document.querySelector('[data-agents-panel="compact"]')`);
	await at.shot("collapsed", "[data-agents-panel]");
});
