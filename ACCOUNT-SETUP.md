# Tracker account rollout

This branch adds GitHub sign-in through Convex Auth. Password accounts keep their original trackers. Signing in with GitHub starts a separate account identified by GitHub’s stable user ID. Looking up a public username never grants access to a tracker.

1. Register a GitHub OAuth app for the intended Convex deployment. For Patchpick production, the homepage is https://patchpick.himanshu748.com and the callback is https://qualified-akita-812.convex.site/oauth/github/callback. For a test project use its own site URL, an isolated OAuth app and an explicit test origin in convex/auth.js.
2. Set AUTH_GITHUB_CLIENT_ID and AUTH_GITHUB_CLIENT_SECRET on the matching Convex deployment. Keep secret values out of Git, Vercel frontend variables and browser code.
3. Optionally configure RESEND_API_KEY and PATCHPICK_FROM in Convex using a verified sending domain. Leave them unset to disable email delivery. Before enabling real recipients, test delivery and opt-out with a controlled mailbox.
4. Run npm ci, npm test and npm run test:tracker. Deploy the Convex changes to a test project first. Point tracker-url.mjs there and build with PATCHPICK_ACCOUNT_V2=1. Test password sign-in, provider cancellation, GitHub return, private tracker isolation and sign-out. Check that an unverified address cannot opt in.
5. After testing, deploy the backend to the intended production Convex project. Verify account:options and existing tracker access. Then enable PATCHPICK_ACCOUNT_V2=1 on Vercel and rebuild the frontend. The flag defaults to off. Both production hostnames are allowed, and each browser origin maintains its own session.

## Operations

- Tracker and preference changes share a rolling allowance of 30 successful writes per account per minute. This is separate from the Vercel firewall for /api/ traffic.
- GitHub logins refresh the latest five public PRs. Password users can choose to remember a public username. That preference does not verify ownership.
- Emails are opt-in, limited to new assignments and newly spotted PR references. Delivery checks the current watch, consent and verified email again. A change of verified address clears consent. Delivery uses one idempotency key per watch and observation. Failed sends are visible in Convex logs. There is no automatic retry queue.
- Disable new frontend features by removing the Vercel flag and rebuilding. To stop email delivery as well, remove the mail credentials in Convex. Retain the compatible schema while account data exists.
