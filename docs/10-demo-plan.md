# Step 10: Demo Plan (10 minutes)

<!--
LECTURER GUIDELINES: THE DEMO (lecture 03a, slides 4, 15, 16)
(Hidden on GitHub, visible when editing.)

Assignment: "Perform a demo in class" (10 minutes). "It should work in this
class, represented in a real demo."

Demo gate (slide 4): "Demo and acceptance: does it meet the requirements?"

"The demo: prove the requirements, live." Structure (slide 15):
- Context: problem, users and goals in two minutes
- Live scenario: walk real use cases end to end
- Evidence: results against requirements and tests
- Lessons: what worked, what you would change
- Q&A: leave time and answer honestly

Lecturer's example demo script (12 minutes):
  00:00  Problem and users          slides
  02:00  UC-01 Register member      REQ-03, REQ-04
  04:00  UC-03 Borrow a book        REQ-12 (live)
  07:00  UC-04 Renew online         REQ-13 (phone)
  09:00  Results: 46/48 tests pass, p95 0.4 s
  11:00  Lessons learned, then questions

Golden rule: demo the requirements, not the code. Every minute should map to
a requirement or a result.

Demo-day checklist (slide 16):
Prepare
- Freeze a tagged release days before
- Rehearse twice, with a timer
- Seed realistic demo data
- Record a backup video
- Have plan B for network and hardware
On the day
- Arrive early; test projector and network
- Enlarge fonts and zoom in
- Say what the audience should notice
- Tie each step to a requirement
- Keep to time; leave room for questions
Avoid
- Last-minute merges or live coding
- Showing every feature
- Debugging in front of the audience
- Hiding known issues: state them
- Reading from slides

FOR OUR PROJECT
Our slot is 10 minutes, so scale the example down. The class itself is the
live scenario: students check in from their own phones.
-->

**No pilot was run in class, because the lecturer dropped that requirement.** The demo was given as a presentation. The flows were shown in a recorded walk-through of the live site, the [feature video](assets/demo-video.mp4) (2:01), made by repeatable scripts ([docs/video/](video/)) against <https://lesson-tabs.netlify.app>. In addition, the whole scenario was run on a personal computer, on the local copy of the system, with 7 synthetic students and 2 synthetic teachers. Its results are in section 8.

## 1. Demo script

| Time | Part | What we show | Use case | Requirements |
|------|------|--------------|----------|--------------|
| 00:00 | Context | The problem: scattered tools, each with its own login or code. One app on every phone, with nothing to install | | |
| 01:00 | Live scenario | Sign in, the weekly timetable, and one lesson page with three tabs | UC-08 | REQ-01, REQ-04 |
| 02:00 | Live scenario | Attendance: one class photo, 4 minutes to confirm, more confirmations than faces, each student picks a number, the teacher decides a double pick, Excel sheet | UC-01 | REQ-10, REQ-11, REQ-13, REQ-14, REQ-16 |
| 04:30 | Live scenario | Forum message and an on-the-spot poll with live results | UC-02, UC-03 | REQ-20, REQ-30 |
| 05:30 | Live scenario | Lesson summary from a recording, and a homework review with the class chart | UC-04, UC-05 | REQ-41, REQ-42, REQ-50, REQ-57 |
| 07:00 | Evidence | The results of the local run with synthetic users (section 8), and 271 automatic tests that run on every push | | |
| 08:00 | Lessons | Faces are counted, not recognised (ADR-10); design first paid off | | |
| 08:30 | Q&A | Questions | | |

## 2. Release

Frozen release: git tag `v1.0`, on 2026-11-30. Only documents changed after it.

## 3. Demo data

Two demo courses, each with its own teacher and the same 7 students, all synthetic accounts (`*@users.lesson.invalid`), created by `npm run db:users` on the local copy, with [generated faces of people who do not exist](../app/e2e/photos/README.md). No real student data is used.

## 4. What students need

Only the link <https://lesson-tabs.netlify.app> in the phone's browser, and the email the admin added. No app and no room code.

## 5. Rehearsals log

| Date | Duration | Devices | Problems found |
|------|----------|---------|----------------|
| 2026-11-30 | Full scenario, by hand | Personal computer, local copy, synthetic users, phone-sized browser windows | None that stopped the flow |
| 2026-11-30 | Attendance, forum and poll, scripted | Personal computer, local copy, 7 synthetic students and 2 synthetic teachers ([demo-run.local.ts](../app/server/test-integration/demo-run.local.ts)) | None; the results are in section 8 |
| 2026-11-30 | 2:01 | Recording of the live site, phone-sized screens | Slides changed too fast to read: holds made longer |
| 2026-11-30 | 2:01 | Same | Narration out of step with the screen: re-timed |

## 6. Backup plan

- The recorded video in the repository plays with no network.
- The automatic tests prove the same flows if the live site is down.
- The server sleeps on the free tier: open the site a few minutes before, because the first reply can take up to 92 s ([hosting spike](../app/spikes/hosting/results/summary.md)).

## 7. Known issues to state

- The class pilot was dropped by the lecturer, so the product was run on a personal computer with synthetic users, and not with real students, real phones or a real lecture hall.
- In a real lecture hall, face counting is less accurate than in the test photos (risk R1). So the photo only counts faces, and a mismatch is settled by each student picking their own face.
- The first time, the teacher's phone downloads about 11 MB of face-finding tools.

## 8. Results

The run on a personal computer, with 7 synthetic students and 2 synthetic teachers (no real student data, and not a class pilot). Attendance, forum and poll were also run by the script [demo-run.local.ts](../app/server/test-integration/demo-run.local.ts), which gave the numbers below:

| Feature | Result |
|---------|--------|
| Attendance | 6 faces in the photo, 7 confirmed, so all 7 picked a number. 5 picked a number of their own and were present at once; 2 picked number 3, and the teacher approved one. Result: 6 present, 1 absent and flagged |
| Forum | 5 student messages, 1 of them with the name hidden, and 2 teacher replies |
| Poll (by the second teacher, in their own course) | 6 of the 7 students answered: 4 chose the first answer and 2 the second |
| Separation of teachers | Each teacher saw only their own course: the second teacher could not read the first teacher's sheet, and the first could not read the second's poll answers |
| Lesson summary | Run by hand on the live site, in the data structures course: a 10-minute recording of a probability tutorial gave an organised one-page summary, "Probability space and disjoint sets", with definitions, a worked exercise and the students' questions ([screenshot](assets/lesson-summary-probability.png)) |
| Homework review | Run by hand: a student used all 3 checks of a homework (REQ-56), improved the solution after each feedback, and the score went up. The class chart updated to the new score (REQ-57). Screenshots, taken from the recording of the live site with made-up users: [the student's report](assets/homework-report-student.png) after the first of 3 checks (overall 76, a score per question, and for each section what meets the requirements, what is missing and a direction), and [the class chart](assets/homework-class-chart.png) that the teacher sees |
