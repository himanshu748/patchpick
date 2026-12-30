# Patchpick

[Check an issue](https://patchpick.vercel.app/) · [Watch the walkthrough](https://patchpick.vercel.app/guide.html) · [Open the radar](https://patchpick.vercel.app/radar.html) · [Read the field report](https://patchpick.vercel.app/report.html)

![Patchpick mountain observatory](landscape.webp)


Check a public GitHub issue for duplicate work. This independent demo by Himanshu uses Firecrawl Alexandria for the issue sample and GitHub to check pull requests and comments.

## A one-minute demo

1. Go to **Issue radar** and select **Unassigned**. Twenty issues in this sample have no assignee.
2. Select **PR overlap**. Twelve of the twenty already had an open PR referencing them on 30 December 2026.
3. Search for **#24029**. Compare [Kestra PR 24112](https://github.com/kestra-io/kestra/pull/24112) and [PR 24030](https://github.com/kestra-io/kestra/pull/24030). Use Recheck to compare with GitHub today.
4. Select **Bounty mentions**. Seven of eleven proposals also had open PRs. Ask maintainers to confirm funding, assignment and scope before starting.
5. Try **Check an issue** with a different public issue URL. This makes read-only requests to GitHub from your browser. No key is embedded.

## Run locally

Use Node 20+ for the tests and the offline report. Any local static HTTP server works for the dashboard.

```sh
node --test test.mjs
node replay.mjs
python3 -m http.server 8080 --bind 127.0.0.1
```

Open http://127.0.0.1:8080. Saved issues use local storage. CSV export reflects current filters.

## Reproduction and limits

- calls.json records eight [Alexandria](https://docs.firecrawl.dev/features/scrape) queries grouped into two batches when collected. The provider is github-com and the capability is repositories/issues. The recent and good-first-issue samples have different sizes. Two filtered queries returned no issues. Logged timestamps are provider observation times.
- snapshot.json contains 42 public issue records, with one duplicate across samples. No issue bodies, account credentials or contact lists are included. The count of 62 excluded pull requests refers to entries in the eight provider pages, separate from the follow-up GitHub searches.
- evidence.json contains curated reference links from GitHub searches and examples of expressed interest for the 20 unassigned issues. Assigned issues skipped this second step. Counts reflect a convenience sample, not a population rate. A reference can be incidental. No allocation or payout is inferred.
- Optional refresh involves Firecrawl credits. Supply FIRECRAWL_API_KEY in the local shell only and run node replay.mjs --refresh. This writes a new timestamped report without changing the curated snapshot. The online path uses one array of calls. Live data, search coverage and phrase checks can differ from manual review. Never put a key in client files.
- Browser checks fetch up to 100 open PR search results and the first 100 comments. English phrase matching can miss claims or pick up quotes. Rate limits and incomplete responses can leave checks partial. Verify the source thread and repository rules.

## Architecture

| File | Purpose |
| --- | --- |
| core.mjs | Shared normalization, exact reference checks, evidence rules and GitHub calls |
| replay.mjs | Offline replay and optional Alexandria refresh |
| check.mjs | Compares live GitHub results with the dated snapshot |
| app.mjs | Radar filters, saved references and CSV export |
| breakdown.mjs | Recomputes counts by repository for the report |
| walkthrough.mjs and player.mjs | Captioned animation generated locally from a deterministic timeline |

The static site needs no server functions, database or paid service to display the snapshot. Manrope is bundled under the SIL Open Font License in OFL-Manrope.txt. The landscape is AI-generated. This is an independent project with no affiliation to GitHub or Firecrawl.
