# Gravity Master Project Register

Updated: December 17, 2026. Internal source-of-truth for unfinished work. Do not treat staged fixes or green automated tests as live customer acceptance.

| # | Project | Status / remaining work |
| ---: | --- | --- |
| 1 | Gravity Site Control Room | Private PRs #270 and #273 passed synthetic owner-auth/tenant-boundary and Twilio signature/notice-order tests; browser sign-in, encrypted restore and live communications remain blocked. |
| 2 | Gravity Customer Service Room | One prior form alert verified; private Brevo #271 and Twilio #273 mock QA passed, including call recording notices before transfer. Live email, phone, legal consent/retention and case archive remain. |
| 3 | Gravity Website Audit | PRs #281/#282 repaired desktop and laptop header overlap, #283 passed 18-page mobile clipping and menu hit-target coverage, #284 corrected three simultaneously active homepage nav buttons. Actual owner's Edge/physical laptop visual acceptance remains. |
| 4 | Gravity SEO and Search Console | Confirm actual indexing, clicks and canonical corrections. |
| 5 | Gravity Pilot Program | PR #223 dated readiness register saved; isolated ten-session tests and award fulfillment remain. |
| 6 | Gravity Backup and Recovery | PR #267 added passing synthetic account/tenant separation, AES-GCM and wrong-passphrase tests; real multi-device/Identity/DB restore remains. |
| 7 | Gravity Systems 16–19 | Four Pilot Room links exist; workflows and System 17 identity unresolved. |
| 8 | Original 15 Gravity Systems | Validate guided manager workflows, inputs and outputs. |
| 9 | Employee Handbook Creator | Approved 3:02 tutorial linked on live landing/editor/guide by PR #265; real media/caption acceptance and future Square checkout still pending. |
| 10 | Gravity Windows Programs | All 4 Oct19→current installed upgrades and all 4 synthetic SAME-PC offline profile restores passed hosted Windows QA (#269/#272/#275/#276; #278/#279/#280). Real devices, true failed-installer rollback, cross-PC/automatic recovery, earlier October installers, printing/QR and public distribution remain unverified; HOLD #83. |
| 11 | Gravity Android App | Physical device, signing and upgrade checks remain. |
| 12 | Gravity Natural Voice | Reader and Guide playback and failure tests remain. |
| 13 | Ask Gravity and AI Assistants | 13 registry inconsistencies corrected; real live question tests remain. |
| 14 | Gravity Product Manuals | PR #274 regenerated four PDF/DOCX pairs in isolated QA with 8 SHA256 hashes and clickable link checks; visual rendering and public publication remain. |
| 15 | Gravity Online Product Editions | Fifteen-source-volume catalog; accessibility, print and downloads need acceptance. |
| 16 | The River SOP and Recipe Workroom | Finish content, staff access, manager acceptance, production PIN rotation. |
| 17 | The River Employee Training Center | Ten station workflows, trainer sign-offs and persistence remain. |
| 18 | The River Weekly Training Packs | Ongoing weekly station cycle; verify certified trainers and SOP details. |
| 19 | Gravity Report | 36 companion sheets plus announcement mapped, glossary exists; live PDFs need validation. |
| 20 | Gravity YouTube Channel | Reconcile actual narrated video inventory, sound and publication. |
| 21 | Gravity Product Tour Videos | Nineteen videos linked on tours page; content/captions/playback not certified. |
| 22 | Thomas Monroe Books Website | Future paid checkout, digital fulfillment and SEO verification. |
| 23 | Thomas Monroe Books KDP | Reconcile proof copies and publication listings. |
| 24 | Gravity Prompt Book | 400 current prompts verified; latest systems and glossary additions remain. |
| 25 | Gravity Marketing and Traffic Recovery | Verify Search Console and measurable registration-to-usage funnel. |

## Recorded completions

- Gravity PR #263 merged as 4119325578d8700918757c82e256523a5649b34d. Netlify production deploy 6b24336e1b4b6759fb78ec31 READY December 17. Five premerge and five postmerge GitHub CI workflows succeeded.
- Gravity PR #265 merged as 787d523f2987034539504618cb1a605d3ca926cf; Netlify production deployment 6b243968844d1b555b71b6c4 READY at 2026-12-17 19:35:39 UTC. Reused exact user-approved 182.47-second Handbook Creator video already in repository; placed controls/no-autoplay player on product landing and video links in editor and built-in guide. Five premerge suites passed, including 284 desktop/mobile browser tests. Live media/caption acceptance remains open under issue #215.
- Deployed a fail-open docs-only Netlify build gate (PR #265). It skips only provably documentation-only commits when both cached/new Git SHA refs and Git diff are available; otherwise it performs normal production build.
- Pilot Room dated readiness document, PR #223, merged as docs-only 75a4811fa9269c3805aa1483a4c680a703f9c883. Historical snapshot does not certify current readiness.
- PR #267 merged as a2945fd7144acf42360cc24c505b60bf16675fab: synthetic Gravity cloud backup, actual browser encryption, Postgres tenant query-scope, and two-restaurant Foundry access tests passed in GitHub CI. No live customer data or database touched; actual cross-device restore remains unverified.
- PR #268 merged as 61c80e18afc47e05653eeb867cbd4c167a74e794: source-level Windows identity, four advanced versions, NSIS and ZIP target safeguards passed standalone and integrated QA. Netlify production deploy 6b243c99c09714ee554dfa5d READY December 17 19:49:37 UTC. Zero public Windows installers authorized.
- Gmail operational alert triage on December 17: two failure notifications refer to early PR #263 cache-test fixture revisions; later fixed and deployed with all release workflows green. Repeated 'Deploy Preview canceled' emails are expected for deliberately suppressed unmerged branch previews. No new failed production deploy or Brevo bounce was found in the searched Gmail window. A separate Google account-access security notification requires owner review only if the Microsoft connection was not intended.
- Support notification received November 13 in Gmail; issue #40 closed. This does not prove staffed case workflows.
- Gravity API origin allowlist issue #67 closed on source and CI evidence.
- Forty principal public source pages and approximately 2,764 local link/asset references checked December 17; no confirmed broken static path after redirect, directory-index and dynamic-template exclusions.
- Current source catalog: 400 AI prompts, 15 Reader editions, 36 Report articles and companion sheet coverage.
- Nineteen named tour MP4s exist and are referenced by the published tour page, but accurate captions and actual playback are still unverified.

- PR #269 merged as c04408efb567207c420d6fced6fb28889d2d5a23: actual Oct 19 Inventory Center beta.1 installer checksum verified; created synthetic restaurant/location/12lb item, installed current beta.3 over it, then reloaded retained items/counts and saved another location. Windows workflow #50224718137 and integrated stability #50224718203 PASSED. No customer data or public binaries. Other software and rollback remain open.
- PR #270 merged ONLY to private Control Room development branch agent-checks-24fa as ae2e644000a7bf19bfe8f55ccf07d819f0ea557e: synthetic tests of actual archive handler prove owner allowlist, failed authentication, same-origin enforcement, invalid encrypted inputs, revision conflicts and user-ID isolation. Private GitHub run #50224937351 PASSED. No public Control Room deployment or live authorization/restore test.

- PR #271 merged ONLY to private Brevo Control Room development branch agent-control-room-47c7 as 9c03b393e17e843eef5512b1579adf7d6dfb30e6: five fake-provider tests of actual outbound support email handler passed CI #50225504187, confirming fail-closed missing sender/owner review, CSRF denial, duplicate-send protection and daily cap; no real messages were sent. Live owner, case archive, verified sender and recording setup remain blocked.

- PR #272 merged as 4dfee1705254b26ffab02243ca3c4c0f788b4fdd: published October 19 Shift Lab beta.1 installed into disposable Windows profile; its real scheduling UI saved synthetic restaurant, store, employee and 8h week. Current beta.2 installed over old directory, preserved data and displayed the saved week when explicitly selected; a new employee saved after upgrade. Windows QA #50228327904 and integrated #50228327894 PASS. No public EXE.
- PR #273 merged only into private Control Room branch agent-checks-24fa as edc43d756a9a8f7788037e358e05b25368b04ab1: five fake Twilio webhook tests using original signature verifier and actual private handler passed CI #50228055580. Validated fail-closed, signature/AccountSid, hold+disclosure before ring, outbound whispers and destination-bound SMS. No live calls/recordings; legal and live tests remain.
- PR #274 merged as afc99560033cc571b5cd87c3b189bda7ca77f2d6: reproducible, read-only current Windows manuals generation in CI #50228579931. Four PDF and DOCX outputs with chapter checks, clickable Gravity URL assertions, eight SHA-256 sums saved to Actions artifact 17195813320 (expires Jan 1, 2027). Visual proof and public publication still required.

- PR #275 merged as 9368810a63a1d6f16f0d527d5a62ba3bb49ea08a: Work Study Lab October 19 beta.1→current beta.2 in-place installer test passed CI #50271412792. The real prior application saved a synthetic work study and complete evidence, and the updated app retained original values, edited existing records, and saved new work; no release binaries published.
- PR #276 merged as 4d7443c69023c1e210403401ed606ddd2a52ab9d: SOP Foundry October 19 beta.1→current beta.2 real installed upgrade passed CI #50271849951. Original manager branding and synthetic SOP draft survived; nothing was accidentally published and a new SOP saved after upgrade. Four of four *specific* upgrade paths now passed. This is not broad Windows release certification.

- PR #278 merged as f26482b913e3b6c12e03ebb15cafeecc7b14af05: Inventory Windows hosted QA #50295176953 and integrated stability #50295176616 passed an actual offline profile-copy recovery drill. After creating old test data and backing up its closed Chromium profile, upgraded to beta.3, simulated full loss of the disposable profile, restored old snapshot and verified original restaurant, cooler and 12lb stock. Recovery uses prior backup and loses newer changes; no cross-device/automated backup certification or public installer release.

- PR #279 merged as 801e2c2d2c31f9bd0e02af6df9159369f63086b7: protected Shift Lab synthetic pre-upgrade local profile restored after simulated total active-profile loss on disposable Windows runner. Windows #50296016768 and integrated #50296016633 both PASS; exact saved restaurant, staff, sales, calendar week and 8-hour schedule recovered. Like Inventory #278, this is prior-snapshot **manual file-level recovery** only; later writes after snapshot are not preserved and no public installer was published.

- PR #280 merged as bc5e9b0bec3a0ee6cf753eaabc4413340ac00342: Work Study Windows run #50459451791 and SOP Foundry Windows #50459451848 passed manual pre-upgrade offline profile backup, exact current installed upgrade, simulated active profile loss only on isolated hosted runner, and recovery of original synthetic records. Work Study recovered original draft study and full 82-second evidence; Foundry recovered branded restaurant and unpublished draft without inadvertently publishing it. Integrated CI #50459451803 also passed. This completes 4/4 specific same-machine offline profile restore tests, not automated backup, version downgrade or physical device acceptance. Earlier-snapshot restoration intentionally excludes changes made afterward.

- PR #281 merged as 06d04912aed6e4e396131ba05685ae22ff222f9d: public desktop header >1400px now uses a separate nav link row from brand/room/search, with click-target geometry regression at 1401/1440/1600/1920 CSS px. Netlify production READY on December 19.
- PR #282 merged as 3fe3c99e8ca3901a4c0bafa23ea0e3d91d9bd4ad: 1181-1400px laptop menu now compact/right aligned; geometry and navigation checks at 1181/1280/1366/1400, 290 browser tests passed. Production Netlify READY December 19.
- PR #283 merged as 4e54d3287effa5fc4f35e56ac457cfa1250a3462: 18 public routes checked at 320/390px for horizontal clipping; 5 representative pages at 1024/1366/1600px for unobstructed menu/search, 78 new cases across two browser engines/projects; 368 total Playwright tests passed. QA-only, no user-facing source changed.
- PR #284 merged as ebe533946e58066e4285cd0c29525735277ece27: fixed three simultaneous `aria-current` menu buttons on homepage by respecting the selected hash, updated active link selection when hash changes. 370 browser tests and all five premerge CI suites passed. Production deployment verification recorded separately when Netlify reports READY.

## Operating controls

Do not publish unverified Windows installers or Control Room private data. Preserve Gravity Founding Year free digital access through October 1, 2027. No speculative charges, real pilot records, or unsafe destructive restore testing. Use one combined deployment when tests are complete.

Primary issue: https://github.com/Thomas3e123/books/issues/37
Windows gate: https://github.com/Thomas3e123/books/issues/83
Current repair history: docs/audits/gravity-master-repair-register-2026-11-15.md
