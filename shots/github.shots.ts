import { it } from "node:test";
import { BACKGROUND_CONTEXT as context, idOf, ThingsList, until } from "@earendil-works/pi-roam/v1";
import { targetPath, within } from "@earendil-works/pi-roam/v1/testing";
import { GithubConfigKind } from "../plugins/github/contract.ts";
import { stage, WINDOW } from "./stage.ts";

it("the GitHub hosts settings", async (t) => {
	const at = await stage(t, "github", { viewport: { ...WINDOW, width: 1120, height: 740 } });

	const thing = await at.page.server.host.root(async (ctx) => {
		const { list } = await ctx.get(ThingsList, { workspace: at.pi, kind: GithubConfigKind.name, from: "" });
		const { rows } = await until(list, (now) => now.rows.length > 0, within("the GitHub settings", ctx));
		const [found] = rows.flatMap((row) => idOf(GithubConfigKind, row) ?? []);
		if (found === undefined) throw new Error("GitHub has no settings");
		return found;
	}, context);

	await at.browser.colorScheme("light");
	await at.page.open(targetPath([at.pi], { kind: "thing", workspace: at.pi, thing }, { kind: "settings" }));
	await at.reads("github.com");
	await at.type('input[placeholder^="github.com"]', "ghe.example.com");
	await at.choose("Save host");
	await at.reads("$GH_ENTERPRISE_TOKEN");
	await at.shot("settings");
});
