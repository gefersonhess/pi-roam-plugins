import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { it } from "node:test";
import { folderNamed, homeWith, script, stage, WINDOW } from "./stage.ts";

const LSP = "tools.gefersonhess__lsp__tools";

const ANSWER = [
	"`gopls` reports one error in `billing/invoice.go`:",
	"",
	"- **Line 9:** `total` is declared as `int` but `Amount` is a `float64`, so `total += line.Amount` does not compile.",
	"",
	"Make `total` a `float64` and the package builds again.",
].join("\n");

it("language server diagnostics in a session", async (t) => {
	const folder = await folderNamed(t, "billing");
	await writeFile(join(folder, "go.mod"), "module example.com/billing\n\ngo 1.22\n");
	const file = join(folder, "invoice.go");
	await writeFile(
		file,
		[
			"package billing",
			"",
			"type Line struct{ Amount float64 }",
			"",
			"// Total adds up an invoice's lines.",
			"func Total(lines []Line) int {",
			"	total := 0",
			"	for _, line := range lines {",
			"		total += line.Amount",
			"	}",
			"	return total",
			"}",
			"",
		].join("\n"),
	);

	const at = await stage(t, "lsp", { viewport: { ...WINDOW, width: 1280, height: 900 } });
	const { session, open } = await homeWith(
		at,
		"Billing",
		[script(`return await ${LSP}__diagnostics(${JSON.stringify({ path: file })});`), ANSWER],
		folder,
	);
	await open(await session("Invoice totals"));
	await at.say("Does invoice.go compile?", "the package builds again.");
	await at.browser.evaluate(
		`[...document.querySelectorAll("button, summary, [role=button]")].find((e) => e.innerText?.includes("Ran a script"))?.click()`,
	);
	await at.browser.wait(`document.querySelectorAll("[aria-expanded=false]").length > 0 && document.body.innerText.includes("return await")`);
	await at.browser.evaluate(
		`[...document.querySelectorAll("[aria-expanded=false]")].filter((e) => e.innerText?.includes("Ran a script")).at(-1)?.click()`,
	);
	await at.reads("MismatchedTypes");
	await at.shot("diagnostics");
});
