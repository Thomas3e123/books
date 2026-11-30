# SOP Foundry Short Lesson Workflow

Status: implemented on an isolated branch; not deployed to production
Branch: feature/sop-short-lessons-experiment
Production impact: none

## Purpose

Give a manager a fast way to turn a current, approved SOP into a short employee lesson inside Gravity SOP Foundry. The lesson reinforces the controlled procedure; it does not replace the SOP, manager judgment, or hands-on verification.

## Implemented in the isolated branch

- Approved SOPs can generate an editable lesson draft using only the SOP’s current purpose, steps, checks, corrective action, and safety text. Missing source fields are flagged; the draft does not fill them in.
- A manager can save the draft and separately approve it with a named approver.
- Employee publishing filters out drafts and any lesson whose source revision does not match the SOP revision.
- The Employee App uses the approved matching lesson before the existing knowledge check. Without a current approved lesson, employees keep the existing SOP-based training flow.
- Lesson drafts replaced by a regenerated draft are retained in the manager’s lesson history. Existing training records remain separate.

This first implementation is a controlled source-to-lesson workflow, not an AI writer, video generator, or new training-record system.

## Proposed manager workflow

1. Open a saved, approved SOP revision and choose **Create short lesson**.
2. Foundry drafts a lesson from that exact revision and displays the SOP ID, revision, and effective date as its source.
3. The draft includes one learning objective, a short explanation of the critical steps, a brief knowledge check, and—when the procedure requires performance—a trainer demonstration and observed-practice checklist.
4. The manager reviews and edits the draft. Any missing, conflicting, or unclear source details are flagged for resolution; the lesson generator must not invent policy or operating steps.
5. The manager chooses whether to publish the lesson with the SOP, assign it for guided review, or require the existing review + knowledge check + manager sign-off path.
6. Employees complete the lesson through the existing employee experience. A viewed lesson or passed quiz is recorded separately from hands-on sign-off.
7. When the source SOP is revised, Foundry marks the linked lesson as needing review. The manager decides whether to revise the lesson and whether retraining is required.

## Lesson format

- One plain-language objective.
- Short, mobile-readable sections that preserve the SOP's sequence and warnings.
- A small set of comprehension questions drawn only from the source procedure.
- A trainer demonstration checklist and observed-practice sign-off when hands-on skill is part of the SOP.
- Source SOP identifier, revision, approval date, and lesson revision.
- A clear route to open the full SOP at any time.

## Controls and records

- Only a manager can approve and publish a generated lesson.
- A lesson is tied to one approved SOP revision. It cannot silently follow edits to a draft.
- Records distinguish assignment, lesson completion, knowledge-check result, and trainer/manager sign-off.
- Reading, acknowledgment, or quiz completion alone never certifies task skill or grants work permission.
- Previous lesson and training records remain available after a revision.
- Any manager-facing pattern is an indicator for review, not a conclusion about an employee.

## First release boundary

Build the text lesson workflow first using the existing Foundry and hosted Employee Connection. Keep the current SOP editor, approval controls, employee library, and training records intact. Do not add automatic audio/video generation, public leaderboards, employee scoring, payroll/scheduling connections, or automatic task certification in the first release.

## Completion checks before production

- Draft generation cites the exact SOP revision and introduces no unsupported instruction.
- A manager can correct, approve, publish, and withdraw a lesson without changing the SOP.
- Employees can open the full SOP from the lesson.
- Completion, quiz result, and hands-on sign-off appear as separate records.
- Revising an SOP flags linked lessons for manager review without rewriting or republishing them automatically.
- Existing Foundry publishing, employee access, training records, and rollback path still work.
- Production deployment waits until the isolated version is reviewed and approved.
