import assert from "node:assert/strict";
import { it, type TestContext } from "node:test";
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
import { agentAsks, BROWSER_SKIP, PHONE, ROOT_CONVERSATION } from "@earendil-works/pi-roam/v1/testing";
import { homeWith, type Stage, stage } from "../../../shots/stage.ts";

const DAY_MS = 24 * 60 * 60 * 1000;
const ROW = "[data-agents-panel] a[data-agent-state]";
const EXPAND = "[data-coding-rail-collapse]";
const skip = { skip: BROWSER_SKIP };

async function report(
	at: Stage,
	session: SessionId,
	attention: Attention,
	{ ageMs = 0, answeredAt = 0 }: { readonly ageMs?: number; readonly answeredAt?: number } = {},
): Promise<void> {
	await at.page.server.host.root(async (ctx) => {
		const facts = {
			row: session,
			touchedAt: (Date.now() - ageMs) as EpochMs,
			attention,
			summary: { run: "idle", busy: 0, answeredAt: answeredAt as EpochMs, main: ROOT_CONVERSATION },
		} as const;
		await setRowFacts(await ctx.get(Things, {}), SessionWorkspace, facts, ctx);
	}, context);
}

async function readUpTo(at: Stage, session: SessionId, value: number): Promise<void> {
	await (await at.page.server.client(at.page.as, context)).root(async (ctx) => {
		const marks = await ctx.get(MyMarks, {});
		await marks.set({ workspace: session, row: session, mark: ReadAt.name, value }, ctx);
	}, context);
}

const READ_ROWS = `[...document.querySelectorAll(${JSON.stringify(ROW)})].map((e) => (e.ariaLabel ?? e.innerText).replace(/\\s*\\n\\s*/g, " | ").trim())`;

async function waitRows(at: Stage, expected: readonly string[]): Promise<void> {
	await at.browser.wait(`JSON.stringify(${READ_ROWS}) === ${JSON.stringify(JSON.stringify(expected))}`);
}

async function world(t: TestContext) {
	const at = await stage(t, "agents");
	const shop = await homeWith(at, "Shop", ["Done."]);
	const docs = await homeWith(at, "Docs", ["Done."]);
	const checkout = await shop.session("Checkout");
	const search = await shop.session("Search");
	const guide = await docs.session("Guide");
	return { at, shop, docs, checkout, search, guide };
}

it("lists the conversations of every project, grouped by project, and follows their status", skip, async (t) => {
	const { at, shop, checkout, search } = await world(t);
	await shop.open(checkout);
	await waitRows(at, ["○ | Guide | idle · Docs", "○ | Checkout | idle · Shop", "○ | Search | idle · Shop"]);
	assert.equal(await at.browser.text(`${ROW}[aria-current="page"] span:nth-child(2)`), "Checkout");

	await report(at, search, "working");
	await waitRows(at, ["○ | Guide | idle · Docs", "○ | Checkout | idle · Shop", "Search | working · Shop"]);
	await report(at, search, "failed");
	await waitRows(at, ["○ | Guide | idle · Docs", "○ | Checkout | idle · Shop", "× | Search | failed · Shop"]);
});

it("shows blocked over working while a question waits, and by priority puts it first", skip, async (t) => {
	const { at, shop, checkout, guide, search } = await world(t);
	await shop.open(checkout);
	await report(at, search, "working");
	await at.page.server.host.root(
		async (ctx) =>
			agentAsks(at.page.server.host, search, Question, { input: { question: "Ship it?" }, why: "Release" }, ctx),
		context,
	);
	await waitRows(at, ["○ | Guide | idle · Docs", "○ | Checkout | idle · Shop", "● | Search | blocked · Shop"]);
	await report(at, guide, "working");
	await at.press('[data-agents-panel] button[aria-label="Order: grouped"]');
	await waitRows(at, ["● | Search | blocked · Shop", "Guide | working · Docs", "○ | Checkout | idle · Shop"]);
	await at.browser.reload();
	await waitRows(at, ["● | Search | blocked · Shop", "Guide | working · Docs", "○ | Checkout | idle · Shop"]);
});

it("drops an idle conversation after a day, but never one that waits for an answer", skip, async (t) => {
	const { at, shop, checkout, guide, search } = await world(t);
	await shop.open(checkout);
	await report(at, guide, "none", { ageMs: 2 * DAY_MS });
	await report(at, search, "none", { ageMs: 2 * DAY_MS });
	await waitRows(at, ["○ | Checkout | idle · Shop"]);
	await agentAsks(at.page.server.host, search, Question, { input: { question: "Ship it?" }, why: "Release" }, context);
	await waitRows(at, ["○ | Checkout | idle · Shop", "● | Search | blocked · Shop"]);
});

it("shows done while the newest answer is unread", skip, async (t) => {
	const { at, shop, checkout, search } = await world(t);
	await shop.open(checkout);
	await readUpTo(at, search, 1);
	await report(at, search, "none", { answeredAt: 2 });
	await waitRows(at, ["○ | Guide | idle · Docs", "○ | Checkout | idle · Shop", "✓ | Search | done · Shop"]);
	await readUpTo(at, search, 2);
	await waitRows(at, ["○ | Guide | idle · Docs", "○ | Checkout | idle · Shop", "○ | Search | idle · Shop"]);
});

it(
	"puts prioritized projects first, the last one prioritized on top, and within a status by priority",
	skip,
	async (t) => {
		const { at, shop, checkout, guide } = await world(t);
		const checkoutRow = "○ | Checkout | idle · Shop";
		const searchRow = "○ | Search | idle · Shop";
		const guideRow = "○ | Guide | idle · Docs";
		const star = async (label: string): Promise<void> =>
			at.press(`[data-agents-panel] button[aria-label="${label}"]`);
		await shop.open(checkout);
		await waitRows(at, [guideRow, checkoutRow, searchRow]);
		await star("Prioritize Shop");
		await waitRows(at, [checkoutRow, searchRow, guideRow]);
		await at.browser.reload();
		await waitRows(at, [checkoutRow, searchRow, guideRow]);
		await star("Prioritize Docs");
		await waitRows(at, [guideRow, checkoutRow, searchRow]);
		await star("Stop prioritizing Docs");
		await waitRows(at, [checkoutRow, searchRow, guideRow]);

		await report(at, checkout, "none", { ageMs: DAY_MS / 2 });
		await report(at, guide, "none");
		await at.press('[data-agents-panel] button[aria-label="Order: grouped"]');
		await waitRows(at, [searchRow, checkoutRow, guideRow]);
		await report(at, guide, "failed");
		await waitRows(at, ["× | Guide | failed · Docs", searchRow, checkoutRow]);
	},
);

it("stays in view when the sidebar scrolls or collapses, and a row opens its conversation", skip, async (t) => {
	const { at, shop, checkout, search } = await world(t);
	for (let n = 0; n < 25; n++) await shop.session(`Older ${n}`);
	await shop.open(checkout);
	const visible = `(() => { const b = document.querySelector("[data-agents-panel]")?.getBoundingClientRect(); return b !== undefined && b.height > 0 && b.top >= 0 && b.bottom <= innerHeight; })()`;
	await at.browser.wait(`document.querySelectorAll(${JSON.stringify(ROW)}).length === 28`);
	await at.browser.evaluate(
		`document.querySelector("[data-coding-sidebar] [data-coding-rail-scroll]").scrollTo(0, 9999)`,
	);
	assert.equal(await at.browser.evaluate(visible), true);
	await at.press(EXPAND);
	await at.browser.wait(`document.querySelector('[data-agents-panel="compact"]')`);
	assert.equal(await at.browser.evaluate(visible), true);
	await at.press(`${ROW}[aria-label="Search · idle"]`);
	await at.browser.wait(`location.pathname.includes(${JSON.stringify(search)})`);
	await at.browser.wait(`document.querySelector('${ROW}[aria-current="page"]')?.ariaLabel === "Search · idle"`);
	assert.deepEqual(at.browser.errors, []);
});

it("sits in a phone's drawer, which closes when a row opens its conversation", skip, async (t) => {
	const { at, shop, checkout, search } = await world(t);
	await at.size(PHONE);
	await shop.open(checkout);
	await at.press("[data-coding-rail-open]");
	await at.browser.wait(`document.querySelector("[data-coding-drawer] [data-agents-panel]")`);
	await at.press(`[data-coding-drawer] a[data-agent-state][href*="${search}"]`);
	await at.browser.wait(`location.pathname.includes(${JSON.stringify(search)})`);
	await at.browser.wait(`document.querySelector("[data-coding-drawer]") === null`);
});
