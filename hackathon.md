# Hackathon log

- **Project:** Patchpick
- **Event:** Build Break
- **What it does:** Matches GitHub issues to a contributor’s past work and flags newly spotted PR references, assignment changes and closures in a synced shortlist.
- **Live app:** https://patchpick.vercel.app/
- **Repo:** https://github.com/himanshu748/patchpick
- **Frontend:** Vercel
- **Convex deployment:** https://qualified-akita-812.convex.cloud
- **Components:** @convex-dev/auth
- **Partner stack:** convex, firecrawl, mastra
- **Convex features:** schema, indexes, queries, mutations, internal actions, crons
- **Auth:** Convex Auth
- **AI models:** none
- **Started:** 2026-12-30T03:33:08Z
- **Last updated:** 2026-12-30T07:34:40Z

## Partner evidence

- **Convex:** stores private progress, shares public issue checks across watchers and schedules a bounded queue (`convex/schema.js`, `convex/board.js`, `convex/auth.js`, `convex/crons.js`)
- **Firecrawl:** retrieves the daily Alexandria issue sample for a shared feed on Vercel (`server/feed.mjs`, `api/refresh.js`, `daily.mjs`)
- **Mastra:** runs a two-step workflow to verify GitHub evidence and compare observations for new alerts (`monitor.mjs`, `convex/scan.js`)

## Log

### 2026-12-30 - 7a383e2

Built the issue radar, daily Firecrawl feed and profile matcher. Added file-level evidence from merged PRs and a replay of nine Firecrawl candidates. Visitors can try the shortlist without a login and inspect the original GitHub links (`server/feed.mjs`, `work-sample.mjs`, `firecrawl-example.json`, `index.html`).

### 2026-12-30 - bb6e00d

Added an optional account for tracking public issues on multiple devices. The first successful check establishes a baseline. Later runs surface changes and retain earlier PR evidence if a search is incomplete. Added owner-scoped queries and mutations, a scheduled Node action, a public example and tests for isolation, sync and change detection (`convex/board.js`, `convex/scan.js`, `monitor.mjs`, `tracker/client.js`, `tracker.test.js`).

### 2026-12-30 - 21f6be6

Added a public interactive walkthrough with eight GitHub evidence links, a separate Convex background observation and a reproducible comparison of the Alexandria sample with the broader GitHub check (`proof.mjs`, `examples/firecrawl.md`, `examples/compare.mjs`). The landing page now links directly to the daily Alexandria feed and separates the 28 issues and 32 PRs in the initial sample from the nine later checks on GitHub (`index.html`, `daily.html`).

Added a configuration-gated WorkOS AuthKit sign-in option. Convex Auth remains the default. Tests cover owner separation and the hosted provider configuration. Live provider activation is separate from this code change (`convex/auth.config.js`, `convex/workos.js`, `tracker/client.js`, `tracker.test.js`).
