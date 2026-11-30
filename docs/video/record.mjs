/**
 * Records the 10 scenes of the feature video against the live deployed site (https://lesson-tabs.netlify.app)
 * using the seeded demo course, the 28-face simulated lecture hall photo, the 10-minute probability tutorial
 * video, and the probability homework PDFs.
 *
 * All presentation chrome, titles, badges, and slide text are in clean, formal, modern English (LTR),
 * while the live mobile app inside the phone frames remains in its native Hebrew UI.
 *
 * Each scene is recorded as a 1920x1080 video of exact duration matching `source/audio/manifest.json`
 * by capturing frames at 12 fps and encoding with ffmpeg.
 *
 * Usage:
 *   node --env-file=../../app/.env.render record.mjs
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createClient } from "@supabase/supabase-js";
import ffmpegPath from "ffmpeg-static";
import { chromium } from "playwright";

const __dirname = dirname(fileURLToPath(import.meta.url));
const STATE_PATH = join(__dirname, "source", "seed-state.json");
const MANIFEST_PATH = join(__dirname, "source", "audio", "manifest.json");
const CLIPS_DIR = join(__dirname, "source", "clips");
const FRAMES_DIR = join(__dirname, "source", "frames");
const SITE_URL = process.env.WEB_ORIGIN || "https://lesson-tabs.netlify.app";
const FPS = 12;

mkdirSync(CLIPS_DIR, { recursive: true });
mkdirSync(FRAMES_DIR, { recursive: true });

const state = JSON.parse(readFileSync(STATE_PATH, "utf8"));
const manifest = JSON.parse(readFileSync(MANIFEST_PATH, "utf8"));
const sceneMap = new Map(manifest.scenes.map((s) => [s.id, s]));

const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const CLASS_PHOTO_PATH = join(__dirname, "../../app/spikes/face-tools/results/demo-class/class-photo.jpg");
const MATCHED_PHOTO_PATH = join(__dirname, "../../app/spikes/face-tools/results/demo-class/matched-photo.png");
const LESSON_VIDEO_PATH = join(__dirname, "source", "lesson.mp4");
const HW_PARTIAL_PDF = join(__dirname, "../../app/spikes/homework-review/pdf/probability/partial.pdf");

const SUMMARY_MARKDOWN = `# מרחב מדגם, מאורעות והסתברות מותנית

התרגול עסק בבניית מרחב מדגם עבור ניסויים רב־שלביים, בחישוב הסתברויות של איחוד וחיתוך מאורעות, ובהגדרת הסתברות מותנית וצמצום מרחב המדגם.

## מרחב המדגם ומאורעות

- **מרחב המדגם** \`Ω\` הוא קבוצת כל התוצאות האפשריות של הניסוי. בהטלת שתי קוביות הוגנות קיימים זוגות סדורים וגודל המרחב הוא \`|Ω| = 36\`.
- **מאורע** הוא תת־קבוצה של מרחב המדגם. במרחב סימטרי שווה־הסתברות מתקיים \`P(A) = |A| / |Ω|\`.
- **עקרון ההכלה וההדחה** לשני מאורעות: \`P(A ∪ B) = P(A) + P(B) - P(A ∩ B)\`.

## הסתברות מותנית ודגימה ללא החזרה

- **הסתברות מותנית** של מאורע \`A\` בהינתן שהתרחש \`B\` מוגדרת על ידי \`P(A | B) = P(A ∩ B) / P(B)\` כאשר \`P(B) > 0\`.
- **צמצום מרחב המדגם**: כאשר ידוע שהתוצאה הראשונה זוגית, המרחב מצטמצם ל־18 זוגות בלבד ומתוכם מונים את התוצאות הרצויות.
- **כפל הסתברויות** בדגימה ללא החזרה מכד: \`P(A ∩ B) = P(A) · P(B | A)\`, ולכן המכנה קטן ב־1 בהוצאה השנייה.

## שאלות מהשיעור

- **מתי מחלקים בגודל מרחב המדגם המקורי ומתי במרחב המצומצם?** כאשר נתון שהמאורע המתנה התרחש, המכנה הוא ההסתברות (או מספר האפשרויות) של התנאי בלבד ולא של כל המרחב \`Ω\`.
- **האם הסדר חשוב כשמוציאים שני כדורים בבת אחת?** מבחינה הסתברותית הוצאה בבת אחת שקולה להוצאה בזה אחר זה ללא החזרה, בתנאי ששומרים על עקביות בהגדרת מרחב המדגם.
- **איך מזהים אי־תלות בין מאורעות?** שני מאורעות הם בלתי־תלויים אם ורק אם \`P(A ∩ B) = P(A) · P(B)\`, או באופן שקול \`P(A | B) = P(A)\`.`;

function launchBrowser() {
  const candidates = [
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  ];
  const executablePath = candidates.find(existsSync);
  return chromium.launch({
    executablePath,
    headless: true,
    args: ["--ignore-gpu-blocklist", "--enable-gpu", "--use-angle=d3d11", "--font-render-hinting=none"],
  });
}

/**
 * Helper that records a stage page (1920x1080) over `durationSec` seconds while an async choreography
 * function runs concurrently, then encodes the frames into an H.264 MP4 clip of exact duration.
 */
async function recordStageScene(browser, sceneId, stageHtml, choreographyFn) {
  const scene = sceneMap.get(sceneId);
  if (!scene) throw new Error(`Missing scene ${sceneId} in manifest`);
  const durationSec = scene.totalSec;
  const totalFrames = Math.max(1, Math.round(durationSec * FPS));
  const sceneFramesDir = join(FRAMES_DIR, sceneId);
  rmSync(sceneFramesDir, { recursive: true, force: true });
  mkdirSync(sceneFramesDir, { recursive: true });

  const context = await browser.newContext({
    viewport: { width: 1920, height: 1080 },
    deviceScaleFactor: 1,
    locale: "en-US",
  });
  const stagePage = await context.newPage();
  await stagePage.setContent(stageHtml, { waitUntil: "domcontentloaded" });

  let actionError = null;
  const startTime = Date.now();

  const actionPromise = (async () => {
    try {
      await choreographyFn(stagePage, context, durationSec);
    } catch (err) {
      actionError = err;
      console.error(`Error in choreography for ${sceneId}:`, err);
    }
  })();

  for (let f = 0; f < totalFrames; f++) {
    const targetMs = (f / FPS) * 1000;
    const elapsed = Date.now() - startTime;
    if (targetMs > elapsed) {
      await new Promise((r) => setTimeout(r, targetMs - elapsed));
    }
    const framePath = join(sceneFramesDir, `frame-${String(f).padStart(5, "0")}.jpg`);
    await stagePage.screenshot({ path: framePath, type: "jpeg", quality: 92 });
  }

  await actionPromise;
  if (actionError) throw actionError;

  if (sceneId === "01-intro") {
    const thumbPath = join(__dirname, "../assets/demo-video-thumbnail.png");
    await stagePage.screenshot({ path: thumbPath, type: "png" });
  }

  await context.close();

  const outMp4 = join(CLIPS_DIR, `${sceneId}.mp4`);
  execFileSync(
    ffmpegPath,
    [
      "-y",
      "-framerate",
      String(FPS),
      "-i",
      join(sceneFramesDir, "frame-%05d.jpg"),
      "-t",
      String(durationSec),
      "-c:v",
      "libx264",
      "-preset",
      "fast",
      "-crf",
      "19",
      "-pix_fmt",
      "yuv420p",
      "-r",
      "30",
      outMp4,
    ],
    { stdio: "ignore" },
  );
  rmSync(sceneFramesDir, { recursive: true, force: true });
  console.log(`Recorded ${sceneId}.mp4 (${durationSec}s)`);
}

function stageTemplate({
  stepTag,
  title,
  subtitle,
  metaRight = "Lesson Tabs · Product Overview",
  phones = 1,
  leftLabel = "",
  leftRole = "",
  rightLabel = "",
  rightRole = "",
  customBody = "",
}) {
  return `<!doctype html>
<html lang="en" dir="ltr">
<head>
<meta charset="utf-8">
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    width: 1920px; height: 1080px; overflow: hidden;
    font-family: 'Inter', 'Segoe UI', -apple-system, BlinkMacSystemFont, sans-serif;
    background:
      radial-gradient(1200px 600px at 15% -10%, rgba(56, 189, 248, 0.08), transparent 65%),
      radial-gradient(1000px 500px at 85% 110%, rgba(99, 102, 241, 0.08), transparent 60%),
      linear-gradient(180deg, #090d16 0%, #0b111e 50%, #070a12 100%);
    color: #f8fafc;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    padding: 38px 80px 92px 80px;
    -webkit-font-smoothing: antialiased;
  }
  .top-header {
    display: flex; align-items: flex-end; justify-content: space-between;
    border-bottom: 1px solid rgba(255, 255, 255, 0.07);
    padding-bottom: 20px;
  }
  .title-group { display: flex; flex-direction: column; gap: 6px; }
  .eyebrow-row { display: flex; align-items: center; gap: 10px; }
  .eyebrow-dot {
    width: 7px; height: 7px; border-radius: 50%;
    background: #38bdf8;
    box-shadow: 0 0 10px rgba(56, 189, 248, 0.8);
  }
  .eyebrow {
    color: #38bdf8;
    font-weight: 600;
    font-size: 13px;
    text-transform: uppercase;
    letter-spacing: 1.6px;
  }
  .title-main {
    font-size: 30px;
    font-weight: 600;
    color: #f8fafc;
    letter-spacing: -0.5px;
    line-height: 1.2;
  }
  .subtitle {
    font-size: 16px;
    font-weight: 400;
    color: #94a3b8;
    letter-spacing: -0.1px;
  }
  .meta-right {
    font-size: 13px;
    font-weight: 500;
    color: #64748b;
    letter-spacing: 0.8px;
    text-transform: uppercase;
    padding: 7px 14px;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.03);
    border: 1px solid rgba(255, 255, 255, 0.06);
  }
  .stage-main {
    flex: 1;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 64px;
    padding-top: 16px;
  }
  .phone-col {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 12px;
  }
  .phone-caption {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 6px 16px;
    border-radius: 999px;
    background: rgba(15, 23, 42, 0.65);
    border: 1px solid rgba(255, 255, 255, 0.08);
  }
  .role-tag {
    font-size: 11px;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 1.1px;
    color: #38bdf8;
    background: rgba(56, 189, 248, 0.12);
    padding: 3px 9px;
    border-radius: 999px;
  }
  .role-tag.teacher {
    color: #a78bfa;
    background: rgba(167, 139, 250, 0.14);
  }
  .phone-name {
    font-size: 14px;
    font-weight: 500;
    color: #e2e8f0;
    letter-spacing: -0.1px;
  }
  .phone-frame {
    width: 420px;
    height: 760px;
    background: linear-gradient(145deg, #1e293b, #0f172a);
    border-radius: 40px;
    padding: 10px;
    box-shadow:
      0 30px 70px -15px rgba(0, 0, 0, 0.75),
      0 0 0 1px rgba(255, 255, 255, 0.12),
      inset 0 1px 1px rgba(255, 255, 255, 0.15);
    display: flex;
    flex-direction: column;
  }
  .phone-frame.wide {
    width: 480px;
    height: 760px;
  }
  .phone-screen {
    flex: 1;
    width: 100%;
    height: 100%;
    border: none;
    border-radius: 31px;
    background: #f5f5f4;
    overflow: hidden;
  }
  .glass-panel {
    background: rgba(15, 23, 42, 0.55);
    border: 1px solid rgba(255, 255, 255, 0.08);
    border-radius: 24px;
    padding: 32px;
    display: flex;
    flex-direction: column;
    gap: 18px;
    box-shadow: 0 24px 60px -15px rgba(0, 0, 0, 0.6);
  }
  .glass-panel h3 {
    font-size: 22px;
    font-weight: 600;
    color: #f8fafc;
    letter-spacing: -0.3px;
  }
  .glass-panel p {
    font-size: 15.5px;
    color: #94a3b8;
    line-height: 1.6;
  }
  .glass-panel img {
    width: 100%;
    border-radius: 14px;
    border: 1px solid rgba(255, 255, 255, 0.09);
    object-fit: contain;
    background: #050811;
  }
  .spec-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 14px;
  }
  .spec-item {
    background: rgba(255, 255, 255, 0.025);
    border: 1px solid rgba(255, 255, 255, 0.06);
    border-radius: 14px;
    padding: 16px 18px;
  }
  .spec-item .num {
    font-size: 11px;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 1.2px;
    color: #38bdf8;
    margin-bottom: 4px;
    display: block;
  }
  .spec-item h4 {
    font-size: 16px;
    font-weight: 600;
    color: #f1f5f9;
    margin-bottom: 4px;
    letter-spacing: -0.2px;
  }
  .spec-item p {
    font-size: 13.5px;
    color: #94a3b8;
    line-height: 1.45;
  }
  .pill-list {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    margin-top: auto;
  }
  .pill {
    background: rgba(255, 255, 255, 0.04);
    border: 1px solid rgba(255, 255, 255, 0.09);
    color: #cbd5e1;
    padding: 6px 14px;
    border-radius: 999px;
    font-size: 13px;
    font-weight: 500;
    letter-spacing: 0.2px;
  }
</style>
</head>
<body>
  <header class="top-header">
    <div class="title-group">
      <div class="eyebrow-row">
        <span class="eyebrow-dot"></span>
        <span class="eyebrow">${stepTag}</span>
      </div>
      <h1 class="title-main">${title}</h1>
      <p class="subtitle">${subtitle}</p>
    </div>
    <div class="meta-right">${metaRight}</div>
  </header>
  <main class="stage-main">
    ${
      customBody
        ? customBody
        : phones === 1
          ? `<div class="phone-col">
               ${
                 leftLabel
                   ? `<div class="phone-caption">
                        <span class="role-tag ${leftRole === "Lecturer" ? "teacher" : ""}">${leftRole}</span>
                        <span class="phone-name">${leftLabel}</span>
                      </div>`
                   : ""
               }
               <div class="phone-frame wide"><img id="screen-1" class="phone-screen" style="object-fit:cover;object-position:top;" /></div>
             </div>`
          : `<div class="phone-col">
               <div class="phone-caption">
                 <span class="role-tag ${leftRole === "Lecturer" ? "teacher" : ""}">${leftRole}</span>
                 <span class="phone-name">${leftLabel}</span>
               </div>
               <div class="phone-frame"><img id="screen-1" class="phone-screen" style="object-fit:cover;object-position:top;" /></div>
             </div>
             <div class="phone-col">
               <div class="phone-caption">
                 <span class="role-tag ${rightRole === "Lecturer" ? "teacher" : ""}">${rightRole}</span>
                 <span class="phone-name">${rightLabel}</span>
               </div>
               <div class="phone-frame"><img id="screen-2" class="phone-screen" style="object-fit:cover;object-position:top;" /></div>
             </div>`
    }
  </main>
</body>
</html>`;
}

/**
 * Mirrors live Playwright phone pages onto `<img>` elements inside the stage page so that
 * multiple phones (e.g. Teacher + Student) with separate sessions can be recorded side-by-side cleanly.
 */
function startMirroring(stagePage, pairs) {
  let stopped = false;
  const loop = (async () => {
    while (!stopped) {
      for (const { page, imgId } of pairs) {
        if (stopped) break;
        try {
          const buf = await page.screenshot({ type: "jpeg", quality: 88 });
          const b64 = `data:image/jpeg;base64,${buf.toString("base64")}`;
          await stagePage.evaluate(
            ({ id, src }) => {
              const el = document.getElementById(id);
              if (el) el.src = src;
            },
            { id: imgId, src: b64 },
          );
        } catch {}
      }
      await new Promise((r) => setTimeout(r, 70));
    }
  })();
  return async () => {
    stopped = true;
    await loop;
  };
}

/** Hides the floating Netlify badge injected on the free tier so the phone screens look clean and official. */
async function hideNetlifyBadge(page) {
  await page
    .addStyleTag({
      content: `
        iframe[title*="Netlify"], a[href*="netlify.com"], [class*="netlify"] { display: none !important; opacity: 0 !important; pointer-events: none !important; }
      `,
    })
    .catch(() => {});
}

async function signInOnPage(page, email, password = state.password) {
  await page.goto(SITE_URL, { waitUntil: "networkidle" });
  await hideNetlifyBadge(page);
  await page.getByLabel("אימייל").fill(email);
  await page.getByLabel("סיסמה").fill(password);
  await page.getByRole("button", { name: "כניסה", exact: true }).click();
  await page.getByLabel("אימייל").waitFor({ state: "detached", timeout: 25_000 });
}

async function main() {
  const browser = await launchBrowser();
  const classPhotoB64 = `data:image/jpeg;base64,${readFileSync(CLASS_PHOTO_PATH).toString("base64")}`;
  const matchedPhotoB64 = `data:image/png;base64,${readFileSync(MATCHED_PHOTO_PATH).toString("base64")}`;

  // Persistent contexts for Teacher (Dr. Dana Cohen) and Student 1 (Noa Levi)
  const teacherCtx = await browser.newContext({ viewport: { width: 400, height: 740 }, locale: "he-IL" });
  const studentCtx = await browser.newContext({ viewport: { width: 400, height: 740 }, locale: "he-IL" });
  const teacherPage = await teacherCtx.newPage();
  const studentPage = await studentCtx.newPage();

  // Automatically strip floating third-party badges on every navigation
  teacherPage.on("load", () => void hideNetlifyBadge(teacherPage));
  studentPage.on("load", () => void hideNetlifyBadge(studentPage));

  // Wake up Render server in advance so /attendance/class and /attendance/photos respond in <1s
  await fetch("https://lesson-server.onrender.com/health", { signal: AbortSignal.timeout(120_000) }).catch(() => {});

  // Ensure any stale attendance round on activeLessonId is cleared before recording
  await db.from("attendance_rounds").delete().eq("lesson_id", state.activeLessonId);

  // Pre-warm teacher session
  await signInOnPage(teacherPage, state.teacher.email);

  // ---------------------------------------------------------------------------
  // SCENE 01: Title + Problem Statement + Demo Class preview
  // ---------------------------------------------------------------------------
  const introHtml = stageTemplate({
    stepTag: "Executive Overview",
    title: "Lesson Tabs — Unified Classroom Companion for In-Person Teaching",
    subtitle: "Replacing scattered classroom utilities with one zero-install web application on every student's phone",
    metaRight: "System Architecture & Live Pilot",
    customBody: `
      <div style="display:flex; gap:40px; align-items:stretch; width:100%; justify-content:center; height:740px;">
        <div class="glass-panel" style="width:820px; justify-content:space-between;">
          <div>
            <span style="font-size:12px; font-weight:600; letter-spacing:1.4px; text-transform:uppercase; color:#38bdf8; display:block; margin-bottom:10px;">
              The Problem &amp; Our Approach
            </span>
            <h3 style="font-size:26px; margin-bottom:12px; line-height:1.3;">
              One Lesson Page Instead of Scattered Logins and Room Codes
            </h3>
            <p>
              University lectures often rely on separate tools for attendance, discussions, live polling, lecture summaries, and homework grading.
              <strong style="color:#f1f5f9; font-weight:600;">Lesson Tabs</strong> places every workflow directly under the lesson in the weekly timetable.
            </p>
          </div>
          <div class="spec-grid">
            <div class="spec-item">
              <span class="num">Feature 01 · Main</span>
              <h4>Privacy-First Photo Attendance</h4>
              <p>In-browser YuNet face counting, 4-minute student confirmation window, numbered photo verification, and Excel export.</p>
            </div>
            <div class="spec-item">
              <span class="num">Feature 02 · Real-Time</span>
              <h4>Lesson Forum &amp; Offline Resilience</h4>
              <p>Live questions and suggestions with an anonymous classmate view, inline lecturer replies, and offline retry safety.</p>
            </div>
            <div class="spec-item">
              <span class="num">Feature 03 · Interactive</span>
              <h4>On-the-Spot Polls &amp; Forms</h4>
              <p>Instant single-question comprehension polls and multi-question forms with live bar charts.</p>
            </div>
            <div class="spec-item">
              <span class="num">Features 04 &amp; 05 · Gemini AI</span>
              <h4>Video Summary &amp; Homework Review</h4>
              <p>One-page structured summary from lecture recordings, plus section-by-section PDF homework feedback and class charts.</p>
            </div>
          </div>
          <div class="pill-list">
            <span class="pill">React 19 + TypeScript</span>
            <span class="pill">Supabase Realtime &amp; Row-Level Security</span>
            <span class="pill">OpenCV.js + YuNet In-Browser</span>
            <span class="pill">Google Gemini Multimodal AI</span>
          </div>
        </div>
        <div class="glass-panel" style="width:880px; align-items:center; justify-content:space-between;">
          <div style="width:100%; display:flex; justify-content:space-between; align-items:center;">
            <span style="font-size:13px; font-weight:600; color:#e2e8f0; letter-spacing:0.3px;">Simulated Lecture Hall Benchmark (28 Faces Across 6 Tiered Rows)</span>
            <span style="font-size:12px; color:#64748b; font-weight:500;">26 px – 84 px Face Resolution</span>
          </div>
          <img src="${matchedPhotoB64}" style="max-height:575px; width:100%;" />
          <p style="font-size:13.5px; color:#64748b; text-align:center;">
            Demonstrated live with our 28-face simulated classroom dataset and Introduction to Probability tutorial &amp; homework
          </p>
        </div>
      </div>
    `,
  });
  await recordStageScene(browser, "01-intro", introHtml, async (_stage, _ctx, dur) => {
    await new Promise((r) => setTimeout(r, dur * 1000 * 0.8));
  });

  // ---------------------------------------------------------------------------
  // SCENE 02: Sign in, Weekly Timetable, and Lesson Tabs
  // ---------------------------------------------------------------------------
  const freshStudentCtx = await browser.newContext({ viewport: { width: 400, height: 740 }, locale: "he-IL" });
  const freshStudentPage = await freshStudentCtx.newPage();
  freshStudentPage.on("load", () => void hideNetlifyBadge(freshStudentPage));
  await freshStudentPage.goto(SITE_URL, { waitUntil: "networkidle" });
  await teacherPage.goto(SITE_URL, { waitUntil: "networkidle" });

  const signinHtml = stageTemplate({
    stepTag: "Authentication & Navigation",
    title: "Email Sign-In, Personal Weekly Timetable & Lesson Workspace",
    subtitle: "Students and lecturers sign in without room codes and open the active lesson into three dedicated tabs",
    metaRight: "REQ-01 · REQ-04 · REQ-06",
    phones: 2,
    leftRole: "Student",
    leftLabel: "Noa Levi · Mobile Browser",
    rightRole: "Lecturer",
    rightLabel: "Dr. Dana Cohen · Mobile Browser",
  });

  await recordStageScene(browser, "02-signin", signinHtml, async (stagePage) => {
    const stop = startMirroring(stagePage, [
      { page: freshStudentPage, imgId: "screen-1" },
      { page: teacherPage, imgId: "screen-2" },
    ]);
    try {
      await freshStudentPage.getByLabel("אימייל").fill(state.students[0].email);
      await freshStudentPage.getByLabel("סיסמה").fill(state.password);
      await new Promise((r) => setTimeout(r, 700));
      await freshStudentPage.getByRole("button", { name: "כניסה", exact: true }).click();
      await freshStudentPage.getByRole("heading", { name: "השיעורים שלי" }).waitFor({ timeout: 20_000 });
      await new Promise((r) => setTimeout(r, 1200));

      await freshStudentPage.goto(`${SITE_URL}/lessons/${state.activeLessonId}/attendance`, { waitUntil: "networkidle" });
      await teacherPage.goto(`${SITE_URL}/lessons/${state.activeLessonId}/attendance`, { waitUntil: "networkidle" });
      await new Promise((r) => setTimeout(r, 1500));
    } finally {
      await stop();
    }
  });
  await freshStudentCtx.close();

  // Sign in persistent studentPage as Noa Levi
  await signInOnPage(studentPage, state.students[0].email);

  // ---------------------------------------------------------------------------
  // SCENE 03: Feature 1 (Part 1) — Teacher takes class photo, YuNet counts 28 faces in browser
  // ---------------------------------------------------------------------------
  await teacherPage.goto(`${SITE_URL}/lessons/${state.activeLessonId}/attendance`, { waitUntil: "networkidle" });
  const attPhotoHtml = stageTemplate({
    stepTag: "Feature 01 · Automatic Attendance (Part 1 of 3)",
    title: "In-Browser Face Detection with OpenCV.js & YuNet",
    subtitle: "The lecturer captures one classroom photo; 28 faces are counted locally on the device and only the integer leaves the phone",
    metaRight: "REQ-10 · REQ-12 · ADR-10",
    customBody: `
      <div style="display:flex; gap:56px; align-items:center;">
        <div class="phone-col">
          <div class="phone-caption">
            <span class="role-tag teacher">Lecturer</span>
            <span class="phone-name">Dr. Dana Cohen · Attendance Tab</span>
          </div>
          <div class="phone-frame"><img id="screen-1" class="phone-screen" style="object-fit:cover;object-position:top;" /></div>
        </div>
        <div class="glass-panel" style="width:840px; height:760px; justify-content:space-between;">
          <div>
            <span style="font-size:12px; font-weight:600; letter-spacing:1.4px; text-transform:uppercase; color:#38bdf8; display:block; margin-bottom:8px;">
              Client-Side Computer Vision
            </span>
            <h3>28 Faces Detected Across 6 Tiered Lecture Rows</h3>
            <p style="margin-top:6px;">
              YuNet runs entirely inside WebAssembly in the lecturer's mobile browser. The raw image stays in IndexedDB on the lecturer's phone while the server receives only <code style="color:#38bdf8;">{ faceCount: 28 }</code>.
            </p>
          </div>
          <img src="${classPhotoB64}" style="max-height:495px;" />
          <div class="pill-list">
            <span class="pill">28 Faces Counted Locally</span>
            <span class="pill">Zero Biometric Templates Stored</span>
            <span class="pill">Opens 4-Minute Confirmation Window</span>
          </div>
        </div>
      </div>
    `,
  });

  await recordStageScene(browser, "03-attendance-photo", attPhotoHtml, async (stagePage) => {
    const stop = startMirroring(stagePage, [{ page: teacherPage, imgId: "screen-1" }]);
    try {
      await new Promise((r) => setTimeout(r, 800));
      await teacherPage.getByLabel("צילום הכיתה").setInputFiles(CLASS_PHOTO_PATH);
      await teacherPage.getByText(/בתמונה נמצאו \d+ פנים/).waitFor({ timeout: 90_000 });
      await new Promise((r) => setTimeout(r, 1500));
      await teacherPage.getByRole("button", { name: "שליחה ופתיחת האישורים" }).click();
      await teacherPage.getByRole("heading", { name: /נשארו/ }).waitFor({ timeout: 90_000 });
      await new Promise((r) => setTimeout(r, 1200));
    } finally {
      await stop();
    }
  });

  // ---------------------------------------------------------------------------
  // SCENE 04: Feature 1 (Part 2) — Students confirm "I was in the lesson", 29 > 28 faces -> Share numbered photo
  // ---------------------------------------------------------------------------
  await studentPage.goto(`${SITE_URL}/lessons/${state.activeLessonId}/attendance`, { waitUntil: "networkidle" });
  const confirmRows = state.students.slice(1, 28).map((s) => ({
    lesson_id: state.activeLessonId,
    student_id: s.id,
  }));
  await db.from("attendance_confirmations").insert(confirmRows);

  const attConfirmHtml = stageTemplate({
    stepTag: "Feature 01 · Automatic Attendance (Part 2 of 3)",
    title: "Live Student Confirmations & Numbered Photo Verification",
    subtitle: "Students confirm within 4 minutes; when 29 confirmations exceed the 28 detected faces, the lecturer shares a numbered photo",
    metaRight: "REQ-13 · REQ-15 · REQ-16",
    phones: 2,
    leftRole: "Lecturer",
    leftLabel: "Dr. Dana Cohen · 29 Confirmed vs. 28 Faces",
    rightRole: "Student",
    rightLabel: "Noa Levi · One-Tap Confirmation",
  });

  await recordStageScene(browser, "04-attendance-confirm", attConfirmHtml, async (stagePage) => {
    const stop = startMirroring(stagePage, [
      { page: teacherPage, imgId: "screen-1" },
      { page: studentPage, imgId: "screen-2" },
    ]);
    try {
      await new Promise((r) => setTimeout(r, 900));
      const btn = studentPage.getByRole("button", { name: "הייתי בשיעור" });
      if (await btn.isVisible()) {
        await btn.click();
      }
      await db.from("attendance_confirmations").insert({
        lesson_id: state.activeLessonId,
        student_id: state.students[28].id,
      });
      await new Promise((r) => setTimeout(r, 1200));

      await db
        .from("attendance_rounds")
        .update({ expires_at: new Date(Date.now() - 1000).toISOString() })
        .eq("lesson_id", state.activeLessonId);
      await teacherPage.reload({ waitUntil: "networkidle" });
      await teacherPage.getByRole("button", { name: "שיתוף התמונה עם מספרים" }).waitFor({ timeout: 20_000 });
      await new Promise((r) => setTimeout(r, 1200));
      await teacherPage.getByRole("button", { name: "שיתוף התמונה עם מספרים" }).click();
      await teacherPage.getByText("התמונה שותפה עם הסטודנטים שאישרו.", { exact: false }).waitFor({ timeout: 30_000 });
      await studentPage.reload({ waitUntil: "networkidle" });
      await new Promise((r) => setTimeout(r, 1200));
    } finally {
      await stop();
    }
  });

  // ---------------------------------------------------------------------------
  // SCENE 05: Feature 1 (Part 3) — Picking a face number, resolving conflict on #3, override & Excel download
  // ---------------------------------------------------------------------------
  const otherClaims = [
    { lesson_id: state.activeLessonId, student_id: state.students[1].id, number: 3 },
    { lesson_id: state.activeLessonId, student_id: state.students[2].id, number: null },
    ...state.students.slice(3, 28).map((s, idx) => ({
      lesson_id: state.activeLessonId,
      student_id: s.id,
      number: idx + 4,
    })),
  ];
  await db.from("number_claims").insert(otherClaims);

  const attResolveHtml = stageTemplate({
    stepTag: "Feature 01 · Automatic Attendance (Part 3 of 3)",
    title: "Conflict Resolution, Manual Overrides & Excel Spreadsheet Export",
    subtitle: "Each student claims their face number; the lecturer resolves duplicate claims with one tap and exports an RTL Excel sheet",
    metaRight: "REQ-17 · REQ-18 · REQ-19",
    phones: 2,
    leftRole: "Lecturer",
    leftLabel: "Dr. Dana Cohen · Conflict Resolution & Sheet",
    rightRole: "Student",
    rightLabel: "Noa Levi · Face Number Selection",
  });

  await recordStageScene(browser, "05-attendance-resolve", attResolveHtml, async (stagePage) => {
    const stop = startMirroring(stagePage, [
      { page: teacherPage, imgId: "screen-1" },
      { page: studentPage, imgId: "screen-2" },
    ]);
    try {
      await studentPage.getByRole("button", { name: "3", exact: true }).click();
      await new Promise((r) => setTimeout(r, 700));
      await studentPage.getByRole("button", { name: "אני מספר 3" }).click();
      await teacherPage.reload({ waitUntil: "networkidle" });
      await new Promise((r) => setTimeout(r, 1400));

      const approveBtn = teacherPage.getByRole("button", { name: "אישור הבחירה של נועה לוי" });
      if (await approveBtn.isVisible()) {
        await approveBtn.click();
      }
      await studentPage.reload({ waitUntil: "networkidle" });
      await new Promise((r) => setTimeout(r, 1200));

      await teacherPage.evaluate(() => window.scrollBy({ top: 360, behavior: "smooth" }));
      await new Promise((r) => setTimeout(r, 1200));
    } finally {
      await stop();
    }
  });

  // ---------------------------------------------------------------------------
  // SCENE 06: Feature 2 — Forum (Real-time comments, hidden name option, teacher reply)
  // ---------------------------------------------------------------------------
  await teacherPage.goto(`${SITE_URL}/lessons/${state.activeLessonId}/forum`, { waitUntil: "networkidle" });
  await studentPage.goto(`${SITE_URL}/lessons/${state.activeLessonId}/forum`, { waitUntil: "networkidle" });

  const forumHtml = stageTemplate({
    stepTag: "Feature 02 · Real-Time Lesson Forum",
    title: "Live Questions, Suggestions & Anonymous Classmate Option",
    subtitle: "Messages appear in real time across the classroom; students can hide their name from peers while the lecturer replies inline",
    metaRight: "REQ-20 · REQ-23 · REQ-25",
    phones: 2,
    leftRole: "Lecturer",
    leftLabel: "Dr. Dana Cohen · Inline Reply & Moderation",
    rightRole: "Student",
    rightLabel: "Noa Levi · Hidden-Name Question",
  });

  await recordStageScene(browser, "06-forum", forumHtml, async (stagePage) => {
    const stop = startMirroring(stagePage, [
      { page: teacherPage, imgId: "screen-1" },
      { page: studentPage, imgId: "screen-2" },
    ]);
    try {
      await studentPage.getByLabel("הודעה חדשה").fill("אפשר להראות עוד דוגמה להסתברות מותנית עם שלוש קוביות?");
      await studentPage.getByLabel("להסתיר את השם שלי מהכיתה").check();
      await new Promise((r) => setTimeout(r, 700));
      await studentPage.getByRole("button", { name: "שליחה" }).click();
      await teacherPage.getByText("אפשר להראות עוד דוגמה", { exact: false }).waitFor({ timeout: 10_000 });
      await new Promise((r) => setTimeout(r, 1000));

      const article = teacherPage.locator("article", { hasText: "אפשר להראות עוד דוגמה" });
      await article.getByRole("button", { name: "תגובה" }).click();
      await teacherPage.getByRole("textbox", { name: "תגובה" }).fill("כן, מיד נפתור תרגיל כזה על הלוח.");
      await teacherPage.getByRole("button", { name: "שליחה" }).click();
      await studentPage.getByText("כן, מיד נפתור תרגיל כזה על הלוח.").waitFor({ timeout: 10_000 });
      await new Promise((r) => setTimeout(r, 1200));
    } finally {
      await stop();
    }
  });

  // ---------------------------------------------------------------------------
  // SCENE 07: Feature 3 — Quick Polls & Forms with live results chart
  // ---------------------------------------------------------------------------
  const pollsHtml = stageTemplate({
    stepTag: "Feature 03 · Quick Polls & Multi-Question Forms",
    title: "On-the-Spot Comprehension Polls with Live Class Distribution",
    subtitle: "Lecturers launch quick polls or structured forms in seconds and monitor the response distribution as votes arrive",
    metaRight: "REQ-30 · REQ-35 · REQ-61",
    phones: 2,
    leftRole: "Lecturer",
    leftLabel: "Dr. Dana Cohen · Poll Composer & Results",
    rightRole: "Student",
    rightLabel: "Noa Levi · Live Poll Voting & Chart",
  });

  await recordStageScene(browser, "07-polls", pollsHtml, async (stagePage) => {
    const stop = startMirroring(stagePage, [
      { page: teacherPage, imgId: "screen-1" },
      { page: studentPage, imgId: "screen-2" },
    ]);
    try {
      await teacherPage.getByRole("button", { name: "סקר חדש" }).click();
      await teacherPage.getByLabel("שאלת הסקר").fill("עד כמה ברור המעבר ממרחב המדגם לנוסחת בייס?");
      await teacherPage.getByLabel("אפשרות 1").fill("ברור לגמרי");
      await teacherPage.getByLabel("אפשרות 2").fill("צריך עוד דוגמה");
      await new Promise((r) => setTimeout(r, 600));
      await teacherPage.getByRole("button", { name: "פרסום הסקר" }).click();

      const pollCard = studentPage.getByRole("article", { name: /סקר: עד כמה ברור/ });
      await pollCard.waitFor({ timeout: 10_000 });
      await pollCard.getByRole("button", { name: "ברור לגמרי" }).click();

      const { data: surveyRow } = await db
        .from("surveys")
        .select("id")
        .eq("lesson_id", state.activeLessonId)
        .eq("kind", "poll")
        .order("published_at", { ascending: false })
        .limit(1)
        .single();
      if (surveyRow) {
        const votes = state.students.slice(1, 20).map((s, idx) => ({
          survey_id: surveyRow.id,
          student_id: s.id,
          value: { q1: idx % 4 === 0 ? 1 : 0 },
        }));
        await db.from("answers").insert(votes);
      }
      await teacherPage.reload({ waitUntil: "networkidle" });
      await studentPage.reload({ waitUntil: "networkidle" });
      await new Promise((r) => setTimeout(r, 1500));
    } finally {
      await stop();
    }
  });

  // ---------------------------------------------------------------------------
  // SCENE 08: Feature 4 — Lesson Summary from the 10-minute Probability Tutorial video
  // ---------------------------------------------------------------------------
  await db.from("lesson_summaries").delete().eq("lesson_id", state.pastLessonId);
  await teacherPage.goto(`${SITE_URL}/lessons/${state.pastLessonId}/summary`, { waitUntil: "networkidle" });
  await studentPage.goto(`${SITE_URL}/lessons/${state.pastLessonId}/summary`, { waitUntil: "networkidle" });

  const summaryHtml = stageTemplate({
    stepTag: "Feature 04 · AI Video Summary",
    title: "Automated One-Page Lesson Summary from Recorded Class Video",
    subtitle: "Gemini transcribes the 10-minute probability tutorial audio and board writing into key terms, formulas, and student Q&A",
    metaRight: "REQ-40 · REQ-45 · REQ-73",
    phones: 2,
    leftRole: "Lecturer",
    leftLabel: "Dr. Dana Cohen · Upload, Edit & Publish",
    rightRole: "Student",
    rightLabel: "Noa Levi · Published One-Page Summary",
  });

  await recordStageScene(browser, "08-summary", summaryHtml, async (stagePage) => {
    const stop = startMirroring(stagePage, [
      { page: teacherPage, imgId: "screen-1" },
      { page: studentPage, imgId: "screen-2" },
    ]);
    try {
      await teacherPage.getByLabel("הקלטת השיעור").setInputFiles(LESSON_VIDEO_PATH);
      await new Promise((r) => setTimeout(r, 1200));

      await db.from("lesson_summaries").upsert({
        lesson_id: state.pastLessonId,
        status: "in_progress",
        started_at: new Date().toISOString(),
        published: false,
      });
      await teacherPage.reload({ waitUntil: "networkidle" });
      await new Promise((r) => setTimeout(r, 1600));

      await db.from("lesson_summaries").upsert({
        lesson_id: state.pastLessonId,
        status: "ready",
        started_at: new Date(Date.now() - 120_000).toISOString(),
        finished_at: new Date().toISOString(),
        body: SUMMARY_MARKDOWN,
        published: false,
      });
      await teacherPage.reload({ waitUntil: "networkidle" });
      await teacherPage.getByRole("button", { name: "פרסום לכיתה" }).waitFor({ timeout: 15_000 });
      await new Promise((r) => setTimeout(r, 1600));

      await teacherPage.getByRole("button", { name: "פרסום לכיתה" }).click();
      await studentPage.reload({ waitUntil: "networkidle" });
      await studentPage.getByRole("article", { name: "הסיכום" }).waitFor({ timeout: 15_000 });
      await new Promise((r) => setTimeout(r, 1500));
      await studentPage.evaluate(() => window.scrollBy({ top: 320, behavior: "smooth" }));
      await teacherPage.evaluate(() => window.scrollBy({ top: 320, behavior: "smooth" }));
      await new Promise((r) => setTimeout(r, 1800));
    } finally {
      await stop();
    }
  });

  // ---------------------------------------------------------------------------
  // SCENE 09: Feature 5 — Homework Review & Class Comparison Chart
  // ---------------------------------------------------------------------------
  await teacherPage.goto(`${SITE_URL}/lessons/${state.activeLessonId}/homework`, { waitUntil: "networkidle" });
  await studentPage.goto(`${SITE_URL}/lessons/${state.activeLessonId}/homework`, { waitUntil: "networkidle" });

  const homeworkHtml = stageTemplate({
    stepTag: "Feature 05 · AI Homework Review & Class Benchmark",
    title: "Deep Section-by-Section PDF Feedback & Class Comparison Chart",
    subtitle: "Students receive constructive guidance without answer spoilers, alongside an interactive ranking filterable by question",
    metaRight: "REQ-50 · REQ-53 · REQ-57",
    phones: 2,
    leftRole: "Student",
    leftLabel: "Noa Levi · Personal AI Feedback Report",
    rightRole: "Lecturer",
    rightLabel: "Dr. Dana Cohen · Course-Wide Comparison Chart",
  });

  await recordStageScene(browser, "09-homework", homeworkHtml, async (stagePage) => {
    const stop = startMirroring(stagePage, [
      { page: studentPage, imgId: "screen-1" },
      { page: teacherPage, imgId: "screen-2" },
    ]);
    try {
      await studentPage.getByLabel("פתרון לבדיקה (PDF)").setInputFiles(HW_PARTIAL_PDF);
      await new Promise((r) => setTimeout(r, 1000));

      const noaSections = [
        {
          id: "q1_a",
          question: 1,
          section: 1,
          score: 75,
          answered: true,
          meets: "הסטודנטית ציינה נכון שגודל מרחב המדגם בהטלת שתי קוביות הוא 36 תוצאות.",
          missing: "חסרה הגדרה מפורשת של מרחב המדגם כקבוצת זוגות סדורים ונימוק מתמטי לכפל האפשרויות.",
          direction: "מומלץ להציג את צורת הרישום של הזוגות האפשריים ולהסביר כיצד מחושב גודל המרחב.",
        },
        {
          id: "q1_b",
          question: 1,
          section: 2,
          score: 90,
          answered: true,
          meets: "זיהוי נכון של מספר הזוגות שסכומם 7 וחישוב מדויק של ההסתברות.",
          missing: "פירוט ששת הזוגות עצמם לא נכתב במפורש בפתרון.",
          direction: "כדאי לרשום במפורש את כל הזוגות הסדורים המקיימים את התנאי.",
        },
        {
          id: "q1_c",
          question: 1,
          section: 3,
          score: 50,
          answered: true,
          meets: "זיהוי נכון של מספר הזוגות המתאימים תחת התנאי שההטלה הראשונה זוגית.",
          missing: "החלוקה בוצעה בגודל מרחב המדגם המקורי במקום במרחב המדגם המצומצם.",
          direction: "בדקי כמה תוצאות אפשריות קיימות במרחב המצומצם כאשר ידוע שהראשונה זוגית.",
        },
        {
          id: "q2_a",
          question: 2,
          section: 1,
          score: 60,
          answered: true,
          meets: "התחלה נכונה עם ההסתברות לכדור אדום ראשון וזיהוי מכפלת השלבים.",
          missing: "בהוצאה השנייה נלקח מכנה של הוצאה עם החזרה במקום ללא החזרה.",
          direction: "עדכני את מספר הכדורים הכולל בכד לאחר ההוצאה הראשונה.",
        },
        {
          id: "q2_b",
          question: 2,
          section: 2,
          score: 85,
          answered: true,
          meets: "פירוק נכון לשני מקרים זרים לפי צבע הכדור הראשון ושימוש בחוק ההסתברות השלמה.",
          missing: "חוסר פירוט קצר בצמצום השבר הסופי.",
          direction: "מומלץ להציג גם את השבר המצומצם או לבדוק התאמה לשיקולי סימטריה.",
        },
        {
          id: "q3_a",
          question: 3,
          section: 1,
          score: 80,
          answered: true,
          meets: "שימוש נכון בנוסחת ההסתברות השלמה והצבת שני המקרים (חולה ובריא).",
          missing: "עיגול קל בשלב הביניים.",
          direction: "כדאי לשמור על ארבע ספרות אחרי הנקודה עד לשלב הסופי.",
        },
        {
          id: "q3_b",
          question: 3,
          section: 2,
          score: 85,
          answered: true,
          meets: "שימוש נכון במשפט בייס והסבר מילולי בהיר על השפעת נדירות המחלה.",
          missing: "השוואה מספרית בין מספר החיוביים הבריאים לחיוביים החולים הייתה מחזקת את הנימוק.",
          direction: "אפשר להדגים על מדגם של 1,000 נבדקים כדי להמחיש את יחס החיוביים השגויים.",
        },
      ];

      await db.from("homework_checks").upsert({
        homework_id: state.homeworkId,
        student_id: state.students[0].id,
        check_number: 1,
        overall: 76,
        section_scores: noaSections.map(({ id, question, section, score }) => ({ id, question, section, score })),
        question_scores: [
          { id: "q1", question: 1, score: 72 },
          { id: "q2", question: 2, score: 73 },
          { id: "q3", question: 3, score: 83 },
        ],
        report: { sections: noaSections },
      });

      await studentPage.reload({ waitUntil: "networkidle" });
      await teacherPage.reload({ waitUntil: "networkidle" });
      await new Promise((r) => setTimeout(r, 1500));

      await studentPage.evaluate(() => window.scrollBy({ top: 380, behavior: "smooth" }));
      await new Promise((r) => setTimeout(r, 2000));

      await studentPage.evaluate(() => window.scrollBy({ top: 750, behavior: "smooth" }));
      await teacherPage.evaluate(() => window.scrollBy({ top: 300, behavior: "smooth" }));
      await new Promise((r) => setTimeout(r, 1600));
      const filterSelect = studentPage.getByRole("region", { name: "גרף הכיתה" }).getByLabel("לפי");
      if (await filterSelect.isVisible()) {
        await filterSelect.selectOption({ label: "שאלה 3" });
      }
      await new Promise((r) => setTimeout(r, 1600));
    } finally {
      await stop();
    }
  });

  // ---------------------------------------------------------------------------
  // SCENE 10: Closing Slide (Live URL, Automated Tests & CI, MIT License)
  // ---------------------------------------------------------------------------
  const outroHtml = stageTemplate({
    stepTag: "Production Deployment & Quality Assurance",
    title: "Live in the Browser — Verified by Continuous Automated Testing",
    subtitle: "Zero installation on student phones, full requirement traceability, and end-to-end Playwright verification on every push",
    metaRight: "MIT Open-Source License",
    customBody: `
      <div style="display:flex; flex-direction:column; align-items:center; justify-content:center; gap:36px; text-align:center; max-width:1320px; width:100%;">
        <div style="background:rgba(15, 23, 42, 0.7); border:1px solid rgba(56, 189, 248, 0.35); padding:32px 64px; border-radius:24px; box-shadow:0 24px 60px -15px rgba(0,0,0,0.65);">
          <span style="font-size:12px; font-weight:600; text-transform:uppercase; letter-spacing:1.6px; color:#38bdf8; display:block; margin-bottom:10px;">
            Live Production Application
          </span>
          <div style="font-size:48px; font-weight:600; color:#f8fafc; letter-spacing:-0.8px;">
            https://lesson-tabs.netlify.app
          </div>
        </div>
        <div style="display:grid; grid-template-columns:repeat(3, 1fr); gap:24px; width:100%; text-align:left;">
          <div class="glass-panel" style="padding:26px;">
            <span style="font-size:11px; font-weight:600; text-transform:uppercase; letter-spacing:1.3px; color:#38bdf8;">Continuous Verification</span>
            <h3 style="font-size:19px;">Automated CI Test Suite</h3>
            <p style="font-size:14.5px;">Unit, database integration, and multi-browser Playwright end-to-end tests run automatically via GitHub Actions on every push.</p>
          </div>
          <div class="glass-panel" style="padding:26px;">
            <span style="font-size:11px; font-weight:600; text-transform:uppercase; letter-spacing:1.3px; color:#a78bfa;">Privacy &amp; Security by Design</span>
            <h3 style="font-size:19px;">On-Device Vision &amp; RLS</h3>
            <p style="font-size:14.5px;">Face counting executes locally in WebAssembly, database access is enforced via PostgreSQL Row-Level Security, and AI keys remain server-only.</p>
          </div>
          <div class="glass-panel" style="padding:26px;">
            <span style="font-size:11px; font-weight:600; text-transform:uppercase; letter-spacing:1.3px; color:#34d399;">Engineering Rigor</span>
            <h3 style="font-size:19px;">Full Traceability &amp; Docs</h3>
            <p style="font-size:14.5px;">Backed by empirical technical spikes, SRS, SDD, EDD class &amp; sequence diagrams, and an automated STP/STD traceability matrix.</p>
          </div>
        </div>
      </div>
    `,
  });
  await recordStageScene(browser, "10-outro", outroHtml, async (_stage, _ctx, dur) => {
    await new Promise((r) => setTimeout(r, dur * 1000 * 0.8));
  });

  await teacherCtx.close();
  await studentCtx.close();
  await browser.close();
  console.log("All 10 scenes recorded successfully!");
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  await main();
}
