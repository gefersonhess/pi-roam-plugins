# GitHub

![GitHub hosts settings showing configured github.com and GitHub Enterprise profiles](images/settings.webp)

Multi-host GitHub connector for Pi Roam plugins. Configure any GitHub host (`github.com`, `ghe.example.com`, `github.example.org`), authenticate each host with either a Vault-sealed PAT or a login-shell environment variable (`ShellVariableFollowers` → `process.env`), and inspect live API rate limits from Settings. Tokens stay strictly server-side behind `contract.server.ts`.

## Prerequisites

- Pi Roam `>= 1.12.0` on Node `>= 26.15.1`.
- Either a GitHub Personal Access Token to seal in Pi Roam Vault **or** an environment variable exported in your login shell (`~/.zshrc` / `~/.env`), such as `GITHUB_TOKEN`, `GH_TOKEN`, `GH_ENTERPRISE_TOKEN`, or `GITHUB_ENTERPRISE_TOKEN`.

## Installation

```sh
pi-roam plugin install git:github.com/gefersonhess/pi-roam-plugins
# or from a local checkout:
pi-roam plugin install ~/.local/share/pi-roam/own-plugins-repo/plugins/github
```

## How It Works

- **Seeded Global Configuration (`gefersonhess.github.config`)**: Seeded at Root (`override: true`, overridable per Profile/Workstream/Project) with a default profile for `github.com`; add GitHub Enterprise hosts in Settings.
- **Credential Precedence**: Per host, `resolveSecret` checks Pi Roam encrypted Vault first (when sealed), then `ShellVariableFollowers` (login shell), then `process.env`. Raw tokens never appear in web or worker state.
- **Server-Only Contract (`./contract.server`)**: Sibling plugins call `GithubTokenService.resolveToken({ host, configThing?, fallbackEnvVar? })` on the server host, or use `GitHubClient` (`./client`) with automatic retry/backoff on transient 502/503/504 responses and live `/user` + rate-limit header verification.
- **AuthZ**: `Viewer` reads sanitized host profiles and rate-limit status; `Editor` (people) / `Admin` (agents) can add/remove hosts, seal/clear Vault PATs, and test connectivity.
