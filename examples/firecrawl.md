# Would you start work on Firecrawl #5926?

[Issue #5926](https://github.com/firecrawl/firecrawl/issues/5926) proposed a sitemap switch for the CLI. Our sample of recent open pull requests returned no match. A wider GitHub search found [PR #5932](https://github.com/firecrawl/firecrawl/pull/5932). A [single-issue check](https://patchpick.vercel.app/check.html?ref=firecrawl%2Ffirecrawl%235926) later returned two open pull requests while the issue was unassigned.

| Open pull request on December 30 | First line |
| --- | --- |
| [#5932](https://github.com/firecrawl/firecrawl/pull/5932) | “Closes #5926.” |
| [#5992](https://github.com/firecrawl/firecrawl/pull/5992) | “Fixes #5926.” |

The saved shortlist keeps one example link per issue. Both pull requests mention the same issue, so they count as one issue with a PR mention. Read both diffs and ask which behavior still needs work before opening another PR.

[Explore the Firecrawl example](https://patchpick.vercel.app/#firecrawl) · [See the latest daily sample](https://patchpick.vercel.app/daily.html)

## Reproduce the comparison without a key

Run this from the repo root with Node 24. It makes no network calls and requires no package installation.

```sh
node examples/compare.mjs
```

The script joins two public snapshots by issue number. [The first](dec30.json) preserves just the issue keys, PR matches and sampling metadata from the daily endpoint. [The second](../firecrawl-example.json) preserves eight links and one shortlisted issue from a later review.

| 30 December 2026, UTC | What we saw |
| --- | --- |
| 04:23 · Alexandria | 28 open issues and 32 open PRs in one page of recently updated work. |
| 05:17 · GitHub review | Of nine candidates, four had PR mentions, four others had comments expressing interest, and one needed a closer look. |

All four PR references in that review were missing from the first pass. A page sorted by recent activity can miss older PRs. The checks also happened at different times, so this comparison cannot tell us exactly why each reference was absent. The nine were shortlisted candidates, not a random sample of GitHub.

## Use the same Alexandria query in your own project

Patchpick uses Firecrawl’s GitHub provider. One request gives us both issues and pull requests, so a single background refresh can serve everyone who visits the site. This optional server-side example uses Firecrawl credits. Supply your key through the environment.

```js
import {collect, summarize} from './server/feed.mjs';

const key = process.env.FIRECRAWL_API_KEY;
if (!key) throw new Error('A server-side Firecrawl key is required');
const now = new Date().toISOString();
const raw = await collect(key, now.slice(0, 10));
const feed = summarize(raw, now);
console.table(feed.issues.map(({key, prs}) => ({
  issue: key, mentionsInSample: prs.length
})));
```

Run the snippet as a Node module in the repo root. [The production job](../server/feed.mjs) reserves the UTC day in private storage before requesting data. The standalone snippet makes a request each time it runs. Never embed the key in a browser bundle.

## Decide where to spend the next hour

1. Start with the [daily sample](https://patchpick.vercel.app/daily.html). A missing reference here only tells you what was in the sampled page.
2. Search [GitHub](../core.mjs) for same-repository open PRs, verify exact references in titles and bodies, then [check comments](../signals.mjs) for volunteers. Read the sources yourself. An offer to help can fall through, and a PR might solve only part of the problem.
3. For [#6774](https://patchpick.vercel.app/check.html?ref=firecrawl%2Ffirecrawl%236774), compare a synthetic scanned PDF with one containing selectable text. First check whether the maintainers still want the proposed OCR hook.
4. [Track the issue](https://patchpick.vercel.app/tracker.html?issue=firecrawl%2Ffirecrawl%236774). Convex schedules checks and Mastra compares observations. New mentions appear in the tracker after a successful check. Partial searches preserve previous evidence.
