import assert from "node:assert/strict";
import { test } from "node:test";
import { inline, jiraToMarkdown } from "../jira.ts";

test("headings, bold, italic, monospace and links", () => {
	assert.equal(jiraToMarkdown("h3. Summary"), "### Summary");
	assert.equal(
		inline("*At risk:* least _privilege_ for {{kms_iam_user}}"),
		"**At risk:** least *privilege* for `kms_iam_user`",
	);
	assert.equal(
		inline("PR [strat/kms-lite#1626|https://x.example/pull/1626] and [https://a.example]"),
		"PR [strat/kms-lite#1626](https://x.example/pull/1626) and <https://a.example>",
	);
	assert.equal(inline("{{a*b*c}} stays"), "`a*b*c` stays");
	assert.equal(inline("kms-lite and -gone- here"), "kms-lite and ~~gone~~ here");
});

test("nested lists, numbered and bulleted", () => {
	assert.equal(
		jiraToMarkdown("# *Alternatives compared:* three\n## *A. IAM-only:* the IAM user\n* one\n** two"),
		"1. **Alternatives compared:** three\n   1. **A. IAM-only:** the IAM user\n- one\n   - two",
	);
});

test("tables get their separator row, links keep their bar", () => {
	assert.equal(
		jiraToMarkdown("||Ticket||Summary||\n|[CNCMK-1|https://j.example/1]|Write *it*|"),
		"| Ticket | Summary |\n| --- | --- |\n| [CNCMK-1](https://j.example/1) | Write **it** |",
	);
});

test("code, noformat and quotes", () => {
	assert.equal(jiraToMarkdown("{code:sql}\nSELECT *bold*;\n{code}"), "```sql\nSELECT *bold*;\n```");
	assert.equal(jiraToMarkdown("{noformat}a _b_{noformat}"), "```\na _b_\n```");
	assert.equal(jiraToMarkdown("{quote}\nsaid *this*\n{quote}"), "> said **this**");
	assert.equal(jiraToMarkdown("bq. quoted\n----"), "> quoted\n---");
});
