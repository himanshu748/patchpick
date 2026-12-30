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
- **Last updated:** 2026-12-30T15:07:20Z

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

### 2026-12-30 - d343fbc

Linked the two open pull requests we found for Firecrawl #5926 and added a live recheck next to the saved example. One issue may have several proposed fixes. The shortlist counts issues and preserves one example link per issue. See index.html and examples/firecrawl.md.

### 2026-12-30 - 524f214

Added a Markdown checklist for issue reviews with complete results and no signs of competing work. The checker now shows real examples in OmniDev and DevSwarm. Mobile layout checklists can use the screen widths in the issue. Verified the two live checks and clipboard flow across six viewport sizes. The Firecrawl Alexandria daily sample remains separate from these public GitHub checks (check.mjs, pick-card.mjs, contributions.mjs, test.mjs).

### 2026-12-30 - 937eb04

Added an [interactive product tour](https://patchpick.vercel.app/#tour) for profile matching, project comparisons, live checks, testing checklists, progress tracking and daily discovery. The tour traces a documentation match from Lenscheck #106 to SiteTailor #7 and shows how its assignment changed after the saved search. The DevSwarm example copies a checklist and previews progress without modifying an account. Tested at six viewport widths and verified the Issue radar CSV export.

### 2026-12-30 · Tracker recovery

Added a direct GitHub refresh for public and tracked issues. The public example now recovers after a delayed background check. The interface distinguishes in-tab checks from Convex results and keeps incomplete evidence labeled. Tested sign-up, progress persistence, account isolation, interrupted reads and offline recovery with local Convex components.
