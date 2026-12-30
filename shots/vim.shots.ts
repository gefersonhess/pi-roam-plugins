import { it } from "node:test";
import { type Browser, homeWith, stage, WINDOW } from "./stage.ts";

const ANSWER = [
	"Added count prefixes to the Normal-mode engine in `plugins/vim/src/vim-engine.ts`:",
	"",
	"- **Counts:** `5j`, `3w`, `2dd` and `d2w` repeat a motion or operator.",
	"- **Requests:** `g r` jumps to the newest unanswered agent question.",
	"- **Hints:** `f` labels every visible link, chip and button with home-row keys.",
	"",
	"Run `npm test` to check the engine's motions.",
].join("\n");

/** Presses `key` (a single character or a DOM key name) on the page, as a person would. */
async function key(browser: Browser, key: string, code = key.length === 1 ? `Key${key.toUpperCase()}` : key): Promise<void> {
	const text = key.length === 1 ? key : key === "Space" ? " " : undefined;
	const name = key === "Space" ? " " : key;
	const keyCode = key === "Space" ? 32 : key === "Escape" ? 27 : key.toUpperCase().charCodeAt(0);
	await browser.call("Input.dispatchKeyEvent", {
		type: text === undefined ? "rawKeyDown" : "keyDown",
		key: name,
		code: key === "Space" ? "Space" : code,
		windowsVirtualKeyCode: keyCode,
		...(text === undefined ? {} : { text }),
	});
	await browser.call("Input.dispatchKeyEvent", { type: "keyUp", key: name, code: key === "Space" ? "Space" : code, windowsVirtualKeyCode: keyCode });
}

it("which-key popup, jump hints and session switcher", async (t) => {
	const at = await stage(t, "vim", { viewport: { ...WINDOW, width: 1120, height: 720 } });
	const { session, open } = await homeWith(at, "Vim", [ANSWER]);
	await session("Review the Trail diff");
	await session("Fix flaky LSP diagnostics");
	await open(await session("Vim count prefixes"));
	await at.say("Can the Vim engine take counts like 5j and 2dd?", "check the engine's motions.");

	// Leave the composer for the page: Escape to Normal mode, Escape again to blur it.
	await key(at.browser, "Escape");
	await key(at.browser, "Escape");
	await at.browser.evaluate("document.activeElement?.blur()");

	await at.size({ ...WINDOW, width: 1120, height: 1240 });
	await key(at.browser, "Space");
	await at.browser.wait("document.querySelector('[data-vim-which-key]')");
	await at.shot("which-key");
	await at.size({ ...WINDOW, width: 1120, height: 720 });
	await key(at.browser, "Escape");
	await at.browser.wait("!document.querySelector('[data-vim-which-key]')");

	await key(at.browser, "f");
	await at.browser.wait("document.querySelector('[data-vim-hints]')");
	await at.shot("hints");
	await key(at.browser, "Escape");
	await at.browser.wait("!document.querySelector('[data-vim-hints]')");

	await key(at.browser, "Space");
	await at.browser.wait("document.querySelector('[data-vim-which-key]')");
	await key(at.browser, "Space");
	await at.reads("Review the Trail diff", "[role=dialog], [data-command-scope=overlay]");
	await at.shot("switcher");
});
