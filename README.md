# Collective · P1.1

Local diagnostics and a durable project-memory module for the personal continuity pilot. This first build verifies the runtime, opens two disposable Git fixtures and checks MCP over standard input/output. It has no provider connection, personal repository picker, dashboard or real project data yet.

## Project memory

After installing dependencies, run `npm run memory` to see a two-project recovery rehearsal. It creates an isolated temporary SQLite file, records a worker interruption and an approval gate, reopens the store, verifies a separate backup, prints the recovered states and removes the fixtures. No accounts, keys, existing projects or network calls are needed. The diagnostics page remains unchanged until the UI milestone.

The internal MemoryStore accepts a local database path and trusted domain commands. Resource ownership and reviewer identities are supplied by the caller. The module does not authenticate identities, execute checks or verify a live worktree. Keep it behind a trusted adapter. Only synthetic evidence is used in this release. Do not use it for personal or confidential data.

Each operation needs an expected version and a project-scoped operation ID. Reuse the same request and ID for safe retries. A stale request requires rereading the project. On restart an open assignment becomes uncertain until an owner explicitly reconciles it. One application service should own the store. The backup helper refuses to replace an existing file and restore requires a fresh destination. A null gap means no reference versions were supplied. Checksums detect accidental corruption, not malicious local tampering. Full snapshots trade disk space for auditable history during this small pilot.

## Windows 11

Use Git, PowerShell, Node 24.x (24.14 or newer, tested on Linux with 24.24.0) and installed Microsoft Edge. If using a different installed Chromium browser, set CHROME_PATH to its executable. In this checkout run:

```powershell
.\verify.ps1
npm.cmd start
```

The script performs a locked install with lifecycle scripts disabled, builds, runs the foundation and memory tests and verifies the UI at 360, 768 and 1440 pixels. First install needs registry access. It does not download a browser or change PowerShell policy. A successful run on Windows is still required. Use a dedicated checkout because npm ci replaces node_modules.

## Other platforms

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm run verify
CHROME_PATH=/path/to/chromium npm run browser
npm start
```

Open the terminal's private loopback link once within two minutes. Never share the link or terminal history. The launch secret is cleared from the browser address and exchanged for a local 30-minute session. End session revokes the session. Stop the process with Ctrl+C. Restart for a new link.

## Boundaries

Run only on a trusted single-user machine with trusted executables on PATH. A malicious local process is outside the threat model. The UI accepts no paths, uploads or commands. Probes generate and remove two temporary projects. Never adapt this fixture checker directly to real repositories. General worktree isolation, race protection, fingerprinting and recovery belong to P1.1–P1.2. MCP has no tools in P1.0. Do not paste secrets or private data into a public issue.

[Milestones](task.md) · [Architecture](docs/architecture/R0.6_ARCHITECTURE.md) · [Status](docs/PROJECT_STATE.md)
