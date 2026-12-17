# Collective — Project State

| Field | Value |
|---|---|
| Document ID | DOC-STATE |
| Last updated | 2026-12-17 |
| Phase | Revival R0 — Foundation |
| Current task | R0.4 — Technical and financial feasibility |
| Status | Deliverables prepared; awaiting founder review |
| Review branch | docs/r0-4-technical-financial-feasibility |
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
| R0.2 | No-cost research authorized and prepared for founder review. No live inference or account authorization. |

Historical project state at the baseline commit remains available verbatim in Git history. Original 142 requirements and their priorities are preserved in the PRS historical appendix, including the original exclusions and evaluation measures. No existing source code was identified in the inspected main baseline. No prior provider, hosting stack or architecture has been adopted.

## 2. Current founder decisions

RD-001: initial customers — developers and founders managing multiple AI-assisted projects.
RD-002: existing authorized agent accounts and model APIs, using supported integration methods.
RD-003: hybrid cloud/local execution.
RD-004: autonomous within permission; sensitive actions require explicit approval.
RD-005: development budget determined after feasibility research. Replaces historical binding ₦0 constraint; no additional expenditure authorized.

Retained: public SaaS direction with future enterprise possibility, modular provider-neutral design, model-independent roles, managed access/BYOK, native/external agents, persistent permission-aware memory and independent verification. Local development is now possible; cloud-based collaboration remains desirable. No specific stack selected.

## 3. R0.1 deliverables [DECISION]

- Updated product brief and engineering instructions synchronized to approved decisions.
- Revised PRS with 30 revival requirements, a personal continuity slice, an original autonomous proof gate, action authorization, evidence-driven handoffs, restart recovery and provisional pilot criteria.
- Full historical PRS retained verbatim; original priorities must be explicitly reconciled in R0.5. The original budget and Android-only constraints are historical, not active.
- No application implementation, no deployment, no live provider tests or account connections, no spending.
- R0.1 verification recorded 30 unique requirements and 142 historical requirements, exact published file matches and four documentation changes only.

### R0.2 findings in review

Official guidance supports examining a local Codex workflow, optional ChatGPT plan authorization and a synthetic Gemini / Cloudflare API pilot. Commercial eligibility, private-data use and exact account costs remain open. No live pair qualifies yet. Only local CLI help was inspected. No inference, billing, deployment or new integration occurred.

## 4. Blockers and unknowns

| ID | Unknown | Resolution |
|---|---|---|
| R-B1 | Official integration surface and actual entitlement for existing agent accounts and model APIs; revocation, region, quota, cost, commercial use | R0.2 evidence-gated research |
| R-B2 | Whether continuity and outcome verification provide defensible differentiation and customer demand | R0.3 market validation |
| R-B3 | Durable background work, hybrid runner safety, authorized routing, storage, data isolation, idempotency and recovery feasibility | R0.4 |
| R-B4 | Budget and combined realistic cost; prior free-tier evidence not sufficient | R0.2/R0.4 estimates followed by founder approval |
| R-B5 | Exact first reference scenario and which historical P0 requirements belong in the first releasable MVP; OQ-001, OQ-002, OQ-005, OQ-008 and historical exclusions/targets | R0.5; no implicit reprioritization |
| R-B6 | At least two independently qualified providers for original automatic proof, role capability and independent verification | R0.2/R0.4; explicitly revise gate only with founder approval |

## 5. Revival phase gates

| Task | Deliverable | Status |
|---|---|---|
| R0.1 | Revised requirements, scope and project baseline | Approved 2026-12-17 |
| R0.2 | Dated official integration/access matrix; entitlement, auth, supported operations, restrictions, cost, evidence classification and bounded qualification plan | Documentary research in review |
| R0.3 | Market/competition and differentiation assessment | Documentary research in review. Interviews and testing pending |
| R0.4 | Technical, security, hybrid and cost feasibility; risk/test plan | In review. No live tests or expenditure |
| R0.5 | MVP scope, reference case, requirement traceability/reconciliation and acceptance gates | Not started / not authorized |
| R0.6 | Reviewed architecture and ADRs, implementation roadmap | Not started / not authorized |

R0.4 documentary feasibility and cost modeling were authorized. The proposed first pilot uses local Git evidence, transactional checkpoints, Markdown and read-only MCP with zero additional service fees. No new budget or stack was approved. The recommended next phase is R0.5 MVP definition after founder review.

## 6. Document index

| ID | Path | Status |
|---|---|---|
| DOC-CLAUDE | CLAUDE.md | R0.1 approved · engineering instructions |
| DOC-BRIEF | docs/PROJECT_BRIEF.md | R0.1 approved · product overview |
| DOC-STATE | docs/PROJECT_STATE.md | R0.4 review · status and decisions |
| DOC-PRS | docs/PRODUCT_REQUIREMENTS.md | R0.1 approved · new requirements and verbatim historical appendix |
| DOC-P0.2.1-FEASIBILITY | docs/architecture/P0.2.1_ZERO_COST_STACK_FEASIBILITY.md | Historical report; unchanged |
| DOC-R0.2 | docs/architecture/R0.2_INTELLIGENCE_INTEGRATION.md | Research in review |
| DOC-R0.3 | docs/R0.3_COMPETITION.md | Competition and MCP workflow in review |
| DOC-R0.4 | docs/architecture/R0.4_TECHNICAL_FINANCIAL_FEASIBILITY.md | Feasibility, cost scenarios and test plan in review |

## 7. Change log

- 2026-11-18: P0.1 drafted, remediated, approved and P0.2 authorized per recorded historical state.
- 2026-11-19: P0.2.1 research completed; provider smoke-test output later supplied by founder. No combined production-compliant ₦0 stack or qualifying provider set verified.
- 2026-12-17: Revival decisions approved; R0.1 review branch created from 42eef11f2ad238d4a51acdeb9eb7789dc5638c84; revised requirements drafted for founder review. Budget now pending research; no paid expenditure authorized.
- 2026-12-17: Founder approved the revised R0.1 requirements and incremental delivery strategy at 206d772. R0.2 was authorized with zero spending. Published documentary research on docs/r0-2-intelligence-integration for review.
- 2026-12-17: R0.3 compares seven alternatives and proposes a read-only MCP versus Markdown test. Market demand and operational feasibility remain unverified.
- 2026-12-17: R0.4 evaluated local and hybrid options, six synthetic decisions and three cost scenarios. Hosted providers remain unqualified. No implementation or billing changes.
