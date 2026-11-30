# Feature Video Pipeline (`docs/video/`)

Builds the under-2-minute feature presentation video (`docs/assets/demo-video.mp4`, **1:40.7**) with English AI narration and separate Hebrew subtitle files (`docs/assets/demo-video.he.srt` and `docs/assets/demo-video.he.vtt`), plus a clickable thumbnail (`docs/assets/demo-video-thumbnail.png`).

## What it records

1. **Title & Problem Statement (`01-intro`):** Why in-person lessons need one unified web app on every student's phone, showcasing our simulated 28-face lecture hall.
2. **Sign-In & Weekly Timetable (`02-signin`):** Signing in by email on `lesson-tabs.netlify.app`, opening the personal weekly timetable, and entering the active lesson with its three tabs (`נוכחות`, `פורום`, `מטלות`).
3. **Attendance — Local Face Detection (`03-attendance-photo`):** The lecturer uploads the 28-face simulated lecture hall photo (`app/spikes/face-tools/results/demo-class/class-photo.jpg`); OpenCV.js + YuNet counts the 28 faces in the browser and sends only the number.
4. **Attendance — Confirmations & Numbered Photo (`04-attendance-confirm`):** Students confirm attendance within 4 minutes; when 29 confirmations exceed the 28 faces, the lecturer shares the numbered class photo.
5. **Attendance — Conflict Resolution & Excel Export (`05-attendance-resolve`):** Students pick their face number, the lecturer resolves a double pick on number 3 with one tap, and downloads the right-to-left Excel attendance sheet.
6. **Lesson Forum (`06-forum`):** Real-time student questions and suggestions (including the hidden-name option) and inline lecturer replies.
7. **Quick Polls & Forms (`07-polls`):** Launching an on-the-spot poll and watching the class results chart update live.
8. **AI Lesson Summary (`08-summary`):** Uploading the 10-minute probability tutorial recording, generating a structured one-page Hebrew summary with bold key terms, formulas, and student questions, and publishing it to the class.
9. **AI Homework Review & Class Chart (`09-homework`):** Submitting a probability homework solution PDF, receiving section-by-section feedback without giving away the final answers, and filtering the class comparison chart.
10. **Closing (`10-outro`):** Live URL (`https://lesson-tabs.netlify.app`), automated CI tests on every push, and MIT license.

## Commands

Run from `docs/video/`:

```bash
npm install
npm run voice   # Generates English narration MP3s + Hebrew .srt/.vtt subtitles
npm run seed    # Creates the temporary DEMO-999 course and demo users on the live site
npm run record  # Records all 10 scenes with Playwright against the live site
npm run build   # Muxes video, English audio, and toggleable Hebrew subtitles into docs/assets/demo-video.mp4
npm run clean   # Deletes the temporary DEMO-999 course and demo users from the live site
```
