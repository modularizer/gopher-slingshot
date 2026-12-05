# Roadmap

Planned work that has not started. Acceptance criteria are stated up front; nothing here is implemented. See also [location collections and game modes](location-collections-and-modes.md).

| Priority | Area        | Item                                   | Acceptance criteria                                                                                                           |
| -------- | ----------- | -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| P0       | web         | Controller pairing and spectator UX    | QR one-time pairing; same player across phone/laptop; watch-only and shared display; role authorization and disconnect tests. |
| P1       | network     | Host migration and recovery            | Epoch and committed snapshot; election/split-brain tests; explicit failure UX until proven.                                   |
| P1       | data        | Optional PostgreSQL services           | Normalized schema, RLS, sync and trusted authority; static play stays independent; no client DB credentials.                  |
| P1       | competition | Public rooms and ranked daily play     | Directory, moderation, daily leaderboards on the existing `/daily-N` courses, abuse controls and eligibility.                 |
| P1       | competition | Player statistics and ratings          | All-shot and best-N aggregates, rating history, comparable categories and server-authoritative scoring.                       |
| P2       | render      | Curated desktop first-person locations | Five to ten licensed locations; mouse aiming adapter, no physics duplication; arbitrary virtual origins stay available.       |
| P2       | controller  | Physical controller and VR exploration | Interchangeable hardware input and calibration prototype; no change to the core shot contract without a decision record.      |
