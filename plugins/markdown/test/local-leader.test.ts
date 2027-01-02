// The Local leader setting, in a page: the note's chords start with the key it picks, in Read and in Vim's Normal mode,
// and a key no longer the leader does what it did in Vim before.
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { it } from "node:test";
import { BACKGROUND_CONTEXT as context, type JsonValue } from "@earendil-works/pi-roam/v1";
import { MyPreferences } from "@earendil-works/pi-roam/v1/preferences";
import { BROWSER_SKIP } from "@earendil-works/pi-roam/v1/testing";
import { folderNamed, homeWith, stage, WINDOW } from "../../../shots/stage.ts";
import { LocalLeader, OpenIn, VimMode } from "../preferences.ts";

it("the note's chords follow the Local leader setting", { skip: BROWSER_SKIP }, async (t) => {
	const folder = await folderNamed(t, "leader");
	await writeFile(join(folder, "plan.md"), "a,b,c,d\n");
	const at = await stage(t, "markdown", { viewport: { ...WINDOW, width: 1440, height: 900 } });
	const client = await at.page.server.client(at.page.as, context);
	const prefer = (preference: { readonly name: string }, value: JsonValue) =>
		client.root(async (ctx) => {
			const mine = await ctx.get(MyPreferences, { key: preference.name });
			await mine.set({ version: 1, value }, ctx);
		}, context);
	const keys = async (pressed: string) => {
		for (const key of pressed)
			for (const type of ["keyDown", "keyUp"])
				await at.browser.call("Input.dispatchKeyEvent", {
					type,
					key,
					...(type === "keyDown" ? { text: key } : {}),
				});
	};
	const inText = (selector: string) =>
		`document.querySelector('[data-markdown-editor] [role=textbox]')?.shadowRoot.querySelector(${JSON.stringify(selector)})`;
	const reading = at.browser.wait.bind(
		at.browser,
		"document.activeElement?.matches('[data-markdown-editor] article')",
	);
	const hint = (leader: string) =>
		at.browser.wait(
			`document.querySelector('[data-markdown-leader]')?.innerText.startsWith(${JSON.stringify(leader)})`,
		);
	const writing = async () => {
		await at.browser.wait(`${inText(".cm-vimMode")} != null`);
		await at.browser.evaluate(`${inText(".cm-content")}.focus()`);
	};

	await prefer(VimMode, "vim");
	await prefer(OpenIn, "read");
	await prefer(LocalLeader, ",");
	const { session, open } = await homeWith(at, "Garden", ["Wrote `/tmp/leader/plan.md`, all done."], folder);
	await open(await session("Plan"));
	await at.say("Write it.", "all done.");
	await at.press('[data-file-chip="name"]');
	await at.browser.wait("document.querySelector('[data-markdown-editor] article p')");
	await at.browser.evaluate("document.querySelector('[data-markdown-editor] article').focus()");

	await keys(",");
	await hint(",");
	await keys("vw");
	await writing();
	await keys(",vr");
	await reading();

	await prefer(LocalLeader, "space");
	// The new leader reaches the open note a moment after it is saved; a Space before that does nothing.
	for (let i = 0; i < 40; i++) {
		await keys(" ");
		if (await at.browser.evaluate("document.querySelector('[data-markdown-leader]') !== null")) break;
		await new Promise((done) => setTimeout(done, 100));
	}
	await hint("Space");
	await keys("vw");
	await writing();
	// `,` is Vim's again: `f,` goes to the first comma, `;` to the second, `,` back to the first, `x` deletes it.
	await keys("0f,;,x");
	await at.browser.wait(`${inText(".cm-content")}.textContent.startsWith("ab,c,d")`);
	await keys(" vr");
	await reading();
});
