import assert from "node:assert/strict";
import { afterEach, beforeEach, it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context, type EpochMs, until, Workspace, withTicks } from "@earendil-works/pi-roam/v1";
import { setRowFacts, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	TEST_MODEL_PROVIDER,
	type TestHarness,
	type TestServer,
	testHarness,
	testServer,
} from "@earendil-works/pi-roam/v1/testing";
import { fauxAssistantMessage, fauxText } from "@earendil-works/pi-roam/v1/worker";

const ROOT = fileURLToPath(new URL("../", import.meta.url));

let t: TestServer;
let h: TestHarness;
let requests: string[];
let titled: (request: string) => string | Promise<string>;

beforeEach(async () => {
	t = await testServer({ plugins: [ROOT, TEST_MODEL_PROVIDER], bases: "installed" }, context);
	h = await testHarness(t, { plugins: [ROOT] }, context);
	requests = [];
	h.respond(
		Array.from({ length: 40 }, () => async (request) => {
			const sent = JSON.stringify(request);
			const isForTitle = sent.includes("You name chat sessions");
			if (isForTitle) requests.push(sent);
			return fauxAssistantMessage([fauxText(isForTitle ? await titled(sent) : "The cache was stale.")]);
		}),
	);
});

afterEach(async () => {
	try {
		await h.close(context);
	} finally {
		await t.close(context);
	}
});

it("gives a title from what was said, without a word of it in the conversation", async () => {
	titled = () => "Fix stale cache";
	const { conversationId } = await h.ask("Why is it slow?", context);
	await rename("Why is it slow?");
	await named("Fix stale cache");
	assert.match(requests[0] ?? "", /Why is it slow\?/);

	const main = await (await h.harness(context)).durable.conversation(conversationId, context);
	assert.doesNotMatch(JSON.stringify((await main?.context(context))?.messages), /Fix stale cache|You name chat/);
});

it("leaves a name someone chose, before the title or while it is written", async () => {
	titled = async () => {
		await rename("Payments");
		return "Fix stale cache";
	};
	await h.ask("Why is it slow?", context);
	assert.equal(requests.length, 0);
	await rename("Why is it slow?");
	await named("Payments");
	await h.ask("And now?", context);
	assert.equal(await name(), "Payments");
	assert.equal(requests.length, 1);
});

it("reads the question at the end of a long first message", async () => {
	titled = (request) => (request.includes("Why does checkout hang?") ? "Fix checkout hang" : "NONE");
	const said = `Log: ${"tick ".repeat(3000)}\nWhy does checkout hang?`;
	await h.ask(said, context);
	await rename(said.slice(0, 100).trimEnd());
	await named("Fix checkout hang");
	assert.ok((requests[0]?.length ?? 0) < 10_000);
});

it("titles a session whose first message Pi cut before an emoji", async () => {
	titled = () => "Fix stale cache";
	await h.ask(`${"a".repeat(99)}😀 is slow`, context);
	await rename("a".repeat(99));
	await named("Fix stale cache");
});

it("reads the newest messages of a long conversation", async () => {
	titled = (request) => (request.includes("Why does checkout hang?") ? "Fix checkout hang" : "NONE");
	await h.ask("hi", context);
	for (let turn = 0; turn < 4; turn++) await h.ask("tick ".repeat(500), context);
	await h.ask("Why does checkout hang?", context);
	await rename("hi");
	await named("Fix checkout hang");
});

it("takes the first line of an answer that goes on to explain itself", async () => {
	titled = () => "**Fix stale cache**\n\nThis names the goal of the person and the part of the system it is about.";
	await h.ask("Why is it slow?", context);
	await rename("Why is it slow?");
	await named("Fix stale cache");
});

it("never names a session None", async () => {
	titled = () => (requests.length === 1 ? "None." : "Fix stale cache");
	await h.ask("hi", context);
	await rename("hi");
	await asked(1);
	await answers("Why is it slow?");
	await named("Fix stale cache");
});

it("stops asking after five answers without a title", async () => {
	titled = () => "NONE";
	await h.ask("hi", context);
	await rename("hi");
	for (let turn = 1; turn <= 5; turn++) {
		await asked(turn);
		await answers("hi");
	}
	await answers("hi");
	await new Promise((done) => setTimeout(done, 500));
	assert.equal(requests.length, 5);
	assert.equal(await name(), "hi");
});

/** Asks `text` and publishes the answer's time, as Pi does for a session and the harness alone doesn't. */
async function answers(text: string): Promise<void> {
	await h.ask(text, context);
	await t.host.root(async (ctx) => {
		const facts = { row: h.session, touchedAt: Date.now() as EpochMs, attention: "none" } as const;
		await setRowFacts(await ctx.get(Things, {}), SessionWorkspace, facts, ctx);
	}, context);
}

async function asked(times: number): Promise<void> {
	const end = Date.now() + 8000;
	while (requests.length < times) {
		assert.ok(Date.now() < end, `asked ${requests.length} times, not ${times}`);
		await new Promise((done) => setTimeout(done, 20));
	}
}

async function rename(to: string): Promise<void> {
	await t.host.root(async (ctx) => {
		await withTicks(await ctx.get(Workspace, { workspace: h.session }), "rename")?.setName({ name: to }, ctx);
	}, context);
}

async function named(wanted: string): Promise<void> {
	await t.host.root(async (ctx) => {
		const { info } = await ctx.get(Workspace, { workspace: h.session });
		await until(info, (now) => now.name === wanted, ctx);
	}, context);
}

async function name(): Promise<string> {
	return t.host.root(async (ctx) => (await ctx.get(Workspace, { workspace: h.session })).info.value.name, context);
}
