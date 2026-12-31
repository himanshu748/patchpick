# Patchpick

[Product tour](https://patchpick.himanshu748.com/#tour) · [Today](https://patchpick.himanshu748.com/today.html) · [Find issues](https://patchpick.himanshu748.com/) · [Example picks](https://patchpick.himanshu748.com/picks.html#demo) · [Check an issue](https://patchpick.himanshu748.com/check.html) · [Watch the walkthrough](https://patchpick.himanshu748.com/guide.html) · [Open the radar](https://patchpick.himanshu748.com/radar.html) · [Read the field report](https://patchpick.himanshu748.com/report.html)

![Patchpick mountain observatory](landscape.webp)


Find issues that fit your GitHub history. Compare projects, check for work in progress, copy a contribution checklist and track your progress from a saved issue to a merged PR.

[Your tracker](https://patchpick.himanshu748.com/tracker.html) groups your issues by stage. Enter a GitHub username to see the five most recently updated public pull requests for that profile. The list refreshes while the tracker is open. Sign out to clear the lookup.

[Take the six-step tour](https://patchpick.himanshu748.com/#tour) without an account. A merged [documentation PR](https://github.com/AnkushSinghGandhi/lenscheck-semantic-reviewer/pull/106/files) helped match a contributor to [a setup guide issue](https://github.com/Yagnik-Trivedi/sitetailor/issues/7). The saved shortlist showed it as unassigned. A later check on December 30 found an assignee. The tour also lets you copy a DevSwarm checklist, preview progress updates and explore the daily feed and CSV export. The preview never changes your account or GitHub.

[Firecrawl #5926](https://github.com/firecrawl/firecrawl/issues/5926) was open and unassigned when we checked it. [PR #5932](https://github.com/firecrawl/firecrawl/pull/5932) opened with “Closes #5926.” [PR #5992](https://github.com/firecrawl/firecrawl/pull/5992) opened with “Fixes #5926.” [Recheck the issue](https://patchpick.himanshu748.com/check.html?ref=firecrawl%2Ffirecrawl%235926) before writing a third fix.

Patchpick matches up to five issues to your GitHub history or preferred language. You can also paste a single issue URL to check assignments, pull requests and offers to help. Firecrawl Alexandria supplies daily issues and pull requests from the Firecrawl repository.

[Interactive Firecrawl example](https://patchpick.himanshu748.com/#firecrawl) · [Developer walkthrough with a zero-credit replay](examples/firecrawl.md)

## Try it in a minute

1. [Replay the Firecrawl shortlist](https://patchpick.himanshu748.com/picks.html#firecrawl-demo). Follow the PR and comment links, then see a suggested first test for #6774.
2. [Open Tracker](https://patchpick.himanshu748.com/tracker.html). The public Firecrawl #6774 panel shows the last background check without requiring an account.
3. Create a separate Patchpick account to track that issue. Mark it **Working** and sign in on a second device to see the same stage. Stages are self-reported. Save your password since there is no email recovery.

Ordinary saves stay in the browser. Explicitly tracked issues sync through Convex Auth and a private, per-user list capped at 12 issues. Removing one deletes its personal history. Checks of the same public issue are shared. A Convex cron takes up to four due issues every 15 minutes. The Mastra workflow compares GitHub state, assignment and open PR references. After the initial baseline, changes appear in Tracker, with up to 24 recent alerts and 24 progress entries per issue. The visible page refreshes every 25 seconds. Background checks target three hours for open issues and one day for closed issues. Failed checks retry after an hour. Queue delays, GitHub limits and incomplete searches can hide or delay changes. Use **Refresh from GitHub** to update assignment, state and PR references in this tab. **Full issue check** also checks the discussion and provides a checklist when the evidence supports one.

The public example refreshes when the tab reconnects. A delayed, incomplete or missing result triggers a direct GitHub read. A failed PR search keeps older references labeled as incomplete. A browser check never changes progress or generates a background alert. The browser retries a dropped Convex query once and never automatically replays a write.

[Build Break log and partner evidence](hackathon.md)

## A reproducible example

[Replay the Firecrawl shortlist](https://patchpick.himanshu748.com/picks.html#firecrawl-demo) opens a dated example with no live API calls. On December 30, 2026, a Firecrawl Alexandria sample contained 28 issues. Of nine candidates checked against GitHub, four had PR references and four had comments indicating interest. One remained for further review. A comment is not an assignment. Every exclusion in this example links to the relevant public evidence.

[Run a current check](https://patchpick.himanshu748.com/picks.html#mode=firecrawl) uses only that day's Firecrawl candidates. The mode allows multiple issues in a repository. Results change over time. No public search can prove that nobody else is working on an issue.

## Monitoring and evidence

[Today](https://patchpick.himanshu748.com/today.html) combines the daily language index and Firecrawl sample without requiring GitHub requests from a first-time visitor. These leads still need verification. Mark the list as seen to compare later samples. Follow up to six public repositories in the browser. A single GitHub search returns up to 40 recently updated issues across watched projects. The 15-minute poll is optional and only runs while the page is visible. When you return, a stale watchlist is refreshed. Watchlist names go directly to GitHub.

A profile search checks at most three merged pull requests across distinct outside repositories. The browser inspects the first 30 files per PR, discards raw patches and links matches to the changed files. File extensions, test paths and selected added imports are evidence of overlap. This cannot establish proficiency. The results explain the match and show search time and attempted GitHub calls.

The Firecrawl feed extracts selected documentation, discussion and reward links from the issue text. The separate guide worker reads Firecrawl’s setup docs and public contribution guides directly, including up to eight projects with indexed activity data. The worker stores topic labels and dates. It uses a separate daily reservation and can retain previous guides for up to 72 hours. A detected topic does not establish a requirement. Check the linked instructions. Only the Alexandria feed uses the production Firecrawl key.

The public endpoints /api/context and /api/board expose source freshness and up to seven refresh summaries. The protected cron logs aggregate counts. The UI reports missing or expired sources. An issue may drop out of a sample without being closed.

## Reproduce the checks

Run `npm test` and `npm run benchmark` with Node 24. Both run offline. The synthetic benchmark checks the first-ranked issue for eight file-based profiles, classifies 18 discussion phrases, times 250 local sorts of 160 leads after warm-up, and runs 100 concurrent searches against mock responses. These are regression fixtures used during development. They do not measure human relevance, public API latency or production traffic capacity.

## What changed

- A comparison view pairs a selected issue with its evidence. A matching project or external PR links back to the GitHub history behind a recommendation. Keyword overlap and merged PRs are signals, not an assessment of skill.
- The Markdown checklist uses issue paths and task templates. Try [OmniDev #50](https://patchpick.himanshu748.com/check.html?ref=himanshu748%2Fomnidev%2350) for PR overlap and [DevSwarm #130](https://patchpick.himanshu748.com/check.html?ref=himanshu748%2Fdevswarm%23130) for a mobile regression checklist. These links check current activity, so results can change. Rules come from the issue and visible team comments. Three contribution guides were read with Firecrawl on December 30, 2026. The guide notes in contributions.mjs are dated summaries with source links. They do not refresh daily.
- The daily index in server/board.mjs fetches four fixed public language searches and samples project activity for up to two repositories per language. It stores only compact metadata and aggregate statistics in a separate private Blob. The browser uses the CDN endpoint /api/board and falls back to GitHub on a missing or expired shard. The shared index never receives a username. Each refresh still checks issue state, timeline and, for candidates that pass, open PRs.
- The existing UTC cron refreshes the public index, guide and Firecrawl data with separate storage reservations. It keeps Firecrawl usage at a single reserved daily query. Newly refreshed Firecrawl samples include topic tags and changes from the previous page when available.

## Daily discovery

1. Enter a username or choose a language. Filter for starter issues or bounty leads if desired.
2. Compare the reasons, recent merge samples and visible team participation. Open Evidence for source links and the limits of each check.
3. Save issues locally. Use Recheck before claiming work. Open the same search on a new UTC day for a fresh batch.

The browser queries public GitHub endpoints without a token. We sample 60 repositories and 40 authored pull requests. Search covers up to two leading languages, selected previous projects, community and project indexes, bounty leads and the Firecrawl repository. Outside Firecrawl mode, one candidate per repository enters a shortlist of up to nine. Each gets timeline and open PR checks. Ranking uses skill overlap, contribution history, freshness, starter labels, discussion, team response, recent merged PR share and reward evidence. Read [the methodology](https://patchpick.himanshu748.com/guide.html) for details. Search is sampled. Missing matches cannot prove an issue is available.

Public API limits, search indexing and changes to third-party sources can reduce coverage. A new search may use up to six GitHub searches and several dozen API requests. The client limits GitHub concurrency to three, respects rate reset times, and cancels superseded requests. It stores up to three recent searches and separate bookmarks in the browser. Same-day results can be reused, and a failed refresh can show a labeled earlier batch for that exact search for up to seven days. Clearing history leaves bookmarks intact. The browser sends the username to GitHub. The directory and Firecrawl functions only take fixed upstream queries. Daily results refresh when revisited. There is no background email. A bot listing or project team offer is evidence of a stated reward, with no guarantee of funding or payment.

The directory caches links from [Good First Issue](https://goodfirstissue.dev/), [Hacker News via Algolia](https://hn.algolia.com/) and the non-security GitHub issue portion of [dailybugbounties](https://github.com/krishi-shah/dailybugbounties) for six hours. GitHub rechecks each selected external lead. Selected project guides supply repository references. The server skips failed sources and never uses user-provided URLs. The December example is a dated, sanitized search result, available separately from the live engine.

## Explore the original field study

1. Go to **Issue radar** and select **Unassigned**. Twenty issues in this sample have no assignee.
2. Select **PR overlap**. Twelve of the twenty already had an open PR referencing them on 30 December 2026.
3. Search for **#24029**. Compare [Kestra PR 24112](https://github.com/kestra-io/kestra/pull/24112) and [PR 24030](https://github.com/kestra-io/kestra/pull/24030). Use Recheck to compare with GitHub today.
4. Select **Bounty mentions**. Seven of eleven proposals also had open PRs. Ask maintainers to confirm funding, assignment and scope before starting.
5. Try **Check an issue** with a different public issue URL. This makes read-only requests to GitHub from your browser. No key is embedded.

## Run locally

Use Node 24. The build creates a static frontend in `public/`.

```sh
npm ci
npm test
npm run test:tracker
npm run build
python3 -m http.server 8080 --bind 127.0.0.1 --directory public
```

Open http://127.0.0.1:8080. CSV export reflects current filters. The static server uses dated fallbacks for Vercel routes. The tracker connects to the public deployment by default.

To use your own backend, run `npx convex dev --once` to configure a development project and deploy its functions. Replace the public deployment URL in `tracker-url.mjs` with your development URL and rebuild. For production use `npx convex deploy` and build against your production URL. Keep deployment credentials outside the frontend. The tracker uses unauthenticated public GitHub endpoints on the server. The separate Vercel feed setup is below.

## Reproduction and limits

- calls.json records eight [Alexandria](https://docs.firecrawl.dev/features/scrape) queries grouped into two batches when collected. The provider is github-com and the capability is repositories/issues. The recent and good-first-issue samples have different sizes. Two filtered queries returned no issues. Logged timestamps are provider observation times.
- snapshot.json contains 42 public issue records, with one duplicate across samples. No issue bodies, account credentials or contact lists are included. The count of 62 excluded pull requests refers to entries in the eight provider pages, separate from the follow-up GitHub searches.
- evidence.json contains curated reference links from GitHub searches and examples of expressed interest for the 20 unassigned issues. Assigned issues skipped this second step. Counts reflect a convenience sample, not a population rate. A reference can be incidental. No allocation or payout is inferred.
- Optional refresh involves Firecrawl credits. Supply FIRECRAWL_API_KEY in the local shell only and run node replay.mjs --refresh. This writes a new timestamped report without changing the curated snapshot. The online path uses one array of calls. Live data, search coverage and phrase checks can differ from manual review. Never put a key in client files.
- Browser checks fetch up to 100 open PR search results and the first 100 comments. English phrase matching can miss claims or pick up quotes. Rate limits and incomplete responses can leave checks partial. Verify the source thread and repository rules.

## Architecture

| File | Purpose |
| --- | --- |
| requests.mjs, signals.mjs and shortlist.mjs | Request scheduling and cooldowns, claim parsing and local history validation |
| discover.mjs and match.mjs | Public data discovery, candidate scoring, claim filtering and evidence rules |
| api/directory.js and server/directory.mjs | Fixed public reference sources and cache policy |
| picks.mjs and pick-card.mjs | Search controls, local results, save and recheck actions |
| core.mjs | Shared normalization, exact reference checks, evidence rules and GitHub calls |
| replay.mjs | Offline replay and optional Alexandria refresh |
| check.mjs | Compares live GitHub results with the dated snapshot |
| app.mjs | Radar filters, saved references and CSV export |
| breakdown.mjs | Recomputes counts by repository for the report |
| walkthrough.mjs and player.mjs | Captioned animation generated locally from a deterministic timeline |

The saved study needs no server functions or paid service. The site bundles variable Latin fonts from Fontsource 6.0.1. Plus Jakarta Sans is used for headings, Geist for text and Geist Mono for issue labels. See OFL-Plus-Jakarta-Sans.txt and OFL-Geist.txt for the SIL Open Font Licenses. The landscape is AI-generated. This is an independent project with no affiliation to GitHub or Firecrawl.

## Daily production feed

[Daily feed](https://patchpick.himanshu748.com/daily.html) consumes /api/radar. The Vercel server calls Firecrawl Alexandria with a fixed github-com / repositories/issues query for up to 60 recent open items in firecrawl/firecrawl, including pull requests. PR matching uses this single page. Results can differ from the wider GitHub search on the checker. Historical counts in the field report remain frozen.

- Configure a dedicated, credit-limited FIRECRAWL_API_KEY, a random CRON_SECRET of at least 16 characters, and a private Vercel Blob store providing BLOB_READ_WRITE_TOKEN. Keep these server-side. Redeploy after changing credentials.
- The first read can initialize an empty store. After initialization, only an authorized daily Vercel cron job can refresh it. The schedule targets the 01:00 UTC hour. Private storage uses an ETag reservation before the call. Network failures keep the previous data and consume that day's slot.
- One Firecrawl call per UTC day at most. Missing or unexpected cost receipts above five credits pause later updates. This check happens after the provider call. Use the provider's key-level quota for an absolute credit ceiling. No automatic purchase or retry is implemented. The separate local replay --refresh option uses its own credentials and does not use this quota.
- The CDN caches the public response for 15 minutes. Older data is marked stale after 26 hours. The public API returns selected issue metadata only. Browser searches, saves and filters never choose what the server fetches.
- Test with npm test. For a static local preview with no functions, the daily feed displays a dated, clearly marked fallback from the same Alexandria query. The fallback is never returned by the runtime API. The original study, walkthrough and direct GitHub checks still work.

## Traffic reporting

Vercel Web Analytics on Hobby reports visitors, page views and referral sources. The production build uses the shared site script on every page. Page URLs exclude query parameters and fragments. Do Not Track and Global Privacy Control opt out of both page views and action counts.

For recent action counts, open **Vercel → Observability → CDN Requests → Routes** in Production and filter for `/usage/`. The build generates six small static files. The browser requests one after a successful action, with no event payload, cookies or referrer. No database, paid custom events or extra page views are involved.

| Route suffix | Counted action |
| --- | --- |
| search.txt | Completed live search, excluding examples, partial results and cached replays |
| issue-check.txt | Completed individual issue check |
| checklist-copy.txt | Successful clipboard write, including example checklists |
| sign-in.txt | Successful password or GitHub session creation, including sign-up, excluding refreshes |
| issue-save.txt | New browser bookmark on Picks or Radar |
| tracker-add.txt | New issue added to a synced tracker |

These short-lived CDN request totals are approximate. They can include automated traffic and miss blocked requests. They do not identify people or connect an action to an individual visit.
