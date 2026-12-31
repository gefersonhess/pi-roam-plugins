import { posix } from "node:path";
import { defineConfig, type MarkdownOptions } from "vitepress";

const repository = "https://github.com/gefersonhess/pi-roam-plugins";

/** Where a Markdown file of the repository is on the site. */
const pageOf = (file: string) =>
	file
		.replace(/^site\/index\.md$/, "index.md")
		.replace(/^README\.md$/, "install.md")
		.replace(/^plugins\/([^/]+)\/README\.md$/, "$1.md")
		.replace(/^plugins\/([^/]+)\/docs\//, "$1/");

// VitePress resolves relative links from the rewritten path, the READMEs' links go by where they are for GitHub.
const linksAsOnGitHub: MarkdownOptions["config"] = (md) => {
	md.core.ruler.push("links-as-on-github", ({ env, tokens }) => {
		const { realPath } = env as { realPath?: string };
		if (realPath === undefined) {
			return;
		}
		const folder = posix.dirname(posix.relative(posix.resolve(import.meta.dirname, "../.."), realPath));
		for (const token of tokens.flatMap((block) => block.children ?? [])) {
			const [, file, hash = ""] = /^(?!\w+:|\/)([^#]+\.md)(#.*)?$/.exec(token.attrGet("href") ?? "") ?? [];
			if (file !== undefined) {
				token.attrSet("href", `/${pageOf(posix.join(folder, file))}${hash}`);
			}
		}
	});
};

const groups = [
	{
		text: "Work by keyboard",
		items: [{ text: "Vim", link: "/vim" }],
	},
	{
		text: "Make room to read",
		items: [{ text: "Workbench", link: "/workbench" }],
	},
	{
		text: "Keep an eye on agents",
		items: [
			{ text: "Agents", link: "/agents" },
			{ text: "Headline", link: "/headline" },
		],
	},
	{
		text: "Write and edit",
		items: [
			{ text: "Markdown", link: "/markdown" },
			{ text: "Vault", link: "/vault" },
		],
	},
	{
		text: "Give agents better tools",
		items: [
			{ text: "LSP", link: "/lsp" },
			{ text: "GitHub", link: "/github" },
		],
	},
];

export default defineConfig({
	title: "Pi Roam plugins",
	description: "Vim, Workbench, Agents, Headline, Markdown, Vault, LSP and GitHub plugins for Pi Roam: what each does, how to use it, and pictures of it.",
	base: "/pi-roam-plugins/",
	srcDir: "..",
	srcExclude: ["AGENTS.md", "**/CHANGELOG.md", "**/node_modules/**"],
	rewrites: pageOf,
	markdown: { config: linksAsOnGitHub, theme: "github-light-high-contrast" },
	// E-ink paper theme: one light look, no dark mode.
	appearance: false,
	cleanUrls: true,
	themeConfig: {
		nav: [{ text: "Install", link: "/install#installation" }],
		sidebar: [{ text: "Install and configure", link: "/install" }, ...groups],
		outline: "deep",
		search: { provider: "local" },
		socialLinks: [{ icon: "github", link: repository }],
		editLink: { pattern: `${repository}/edit/main/:path`, text: "Edit this page on GitHub" },
	},
	vite: {
		publicDir: false,
		// The pages are outside this folder, so they don't find its node_modules by themselves.
		resolve: {
			alias: [
				{
					find: /^vue(?=$|\/server-renderer$)/,
					replacement: posix.resolve(import.meta.dirname, "../node_modules/vue"),
				},
			],
		},
	},
});
