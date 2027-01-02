import assert from "node:assert/strict";
import { globSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { it } from "node:test";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const PI_TOKENS = createRequire(import.meta.url).resolve("@earendil-works/design-tokens/pi.css");

const defined = new Set(readFileSync(PI_TOKENS, "utf8").match(/--[\w-]+(?=\s*:)/g));

const sources = globSync("plugins/*/{*,src/**/*}.{css,ts,tsx}", { cwd: ROOT, exclude: ["**/node_modules"] }).map(
	(file) => ({ file, text: readFileSync(`${ROOT}${file}`, "utf8") }),
);

it("uses only theme variables Pi Roam defines", () => {
	const unknown = sources.flatMap(({ file, text }) =>
		Array.from(text.matchAll(/var\((--(?:semantic|primitive|elanor)-[\w-]+)(?!\$|[\w-])/g), ([, name]) => name)
			.filter((name) => name !== undefined && !defined.has(name))
			.map((name) => `${file}: ${name}`),
	);

	assert.ok(sources.length > 0 && defined.size > 0);
	assert.deepEqual(unknown, []);
});

it("has no fixed colours in its stylesheets", () => {
	const fixed = sources
		.filter(({ file }) => file.endsWith(".css"))
		.flatMap(({ file, text }) =>
			Array.from(
				text.matchAll(/#[\da-f]{3,8}\b(?=[^{]*[;)])|\b(?:rgb|hsl|oklch|oklab)a?\(/gi),
				([colour]) => `${file}: ${colour}`,
			),
		);

	assert.deepEqual(fixed, []);
});
