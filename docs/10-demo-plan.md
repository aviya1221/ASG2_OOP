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

The demo was given as a presentation with a recorded walk-through of the live site, not as a live check-in by the class. The recording is the [feature video](assets/demo-video.mp4) (2:01), made by repeatable scripts ([docs/video/](video/)) against <https://lesson-tabs.netlify.app>.

## 1. Demo script

| Time | Part | What we show | Use case | Requirements |
|------|------|--------------|----------|--------------|
| 00:00 | Context | The problem: scattered tools, each with its own login or code. One app on every phone, with nothing to install | | |
| 01:00 | Live scenario | Sign in, the weekly timetable, and one lesson page with three tabs | UC-08 | REQ-01, REQ-04 |
| 02:00 | Live scenario | Attendance: one class photo, 4 minutes to confirm, more confirmations than faces, each student picks a number, the teacher decides a double pick, Excel sheet | UC-01 | REQ-10, REQ-11, REQ-13, REQ-14, REQ-16 |
| 04:30 | Live scenario | Forum message and an on-the-spot poll with live results | UC-02, UC-03 | REQ-20, REQ-30 |
| 05:30 | Live scenario | Lesson summary from a recording, and a homework review with the class chart | UC-04, UC-05 | REQ-41, REQ-42, REQ-50, REQ-57 |
| 07:00 | Evidence | The demo scenario results (section 8), and 271 automatic tests that run on every push | | |
| 08:00 | Lessons | Faces are counted, not recognised (ADR-10); design first paid off | | |
| 08:30 | Q&A | Questions | | |

## 2. Release

Frozen release: git tag `v1.0`, on 2026-11-30.

## 3. Demo data

A demo course with one teacher and 7 students, all made-up accounts (`*@users.lesson.invalid`), with [generated faces of people who do not exist](../app/e2e/photos/README.md). No real student data is used.

## 4. What students need

Only the link <https://lesson-tabs.netlify.app> in the phone's browser, and the email the admin added. No app and no room code.

## 5. Rehearsals log

| Date | Duration | Devices | Problems found |
|------|----------|---------|----------------|
| 2026-11-30 | 2:01 | Recorded on the live site, phone-sized screens | Slides changed too fast to read: holds made longer |
| 2026-11-30 | 2:01 | Same | Narration out of step with the screen: re-timed |

## 6. Backup plan

- The recorded video in the repository plays with no network.
- The automatic tests prove the same flows if the live site is down.
- The server sleeps on the free tier: open the site a few minutes before, because the first reply can take up to 92 s ([hosting spike](../app/spikes/hosting/results/summary.md)).

## 7. Known issues to state

- No live pilot with a real class was run; the demo uses made-up accounts.
- In a real lecture hall, face counting is less accurate than in the test photos (risk R1). So the photo only counts faces, and a mismatch is settled by each student picking their own face.
- The first time, the teacher's phone downloads about 11 MB of face-finding tools.

## 8. Results

The demo scenario, with the 7 made-up students (no real student data):

| Feature | Result |
|---------|--------|
| Attendance | 6 faces in the photo, 7 confirmed, so all 7 picked a number. 5 picked a number of their own and were present at once; 2 picked number 3, and the teacher approved one. Result: 6 present, 1 absent and flagged |
| Forum | 5 messages, 1 of them with the name hidden, and 2 teacher replies |
| Poll | 6 of the 7 students answered, and the chart updated live |
| Lesson summary | One-page summary of the recording, published to the course |
| Homework review | 4 students checked their solution, and the class chart compared them |
