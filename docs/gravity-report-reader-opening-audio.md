# Gravity Report opening audio — publisher workflow

The Reader can play two pre-generated opening clips for a published Report issue without a voice generation request. It uses the existing Thomas Butler — Gravity voice, Natural speed (0.98 in the Reader / 0.95 at the provider), and the exact fast-opening-v2 section boundaries. Cedar, Marin, non-default speeds, and remaining parts retain normal on-demand narration. No generation occurs when a customer opens an issue without a static clip.

## Before releasing a Reader update

1. After an issue is published, run `node scripts/prepare-reader-openings.cjs --report=ISSUE-SLUG` to see missing/changed clips and their estimated generation usage. No voice credits are spent by the plan.
2. Verify the report is the correct issue, then run `node scripts/prepare-reader-openings.cjs --report=ISSUE-SLUG --generate --max-clips=2`. The tool compares the reviewed source to the live published article, generates only missing clips through the approved existing Reader API, and checkpoints each successful clip. It stops on an error; do not automatically retry a generation with an uncertain result.
3. Run `node scripts/update-manifest.cjs`, `node scripts/verify-reader-openings.cjs`, and the Reader tests. Commit the updated index, content-addressed MP3 files, and source manifest together. The production build checks every indexed clip's content hash, byte count, and exact current text hash; a changed opening must be regenerated before deployment. A new issue without clips can still be published and use the normal Reader.
4. Deploy and test a fresh browser. Check that the first two parts play with no POST to the TTS service and that changing speed or voice uses the normal service.

For multiple already-published issues, run the script with no selector for the plan and use an explicit `--max-clips=N` when generating. No future/unreleased issue is eligible. The site releases issues on a schedule; preparation immediately following an issue's publication requires a publisher run/deploy until a credentialed release job is set up. Do not expose future articles through static audio before their release date.

This public opening directory must contain **published Reports only**. Protected book audio must be kept behind the existing library registration session gate, not added here or published to a public repo. The existing bounded function cache remains an optimization, not a durable audio archive across cold starts.
