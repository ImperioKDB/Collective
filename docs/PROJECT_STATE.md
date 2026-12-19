# Collective — Project State

| Field | Value |
|---|---|
| Document ID | DOC-STATE |
| Last updated | 2026-12-19 |
| Phase | Phase 1 — Personal continuity |
| Current task | P1.5 — Fixture-only release candidate and comparative pilot |
| Status | P1.4 accepted; P1.5 corrective offline NO-GO (12/13); C10 collector optimization awaiting focused qualification |
| Review branch | feat/p1-5-release-pilot |
| Historical baseline | 42eef11f2ad238d4a51acdeb9eb7789dc5638c84 (main as inspected) |

Update this file after every task. A task completes only after deliverables, actual validation and founder approval. This review branch does not change main or authorize implementation.

## 1. Prior work and historical evidence

| Task | Status |
|---|---|
| P0.1 | Approved 2026-11-18 per recorded recovery brief; four baseline documents published at 2c16eee. |
| P0.2 | Previously authorized and commenced; no architecture decision approved. |
| P0.2.1 | Documentary zero-cost stack investigation complete, awaiting historical review; no complete production-compliant ₦0 stack was verified. Report retained unchanged. |
| P0.2.2 | Founder reported smoke-test output 2026-11-19: Gemini 404 (model not available to new users), Groq 403 (1010), Z.ai 429 (overload), Cloudflare 200 but irrelevant generated text. No satisfactory live-provider qualification established. Results supplied by founder, not independently rerun. |
| R0.1 | Founder explicitly approved five revival decisions and authorized requirements revision on 2026-12-17. The revised requirements and incremental strategy at 206d772 were subsequently approved on the same date. |
| R0.2 | Research approved. No live inference or account authorization. |
| R0.3–R0.4 | Research approved. Market demand and technical performance remain unverified. |
| R0.5 | Approved by founder at 2bd5789. |

Historical project state at the baseline commit remains available verbatim in Git history. Original 142 requirements and their priorities are preserved in the PRS historical appendix, including the original exclusions and evaluation measures. No existing source code was identified in the inspected main baseline. No prior provider, hosting stack or architecture has been adopted.

## 2. Current founder decisions

RD-001: initial customers — developers and founders managing multiple AI-assisted projects.
RD-002: existing authorized agent accounts and model APIs, using supported integration methods.
RD-003: hybrid cloud/local execution.
RD-004: autonomous within permission; sensitive actions require explicit approval.
RD-005 updated after R0.4. The founder approved ₦0 in additional monthly service charges for initial development. No paid usage, credit purchases, billing activation or new subscriptions. Other release budgets remain undecided.

Retained: public SaaS direction with future enterprise possibility, modular provider-neutral design, model-independent roles, managed access/BYOK, native/external agents, persistent permission-aware memory and independent verification. Local development is now possible; cloud-based collaboration remains desirable. No specific stack selected.

## 3. R0.1 deliverables [DECISION]

- Updated product brief and engineering instructions synchronized to approved decisions.
- Revised PRS with 30 revival requirements, a personal continuity slice, an original autonomous proof gate, action authorization, evidence-driven handoffs, restart recovery and provisional pilot criteria.
- Full historical PRS retained verbatim; original priorities must be explicitly reconciled in R0.5. The Android-only constraint is historical. The new budget decision above governs initial development.
- No application implementation, no deployment, no live provider tests or account connections, no spending.
- R0.1 verification recorded 30 unique requirements and 142 historical requirements, exact published file matches and four documentation changes only.

### Approved research and open evidence

Official guidance supports examining a local Codex workflow, optional ChatGPT plan authorization and a synthetic Gemini / Cloudflare API pilot. Commercial eligibility, private-data use and exact account costs remain open. No live pair qualifies yet. Only local CLI help was inspected. No inference, billing, deployment or new integration occurred.

## 4. Blockers and unknowns

| ID | Unknown | Resolution |
|---|---|---|
| R-B1 | Official integration surface and actual entitlement for existing agent accounts and model APIs; revocation, region, quota, cost, commercial use | R0.2 evidence-gated research |
| R-B2 | Whether continuity and outcome verification provide defensible differentiation and customer demand | R0.3 market validation |
| R-B3 | Durable background work, hybrid runner safety, authorized routing, storage, data isolation, idempotency and recovery feasibility | R0.4 |
| R-B4 | Budget and combined realistic cost; prior free-tier evidence not sufficient | Initial development cap approved. Revisit before commercial use |
| R-B5 | MVP scope and stage mapping approved at R0.5. Operational validation remains open. | First personal pilot and separate autonomous proof |
| R-B6 | At least two independently qualified providers for original automatic proof, role capability and independent verification | R0.2/R0.4; explicitly revise gate only with founder approval |

## 5. Revival phase gates

| Task | Deliverable | Status |
|---|---|---|
| R0.1 | Revised requirements, scope and project baseline | Approved 2026-12-17 |
| R0.2 | Dated official integration/access matrix; entitlement, auth, supported operations, restrictions, cost, evidence classification and bounded qualification plan | Approved |
| R0.3 | Market/competition and differentiation assessment | Approved. Interviews and testing pending |
| R0.4 | Technical, security, hybrid and cost feasibility; risk/test plan | Approved. No live tests or expenditure |
| R0.5 | MVP scope, reference case, requirement traceability/reconciliation and acceptance gates | Approved |
| R0.6 | Architecture, decisions, quality standards and roadmap | Approved by founder at 04f10cf |

**Current decision** — Founder reported the P1.0 Windows pass and authorized proceeding with P1.1. See [delivery evidence](../task.md) and [memory demo](../README.md). P1.1 Windows qualification subsequently passed at 84fcba158149099a5142d1c9049390522e566da9 based on reviewed founder-supplied terminal output. P1.1 is accepted. P1.2 Repository Intelligence fixture-only Windows qualification passed at 73b5bf6d38bd4bf10bd0e4952fc26831cffb6c43 based on reviewed founder-supplied terminal output. P1.2 accepted by founder; P1.3 Portfolio and Recovery UI implementation and qualification authorized, disposable fixtures only. Main is unchanged. No live provider or production access.

## 6. Document index

| ID | Path | Status |
|---|---|---|
| DOC-CLAUDE | CLAUDE.md | R0.1 approved · engineering instructions |
| DOC-BRIEF | docs/PROJECT_BRIEF.md | R0.1 approved · product overview |
| DOC-STATE | docs/PROJECT_STATE.md | P1.4 · status and decisions |
| DOC-PRS | docs/PRODUCT_REQUIREMENTS.md | R0.1 approved · new requirements and verbatim historical appendix |
| DOC-P0.2.1-FEASIBILITY | docs/architecture/P0.2.1_ZERO_COST_STACK_FEASIBILITY.md | Historical report; unchanged |
| DOC-R0.2 | docs/architecture/R0.2_INTELLIGENCE_INTEGRATION.md | Research approved |
| DOC-R0.3 | docs/R0.3_COMPETITION.md | Research approved |
| DOC-R0.4 | docs/architecture/R0.4_TECHNICAL_FINANCIAL_FEASIBILITY.md | Research approved |
| DOC-R0.5 | docs/R0.5_MVP_DEFINITION.md | Approved MVP and mapping |
| DOC-R0.6 | docs/architecture/R0.6_ARCHITECTURE.md | Accepted ADR-001 to ADR-006 |
| DOC-PLAN | task.md | Delivery and evidence plan |
| DOC-AGENTS | AGENTS.md | Contributor workflow |
| DOC-DESIGN | DESIGN_STANDARD.md | Collective-specific design rules |
| DOC-CHECK | PES_CHECKLIST.md | Collective release evidence template |

## 7. Change log

- 2026-11-18: P0.1 drafted, remediated, approved and P0.2 authorized per recorded historical state.
- 2026-11-19: P0.2.1 research completed; provider smoke-test output later supplied by founder. No combined production-compliant ₦0 stack or qualifying provider set verified.
- 2026-12-17: Revival decisions approved; R0.1 review branch created from 42eef11f2ad238d4a51acdeb9eb7789dc5638c84; revised requirements drafted for founder review. Budget now pending research; no paid expenditure authorized.
- 2026-12-17: Founder approved the revised R0.1 requirements and incremental delivery strategy at 206d772. R0.2 was authorized with zero spending. Published documentary research on docs/r0-2-intelligence-integration for review.
- 2026-12-17: R0.3 compares seven alternatives and proposes a read-only MCP versus Markdown test. Market demand and operational feasibility remain unverified.
- 2026-12-17: R0.4 evaluated local and hybrid options, six synthetic decisions and three cost scenarios. Hosted providers remain unqualified. No implementation or billing changes.

- 2026-12-17: Founder approved R0.2–R0.4 at aa9c9cc and ₦0 additional development service charges. R0.5 drafted with 30 revival and 142 historical requirements mapped. No pilot results claimed.

- 2026-12-17: R0.5 approved. R0.6 prepared for review. Recounted 43 + 18 = 61 personal requirements, 33 + 9 = 42 autonomous requirements and 66 + 3 = 69 expansion requirements. No requirement moved. Quality profiles and an independent regression comparison are proposed. No application changes.

- 2026-12-17: Founder approved R0.6 and authorized merging the foundation through a reviewed PR and beginning P1.0. Earlier proposal labels reflect the original decision record.

- 2026-12-17: PR #1 merged as 10f5f18. P1.0 on feat/p1-0-local-foundation adds local diagnostics and synthetic probes. Linux verification passed. Windows, manual accessibility and personal pilot measurement remain open. See [task.md](../task.md) and [startup instructions](../README.md). No provider, deployment or real project access.

- 2026-12-18: PR #2 marked ready following the reported Windows pass. P1.1 builds on d5b1d7a. SQLite project history and recovery, task ownership and criterion review are implemented as an internal module. All 23 Linux tests passed. No new dependencies or charges.

- 2026-12-18: Founder supplied Windows qualification terminal output from the 09:27:55 WAT session. Exact implementation revision 84fcba158149099a5142d1c9049390522e566da9 confirmed; Node 24.24.0, npm 10.9.3, PowerShell 7.7.0, Git 2.56.1.windows.2; 23/23 tests, two-project memory demo and all three browser widths passed. Restore gap empty; no automated accessibility violations or external page requests reported; final worktree clean. Evidence is founder-reported, reviewed but not independently rerun. See [Windows qualification record](../task.md#p11-windows-qualification--18-december-2026). P1.1 in review pending founder acceptance. P1.2 remains planned under ADR-003, synthetic fixtures only, pending scope authorization. PRs remain unmerged; no new service charges or implementation changes.

- 2026-12-18: Founder explicitly approved P1.1 and authorized P1.2 Repository Intelligence implementation and qualification within ADR-003 and ₦0 additional service charges, disposable fixtures only. No merges, deployments or private repository access. Retain P1.1's qualified implementation and stacked PRs; P1.2 proceeds on feat/p1-2-repository-intelligence. Prior pending-acceptance entries describe the historical qualification state.

- 2026-12-18: P1.2 candidate implementation on the separate stacked branch `feat/p1-2-repository-intelligence` (code and tests at `e3d5628a37bf8e02b5429b2aeeb7c1f94045593a`). Added only the internally generated fixture collector and 13 acceptance tests. P1.1 source, UI, dependency pins and lockfile unchanged. Static GitHub comparison completed; build and runtime tests NOT RUN (pinned Node 24 Windows environment unavailable in assistant container). See [P1.2 qualification record](../task.md#p12-implementation-and-qualification--18-december-2026). Next action is exact-head Windows qualification; no real repository admission, P1.2 acceptance, PR merge, deployment or new service expenditure authorized or performed. The collector is a fixture harness, not a generalized repository sandbox.

- 2026-12-18: Founder supplied complete P1.2 Windows qualification output at exact revision `73b5bf6d38bd4bf10bd0e4952fc26831cffb6c43` on `feat/p1-2-repository-intelligence`. Node 24.24.0, npm 10.9.3, Git 2.56.1.windows.2. Build passed; all 36 tests passed (9 foundation, 14 memory, 13 repository), zero failures/skips; two-project memory demo and all three browser widths passed, zero restore gaps, axe violations or external application requests reported; final worktree clean. Evidence is founder-reported, reviewed against the pinned source and independently checked GitHub head, not independently rerun. See [Windows qualification evidence](../task.md#p12-windows-qualification--18-december-2026). P1.2 remains in review pending founder acceptance; next planned milestone P1.3 portfolio and recovery UI requires explicit scope authorization. No private repository access, real repository admission, merges, deployments or additional service spend. Fixture qualification does not establish general repository safety, full C06/C10 or release readiness.

- 2026-12-18: Founder explicitly approved P1.2 and authorized P1.3 implementation and qualification under the Premium Engineering Standard, using disposable fixtures and ₦0 additional service spend. No merges, deployments or private repository access. Preserve the tested P1.2 implementation; P1.3 proceeds on feat/p1-3-portfolio-recovery-ui.

- 2026-12-18: P1.3 candidate implemented on the stacked branch `feat/p1-3-portfolio-recovery-ui` (application/test candidate `da22bce2409bf5ebb3ae05a6ad38a176306e93b4`). The local portfolio connects the existing store and fixture collector through a bounded worker and authenticated loopback routes; priority, new objectives, ordered dependencies, criteria, recovery, approval, reported claims, synthetic check evidence and historical decisions are exposed. Diagnostics retained. No real repository admission, external execution, new dependencies, spending or merges. Windows runtime and manual visual qualification NOT RUN by assistant; expected Node suite 38 tests. See [P1.3 qualification plan](../task.md#p13-implementation-and-qualification--18-december-2026). Next action is exact-head Windows verification and local visual/keyboard review. No P1.3 acceptance or P1.4 implementation authorized by this candidate.

- 2026-12-18: Founder-supplied Windows qualification at `2b9a5fd0b34aa4989fbbde4777c24df94d961471`: Node 24.24.0, npm 10.9.3, Git 2.56.1.windows.2, TypeScript/Vite build passed, 37/38 tests passed; initial authenticated portfolio request failed with HTTP 500 at test/portfolio.test.ts:38. All previous 36 tests and strict input validation passed. Memory demo, browser and manual visual qualification not reached. Reviewed terminal evidence, not independently rerun. Repair candidate `f3000825c560f9604556474ffab45a0ac972e68f` normalizes a minimal Windows worker environment and adds sanitized startup-stage diagnostics and two regression tests (40 expected). Windows worker environment casing is a plausible cause, not a confirmed root cause. See [failure and repair record](../task.md#p13-initial-windows-failure-and-repair--18-december-2026). Next action: exact-head build and focused portfolio tests, then full suite, memory, browser and visual review if passing. P1.3 not accepted; no merges, deployment, private repository access or additional service spend.

- 2026-12-18: Founder-supplied P1.3 Windows requalification at exact revision `c98407cad7533d95e4116362cbc780cde049111a`: build passed (232 ms), focused portfolio 4/4, full suite 40/40 with zero failures/skips, memory restore passed with zero gaps. Browser 158.0.4370.45, 360/768/1440px workspace launches 3712/2518/2507 ms, all three journeys passed, zero axe violations, external application requests or page errors. Worktree clean. Earlier initialization failure did not recur; casing remains a plausible, not proven unique root cause. Evidence founder-reported and reviewed against pinned source, not independently rerun. Twelve local PNG captures listed, pixel contents not supplied or reviewed. See [automated requalification](../task.md#p13-windows-automated-requalification--18-december-2026). P1.3 automated gate passed; visual/manual keyboard and accessibility review plus founder acceptance remain pending. C10, real project admission, full offline/stale exercise and release readiness not established. No merges, deployments, private repository access or additional service spend.

- 2026-12-18: All 12 founder captures from tested `c98407cad7533d95e4116362cbc780cde049111a` uploaded and inspected. Mobile task title/reason collapsed to a narrow column beside long status badges; desktop revoked state correctly disabled actions but recommended unavailable refresh/reconciliation. Visual review FAIL for that candidate; diagnostic screens and tablet/desktop layout otherwise coherent. Targeted repair at `037e56df8da47ad76b26fc5d778b69350cdacd0b` changes mobile task layout to grid, aligns revoked task/source guidance with denied access, and strengthens existing regression assertions. Prior 40/40 automated pass remains historical. No new dependencies, changes to memory/repository core or authentication, expanded scope or expenditure. See [visual review and targeted repair](../task.md#p13-visual-review-and-targeted-repair--18-december-2026). Next action: exact revised head Windows requalification (40 expected), updated visual captures and targeted manual keyboard review; founder acceptance and P1.4 remain pending. No merges, deployment or private repository access.

- 2026-12-18: Founder supplied all 12 revised screenshots, inspected directly. Mobile task title/reason readability restored by stacked badges; revoked source and task guidance consistently read-only, no instruction to refresh. Existing visual hierarchy retained at 360/768/1440px. Corrective visual review PASS for supplied states. Uploaded images are consistent with `ca895044a135eaa4b73a0d61cd93f689d483beaa` but do not independently establish tested revision or full automated results. Earlier 40/40 evidence is historical. Await corrective qualification terminal output and targeted manual keyboard/accessibility observations before founder acceptance. See [corrective visual review](../task.md#p13-corrective-visual-review--18-december-2026). No source changes, merges, deployments, private repository access or additional service spend. P1.4 remains unauthorized.

- 2026-12-18: Founder supplied corrective Windows qualification output at exact revision `ca895044a135eaa4b73a0d61cd93f689d483beaa`. Build 209 ms; focused portfolio tests 4/4; full suite 40/40 (36655.7443 ms), no failures/skips; memory restore zero gaps. Browser 158.0.4370.45, 360/768/1440px first workspace 3919/3680/3650 ms; three journeys passed with zero axe violations, external application requests or page errors. Worktree clean. Revised geometry and revoked-state assertions passed, and previously inspected 12 revised screenshots show the corrected layout/guidance. Founder-reported runtime evidence reviewed, not independently executed; GitHub comparison confirms subsequent changes were documentation only. See [corrective Windows qualification](../task.md#p13-corrective-windows-qualification--18-december-2026). No source changes needed based on these results. Targeted live manual keyboard/accessibility review and founder acceptance remain pending; no full WCAG AA, C10 or release readiness claim. No merges, deployments, private repository access or additional service spend. P1.4 remains unauthorized.

- 2026-12-19: Founder confirmed all seven targeted manual keyboard checks passed and explicitly accepted P1.3. The corrective 40/40 automated results and 12/12 screenshot review remain associated with tested revision ca895044a135eaa4b73a0d61cd93f689d483beaa. Manual evidence is founder-reported, not a full WCAG 2.2 AA audit. Founder authorized P1.4 Markdown and MCP implementation and qualification, disposable fixtures only, ₦0 additional spend, no merges, deployments or private repository access. P1.4 proceeds on feat/p1-4-handoff-integration; P1.3 source remains unchanged.

- 2026-12-19: P1.4 implementation/test candidate `a2fee02a108a1ef807efd2bc2fb821529fc69727` on `feat/p1-4-handoff-integration`. Versioned allowlisted projection used by exact recipient preview, approved local Markdown download and two read-only stdio MCP tools. Single-project/checkpoint grant expires within two minutes; explicit, project and session revocation fence future reads. Source revalidation denies outdated previews; stale/unknown criteria cannot be presented as current passes. Arbitrary free text and raw evidence withheld. Existing worker owns repository and memory authority; loopback broker only, no remote MCP transport. Four new Node tests and three-width browser journeys committed; 44 expected, NOT RUN by assistant. See [P1.4 qualification plan](../task.md#p14-implementation-and-qualification--19-december-2026). README describes the optional synthetic client. Next action: exact-head Windows build, focused/full tests, memory and browser verification, new handoff visual/keyboard review. No changes to P1.3 qualified branch source, new dependencies, merges, deployments, private repository access or additional service spend. P1.5 and real project/provider access remain unauthorized.

- 2026-12-19: Founder supplied all 15 P1.4 screenshot captures (360/768/1440px target widths). Direct visual inspection PASS for the supplied portfolio, diagnostics, evidence, handoff, mobile editor/unverified and desktop revoked states. Three handoff previews show separate review/authorization controls, source-match status with unresolved ownership warning, revoked-grant notice and retained Markdown preview. Revoked fixture visibly disables preparation. No blocking visual regression identified. Full-page uploads were downscaled; mobile scroll length and raw Markdown density remain refinement opportunities, not current fixture-milestone blockers. No application source changes. Screenshots are consistent with candidate `71475d0157c3a229ef85da7539175f70bb098f65` but cannot establish exact tested revision or runtime outcomes. Await existing qualification terminal output (44 tests expected), then targeted manual keyboard/accessibility review and founder acceptance. See [P1.4 visual review](../task.md#p14-visual-review--19-december-2026). No full accessibility, C06/C09, C10 or release readiness claim. No merges, deployments, private repository access or additional service spend. P1.5 remains unauthorized.

- 2026-12-19: Founder supplied complete Windows qualification output at exact P1.4 candidate `71475d0157c3a229ef85da7539175f70bb098f65`. Node 24.24.0, npm 10.9.3, Git 2.56.1.windows.2; build 1.11 s, focused handoff tests 4/4 (17533.9582 ms), full regression 44/44 (31564.5749 ms), zero failures/skips. Actual synthetic stdio MCP exchange and Markdown projection parity, freshness, scope, expiry/revocation and disconnected fallback assertions passed. Memory restoration gap []; browser 158.0.4370.45 at 360/768/1440px firstWorkspaceMs 3759/2515/1985, three journeys passed with zero axe violations, external app requests or page errors. Download bytes, separate consent, credential masking and revoke assertions passed. Final worktree clean. Previously reviewed 15/15 screenshots pass for supplied states. Founder-reported runtime evidence reviewed, not independently executed; subsequent GitHub changes are documentation only. See [P1.4 Windows qualification](../task.md#p14-windows-qualification--19-december-2026). Remaining gate: targeted live manual keyboard/accessibility review and explicit founder acceptance. No full WCAG AA, C06/C09, C10 or release-readiness claim. No source changes, merges, deployments, private repository access, provider integration or additional service spend. P1.5 remains unauthorized.

- 2026-12-19: Founder confirmed all seven targeted P1.4 manual checks passed and accepted P1.4, following 44/44 Windows tests and 15/15 visual captures. Manual evidence is founder-reported, not full WCAG AA. P1.5 Release Candidate and Comparative Pilot authorized under PES using disposable fixtures and ₦0 additional spend, no merges, deployments, private repository access or paid services. Work proceeds on feat/p1-5-release-pilot. Preserve accepted P1.4 source. Real-project admission and autonomous proof remain outside scope.

- 2026-12-19: P1.5 release/pilot candidate implemented on `feat/p1-5-release-pilot`, based on accepted P1.4 record `95a6023e4c42ac8029f19b6fe0ef602677b5e463`. See [qualification and pilot protocol](release/P1.5_PROTOCOL.md) and task.md. Candidate includes trusted generated 2,000-file qualification profile (standard scope preserved), explicit missing-artifact handoff guidance, four added Node tests (48 expected), actual stale/missing browser journeys, Windows offline C10 benchmark, cache-only source-package verification and a 20-trial comparative pilot harness using disposable fixture variants and local human participants. The pilot's trusted read-only in-process adapter uses the actual service and existing authenticated handoff routes; normal worker qualification remains separate. Free comparator is a structured local template, not a named external product. Assistant inspected source statically; Node 22/no PowerShell here, no exact-head runtime, measured C10, offline/package, manual PES or human pilot evidence yet. All P1.5 measured gates NOT RUN. Real-workspace durable restart, full WCAG/security certification, production release, real/private projects and autonomous provider proof not established. No new dependencies, additional spend, merges, deployments or paid/provider integrations. Next: exact pinned Windows qualification, review actual failures and evidence, then measured human pilot and separate founder decision.

- 2026-12-19: Initial offline Windows qualification at `2b268b47d82f83f2a3061cc96a0700e76a08c4ba` completed after clearing the Wi-Fi default route. **NO-GO**: original regression 47/48 (standard capture returned unknown without logged reason), extracted regression 48/48; 11/13 script gates pass. Memory restore gap []; standard and actual failure-state browser journeys 7/7, zero axe/page errors or external requests; offline before/after zero physical adapters/default routes. C10 standard cold 1.642 s, scaled 8.701/11.245/9.214 s (all fail <5 s), scaled idle delta 167.1–172.6 decimal MB and cached p95 4.0–4.7 ms pass. Reproducible dist and archive checks pass but npm cache-only install reported Node 22.20.0 rather than pinned 24.24.0, so strict packaging runtime remains unqualified. Full details/raw-log summary and original hashes in task.md. Founder-supplied evidence, not independent execution.
- Revised source candidate `44f0539b20e11a8cdfcdfa7be90558c4d4075d1b` bulk-materializes all 2,000 tracked files per generated root using Git; verified standalone Linux Git operation, not Windows or application qualification. Standard scope, limits, two samples, byte checks and end-to-end cold timer unchanged. Original assertion retained and now includes sanitized refusal reason; added ordinary-file/content checks. Six per-project setup timings in scaled benchmark. Windows runner directly invokes existing npm CLI with verified Node 24.24.0 and strict engine checks, no upgrades or dependency changes. Protocol revised. Exact-head offline requalification pending (48 expected tests, seven browser journeys, C10 and packaging). No manual PES or actual human pilot results; no production/real-workspace release readiness, merges, deployments, private access, provider integration or additional service expenditure.

- 2026-12-19: Corrective Windows offline qualification at `c16134bdb48e4ee747550d467968807570788117` reports NO-GO (12/13 gates PASS): both original/extracted suites 48/48, pinned Node 24/npm strict package qualification and identical dist digest pass, memory gap [], all seven browser journeys pass (zero axe/page errors/external app requests), offline adapter/default-route counts zero before/after, clean worktree. Prior intermittent regression not reproduced; exact earlier refusal reason unknown. C10 standard cold 1.626 s; scaled 9.234/9.221/9.191 s fail, memory 171.1–174.3 MB and cached p95 3.9–4.3 ms pass. Capture ~5.714 s and creation ~2.59 s are measured principal scaled startup phases; memory seeding ~0.049 s. See task.md for measured hashes and detailed results; founder-reported runtime, not independently rerun.
- New collector candidate through `460d448734815bcfdaf495eacb24b52214f503f3` uses native canonical path resolution and complete file pre/post stamp snapshots with descriptor matching before/after every byte read, preserving two samples, scope/limits and independent content hashing. Combined read-only index stage/flag query reconstructs legacy fingerprint. Added parity and link/hidden-flag/same-byte replacement tests; 50 full and 19 focused tests expected. Standalone Linux primitives verified; exact-head application/Windows results not run, GitHub DNS unavailable to local container. Focused offline `-PerformanceOnly` runner tests build, collector/release suite and unchanged C10, distinguishes PERFORMANCE PASS from full AUTOMATED PASS, defers other gates. Run full qualification after focused success. Manual PES and human pilot remain pending; no real-workspace, full accessibility/security or release-readiness claim. No merges, deployments, paid services, new dependencies or private access.
