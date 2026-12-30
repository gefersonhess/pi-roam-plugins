# GitHub

Multi-host GitHub connector for Pi Roam plugins (`gefersonhess.mene`, `gefersonhess.zane`, and any custom plugin). Configure any GitHub host (`github.com`, `github.concur.com`, `github.tools.sap`), authenticate each host with either a Vault-sealed PAT or a login-shell environment variable (`ShellVariableFollowers` → `process.env`), and inspect live API rate limits from Settings. Tokens stay strictly server-side behind `contract.server.ts`.
