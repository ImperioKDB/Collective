# Collective — Project Brief (revival)

| Field | Value |
|---|---|
| Document ID | DOC-BRIEF |
| Version | 0.2-revival (draft) |
| Last updated | 2026-12-17 |
| Status | In review; founder-approved revival decisions, proposed scope |
| Sources | PRODUCT_REQUIREMENTS.md (requirements); PROJECT_STATE.md (authorization and status) |

## 1. Vision

**One objective. An entire AI workforce.**

Collective is a provider-neutral platform where users manage outcomes instead of separately coordinating AI conversations. A user specifies an objective and acceptance criteria, permits necessary tools and data, and receives a plan, durable progress, coordinated work and independently verified evidence of the outcome. Long-term it is a public SaaS workforce platform, with managed models, BYOK, native and external agents, permission-scoped memory, optional workforce view and hybrid execution.

## 2. Initial customer and problem

[DECISION] Developers and founders managing multiple AI-assisted projects. They face unfinished tasks, switching between agents and accounts, interrupted sessions, fragmented context, stale project status and repeated handoffs. The product should reduce the manual coordination required to carry a project to completion, not simply increase access to models.

The founder is the first design partner. Collective is intended to make it possible to see which projects need attention, which task should happen next, what work is verified, what is blocked and who or what can safely resume it.

## 3. Confirmed decisions (2026-12-17)

- Existing authorized agent accounts and model APIs. Official supported integration surfaces only; actual entitlement must be qualified.
- Hybrid cloud/local execution, with explicit placement and permissions.
- Autonomous by default within permissions; action-specific approval for sensitive actions.
- Determine initial development budget after feasibility research; no paid spending or billing activation authorized.
- Preserve original public SaaS, model-independent roles, provider-neutral architecture, managed access and BYOK direction.

## 4. Proposed initial experience [RECOMMENDATION]

Portfolio → select project → observe evidence and unresolved work → submit objective and acceptance criteria → plan and dispatch permitted tasks → checkpoint and resume → independently review outputs → report outcome and next actions.

Example: an interrupted task in a non-production repository. Collective assembles the exact branch and revision, completed tests, changed files, decisions, blockers and next steps into a portable handoff. A qualified worker receives it automatically; absent an approved integration, user-mediated transfer is shown honestly. Evidence and approvals remain accessible across sessions.

## 5. Proposed delivery sequence

1. Personal continuity slice: project inventory, objective and evidence, durable status and handoff, verified resolution, safety policy. This does not establish automated multi-provider execution.
2. Original autonomous proof: at least two independent AI providers and four distinct agent instances, automated context transfer, separate verification, bounded recovery and transparent cost. Original AC-001–AC-009 retained pending R0.5 review.
3. Expansion: qualified external agents, native workforce, scoped hybrid execution, deeper memory and collaboration, team and commercial capabilities.

No stack or provider is selected. No application code exists in the inspected baseline. Market differentiation, access to existing accounts, operating cost and automatic execution are hypotheses to validate. The historical zero-cost investigation remains documentary evidence, not proof of current capabilities.

## 6. Differentiation hypothesis

The initial product is not meant to be another multi-model chat interface, generic project board or single coding agent. It aims to preserve evidence and authority across projects and independent intelligence tools, recover safely from interruption, and verify outcomes rather than display generated responses as completed work. Competitiveness and demand must be tested in R0.3.

## 7. Current phase

R0.1: revised requirements prepared for founder review. R0.2 integration research, R0.3 competitive validation, R0.4 feasibility/cost, R0.5 approved MVP scope and R0.6 architecture remain future gates. No implementation, spending, account connection or deployment authorized. See PROJECT_STATE.md. The original P0.1 text is preserved in the requirements archive and in Git history.
