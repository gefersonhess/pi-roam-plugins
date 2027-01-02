import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { it } from "node:test";
import { BACKGROUND_CONTEXT as context, type JsonValue } from "@earendil-works/pi-roam/v1";
import { MyPreferences } from "@earendil-works/pi-roam/v1/preferences";
import { BROWSER_SKIP } from "@earendil-works/pi-roam/v1/testing";
import { folderNamed, stage } from "../../../shots/stage.ts";
import { LocalLeader, VaultRootPath } from "../preferences.ts";

it("the dashboard's chords follow the Local leader setting", { skip: BROWSER_SKIP }, async (t) => {
	const vault = await folderNamed(t, "leader-vault");
	await mkdir(join(vault, "notes"));
	await writeFile(join(vault, "notes", "soil.md"), "# Soil\n");
	const at = await stage(t, "vault");
	const client = await at.page.server.client(at.page.as, context);
	const prefer = (preference: { readonly name: string }, value: JsonValue) =>
		client.root(async (ctx) => {
			const mine = await ctx.get(MyPreferences, { key: preference.name });
			await mine.set({ version: 1, value }, ctx);
		}, context);
	const keys = async (pressed: string) => {
		for (const key of pressed)
			for (const type of ["keyDown", "keyUp"]) await at.browser.call("Input.dispatchKeyEvent", { type, key });
	};
	const tab = (name: string) =>
		at.browser.wait(
			`document.querySelector('[data-vault-dashboard] [role=tab][aria-selected=true]')?.innerText.trim() === "${name}"`,
		);

	await prefer(VaultRootPath, vault);
	await at.page.open("/?app=gefersonhess.vault.app");
	await at.browser.wait("document.activeElement?.matches('[data-vault-dashboard]')");
	await at.reads("Space commands", "[data-vault-keys]");
	await keys(" tn");
	await tab("Notes");

	await prefer(LocalLeader, "\\");
	await at.reads("\\ commands", "[data-vault-keys]");
	await keys(" tg");
	await tab("Notes");
	await keys("\\tg");
	await tab("Tags");
});
