# Development contract

Read README, every relevant document under docs and tracking/roadmap.md before editing. Applies to every contributor and every automated tool. This is the single authoritative development contract.

## Non-negotiable product invariants

1. The static frontend is a complete game. No application backend, account, database, broker, analytics or remote map service may be required for offline solo gameplay after assets are installed. Prove this with network-disabled browser tests.
2. One deterministic engine runs in browser, worker, peer host and optional Node server. Never duplicate physics or scoring in UI, SQL or transport handlers.
3. Separate actual location, virtual origin, controller, player, device, display, room, game, round and shot. No phone-specific assumptions in engine. Never require real location for virtual play.
4. Multiplayer is a first playable milestone, not a distant enhancement. Joining, leaving, reconnecting, spectating and pairing displays must not stall other players.
5. Raw measurements and resolved launch parameters are immutable; tolerance-adjusted trajectories and scores are derived, versioned and explainable. Animations must reflect computed paths, not invented results.
6. Game settings are validated, serializable data, inherited from defaults and snapshotted. No scattered magic scoring constants. Settings UI must support game-level overrides; do not require editing files or SQL.
7. Inspect PLAT, Browserver and RTChat before building transport. Reuse their tested capabilities rather than recreating signaling. PLAT adoption is not yet mandatory; document the decision. Do not modify upstream repositories without authorization.
8. Never expose precise physical location, pairing credentials or private shot data on public MQTT topics. Public broker is untrusted. No private keys or service secrets in static assets.
9. No fake progress, mock results masquerading as real, silent error swallowing, placeholder feature completion or bypass of guards. Label demos and simulations. Fix the cause, not the failing assertion.
10. Keep meaningful UI places addressable and refreshable. A paired controller is not a second player. Respect reduced motion, keyboard and touch accessibility.

## Workflow

- Pick an item from the roadmap, read its dependencies and state acceptance evidence in the change. Do not reserve speculative work or overwrite others' changes.
- Prefer small vertical slices. Write failing regression tests for defects. Implement, run checks, exercise real UI or protocol, update docs and evidence in the same change.
- Never mark done on a plan, a mocked integration, or an unexecuted test. Record exact commands, outcomes, environment and remaining blockers. Distinguish simulated sensor tests from real iPhone/Android measurements.
- Use focused conventional commits; no force pushes, destructive resets, secret commits or unrelated formatting churn. Never use --no-verify to bypass policy. No changes to quality thresholds or exclusions to make a failing change pass.
- Follow DEVELOPMENT for strict types, explicit units, module headers, file budgets, dependency boundaries, coverage, hooks and CI. Do not introduce any, unsafe casts, ts-ignore, lint disables or blanket catch-and-ignore.
- Escalate genuinely unresolved product tradeoffs in DECISIONS; use reversible defaults for routine choices. Do not implement deferred features just because the architecture anticipates them.
