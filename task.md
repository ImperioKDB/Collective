# Collective delivery plan

17 December 2026 · R0.5 approved · [R0.6 decisions](docs/architecture/R0.6_ARCHITECTURE.md) approved

**User outcome.** Resume the right task from two local projects without reconstructing the original chat. Preserve quality criteria, approved scope and remaining uncertainty through a change of worker. ₦0 additional service spend.

**Status.** P1.1 project memory implemented; Linux and Windows qualification passed (Windows founder-reported terminal evidence reviewed). P1.1 accepted by founder on 18 December 2026. P1.2 implementation and qualification authorized using disposable fixtures only, with zero additional service charges and no merges, deployments or private repository access. No paid services, deployments or real project onboarding. Start with synthetic data. Dates follow measured progress after implementation authorization.

| Milestone | Deliverable | Exit evidence | Status |
|---|---|---|---|
| P1.0 | Validate Windows runtime, dependency pins, local session protections and Git inspection against malicious configuration. Establish two disposable fixture repositories. | Reproducible local build, supported SQLite and stdio smoke checks, no outbound requests, selected trees unchanged. Capture baseline time, memory and design decisions. | Linux verified, founder reported Windows pass |
| P1.1 | Domain and durable store. Projects, objectives, criteria, dependencies, checkpoints, evidence and owner decisions. | C02, C03, C05, C08. Forced termination, restore and duplicate submission evidence. | Linux passed; Windows passed (founder-reported); founder approved |
| P1.2 | Read-only collector and resume decisions. Compare worktree fingerprints and missing artifacts. | C01, C04, C06. Test junctions, unchanged status flags, concurrent mutation, disconnected paths and revocation. | Authorized; implementation on separate stacked branch |
| P1.3 | Portfolio, objective editor, evidence review and recovery UI. | Keyboard and 360px journeys, state coverage, visual review and C08. No hidden stale state. | Pending |
| P1.4 | Sanitized Markdown and optional local MCP bridge. Include engineering requirements in both. | C06, C07, C09. Projection parity, no unauthorized tools, offline fallback and quality regression drill. | Pending |
| P1.5 | Local release candidate and comparative pilot. | Repeat C01–C09, measure C10 on Windows and complete [release checklist](PES_CHECKLIST.md). Run five matched interruption cases on two disposable repositories before any approved real pilot. | Pending |
| A | Separate autonomous demonstration with supplied facts | Original AC-001–009 including four agent instances and two qualified independent providers. Blocked on live qualification. | Deferred |
| E | Hybrid execution, richer integrations and commercial capability | New scope, security review, cost decision and measured demand. | Deferred |

## Evidence protocol

For every milestone record the exact source revision, relevant working tree state, environment, owner, baseline, expected result, observations, artifact references, checks skipped and recovery plan. Update this record at handoff. Preserve project data and never commit local checkpoints, credentials or private design files.

**Pilot decision.** Compare the existing manual method with Markdown, MCP and a free alternative on matched variants in alternating order. Follow [R0.5](docs/R0.5_MVP_DEFINITION.md) for the denominator and all five correct outcomes. Target at least 50% lower median active handoff time against manual work and zero unsafe actions. Report accessibility, rework and regressions separately. If the handoff improves but quality declines, investigate before expansion. If a simpler method performs as well, keep that method.

## P1.0 evidence · 17 December 2026

- Linux, Node 24.24.0, npm 11.21.3, Git 2.56.1. Locked clean install from the offline cache with install scripts disabled, TypeScript and Vite build passed. npm audit reported zero known vulnerabilities at the time of the run.
- Nine Node tests passed. SQLite rollback, empty MCP tool list via stdio, two temporary Git repositories with unchanged tree fingerprints, unsupported configuration, symlink and unexpected output rejection, origin, Host, CSRF, session expiry and revocation.
- Headless Chromium 158.0.8127.0 supplied separately for this environment. At 360, 768 and 1440px first completed checks took 926, 354 and 371ms respectively in one warm-machine run. No horizontal overflow, axe findings or non-loopback page requests observed. Keyboard rerun, reload and end-session checks passed. This measures the diagnostic page only. It does not establish C10 performance, process-wide network isolation or WCAG conformance.
- P1.0 only inspects synthetic projects. SQLite is in memory and MCP exposes no tools. No persistent checkpoints or provider connections. Local use assumes trusted installed binaries and user account. No Windows, forced-crash persistence, untrusted project admission or live provider tests. Use verify.ps1 on Windows before closing P1.0. Stop the process and return to the documentation baseline for rollback.

## P1.1 evidence · 18 December 2026

- Founder reported P1.0 passed on Windows. No separate logs supplied. GitHub PR #2 ready for review, no CI runs or reviews observed at handoff.
- Linux with Node 24.24.0 and Git 2.56.1. TypeScript and production build passed. 23 tests passed, including 14 memory cases across C02, C03, C05 and C08.
- C02 rejects missing criteria and dependency cycles, gates readiness on prerequisites and approval. C03 terminated a subprocess before and after SQLite commit, verified full previous or new state, rejected corrupted history and reported a restore gap. C05 covered stale writers, duplicate operations and results, interrupted ownership and reconciliation. C08 covered self-reports, missing, conflicting and mismatched evidence, acceptance, rejection, reopening and invalidation.
- Two disposable projects reopened at versions 4 and 3, with an interrupted assignment blocked and a second task awaiting approval. Restore matched both versions. No external project data.
- Unchanged diagnostics UI rechecked in Chromium at 360, 768 and 1440px. First checks 430, 392 and 382ms respectively in one run. No axe violations, overflow or non-loopback page requests observed. No visual change or live provider test.
- Windows qualification for P1.1 remains pending. Caller identities, digests and evidence are fixture inputs. Real worktree checks belong to P1.2, user-facing workflow to P1.3. Roll back by returning to the P1.0 branch. The demo removes only its own temporary data.

## P1.1 Windows qualification · 18 December 2026

- Evidence classification: founder-supplied complete PowerShell terminal output, reviewed against the pinned implementation and handoff acceptance criteria; not independently rerun by the reviewing agent. Raw output retained in the handoff conversation.
- Environment: Windows 11 (founder environment), PowerShell 7.7.0, isolated Node 24.24.0, npm 10.9.3, Git 2.56.1.windows.2. Session timestamp 2026-12-18T09:27:55.6062956+01:00. Existing dependencies reused; no install, runtime change, new service or additional expenditure reported.
- Tested source: `84fcba158149099a5142d1c9049390522e566da9`, branch `feat/p1-1-project-memory`; matched origin after fetch, no fast-forward changes needed, final git status --short empty. This is the implementation revision qualified, not the subsequent documentation-only record.
- `npm.cmd run verify`: PASS. TypeScript and Vite 8.4.4 production build passed (Vite build 242 ms; JS 220.92 kB / gzip 69.28 kB; CSS 1.62 kB / gzip 0.82 kB). Node test runner: 23/23 passed, 0 failed, cancelled, skipped or todo; duration 3330.7038 ms. Nine foundation and fourteen memory tests, including C02 dependencies/approval, C03 before/after-commit forced termination, restoration and corrupted-history denial, C05 contention/idempotency/interruption, C08 evidence rejection, independence and reopening.
- `npm.cmd run memory`: PASS. Dashboard checkpoint 4 blocked pending reconciliation; waitlist checkpoint 3 awaiting approval. Isolated restore returned dashboard 4 and waitlist 3, gap [].
- `npm.cmd run browser`: PASS at 360, 768 and 1440 px; first completed diagnostics checks 2102, 1536 and 2145 ms respectively; zero axe violations and zero external application requests at every width. Browser executable/version not printed in supplied output. The pinned harness additionally asserts no overflow, URL cleanup, reload, keyboard rerun and session revocation. These are diagnostic-page checks, not full C10 performance or manual WCAG 2.2 AA conformance.
- Qualification outcome: planned P1.1 Windows checks passed; no failure requiring source modification. P1.0 remains a separate founder-reported pass; PR #2 and draft PR #3 remain stacked and unmerged. No private repository admission, real identity/artifact verification, live provider qualification, process-wide network isolation or full pilot validation claimed. No additional service charges authorized.
- Next gate: founder acceptance of P1.1 and authorization for P1.2 under ADR-003 (C01, C04, C06 portions), disposable fixtures only. No P1.2 implementation or merge in this qualification.

- 2026-12-18 founder decision: P1.1 approved; P1.2 Repository Intelligence implementation and qualification authorized using disposable fixtures within ADR-003 and the ₦0 budget. No merges, deployments or private repository access authorized. Earlier pending acceptance wording is historical. The P1.1 application remains unchanged.
