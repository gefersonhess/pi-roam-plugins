# AGENTS.md

Pi Roam plugins by `@gefersonhess`. Each folder in `plugins/` is one plugin (`plugin.json`, `plugin.ts`, its facets).
Read Pi Roam's docs before designing (agents: `pi__docs__tools`, start at `pi:writing-plugins` and `pi:recipes`).

## Layout

```text
plugins/<name>/    one plugin: plugin.json, facets, test/, README.md, images/ (pictures taken by shots/), docs/<topic>.md
shots/             <plugin>.shots.ts: takes the pictures with demo data (`npm run shots`, `PLUGIN=<name> npm run shots`)
site/              the docs site (VitePress), built from the READMEs, published to GitHub Pages by .github/workflows/site.yml
```

The site follows the layout of [pedroklein/pi-roam-plugins](https://pedroklein.github.io/pi-roam-plugins/): a home
page with one card per plugin, a page per plugin rendered from its `README.md`, and an install page from the root
`README.md`.

## Every plugin has a site entry

A new plugin isn't done until the site shows it. In the same change:

1. `plugins/<name>/README.md`: what it does and how to use it, with at least one picture near the top.
2. `site/index.md`: a card in the `.plugins` grid (picture, name, one-sentence description) and a short section with
   its main features and a `Read more →` link.
3. `site/.vitepress/config.ts`: a sidebar entry in the right group (add a group if none fits) and the plugin's name in
   `description`.
4. Root `README.md`: a row in the Plugins table and the symlink line under Installation.
5. `shots/<name>.shots.ts`: the script that takes its pictures.

Renaming or removing a plugin updates all of these too. Run `cd site && npm run build` and fix dead links before
calling it done.

## Published on GitHub Pages

The site lives at <https://gefersonhess.github.io/pi-roam-plugins/>. `.github/workflows/site.yml` builds and deploys it
on every push to `main` that touches Markdown, `plugins/*/images/**` or `site/**` (Pages source: GitHub Actions).

- A site change is done when it is on `main` and deployed: check the workflow run passed
  (`gh run list -R gefersonhess/pi-roam-plugins --workflow site.yml`) and the page shows the change.
- New picture types (for example `.gif`) must stay under the workflow's `paths`, or the push won't redeploy.
- `base` in `site/.vitepress/config.ts` stays `/pi-roam-plugins/`; links and images must work under it.

## Pictures and demos

- Every plugin has at least one screenshot of its main feature, taken by `shots/<name>.shots.ts` on the throwaway
  stage (`shots/stage.ts`). Demo data only: no real names, projects, mail, tickets or paths.
- Save them as `.webp` in `plugins/<name>/images/`. Keep them small: crop to what the feature shows.
- When a feature is an interaction a still picture can't show (a key sequence, a popup that opens, a drag, an
  animation), add a short demo too: a few seconds, looping, no sound, as an animated `.webp` (or `.gif` when webp
  won't do), under ~2 MB. Take its frames in the shots script and assemble them (`img2webp` or `ffmpeg`).
- A change people can see needs new pictures: update the shots script and run it again.
- Every picture has `alt` text saying what it shows.

## Site theme: Solarized Light

The site uses the Solarized Light palette, in `site/.vitepress/theme/style.css` through VitePress's CSS variables
(`--vp-c-bg`, `--vp-c-text-*`, `--vp-c-brand-*`, `--vp-code-*`, …). Don't hard-code colours elsewhere.

| Role | Solarized | Hex |
| :--- | :--- | :--- |
| Background | base3 | `#fdf6e3` |
| Soft background (sidebar, code, cards) | base2 | `#eee8d5` |
| Body text | base00 | `#657b83` |
| Headings, strong text | base01 | `#586e75` |
| Muted text, dividers | base1 | `#93a1a1` |
| Brand, links | blue | `#268bd2` |
| Accents | cyan `#2aa198`, green `#859900`, yellow `#b58900`, orange `#cb4b16`, red `#dc322f`, magenta `#d33682`, violet `#6c71c4` | |

Dark mode, if kept, uses Solarized Dark (base03 `#002b36` background, base0 `#839496` text) with the same accents.

## Docs and git

- Write plainly: short sentences, no marketing words.
- Conventional commits (`feat(vim): …`, `docs(site): …`). One logical change per commit.
