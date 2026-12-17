# Collective product design standard

Project-specific proposal · R0.6 · Applies to Collective's own interface and handoff records

## First screen

A returning developer should identify the most important unfinished objective, the evidence behind its status and a safe next action. Prefer a legible project list with explicit freshness and blockers over activity scores. Let people choose project priority. A recent edit alone cannot establish progress.

## Interaction requirements

- Separate observed facts, reported claims, stale results and verified outcomes with text as well as visual cues. Show the time of the last check and its scope. Keep the reason for a block visible next to the action.
- At 360px, preserve project identity, next step and blocker before secondary evidence. Long paths and revisions must wrap or expand without hiding the full value. On larger screens keep context visible while inspecting evidence.
- Use local assets, semantic typography, color and spacing tokens. Preserve each connected project's own visual decisions. Do not impose Collective's interface on the product being reviewed.
- Support keyboard and touch, visible focus, sensible navigation order and focus return. Announce changed status without stealing focus. Review applicable WCAG 2.2 AA criteria manually alongside automated checks.
- Design empty, scanning, ready, inaccessible, offline, stale, conflict, revoked and recovery states. Preserve the user's draft on failure. Explain which action is blocked and how to recover.
- Use motion only to explain changes. Honor reduced motion. A status update must remain understandable with animation disabled.
- Show exactly which fields leave the application before export. Flag stale evidence in the export itself. Never display an unavailable check as passed.

## Quality carried into other projects

Capture the project's reference design, version, protected flows, allowed actions and evidence criteria before handoff. Preserve unresolved findings and approved exceptions. A tool can provide observations. Only independent evidence against the agreed criterion can support verification. Review frontend behavior, application state and system-level consequences separately.
