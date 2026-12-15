# Gravity pricing, navigation and count update

## Final corrections following the initial audit

The two PDFs listed below were subsequently corrected and verified after permission to update them. The overview on page 6 and the ad in both locations now say 400. The downloadable historical workbook editions remain unchanged. The cover gallery label in `site/free-resources.html` now identifies selected covers from the 15-book catalog. The pricing page follows Support on future pricing and lists 15 books. The release workflow verifies both pages and both PDF copies.

## Verified counts

- 400 AI prompts. The current search index contains 400 distinct numbered entries, 1–400.
- 15 digital books and workbooks. The Book Reader catalog contains 15 unique entries with existing PDF and text files. The three SOP volumes count separately.
- The current facts file already records 400 and 15. The production footer now displays these figures consistently. No PDF was edited.


## Rendered menu follow-up

- `site/assets/js/site.js` restores Start Here and Pricing when the browser reconstructs the menu.
- `site/free-resources.html` corrects 13 to 15 and links to the Reader catalog.
- `tests/browser/public-navigation-edge.spec.cjs` checks both links in the nine-item menu.
- The candidate builder versions the menu script to avoid stale browser copies. The release workflow checks both browser links.

## Source files changed

- `site/pricing.html` — Founding Year pricing page and registration link.
- `site/_redirects` — /pricing route and permanent /ask-gravity redirect.
- `site/index.html` — audience, offer, primary action and navigation.
- `site/sitemap.xml` — added pricing URL.
- `scripts/build-gravity-production.cjs` — shared production navigation, footer counts and catalog validation.
- `scripts/prepare-gravity-production-candidate.cjs` — adds links and current footer counts to the release candidate.
- `scripts/gravity-navigation-consistency.cjs` — adds Pricing to the fallback site menu.
- `.github/workflows/gravity-public-launch-approved-2026-10-27.yml` — checks the pricing page, redirect and navigation before release and verifies live routes after release.
- `scripts/verify-gravity-preview.cjs` — audits the generated candidate menus.
- `source-manifest.json` — regenerated with node scripts/update-manifest.cjs.
- `docs/audits/gravity-pricing-navigation-counts-2026-12-15.md` — this report.

## Downloadable PDFs with older prompt counts

- `site/assets/customer-resources/current/Gravity_System_Overview_v1.8_2026-10-10.pdf` describes 350 prompts as of November 2026.
- `site/assets/samples/the-complete-gravity-system-one-page-ad.pdf` advertises 350 prompts.
- The 350-prompt workbook is a historical edition. Its count remains unchanged.

## Release candidate navigation

The release candidate adds Start Here and Pricing to the main navigation, utility menus and editorial section navigation. The current counts are 15 digital books and workbooks and 400 AI prompts. The following generated HTML files contain a navigation update or verified links. Footer counts are included where the source has the main site navigation and a footer.

- `404.html` — footer count included
- `about.html` — footer count included
- `apps/inventory-center/index.html`
- `apps/sop-foundry/access.html`
- `apps/sop-foundry/assistant.html`
- `apps/sop-foundry/desktop-settings.html`
- `apps/sop-foundry/employee-access.html`
- `apps/sop-foundry/employee-app.html`
- `apps/sop-foundry/employee-connection.html`
- `apps/sop-foundry/help.html`
- `apps/sop-foundry/history.html`
- `apps/sop-foundry/import-export.html`
- `apps/sop-foundry/manager-inbox.html`
- `apps/sop-foundry/poster-studio.html`
- `apps/sop-foundry/room-settings.html`
- `apps/sop-foundry/signal-interpretation-map.html`
- `apps/sop-foundry/signals.html`
- `apps/sop-foundry/staff-message.html`
- `apps/sop-foundry/staff-posters.html`
- `apps/sop-foundry/staff-recipes.html`
- `apps/sop-foundry/staff-sops.html`
- `apps/sop-foundry/training-records.html`
- `apps/sop-foundry/training.html`
- `apps/sop-foundry/workroom.html`
- `assets/downloads/GRAVITY_RECIPE_WORKS_OFFLINE_2026-09-19.html`
- `assets/downloads/windows/manuals/current/Gravity_Inventory_Center_Windows_User_Manual.html`
- `assets/downloads/windows/manuals/current/Gravity_SOP_Foundry_Windows_User_Manual.html`
- `assets/downloads/windows/manuals/current/Gravity_Shift_Lab_Windows_User_Manual.html`
- `assets/downloads/windows/manuals/current/Gravity_Work_Study_Lab_Windows_User_Manual.html`
- `assets/system-previews/grv-fm-offline-workspace.html`
- `book-reader.html` — footer count included
- `books.html` — footer count included
- `contact.html` — footer count included
- `control-room/index.html`
- `cookies.html` — footer count included
- `customer-resources.html` — footer count included
- `facilities-house-pilot.html`
- `free-resources.html` — footer count included
- `gravity-assist.html` — footer count included
- `gravity-aware.html` — footer count included
- `gravity-cloud-vault.html`
- `gravity-document-studio.html` — footer count included
- `gravity-forms-personalizer.html` — footer count included
- `gravity-fulfillment-center.html` — footer count included
- `gravity-fulfillment-personalizer.html` — footer count included
- `gravity-handbook-creator.html` — footer count included
- `gravity-inventory-center.html` — footer count included
- `gravity-numbers-lab.html` — footer count included
- `gravity-quick-tools.html` — footer count included
- `gravity-recipe-works.html` — footer count included
- `gravity-report-confirmed.html`
- `gravity-report-guests.html` — footer count included
- `gravity-report-thanks.html` — footer count included
- `gravity-report.html`
- `gravity-shift-lab.html` — footer count included
- `gravity-signals-manager-guide.html` — footer count included
- `gravity-sop-foundry.html` — footer count included
- `gravity-sop-library-set.html` — footer count included
- `gravity-sop-library-volume-1-web.html`
- `gravity-sop-library-volume-1.html` — footer count included
- `gravity-sop-library-volume-2-web.html`
- `gravity-sop-library-volume-2.html` — footer count included
- `gravity-sop-library-volume-3-web.html`
- `gravity-sop-library-volume-3.html` — footer count included
- `gravity-system-field-guide.html` — footer count included
- `gravity-vs-7shifts-and-restaurantowner.html` — footer count included
- `gravity-work-study-lab.html` — footer count included
- `grv-fm-pm-house/index.html`
- `guest-relationship-retention-manual.html` — footer count included
- `guest-service-complaints-recovery-workbook.html` — footer count included
- `handbook-app-privacy.html`
- `handbook-creator/index.html`
- `help-center.html` — footer count included
- `hiring-interviewing-employee-retention-tracker.html` — footer count included
- `improvement-plans.html` — footer count included
- `index.html` — footer count included
- `installation-improvement.html` — footer count included
- `intelligence-ai.html` — footer count included
- `knowledge-center.html` — footer count included
- `manager-readiness-leadership-development.html` — footer count included
- `operating-systems.html` — footer count included
- `owner-gm-governance-agreement-pack.html` — footer count included
- `performance-profitability-manual.html` — footer count included
- `pilot-room-manager.html`
- `pilot-room-plan.html` — footer count included
- `pilot-room-tool-process-test-protocols.html` — footer count included
- `pilot-room.html`
- `pilot-systems/system-16.html`
- `pilot-systems/system-17.html`
- `pilot-systems/system-18.html`
- `pilot-systems/system-19.html`
- `pricing.html` — footer count included
- `privacy.html` — footer count included
- `qr-code-generator.html` — footer count included
- `quiet-gravity.html` — footer count included
- `refund.html` — footer count included
- `register.html` — footer count included
- `registration-thanks.html` — footer count included
- `releases.html` — footer count included
- `restaurant-ai-prompt-search.html` — footer count included
- `restaurant-bar-beverage-inventory-ordering.html` — footer count included
- `restaurant-bar-beverage-pour-cost-control.html` — footer count included
- `restaurant-cleaning-checklist.html` — footer count included
- `restaurant-closing-checklist.html` — footer count included
- `restaurant-corrective-action-record.html` — footer count included
- `restaurant-daily-prep-sheet.html` — footer count included
- `restaurant-employee-onboarding-checklist.html` — footer count included
- `restaurant-employee-schedule-publishing-guide.html` — footer count included
- `restaurant-employee-training-acknowledgment-qualification-guide.html` — footer count included
- `restaurant-employee-training-checklist.html` — footer count included
- `restaurant-employee-training-sop-tracker.html` — footer count included
- `restaurant-equipment-maintenance-log.html` — footer count included
- `restaurant-existing-sop-library-import-guide.html`
- `restaurant-food-cost-calculator.html` — footer count included
- `restaurant-food-cost-control.html` — footer count included
- `restaurant-food-cost-percentage-formula.html` — footer count included
- `restaurant-food-cost-variance.html` — footer count included
- `restaurant-food-cost-waste-inventory-control.html` — footer count included
- `restaurant-guest-complaint-recovery.html` — footer count included
- `restaurant-inventory-barcode-local-purchasing-guide.html` — footer count included
- `restaurant-inventory-count-variance-backup-guide.html` — footer count included
- `restaurant-inventory-par-worksheet.html` — footer count included
- `restaurant-inventory-setup-workflow-guide.html` — footer count included
- `restaurant-inventory-waste-control.html` — footer count included
- `restaurant-kitchen-closing-checklist.html` — footer count included
- `restaurant-kitchen-opening-checklist.html` — footer count included
- `restaurant-labor-control-scheduling-planner.html` — footer count included
- `restaurant-labor-cost-calculator.html` — footer count included
- `restaurant-labor-cost-control.html` — footer count included
- `restaurant-labor-cost-percentage-formula.html` — footer count included
- `restaurant-line-check-checklist.html` — footer count included
- `restaurant-management-forms-checklists.html` — footer count included
- `restaurant-manager-checklist.html` — footer count included
- `restaurant-manager-interview-questions.html` — footer count included
- `restaurant-manager-log-shift-handoff.html` — footer count included
- `restaurant-manager-training-program.html` — footer count included
- `restaurant-opening-checklist.html` — footer count included
- `restaurant-operational-poster-qr-guide.html` — footer count included
- `restaurant-portion-control-food-cost.html` — footer count included
- `restaurant-pre-shift-checklist.html` — footer count included
- `restaurant-pre-shift-meeting-checklist.html` — footer count included
- `restaurant-receiving-food-cost-control.html` — footer count included
- `restaurant-recipe-costing-guide.html` — footer count included
- `restaurant-sales-forecasting.html` — footer count included
- `restaurant-schedule-validation-conflict-overtime-guide.html` — footer count included
- `restaurant-server-side-work-checklist.html` — footer count included
- `restaurant-server-training-checklist.html` — footer count included
- `restaurant-shift-handoff-checklist.html` — footer count included
- `restaurant-shift-manager-checklist.html` — footer count included
- `restaurant-sop-revision-control-guide.html` — footer count included
- `restaurant-sop-station-operations-builder.html` — footer count included
- `restaurant-sop-template-guide.html` — footer count included
- `restaurant-sop-training-retraining-guide.html` — footer count included
- `restaurant-staff-scheduling-guide.html` — footer count included
- `restaurant-station-training-checklist.html` — footer count included
- `restaurant-training-matrix-guide.html` — footer count included
- `restaurant-training-sign-off-checklist.html` — footer count included
- `restaurant-waste-spill-comp-log.html` — footer count included
- `restaurant-weekly-business-review.html` — footer count included
- `review-thanks.html` — footer count included
- `review.html` — footer count included
- `sales-intelligence-forecasting.html` — footer count included
- `standards-intelligence-manual.html` — footer count included
- `standards-library.html` — footer count included
- `standards.html` — footer count included
- `start-here.html` — footer count included
- `support.html` — footer count included
- `system-tours.html` — footer count included
- `system-workspaces/grv-c/index.html`
- `system-workspaces/grv-f/index.html`
- `system-workspaces/grv-fs/index.html`
- `system-workspaces/grv-g/index.html`
- `system-workspaces/grv-hr/index.html`
- `system-workspaces/grv-i/index.html`
- `system-workspaces/grv-iv/index.html`
- `system-workspaces/grv-lp/index.html`
- `system-workspaces/grv-m/index.html`
- `system-workspaces/grv-p/index.html`
- `system-workspaces/grv-r/index.html`
- `system-workspaces/grv-rc/index.html`
- `system-workspaces/grv-sf/index.html`
- `system-workspaces/grv-t/index.html`
- `system-workspaces/index.html`
- `system.html` — footer count included
- `systems-of-service.html` — footer count included
- `terms.html` — footer count included
- `testing-room-manager.html`
- `testing-room.html`
- `the-owners-chair.html` — footer count included
- `toolkit.html` — footer count included
- `windows-programs.html` — footer count included

## Verification

The source manifest and release candidate build passed locally. All generated navigation blocks were checked for /start-here and /pricing. The generated redirect rules contain /pricing (200) and /ask-gravity to /intelligence-ai (301). Live verification requires the production release to finish.
