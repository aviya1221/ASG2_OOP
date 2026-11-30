# Step 11: Conclusion

<!--
LECTURER GUIDELINES: CLOSING THE PROJECT (lecture 03a, slides 2, 17)
(Hidden on GitHub, visible when editing.)

Assignment step 11: "Conclude the assignment; write down a short description
of the results." Keep it short.

Closing is the last of the five process groups (slide 2):
"Closing: accept, hand over, learn."

Closing the project (slide 17):
- Acceptance: client or advisor signs off against release criteria
- Handover: repository, README, documents, deployment notes
- Retrospective: what to keep, stop and start
- Final report: plan versus actual (scope, time, effort)

Key takeaways (slide 17):
1. The PRD fixes what and why before anyone designs how
2. PDR checks the approach; CDR checks readiness to build
3. Every gate ends with owned, dated action items
4. Track progress and risks weekly, not at the gates
5. A demo proves requirements, rehearsed and with a backup

FOR OUR PROJECT
"Plan" = the SoW (deliverables D-n, milestones, acceptance criteria) and the
SRS. "Actual" = what the demo and the test results showed.
-->

## 1. Results summary

All five features (D-1 to D-5) are built, deployed at <https://lesson-tabs.netlify.app>, and shown in the demo. No pilot was run in class, because the lecturer dropped that requirement; the full scenario was run on a personal computer with 7 synthetic students and 2 synthetic teachers. Students use only their phone's browser. 271 automatic tests (114 server, 59 client, 55 against the database, 43 in the browser) run on every push.

## 2. Plan vs. actual

| Deliverable | Planned (SoW) | Actual | Accepted? (by tests and the local run) |
|-------------|---------------|--------|-----------|
| D-1 Attendance | Students mark attendance from their phones; the teacher gets a spreadsheet | Built. Changed during the work: faces are counted, not recognised (ADR-10), and a mismatch (more confirmations than faces, or more than 5% more faces after a stricter recount) is settled by each student picking their face. Live sheet and Excel download | Yes |
| D-2 Comments and suggestions | A forum per lesson, during or after it | Built, live, with a hidden-name option | Yes |
| D-3 Polls and forms | Quick polls and multi-question forms | Built, with live result charts | Yes |
| D-4 Lesson summary | One-page summary from a recording | Built, with Gemini; published by the teacher | Yes |
| D-5 Homework review | AI review before submitting, and a class chart | Built, with section-by-section feedback and the chart | Yes |

Beyond the SoW, the admin can load a course's students from a CSV file and move a single lesson.

Time and effort: the SoW set no dates, only the deliverables. The work took 2026-11-06 to 2026-11-30, in 379 commits. The class pilot and the timed rehearsals were dropped from the assignment by the lecturer.

## 3. Demo results

See [the demo plan, section 8](10-demo-plan.md#8-results). In short: on a personal computer, every flow worked end to end with 7 synthetic students and 2 synthetic teachers, and each teacher saw only their own course. In the homework review, a student used all 3 checks, improved the score after the feedback, and the class chart updated; attendance gave 6 present and 1 absent after the teacher decided one double pick.

## 4. Retrospective

| Keep | Stop | Start |
|------|------|-------|
| Design first (SRS, use cases, EDD) before code: features fitted together with little rework | Assuming test photos match a real hall: risk R1 happened | Test with real users and devices earlier |
| A hands-on spike for each tool before choosing it | Large features in one go; smaller steps were easier to check | A tagged release before each milestone |
| Tests tied to requirements (TC to REQ), run on every push | | Vibe coding only on top of a fixed design, with tests to catch drift |

## 5. Future work

- A live pilot in a real class.
- Sign in with Google.
- Tune the 5% margin and the stricter face recount on photos of a real lecture hall.
- Moving several lessons at once (a whole week).
