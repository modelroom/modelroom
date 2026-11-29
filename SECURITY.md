# Security

## Reporting a vulnerability

Do **not** open a public issue. Use GitHub's private vulnerability reporting:

<https://github.com/modelroom/modelroom/security/advisories/new>

Please include the version, a minimal reproduction, and what an attacker gains. You can expect an
acknowledgement within a few days.

## Scope

modelroom runs locally and binds to `127.0.0.1` by default. **It runs no agent and no chat
product**: you run your own coding agent against the layer's files, and modelroom serves what
those files say. The only file it writes is a room's snapshot (`index.png`), produced by the
renderer next to the artifact it belongs to — never by a request. The guards that matter:

- path traversal and dotfiles are refused (`withinRoot` in `server/http.ts`)
- served artifacts are byte-identical to disk; no scripts are injected
- the room write routes (`/api/rooms`, `/api/rooms/rename`, `/api/rooms/remove`) run the CLI's
  own code (`core/roomops.ts`) and nothing else; every other route answers 403 or 404

Findings in these areas are in scope. Vulnerabilities in a coding agent you run alongside
modelroom (OpenCode, Claude Code, …) are theirs, not modelroom's — but tell us if modelroom
makes them worse.

## Supported versions

The latest release on npm. Fixes land on `main` and ship as a patch release.
