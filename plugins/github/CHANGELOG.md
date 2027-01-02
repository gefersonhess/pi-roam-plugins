## Unreleased

### Fixed

- The borders, cards, badges and monospace text in Settings follow your theme instead of fixed colours.

## [0.1.0]

### Added

- Multi-host `GithubConfigKind` (`gefersonhess.github.config`) seeded at Global with `override: true`.
- Per-host authentication via Pi Roam encrypted Vault PAT or login-shell environment variable (`ShellVariableFollowers`).
- Server-only `GithubTokenService` (`contract.server.ts`) and multi-host `GitHubClient` (`src/client.ts`) with retry/backoff and live rate-limit probing.
- Native Pi Roam Settings UI for managing host profiles, sealing/clearing PATs, and testing connectivity.
