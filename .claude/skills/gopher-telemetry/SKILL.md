---
name: gopher-telemetry
description: Investigate Gopher Slingshot startup, permissions, WebGL, screen timings, and playback drop-off using the local private collector.
disable-model-invocation: true
---

# Gopher Slingshot telemetry

Use when the operator explicitly invokes this skill with a telemetry question, for example `/gopher-telemetry why did mobile Safari players get stuck in setup this week?`.

Query the running local Docker collector with the shipped read-only recipes. Do not read keys, dump the SQLite files, read attachments or feedback text, contact a remote service, or restart the collector yourself. Don't use `docker inspect` to obtain environment variables. If the launcher is unavailable, explain that `pnpm telemetry` from the current checkout updates and opens the collector. No setup secret is needed to query data already collected.

```bash
docker exec --user node gopher-telemetry node /app/owner-query.mjs overview
docker exec --user node gopher-telemetry node /app/owner-query.mjs failures --days 7 --match location
docker exec --user node gopher-telemetry node /app/owner-query.mjs timings --days 7 --match Safari
docker exec --user node gopher-telemetry node /app/owner-query.mjs cohorts --days 7
```

Choose questions and drill down only as needed:

- **Is this affecting other players?** Compare recent failure reports with distinct affected installs and browser/OS/build cohorts. A single install can report repeated failures. To find recent affected install IDs, use `devices --match location` (or a browser/build/error term).
- **What happened before and after?** Use `timeline --device <full UUID>` or `timeline --game <full UUID>` with a UUID returned by `devices` or `games`. Timeline is newest first. Correlate within the same session and game; don't infer that an unrelated event was recovery. Avoid repeating IDs unless the operator needs one for a follow-up.
- **What was slow?** Use `timings` with `--match permission.location`, `duration.setup`, or `duration.load`. Distinguish elapsed from visible time; asset request timing is not necessarily a network-body download. Compare sample counts and slowest values, not just averages.
- **Where did they drop off?** Use `games` and timelines to inspect rounds and reported completion. An absent completion/heartbeat is not proof of abandonment or a crash; browsers can be killed before sending.
- **Which builds or devices?** `cohorts` counts distinct installs and their observed starts/finishes per build/browser/OS/device mode in the window. Cohort rows may overlap; installs are browser/PWA identities, not physical devices or confirmed people. Don't infer whether an observed build is currently deployed from its hash alone.
- **Any feedback?** `feedback-meta` provides counts by category only. For private report text or screenshots, direct the operator to their local Feedback dashboard rather than copying blobs into the chat.

Use short, literal quoted filters, not shell fragments. Flag timestamps appear as UTC ISO or milliseconds since Unix epoch; convert for presentation only if the operator asks. Default to seven days and small result sets. Mention date range, sample size, likely reproduction steps, and what isn't established. If storage is empty, explain that only enrolled, delivered data is available; no rows doesn't imply no bugs.
