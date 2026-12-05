# Engineering and verification

## Bootstrap

Node 22 LTS, pnpm pinned in package.json. Run `./install.sh` from the repository root. The script enables Corepack, installs dependencies, formats and runs the quality gate; it stops on failure. Initial commit is a foundation, not a playable product. Generate and commit pnpm-lock.yaml after first successful install; subsequent CI must use frozen lockfile. Do not fabricate a lockfile. Use pnpm dev for web once implemented; static build must not require API credentials. Keep setup instructions current.

## Code quality

Strict TypeScript including noUncheckedIndexedAccess, exactOptionalPropertyTypes, noImplicitReturns, noFallthroughCasesInSwitch and noUnusedLocals/Parameters. Type-aware ESLint, zero warnings, Prettier. No explicit any, unsafe assertions, ts-ignore, non-null assertions, eslint-disable, blanket catch, hidden fallback or dynamic imports to evade dependency policy. Validate untrusted inputs as unknown. Prefer discriminated unions and exhaustive cases. Use explicit SI units and coordinate frame names. Public exports have JSDoc; every source file starts with a purpose comment. Small functions, complexity <=10, source file budget 400 lines; split by responsibility, not arbitrary fragments. No barrel cycles, no cross-package deep imports, no duplicate domain logic. Use package exports for cross-package imports.

## Checks and hooks

One canonical pnpm check runs policy, formatting, lint, typecheck, tests/coverage and build as the workspace matures. Husky pre-commit runs the gate; commit-msg enforces conventional commits; pre-push runs gate again. CI uses same commands. Never weaken gates to get green. Add enforcement for dependency graph, no cycles, documentation coverage, task ledger consistency, asset/license audit, secret scanning, frozen lockfile and browser E2E as explicit bootstrap tasks. Coverage target 90% lines/statements/functions and 85% branches for engine; expand to session and controllers. Coverage is not a substitute for meaningful tests. No pass-with-no-tests for delivered modules.

## Verification ladder

1. Pure unit and property tests for geometry, physics, score, reducer and configuration.
2. Contract tests shared by local/peer/server adapters; malformed messages, duplicate commands, replay, authorization, disconnect and host loss.
3. Browser integration with real IndexedDB, permission denial and offline reload. Network interception proves no hidden application backend.
4. Multi-browser real WebRTC test, QR pairing, spectator, blind reveal leakage, reconnect and timeout.
5. Actual iPhone and Android sensor calibration measurements; desktop pointer and responsive UI.
6. Playtest animation, accessibility, performance, game pacing and score tuning. Record screenshots/video or logs when appropriate.

## Workflow and release

Read AGENTS and the roadmap; record acceptance criteria, dependencies and evidence. One focused conventional commit per coherent change. Never force-push or overwrite others' work. No upstream edits without permission. Before closing, run relevant checks and real user flow; report exact commands and results, failures and untested paths. CI must be green before release. Do not report a scaffold as feature-complete. Document architectural decisions and unresolved tradeoffs. Avoid speculative dependencies; pin and audit new dependencies, record licenses and why needed. No secrets, production credentials, personal coordinates or generated build output in Git.

## Initial limitations

Repository creation through GitHub API does not execute package installation, tests or hooks. The first local bootstrap must verify versions, generate lockfile, run the gate, then harden CI to frozen install. Do not claim those checks passed until actual evidence exists.
