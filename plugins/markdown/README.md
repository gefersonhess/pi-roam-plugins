# Markdown

Opens Markdown files from a machine in an editor that saves as you type, keeps the text exactly as written, and merges changes made outside it (Neovim, agents, git, sync).

## Develop

```sh
npm install --ignore-scripts
npm run format
npm run check
npm test
npm run test:page
```

`npm run test:page` runs the view in a page of a real browser: it needs Chrome or Chromium (`CHROMIUM_BIN` names one it
doesn't find by itself).
