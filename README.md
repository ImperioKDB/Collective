# Collective · P1.5 release candidate

Local-first project continuity for developers and founders. The current application is a **disposable-fixture workspace**, not a production system or an autonomous agent executor.

## Local portfolio

Start with the qualified Node 24 environment and existing locked dependencies:

```powershell
npm.cmd run verify
npm.cmd start
```

Open the terminal's private loopback link once within two minutes. Never share the link, session credentials or terminal history containing them. The launch secret is cleared from the address and exchanged for a 30-minute local session. End session revokes access; Ctrl+C stops Collective.

The portfolio opens two internally generated projects, Dashboard and Waitlist, in a temporary SQLite store. Use synthetic text only. It supports priority, new objectives, ordered tasks and acceptance criteria, interruption reconciliation, local approval, reported results, criterion evidence and owner review. No action executes an agent, publishes changes, imports repositories or connects a provider. The seeded synthetic check concerns the actual disposable capture, not a real project.

The source status is the last recorded observation or access change, not a guarantee about the present. Refresh evidence to recheck. A reported claim is not independent evidence. Review history remains historical after a new capture, reopening or revocation. Existing plans are immutable; create a new objective to record another plan.

The workspace worker owns its SQLite connection and fixture authority. Page reloads preserve the records during the running session; ending the session or a normal process shutdown disposes of them. This is not persistent real-project onboarding across process restarts. Abrupt termination or a worker timeout may leave synthetic temporary files. No user repository is selected or opened.

## Markdown and local MCP handoff

Select a disposable project and choose **Prepare handoff preview**. The panel displays the exact Markdown file, including the canonical versioned JSON payload. Review the data, then explicitly approve the local download. No provider receives data. Already exported files cannot be recalled.

The projection permits only pre-reviewed seeded fixture text, bounded structural facts, fixture-relative scope, timestamps, revision fingerprints, criterion evidence summaries and quality requirements. Arbitrary local text and raw evidence are withheld. A changed or unknown source is not presented as a current pass. The next action remains blocked where ownership, dependencies, source or approval require it. A source or checkpoint change requires a new preview.

Optional MCP: separately authorize a local synthetic client, issue a short-lived grant, and use the displayed exact loopback origin and credential only in a separate local PowerShell terminal. The existing workspace must stay running. The grant lasts at most two minutes, is bound to the preview's single project and checkpoint, and is invalidated by a new preview, explicit revocation, fixture revocation or session end. Neither adapter nor client connects to a provider.

```powershell
$env:COLLECTIVE_HANDOFF_ORIGIN = Read-Host 'Exact loopback origin from the grant panel'
$env:COLLECTIVE_HANDOFF_GRANT = Read-Host 'Temporary local grant credential' -MaskInput
try { node src/handoff/client.ts }
finally {
    Remove-Item Env:COLLECTIVE_HANDOFF_ORIGIN -ErrorAction SilentlyContinue
    Remove-Item Env:COLLECTIVE_HANDOFF_GRANT -ErrorAction SilentlyContinue
}
```

Use the existing isolated Node 24 environment in that terminal. Do not paste the grant into chat, commit it, save it in client settings, or include it in screenshots. The client prints only the approved synthetic projection and comparison. Revoke the grant when finished. The dedicated stdio adapter exposes only `get_checkpoint` (optional bound checkpoint ID) and `compare_revision` (required bound checkpoint ID). It uses the existing grant-authenticated IPv4 loopback broker; it is not a remote MCP transport, and cannot open the database or repositories. The diagnostic stdio server still exposes zero tools. Markdown remains available without a connected MCP client. The receiving client may forward data to a provider, so use only the supplied local synthetic client in this milestone.

## P1.5 release qualification

See [the P1.5 protocol](docs/release/P1.5_PROTOCOL.md) for the exact evidence and comparison rules. Use the Windows qualification runner from a clean pinned branch with existing Node 24.24.0 dependencies. Fetch the candidate first, then manually disconnect external networking before running the script. It checks offline conditions, runs the full regression and browser suites, tests actual stale/missing handoff states, benchmarks the bounded two-project 2,000-file profile, and attempts a cache-only clean source-package build. No installer, real project admission or network deployment is authorized. All results remain NOT RUN until measured.

The optional human comparative pilot uses the same pinned revision and generated cases only: `node test/release/pilot.ts plan`, then `node test/release/pilot.ts run RUN_ID` offline with three distinct human participants, followed by `node test/release/pilot.ts score RUN_ID`. It measures wall time, records human stopwatch time, preserves failed/incomplete trials and requires independent review. Do not share raw launch URLs or grant credentials. No real provider is involved.

## Verification

Use the existing isolated Node 24.24.0 installation on Windows and installed Microsoft Edge; optionally set CHROME_PATH for a compatible installed Chromium. Do not change system Node or reinstall existing healthy dependencies.

```powershell
npm.cmd run verify
npm.cmd run memory
npm.cmd run browser
```

The browser harness checks 360, 768 and 1440px, keyboard/focus, local portfolio and diagnostics, simulated conflict draft preservation, reported evidence denial, approval, reload, revocation, recipient preview, exact local Markdown download, separate MCP approval and revocation, automated axe checks and page-level outbound request rejection. To collect local visual review captures, set COLLECTIVE_P14_SCREENSHOTS to a new temporary directory before the browser run. No browser download is required. The captures contain only fixture data and are not uploaded automatically.

For a fresh dedicated checkout with missing dependencies, use the existing locked installation procedure in verify.ps1. It reinstalls node_modules; do not run it just to restore PATH.

## Project memory and limits

The separate `npm run memory` command exercises two-project interruption recovery and an isolated backup restore, then removes its own fixtures. The internal MemoryStore uses trusted caller identities, immutable revisions, expected versions and project-scoped operation IDs. It is not an identity provider or live artifact verifier. Checksums detect accidental damage, not malicious local tampering. Keep the store behind the trusted adapter.

Use only a trusted single-user machine and trusted installed executables. The fixture collector rejects unsupported input and is not a general repository sandbox. Real project admission, persistent authorization, unrestricted evidence collection, real-project exports or MCP grants, live providers, cloud execution, manual accessibility conformance and full release qualification remain outside this candidate. Diagnostics continue to expose an empty MCP tool list. P1.4 adds a separate explicitly granted fixture-only adapter. The browser and Node qualification use local loopback, not a process-wide network sandbox.

See [task.md](task.md), [project state](docs/PROJECT_STATE.md) and [architecture](docs/architecture/R0.6_ARCHITECTURE.md) for the approved scope and actual evidence. Do not mark planned tests as passed.
