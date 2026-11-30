# Web-based Teaching Tool

<!--
LECTURER GUIDELINES: README (lecture 02a, slides 3, 20)
(Hidden on GitHub, visible when editing.)

"README: the front door of the repository."
Answers: How do I install, run, contribute?
Written by: maintainers. Read by: new developers, users.
When: from the first commit.
Cheat sheet: how to install, run and contribute in minutes.

What goes in a README:
1. What it is, in one sentence
2. Quick start: install and run
3. Usage example
4. Configuration and environment
5. How to run the tests
6. Project structure
7. How to contribute
8. License and contact

Lecturer's example:
  # LibraryHub
  Loan and catalogue system for small libraries.
  ## Quick start
  git clone https://github.com/org/libraryhub
  cd libraryhub && docker compose up
  open http://localhost:8080
  ## Tests
  npm test
  ## Docs
  SRS, SDD and API reference: see /docs
  ## License
  MIT

FOR OUR PROJECT
The assignment's step 1 also puts the problem definition and the scope here.
Sections 2-5 are filled in step 9, once the app exists.
-->

A general system for managing in-person lessons, where everything a lesson needs (attendance, polls, comments, video summaries and homework reviews) sits under the lesson and opens from a supporting web app on every student's phone.

**Approach:** design first, and reuse existing open-source code wherever we can.

## Feature overview video (2:01)

[![Watch the 2:01 feature overview video](docs/assets/demo-video-thumbnail.png)](docs/assets/demo-video.mp4)

**[Watch the video (`docs/assets/demo-video.mp4`, 2:01)](docs/assets/demo-video.mp4)** — English narration with a toggleable Hebrew subtitle track embedded in the MP4, plus standalone Hebrew subtitle files ([`.srt`](docs/assets/demo-video.he.srt) · [`.vtt`](docs/assets/demo-video.he.vtt)) and the repeatable recording scripts in [`docs/video/`](docs/video/).

## Problem statement

In-person lessons run on scattered tools, each with its own login or room code. Teachers need one simple app, ready for AI features, that supports real learning in class.

## Features

1. **Attendance (main feature):** students mark their attendance in class automatically. The lecturer gets an online/offline spreadsheet with the details.
2. **Comments & suggestions:** students can comment and raise suggestions, in real time or offline.
3. **Polls:** lecturers can create quick (KISS) on-the-spot polls about the current material.
4. **Video summary:** lecturers can get an ML summary of their recorded class video (Zoom, Meet, Google Classroom).
5. **Homework review:** students and teachers can get a deep LLM review of their homework, including comparisons to other students' work.

## Product requirements

1. The product is presented in a 10-minute demo. (The lecturer later dropped the requirement for a pilot in a live class.)
2. KISS: students use the app in their phone's browser, with nothing to install.

## Constraints

- No integration with Moodle, Zoom or personal-information systems.
- Design only what can actually be implemented.
- Reuse existing code where possible instead of writing everything from scratch.

## Scope

**Built and running:**

- Sign-in by email, and an admin who builds the courses and the weekly timetable.
- All five features, none of them design-only: attendance, the forum (comments, suggestions, polls and forms), the lesson summary and the homework review, each under its lesson.

**Out of scope:** links to Moodle, Zoom or systems with personal information, an app to install from a store, and recognising each student by face ([ADR-10](docs/02-tools-report.md#adr-10-attendance-by-confirmation-checked-against-a-face-count)).

## Quick start

**Use it:** open <https://lesson-tabs.netlify.app> on a phone. The first time, type the email the admin added and choose a password.

**Run it on a computer** (Node.js 22 and Docker):

```bash
git clone https://github.com/aviya1221/ASG2_OOP.git
cd ASG2_OOP/app
npm install
npm --prefix server install
npm --prefix client install
npm run db:start                          # the database, in Docker
npm run db:users                          # made-up accounts
cp client/.env.example client/.env.local  # then add the public key from: npx supabase status
npm --prefix client run dev               # opens on http://localhost:5173
```

Sign in as `300000001@users.lesson.invalid` (a student) with the password `local-test-password`. Attendance, the lesson summary and the homework review also need the server: see [app/README.md](app/README.md#run-locally).

## Usage example

Attendance in one lesson:

1. The teacher opens the lesson from the weekly timetable, and in the attendance tab takes one photo of the class. The phone counts the faces and sends only the number.
2. For the next 4 minutes, every student of the course sees the button "I was in the lesson" and taps it.
3. When the 4 minutes end, if the confirmations match the faces (no more confirmations than faces, and at most 5% more faces than confirmations), every student who confirmed is present. With too many faces, the phone first counts them again more strictly, in case something else was counted as a face. If they still do not match, the teacher shares the photo with a number on every face, and each of those students picks their own number. A number that only one student picked counts at once, and when two students pick the same number, the teacher decides.
4. The teacher sees the sheet fill in live, can change any student's attendance, and downloads it as an Excel file.

<img src="docs/assets/attendance-same-number.png" width="560" alt="Two phone screens. Right: a student picks number 3 in the numbered class photo. Left: the teacher sees that 13 students confirmed but the photo has 12 faces, and that two students picked number 3, with buttons to approve or reject each pick.">

_13 students confirmed, but the photo has 12 faces. Right: a student picks number 3. Left: the teacher sees that two students picked number 3, and decides. All the users are made up, and the faces are [generated pictures of people who do not exist](app/e2e/photos/README.md)._

## Configuration and environment

Before running on a computer, copy the two example settings files, `app/client/.env.example` and `app/server/.env.example`, and fill in the keys. Secret keys, such as the Gemini key, stay only on the server and never go to GitHub. The full list: [app/README.md](app/README.md#settings-environment-variables).

## Running the tests

The automatic tests check that the code still works. Each group runs with one command in `app/`, and GitHub runs them all on every push. The commands: [app/README.md](app/README.md#tests).

## Repository structure

| Document | Location |
|----------|----------|
| Problem and scope | `README.md` (this file) |
| Technical tools report | [docs/02-tools-report.md](docs/02-tools-report.md) |
| Statement of Work (SoW) | [docs/03-SoW.md](docs/03-SoW.md) |
| Software Requirements Spec (SRS) | [docs/04-SRS.md](docs/04-SRS.md) |
| Use cases / client stories | [docs/05-use-cases.md](docs/05-use-cases.md) |
| Main software components (SDD) | [docs/06-SDD.md](docs/06-SDD.md) |
| Class and sequence diagrams (EDD) | [docs/07-EDD/](docs/07-EDD/) |
| Testing strategy (STP / STD) | [docs/08-STP-STD.md](docs/08-STP-STD.md) |
| Web app | [app/](app/) |
| Demo plan | [docs/10-demo-plan.md](docs/10-demo-plan.md) |
| Project closure | [docs/11-conclusion.md](docs/11-conclusion.md) |

Images and screenshots go in [docs/assets/](docs/assets/).
How the documents connect: [docs/README.md](docs/README.md).

## How to contribute

See the commit rules in [TODO.md](TODO.md#commit-rules): small commits, one task per commit, and every team member commits from their own account.

## Project progress

See [TODO.md](TODO.md) for the roadmap.

## License and contact

[MIT](LICENSE).

Contact: questions and bug reports go to the repository's [GitHub issues](https://github.com/aviya1221/ASG2_OOP/issues).
