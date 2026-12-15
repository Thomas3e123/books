# Gravity pricing, navigation and count update

## Verified counts

- 400 AI prompts. The current search index contains 400 distinct numbered entries, 1–400.
- 15 digital books and workbooks. The Book Reader catalog contains 15 unique entries with existing PDF and text files. The three SOP volumes count separately.
- The current facts file already records 400 and 15. The production footer now displays these figures consistently. No PDF was edited.

## Source files changed

- `site/pricing.html` — new Founding Year pricing page and registration link.
- `site/_redirects` — /pricing route and permanent /ask-gravity redirect.
- `site/index.html` — audience, offer, primary action and navigation.
- `scripts/build-gravity-production.cjs` — shared production navigation, footer counts and catalog validation.
- `source-manifest.json` — regenerated with node scripts/update-manifest.cjs.
- `docs/audits/gravity-pricing-navigation-counts-2026-12-15.md` — this report.

## Downloadable PDFs with older prompt counts

- `site/assets/customer-resources/current/Gravity_System_Overview_v1.8_2026-10-10.pdf` describes 350 prompts as of November 2026.
- `site/assets/samples/the-complete-gravity-system-one-page-ad.pdf` advertises 350 prompts.
- The 350-prompt workbook is a historical edition. Its count remains unchanged.

## Production output affected

The shared production build inserts Start Here and Pricing into every main site navigation and adds the current counts to the footer where a footer exists. Standalone applications without the main site navigation are unchanged. The following generated HTML files receive the shared navigation update.

- `404.html` — footer count included
- `about.html` — footer count included
- `book-reader.html` — footer count included
- `books.html` — footer count included
- `contact.html` — footer count included
- `cookies.html` — footer count included
- `customer-resources.html` — footer count included
- `free-resources.html` — footer count included
- `gravity-assist.html` — footer count included
- `gravity-aware.html` — footer count included
- `gravity-document-studio.html` — footer count included
- `gravity-forms-personalizer.html` — footer count included
- `gravity-fulfillment-center.html` — footer count included
- `gravity-fulfillment-personalizer.html` — footer count included
- `gravity-handbook-creator.html` — footer count included
- `gravity-inventory-center.html` — footer count included
- `gravity-numbers-lab.html` — footer count included
- `gravity-quick-tools.html` — footer count included
- `gravity-recipe-works.html` — footer count included
- `gravity-report-guests.html` — footer count included
- `gravity-report-thanks.html` — footer count included
- `gravity-shift-lab.html` — footer count included
- `gravity-signals-manager-guide.html` — footer count included
- `gravity-sop-foundry.html` — footer count included
- `gravity-sop-library-set.html` — footer count included
- `gravity-sop-library-volume-1.html` — footer count included
- `gravity-sop-library-volume-2.html` — footer count included
- `gravity-sop-library-volume-3.html` — footer count included
- `gravity-system-field-guide.html` — footer count included
- `gravity-vs-7shifts-and-restaurantowner.html` — footer count included
- `gravity-work-study-lab.html` — footer count included
- `guest-relationship-retention-manual.html` — footer count included
- `guest-service-complaints-recovery-workbook.html` — footer count included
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
- `pilot-room-plan.html` — footer count included
- `pilot-room-tool-process-test-protocols.html` — footer count included
- `pilot-room.html`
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
- `system.html` — footer count included
- `systems-of-service.html` — footer count included
- `terms.html` — footer count included
- `testing-room.html`
- `the-owners-chair.html` — footer count included
- `toolkit.html` — footer count included
- `windows-programs.html` — footer count included

## Verification

The source manifest and production build passed locally. The generated navigation was checked for /start-here and /pricing on every main-navigation page. The generated redirect rules contain /pricing (200) and /ask-gravity to /intelligence-ai (301). Live deployment verification is recorded separately after publication.
