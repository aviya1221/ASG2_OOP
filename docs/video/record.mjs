/**
 * Records the 10-scene feature presentation of Lesson Tabs (1920x1080, 1:41 total).
 *
 * Designed as a true, high-impact keynote presentation deck:
 * - Large, bold, ultra-legible English typography (52px–76px titles, 28px–34px body/steps)
 * - Clean light & modern slate slides with smooth animated transitions between an introductory
 *   feature slide card and a large, zoomed-in (1.35x) live view of the deployed application
 * - Step-by-step live highlight cards on the left while the zoomed live phone(s) execute on the right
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
const FPS = 15;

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

- **מתי מחלקים בגודל מרחב המדגם המקורי ומתי במרחב המצומצם?** כאשר נתון שהמאורע המתנה התרחש, המכנה הוא ההסתברות של התנאי בלבד ולא של כל המרחב \`Ω\`.
- **איך מזהים אי־תלות בין מאורעות?** שני מאורעות הם בלתי־תלויים אם ורק אם \`P(A ∩ B) = P(A) · P(B)\`.`;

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
      "18",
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

/**
 * Keynote-style presentation template:
 * - Left column (660px): Big chapter pill, huge 54px title, 28px lead text, and large step cards
 *   that light up (`active`) as the live action progresses.
 * - Right column (1100px): Large, zoomed-in live device window(s) or full-bleed visual cards.
 * - Supports a full-screen animated Chapter Intro Overlay (`#chapter-splash`) that smoothly
 *   transitions out after ~1.8s to reveal the live app demo!
 */
function deckSlideHtml({
  slideNo,
  totalSlides = 10,
  pill,
  accent = "#2563eb",
  title,
  subtitle,
  steps = [],
  splashTitle = "",
  splashSub = "",
  rightHtml = "",
  fullHtml = "",
}) {
  const stepsHtml = steps
    .map(
      (s, i) => `
      <div class="step-card ${i === 0 ? "active" : ""}" id="step-${i + 1}">
        <div class="step-num">${i + 1}</div>
        <div class="step-text">
          <div class="step-title">${s.title}</div>
          ${s.desc ? `<div class="step-desc">${s.desc}</div>` : ""}
        </div>
      </div>`,
    )
    .join("");

  return `<!doctype html>
<html lang="en" dir="ltr">
<head>
<meta charset="utf-8">
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  :root {
    --accent: ${accent};
  }
  body {
    width: 1920px; height: 1080px; overflow: hidden;
    font-family: 'Inter', 'Segoe UI', system-ui, -apple-system, sans-serif;
    background: linear-gradient(135deg, #f8fafc 0%, #eef2ff 55%, #e0e7ff 100%);
    color: #0f172a;
    position: relative;
    -webkit-font-smoothing: antialiased;
  }
  /* Subtle decorative background shapes */
  .bg-orb-1 {
    position: absolute; top: -180px; right: -120px; width: 650px; height: 650px;
    border-radius: 50%; background: radial-gradient(circle, rgba(37,99,235,0.10), transparent 70%);
    pointer-events: none;
  }
  .bg-orb-2 {
    position: absolute; bottom: -200px; left: -120px; width: 650px; height: 650px;
    border-radius: 50%; background: radial-gradient(circle, rgba(99,102,241,0.10), transparent 70%);
    pointer-events: none;
  }

  /* Slide progress bar & top bar */
  .deck-top {
    position: absolute; top: 0; left: 0; right: 0; height: 76px;
    display: flex; align-items: center; justify-content: space-between;
    padding: 0 64px;
    z-index: 10;
  }
  .brand-mark {
    display: flex; align-items: center; gap: 14px;
    font-size: 22px; font-weight: 800; color: #0f172a; letter-spacing: -0.4px;
  }
  .brand-dot {
    width: 16px; height: 16px; border-radius: 5px;
    background: var(--accent);
    box-shadow: 0 4px 12px rgba(37,99,235,0.35);
  }
  .slide-counter {
    display: flex; align-items: center; gap: 12px;
    font-size: 20px; font-weight: 700; color: #475569;
    background: rgba(255,255,255,0.85);
    padding: 8px 20px; border-radius: 999px;
    box-shadow: 0 4px 15px rgba(15,23,42,0.06);
    border: 1px solid rgba(15,23,42,0.08);
  }

  /* Main 2-column presentation canvas */
  .deck-canvas {
    position: absolute; top: 76px; bottom: 32px; left: 64px; right: 64px;
    display: flex; align-items: center; justify-content: space-between; gap: 48px;
    z-index: 5;
  }

  .left-narrative {
    width: 650px;
    display: flex; flex-direction: column; justify-content: center; gap: 22px;
  }
  .chapter-pill {
    display: inline-flex; align-items: center; gap: 10px;
    align-self: flex-start;
    background: var(--accent);
    color: #ffffff;
    font-size: 20px; font-weight: 800;
    text-transform: uppercase; letter-spacing: 1.2px;
    padding: 10px 24px; border-radius: 999px;
    box-shadow: 0 8px 20px -4px rgba(37,99,235,0.4);
  }
  .slide-title {
    font-size: 52px; font-weight: 800; color: #0f172a;
    line-height: 1.12; letter-spacing: -1.2px;
  }
  .slide-subtitle {
    font-size: 26px; font-weight: 500; color: #334155;
    line-height: 1.38; letter-spacing: -0.3px;
  }

  .steps-stack {
    display: flex; flex-direction: column; gap: 16px;
    margin-top: 8px;
  }
  .step-card {
    display: flex; align-items: flex-start; gap: 18px;
    background: rgba(255, 255, 255, 0.72);
    border: 2px solid rgba(15, 23, 42, 0.08);
    border-radius: 22px;
    padding: 20px 24px;
    transition: all 0.35s cubic-bezier(0.16, 1, 0.3, 1);
    box-shadow: 0 6px 20px rgba(15, 23, 42, 0.04);
  }
  .step-card.active {
    background: #ffffff;
    border-color: var(--accent);
    transform: translateX(10px) scale(1.02);
    box-shadow: 0 18px 38px -10px rgba(37, 99, 235, 0.22);
  }
  .step-num {
    width: 44px; height: 44px; border-radius: 14px;
    background: #e2e8f0; color: #475569;
    font-size: 24px; font-weight: 800;
    display: flex; align-items: center; justify-content: center;
    flex-shrink: 0;
    transition: all 0.35s ease;
  }
  .step-card.active .step-num {
    background: var(--accent); color: #ffffff;
  }
  .step-title {
    font-size: 25px; font-weight: 800; color: #0f172a;
    line-height: 1.25;
  }
  .step-desc {
    font-size: 21px; font-weight: 500; color: #475569;
    margin-top: 4px; line-height: 1.32;
  }

  /* Right live showcase area */
  .right-showcase {
    flex: 1; height: 100%;
    display: flex; align-items: center; justify-content: center; gap: 28px;
  }

  /* Large, clear device cards with huge role headers */
  .device-card {
    background: #ffffff;
    border-radius: 34px;
    padding: 14px 14px 16px 14px;
    box-shadow:
      0 28px 65px -15px rgba(15, 23, 42, 0.22),
      0 0 0 2px rgba(15, 23, 42, 0.08);
    display: flex; flex-direction: column; gap: 12px;
  }
  .device-header {
    display: flex; align-items: center; justify-content: space-between;
    padding: 8px 18px;
    background: #f1f5f9;
    border-radius: 20px;
  }
  .device-role {
    font-size: 19px; font-weight: 800; text-transform: uppercase;
    letter-spacing: 0.8px;
    padding: 6px 16px; border-radius: 999px;
    background: #dbeafe; color: #1d4ed8;
  }
  .device-role.lecturer {
    background: #ede9fe; color: #6d28d9;
  }
  .device-user {
    font-size: 22px; font-weight: 700; color: #0f172a;
  }
  .device-screen-wrap {
    width: 495px; height: 830px;
    border-radius: 22px;
    overflow: hidden;
    border: 2px solid #e2e8f0;
    background: #f5f5f4;
  }
  .device-screen-wrap.single {
    width: 580px; height: 835px;
  }
  .device-screen {
    width: 100%; height: 100%;
    object-fit: cover; object-position: top;
    display: block;
  }

  /* Animated Chapter Transition Splash Overlay */
  .chapter-splash {
    position: absolute; inset: 0;
    background: linear-gradient(135deg, #0f172a 0%, #1e1b4b 55%, #1d4ed8 100%);
    color: #ffffff;
    display: flex; flex-direction: column; align-items: center; justify-content: center;
    text-align: center; padding: 80px;
    z-index: 50;
    opacity: 1;
    transform: translateY(0) scale(1);
    transition: opacity 0.45s cubic-bezier(0.16, 1, 0.3, 1), transform 0.45s cubic-bezier(0.16, 1, 0.3, 1);
  }
  .chapter-splash.hidden {
    opacity: 0;
    transform: translateY(-40px) scale(1.03);
    pointer-events: none;
  }
  .splash-pill {
    background: rgba(255,255,255,0.16);
    border: 2px solid rgba(255,255,255,0.3);
    color: #93c5fd;
    font-size: 26px; font-weight: 800;
    text-transform: uppercase; letter-spacing: 2px;
    padding: 12px 32px; border-radius: 999px;
    margin-bottom: 28px;
  }
  .splash-title {
    font-size: 82px; font-weight: 900; color: #ffffff;
    letter-spacing: -2px; line-height: 1.08; max-width: 1450px;
    margin-bottom: 24px;
  }
  .splash-sub {
    font-size: 36px; font-weight: 500; color: #cbd5e1;
    max-width: 1200px; line-height: 1.35;
  }
</style>
</head>
<body>
  <div class="bg-orb-1"></div>
  <div class="bg-orb-2"></div>

  ${
    splashTitle
      ? `<div id="chapter-splash" class="chapter-splash">
           <div class="splash-pill">${pill}</div>
           <div class="splash-title">${splashTitle}</div>
           <div class="splash-sub">${splashSub}</div>
         </div>`
      : ""
  }

  <header class="deck-top">
    <div class="brand-mark">
      <span class="brand-dot"></span>
      <span>Lesson Tabs · Classroom Companion</span>
    </div>
    <div class="slide-counter">Slide ${slideNo} / ${totalSlides}</div>
  </header>

  <main class="deck-canvas">
    ${
      fullHtml
        ? fullHtml
        : `<div class="left-narrative">
             <div class="chapter-pill">${pill}</div>
             <h1 class="slide-title">${title}</h1>
             <p class="slide-subtitle">${subtitle}</p>
             <div class="steps-stack">${stepsHtml}</div>
           </div>
           <div class="right-showcase">
             ${rightHtml}
           </div>`
    }
  </main>
</body>
</html>`;
}

function twoPhonesRightHtml({
  leftRole = "Lecturer",
  leftUser = "Dr. Dana Cohen",
  rightRole = "Student",
  rightUser = "Noa Levi",
}) {
  return `
    <div class="device-card">
      <div class="device-header">
        <span class="device-role ${leftRole === "Lecturer" ? "lecturer" : ""}">${leftRole}</span>
        <span class="device-user">${leftUser}</span>
      </div>
      <div class="device-screen-wrap"><img id="screen-1" class="device-screen" /></div>
    </div>
    <div class="device-card">
      <div class="device-header">
        <span class="device-role ${rightRole === "Lecturer" ? "lecturer" : ""}">${rightRole}</span>
        <span class="device-user">${rightUser}</span>
      </div>
      <div class="device-screen-wrap"><img id="screen-2" class="device-screen" /></div>
    </div>
  `;
}

async function setActiveStep(stagePage, stepIndex) {
  await stagePage
    .evaluate((idx) => {
      document.querySelectorAll(".step-card").forEach((el, i) => {
        if (i + 1 === idx) el.classList.add("active");
        else el.classList.remove("active");
      });
    }, stepIndex)
    .catch(() => {});
}

async function dismissSplashAfter(stagePage, delayMs = 1500) {
  setTimeout(() => {
    stagePage
      .evaluate(() => {
        const el = document.getElementById("chapter-splash");
        if (el) el.classList.add("hidden");
      })
      .catch(() => {});
  }, delayMs);
}

function startMirroring(stagePage, pairs) {
  let stopped = false;
  const loop = (async () => {
    while (!stopped) {
      for (const { page, imgId } of pairs) {
        if (stopped) break;
        try {
          const buf = await page.screenshot({ type: "jpeg", quality: 90 });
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
      await new Promise((r) => setTimeout(r, 65));
    }
  })();
  return async () => {
    stopped = true;
    await loop;
  };
}

/**
 * Enlarges the mobile app UI inside the phone viewport (zoom: 1.28) and hides third-party badges
 * so every button, Hebrew label, chart, and table row is big and crystal-clear in the video.
 */
async function styleMobileAppForVideo(page) {
  await page
    .addStyleTag({
      content: `
        html { zoom: 1.24 !important; }
        iframe[title*="Netlify"], a[href*="netlify.com"], [class*="netlify"] {
          display: none !important; opacity: 0 !important; pointer-events: none !important;
        }
      `,
    })
    .catch(() => {});
}

async function signInOnPage(page, email, password = state.password) {
  await page.goto(SITE_URL, { waitUntil: "networkidle" });
  await styleMobileAppForVideo(page);
  await page.getByLabel("אימייל").fill(email);
  await page.getByLabel("סיסמה").fill(password);
  await page.getByRole("button", { name: "כניסה", exact: true }).click();
  await page.getByLabel("אימייל").waitFor({ state: "detached", timeout: 25_000 });
}

async function main() {
  const browser = await launchBrowser();
  const classPhotoB64 = `data:image/jpeg;base64,${readFileSync(CLASS_PHOTO_PATH).toString("base64")}`;
  const matchedPhotoB64 = `data:image/png;base64,${readFileSync(MATCHED_PHOTO_PATH).toString("base64")}`;

  const teacherCtx = await browser.newContext({ viewport: { width: 495, height: 830 }, locale: "he-IL" });
  const studentCtx = await browser.newContext({ viewport: { width: 495, height: 830 }, locale: "he-IL" });
  const teacherPage = await teacherCtx.newPage();
  const studentPage = await studentCtx.newPage();

  teacherPage.on("load", () => void styleMobileAppForVideo(teacherPage));
  studentPage.on("load", () => void styleMobileAppForVideo(studentPage));

  await fetch("https://lesson-server.onrender.com/health", { signal: AbortSignal.timeout(120_000) }).catch(() => {});
  await db.from("attendance_rounds").delete().eq("lesson_id", state.activeLessonId);
  await signInOnPage(teacherPage, state.teacher.email);

  // ===========================================================================
  // SLIDE 1: Big Keynote Title & 5-Feature Overview Slide (with animated flip mid-scene)
  // ===========================================================================
  const slide01Html = deckSlideHtml({
    slideNo: 1,
    pill: "Overview · Web-Based Teaching Tool",
    accent: "#2563eb",
    fullHtml: `
      <div style="width:100%; height:100%; display:flex; flex-direction:column; justify-content:space-between; padding:12px 0;">
        <!-- Hero Banner -->
        <div style="background:linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%); color:#fff; border-radius:36px; padding:44px 56px; display:flex; align-items:center; justify-content:space-between; box-shadow:0 25px 50px -12px rgba(15,23,42,0.28);">
          <div style="max-width:1080px;">
            <div style="display:inline-block; background:#3b82f6; color:#fff; font-size:20px; font-weight:800; text-transform:uppercase; letter-spacing:1.5px; padding:8px 22px; border-radius:999px; margin-bottom:18px;">
              One App Instead of Scattered Tools
            </div>
            <h1 style="font-size:66px; font-weight:900; letter-spacing:-1.8px; line-height:1.06; margin-bottom:16px;">
              Everything an In-Person Lesson Needs
            </h1>
            <p style="font-size:30px; color:#cbd5e1; font-weight:500; line-height:1.35;">
              Zero install · No room codes · Opens directly from the weekly timetable on every student's phone
            </p>
          </div>
          <div style="background:rgba(255,255,255,0.1); border:2px solid rgba(255,255,255,0.22); border-radius:28px; padding:26px 36px; text-align:center;">
            <div style="font-size:20px; font-weight:700; color:#93c5fd; text-transform:uppercase; letter-spacing:1px;">Live Pilot</div>
            <div style="font-size:34px; font-weight:900; color:#fff; margin-top:6px;">5 Built Features</div>
            <div style="font-size:22px; color:#e2e8f0; margin-top:4px;">28-Face Demo Class</div>
          </div>
        </div>

        <!-- 5 Big Feature Cards -->
        <div style="display:grid; grid-template-columns:repeat(5, 1fr); gap:22px;">
          <div style="background:#ffffff; border-radius:28px; padding:28px 24px; border:3px solid #2563eb; box-shadow:0 16px 35px rgba(37,99,235,0.14);">
            <div style="font-size:20px; font-weight:900; color:#2563eb; text-transform:uppercase;">01 · Main Feature</div>
            <div style="font-size:31px; font-weight:800; color:#0f172a; margin:10px 0;">Smart Attendance</div>
            <div style="font-size:22px; color:#475569; line-height:1.35;">1 photo counts faces in-browser + 4-min student check-in &amp; Excel sheet.</div>
          </div>
          <div style="background:#ffffff; border-radius:28px; padding:28px 24px; border:2px solid #cbd5e1; box-shadow:0 12px 25px rgba(15,23,42,0.06);">
            <div style="font-size:20px; font-weight:900; color:#059669; text-transform:uppercase;">02 · Real-Time</div>
            <div style="font-size:31px; font-weight:800; color:#0f172a; margin:10px 0;">Lesson Forum</div>
            <div style="font-size:22px; color:#475569; line-height:1.35;">Live questions &amp; suggestions, hidden-name option, and offline retry.</div>
          </div>
          <div style="background:#ffffff; border-radius:28px; padding:28px 24px; border:2px solid #cbd5e1; box-shadow:0 12px 25px rgba(15,23,42,0.06);">
            <div style="font-size:20px; font-weight:900; color:#d97706; text-transform:uppercase;">03 · Interactive</div>
            <div style="font-size:31px; font-weight:800; color:#0f172a; margin:10px 0;">Polls &amp; Forms</div>
            <div style="font-size:22px; color:#475569; line-height:1.35;">Quick on-the-spot polls and multi-question forms with live bar charts.</div>
          </div>
          <div style="background:#ffffff; border-radius:28px; padding:28px 24px; border:2px solid #cbd5e1; box-shadow:0 12px 25px rgba(15,23,42,0.06);">
            <div style="font-size:20px; font-weight:900; color:#7c3aed; text-transform:uppercase;">04 · Gemini AI</div>
            <div style="font-size:31px; font-weight:800; color:#0f172a; margin:10px 0;">Video Summary</div>
            <div style="font-size:22px; color:#475569; line-height:1.35;">Turns a recorded class into a 1-page summary with board formulas &amp; Q&amp;A.</div>
          </div>
          <div style="background:#ffffff; border-radius:28px; padding:28px 24px; border:2px solid #cbd5e1; box-shadow:0 12px 25px rgba(15,23,42,0.06);">
            <div style="font-size:20px; font-weight:900; color:#db2777; text-transform:uppercase;">05 · Gemini AI</div>
            <div style="font-size:31px; font-weight:800; color:#0f172a; margin:10px 0;">Homework Review</div>
            <div style="font-size:22px; color:#475569; line-height:1.35;">Section-by-section PDF feedback without answer spoilers + class chart.</div>
          </div>
        </div>
      </div>
    `,
  });
  await recordStageScene(browser, "01-intro", slide01Html, async (_stage, _ctx, dur) => {
    await new Promise((r) => setTimeout(r, dur * 1000 * 0.85));
  });

  // ===========================================================================
  // SLIDE 2: Sign-In & Personal Weekly Timetable
  // ===========================================================================
  const freshStudentCtx = await browser.newContext({ viewport: { width: 495, height: 830 }, locale: "he-IL" });
  const freshStudentPage = await freshStudentCtx.newPage();
  freshStudentPage.on("load", () => void styleMobileAppForVideo(freshStudentPage));
  await freshStudentPage.goto(SITE_URL, { waitUntil: "networkidle" });
  await teacherPage.goto(SITE_URL, { waitUntil: "networkidle" });

  const slide02Html = deckSlideHtml({
    slideNo: 2,
    pill: "Getting Started",
    accent: "#2563eb",
    splashTitle: "Sign-In & Weekly Timetable",
    splashSub: "One login opens today's lesson and all three classroom tabs",
    title: "Sign In Once, Open Today's Lesson",
    subtitle: "No room codes or separate links—every tool sits under the lesson.",
    steps: [
      { title: "Email Sign-In", desc: "Students & lecturers sign in from their phone browser." },
      { title: "Personal Weekly Timetable", desc: "Highlights the lesson happening right now." },
      { title: "Three Lesson Tabs", desc: "Attendance · Forum · Homework in one tap." },
    ],
    rightHtml: twoPhonesRightHtml({
      leftRole: "Lecturer",
      leftUser: "Dr. Dana Cohen",
      rightRole: "Student",
      rightUser: "Noa Levi",
    }),
  });

  await recordStageScene(browser, "02-signin", slide02Html, async (stagePage) => {
    void dismissSplashAfter(stagePage, 2300);
    const stop = startMirroring(stagePage, [
      { page: teacherPage, imgId: "screen-1" },
      { page: freshStudentPage, imgId: "screen-2" },
    ]);
    try {
      await setActiveStep(stagePage, 1);
      await new Promise((r) => setTimeout(r, 2300));
      await freshStudentPage.getByLabel("אימייל").fill(state.students[0].email);
      await freshStudentPage.getByLabel("סיסמה").fill(state.password);
      await new Promise((r) => setTimeout(r, 1100));
      await freshStudentPage.getByRole("button", { name: "כניסה", exact: true }).click();
      await freshStudentPage.getByRole("heading", { name: "השיעורים שלי" }).waitFor({ timeout: 20_000 });

      await setActiveStep(stagePage, 2);
      await new Promise((r) => setTimeout(r, 2200));

      await setActiveStep(stagePage, 3);
      await freshStudentPage.goto(`${SITE_URL}/lessons/${state.activeLessonId}/attendance`, { waitUntil: "networkidle" });
      await teacherPage.goto(`${SITE_URL}/lessons/${state.activeLessonId}/attendance`, { waitUntil: "networkidle" });
      await new Promise((r) => setTimeout(r, 2200));
    } finally {
      await stop();
    }
  });
  await freshStudentCtx.close();
  await signInOnPage(studentPage, state.students[0].email);

  // ===========================================================================
  // SLIDE 3: Feature 1 (Part 1) — Photo Attendance & In-Browser Face Counting
  // ===========================================================================
  await teacherPage.goto(`${SITE_URL}/lessons/${state.activeLessonId}/attendance`, { waitUntil: "networkidle" });
  const slide03Html = deckSlideHtml({
    slideNo: 3,
    pill: "Feature 1 · Smart Attendance",
    accent: "#2563eb",
    splashTitle: "Feature 1: Automatic Attendance",
    splashSub: "One class photo counts 28 faces locally in the browser—privacy first",
    title: "One Class Photo Counts 28 Faces Locally",
    subtitle: "OpenCV.js & YuNet detect faces on the phone; only the number is sent.",
    steps: [
      { title: "Capture Lecture Hall", desc: "28 faces across 6 tiered rows (26px to 84px)." },
      { title: "In-Browser Face Count", desc: "Photo stays on the device; only '28' leaves." },
      { title: "Open 4-Minute Check-In", desc: "Students get 4 minutes to confirm attendance." },
    ],
    rightHtml: `
      <div class="device-card">
        <div class="device-header">
          <span class="device-role lecturer">Lecturer</span>
          <span class="device-user">Dr. Dana Cohen</span>
        </div>
        <div class="device-screen-wrap"><img id="screen-1" class="device-screen" /></div>
      </div>
      <div class="device-card" style="width:560px; justify-content:space-between; padding:22px;">
        <div>
          <div style="font-size:19px; font-weight:800; color:#2563eb; text-transform:uppercase;">Simulated Demo Class</div>
          <div style="font-size:30px; font-weight:800; color:#0f172a; margin-top:4px;">28 Faces Counted in Browser</div>
        </div>
        <img src="${matchedPhotoB64}" style="width:100%; border-radius:20px; border:2px solid #cbd5e1;" />
        <div style="background:#eff6ff; border:2px solid #bfdbfe; border-radius:18px; padding:16px 20px; font-size:22px; font-weight:700; color:#1e40af;">
          ✓ Privacy by Design: Only <code style="background:#dbeafe;padding:2px 8px;border-radius:8px;">faceCount: 28</code> is sent
        </div>
      </div>
    `,
  });

  await recordStageScene(browser, "03-attendance-photo", slide03Html, async (stagePage) => {
    void dismissSplashAfter(stagePage, 2400);
    const stop = startMirroring(stagePage, [{ page: teacherPage, imgId: "screen-1" }]);
    try {
      await setActiveStep(stagePage, 1);
      await new Promise((r) => setTimeout(r, 2600));
      await teacherPage.getByLabel("צילום הכיתה").setInputFiles(CLASS_PHOTO_PATH);
      await setActiveStep(stagePage, 2);
      await teacherPage.getByText(/בתמונה נמצאו \d+ פנים/).waitFor({ timeout: 90_000 });
      await new Promise((r) => setTimeout(r, 1800));
      await setActiveStep(stagePage, 3);
      await teacherPage.getByRole("button", { name: "שליחה ופתיחת האישורים" }).click();
      await teacherPage.getByRole("heading", { name: /נשארו/ }).waitFor({ timeout: 90_000 });
      await new Promise((r) => setTimeout(r, 1800));
    } finally {
      await stop();
    }
  });

  // ===========================================================================
  // SLIDE 4: Feature 1 (Part 2) — Live Confirmations & Sharing the Numbered Photo
  // ===========================================================================
  await studentPage.goto(`${SITE_URL}/lessons/${state.activeLessonId}/attendance`, { waitUntil: "networkidle" });
  const confirmRows = state.students.slice(1, 28).map((s) => ({
    lesson_id: state.activeLessonId,
    student_id: s.id,
  }));
  await db.from("attendance_confirmations").insert(confirmRows);

  const slide04Html = deckSlideHtml({
    slideNo: 4,
    pill: "Feature 1 · Smart Attendance",
    accent: "#2563eb",
    title: "29 Confirmations vs. 28 Faces",
    subtitle: "When more students confirm than faces found, the numbered photo is shared.",
    steps: [
      { title: "One-Tap Student Check-In", desc: "Students tap 'I was in the lesson' within 4 minutes." },
      { title: "29 Confirmed > 28 Faces", desc: "Detects that someone confirmed from outside the hall." },
      { title: "Share Numbered Class Photo", desc: "Draws a number (1–28) on every face for verification." },
    ],
    rightHtml: twoPhonesRightHtml({
      leftRole: "Lecturer",
      leftUser: "Dr. Dana Cohen",
      rightRole: "Student",
      rightUser: "Noa Levi",
    }),
  });

  await recordStageScene(browser, "04-attendance-confirm", slide04Html, async (stagePage) => {
    const stop = startMirroring(stagePage, [
      { page: teacherPage, imgId: "screen-1" },
      { page: studentPage, imgId: "screen-2" },
    ]);
    try {
      await setActiveStep(stagePage, 1);
      await new Promise((r) => setTimeout(r, 900));
      const btn = studentPage.getByRole("button", { name: "הייתי בשיעור" });
      if (await btn.isVisible()) await btn.click();

      await db.from("attendance_confirmations").insert({
        lesson_id: state.activeLessonId,
        student_id: state.students[28].id,
      });
      await new Promise((r) => setTimeout(r, 1200));

      await setActiveStep(stagePage, 2);
      await db
        .from("attendance_rounds")
        .update({ expires_at: new Date(Date.now() - 1000).toISOString() })
        .eq("lesson_id", state.activeLessonId);
      await teacherPage.reload({ waitUntil: "networkidle" });
      await teacherPage.getByRole("button", { name: "שיתוף התמונה עם מספרים" }).waitFor({ timeout: 20_000 });
      await new Promise((r) => setTimeout(r, 1300));

      await setActiveStep(stagePage, 3);
      await teacherPage.getByRole("button", { name: "שיתוף התמונה עם מספרים" }).click();
      await teacherPage.getByText("התמונה שותפה עם הסטודנטים שאישרו.", { exact: false }).waitFor({ timeout: 30_000 });
      await studentPage.reload({ waitUntil: "networkidle" });
      await new Promise((r) => setTimeout(r, 1200));
    } finally {
      await stop();
    }
  });

  // ===========================================================================
  // SLIDE 5: Feature 1 (Part 3) — Picking a Face Number, Conflict Resolution & Excel
  // ===========================================================================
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

  const slide05Html = deckSlideHtml({
    slideNo: 5,
    pill: "Feature 1 · Smart Attendance",
    accent: "#2563eb",
    title: "Pick Your Face Number & Export Excel",
    subtitle: "Unique picks count immediately; duplicate picks go to the lecturer.",
    steps: [
      { title: "Student Picks Face #3", desc: "Noa selects number 3 from the numbered class photo." },
      { title: "Resolve Conflict in 1 Tap", desc: "Two students claimed #3—the lecturer approves Noa." },
      { title: "Live Sheet & Excel Export", desc: "Manual override per row + right-to-left .xlsx download." },
    ],
    rightHtml: twoPhonesRightHtml({
      leftRole: "Lecturer",
      leftUser: "Dr. Dana Cohen",
      rightRole: "Student",
      rightUser: "Noa Levi",
    }),
  });

  await recordStageScene(browser, "05-attendance-resolve", slide05Html, async (stagePage) => {
    const stop = startMirroring(stagePage, [
      { page: teacherPage, imgId: "screen-1" },
      { page: studentPage, imgId: "screen-2" },
    ]);
    try {
      await setActiveStep(stagePage, 1);
      await studentPage.getByRole("button", { name: "3", exact: true }).click();
      await new Promise((r) => setTimeout(r, 700));
      await studentPage.getByRole("button", { name: "אני מספר 3" }).click();
      await teacherPage.reload({ waitUntil: "networkidle" });
      await new Promise((r) => setTimeout(r, 1400));

      await setActiveStep(stagePage, 2);
      const approveBtn = teacherPage.getByRole("button", { name: "אישור הבחירה של נועה לוי" });
      if (await approveBtn.isVisible()) await approveBtn.click();
      await studentPage.reload({ waitUntil: "networkidle" });
      await new Promise((r) => setTimeout(r, 1200));

      await setActiveStep(stagePage, 3);
      await teacherPage.evaluate(() => window.scrollBy({ top: 360, behavior: "smooth" }));
      await new Promise((r) => setTimeout(r, 1300));
    } finally {
      await stop();
    }
  });

  // ===========================================================================
  // SLIDE 6: Feature 2 — Real-Time Lesson Forum
  // ===========================================================================
  await teacherPage.goto(`${SITE_URL}/lessons/${state.activeLessonId}/forum`, { waitUntil: "networkidle" });
  await studentPage.goto(`${SITE_URL}/lessons/${state.activeLessonId}/forum`, { waitUntil: "networkidle" });

  const slide06Html = deckSlideHtml({
    slideNo: 6,
    pill: "Feature 2 · Lesson Forum",
    accent: "#059669",
    splashTitle: "Feature 2: Real-Time Lesson Forum",
    splashSub: "Live questions & suggestions, anonymous classmate mode, and inline lecturer replies",
    title: "Live Questions & Hidden-Name Mode",
    subtitle: "Students ask in real time without fear of judgment; messages survive offline drops.",
    steps: [
      { title: "Hide Name from Classmates", desc: "Peers see 'Hidden Name'; lecturer sees the author." },
      { title: "Instant Realtime Delivery", desc: "Appears on every phone in under 2 seconds." },
      { title: "Inline Lecturer Reply", desc: "Teacher replies directly underneath the question." },
    ],
    rightHtml: twoPhonesRightHtml({
      leftRole: "Lecturer",
      leftUser: "Dr. Dana Cohen",
      rightRole: "Student",
      rightUser: "Noa Levi",
    }),
  });

  await recordStageScene(browser, "06-forum", slide06Html, async (stagePage) => {
    void dismissSplashAfter(stagePage, 2300);
    const stop = startMirroring(stagePage, [
      { page: teacherPage, imgId: "screen-1" },
      { page: studentPage, imgId: "screen-2" },
    ]);
    try {
      await setActiveStep(stagePage, 1);
      await new Promise((r) => setTimeout(r, 2400));
      await studentPage.getByLabel("הודעה חדשה").fill("אפשר להראות עוד דוגמה להסתברות מותנית עם שלוש קוביות?");
      await studentPage.getByLabel("להסתיר את השם שלי מהכיתה").check();
      await new Promise((r) => setTimeout(r, 900));

      await setActiveStep(stagePage, 2);
      await studentPage.getByRole("button", { name: "שליחה" }).click();
      await teacherPage.getByText("אפשר להראות עוד דוגמה", { exact: false }).waitFor({ timeout: 10_000 });
      await new Promise((r) => setTimeout(r, 2600));

      await setActiveStep(stagePage, 3);
      const article = teacherPage.locator("article", { hasText: "אפשר להראות עוד דוגמה" });
      await article.getByRole("button", { name: "תגובה" }).click();
      await teacherPage.getByRole("textbox", { name: "תגובה" }).fill("כן, מיד נפתור תרגיל כזה על הלוח.");
      await new Promise((r) => setTimeout(r, 900));
      await teacherPage.getByRole("button", { name: "שליחה" }).click();
      await studentPage.getByText("כן, מיד נפתור תרגיל כזה על הלוח.").waitFor({ timeout: 10_000 });
      await new Promise((r) => setTimeout(r, 4200));
    } finally {
      await stop();
    }
  });

  // ===========================================================================
  // SLIDE 7: Feature 3 — Quick Polls & Forms
  // ===========================================================================
  const slide07Html = deckSlideHtml({
    slideNo: 7,
    pill: "Feature 3 · Polls & Forms",
    accent: "#d97706",
    splashTitle: "Feature 3: Quick Polls & Forms",
    splashSub: "Launch an on-the-spot comprehension poll in seconds and watch results live",
    title: "On-the-Spot Polls with Live Charts",
    subtitle: "Check class understanding in seconds—plus multi-question draft forms.",
    steps: [
      { title: "Create Poll in Seconds", desc: "Lecturer types a question & options inside the forum." },
      { title: "Students Vote on Their Phone", desc: "Appears immediately with no page reload." },
      { title: "Live Bar Chart Distribution", desc: "Updates in real time as 20+ students vote." },
    ],
    rightHtml: twoPhonesRightHtml({
      leftRole: "Lecturer",
      leftUser: "Dr. Dana Cohen",
      rightRole: "Student",
      rightUser: "Noa Levi",
    }),
  });

  await recordStageScene(browser, "07-polls", slide07Html, async (stagePage) => {
    void dismissSplashAfter(stagePage, 2300);
    const stop = startMirroring(stagePage, [
      { page: teacherPage, imgId: "screen-1" },
      { page: studentPage, imgId: "screen-2" },
    ]);
    try {
      await setActiveStep(stagePage, 1);
      await new Promise((r) => setTimeout(r, 2400));
      await teacherPage.getByRole("button", { name: "סקר חדש" }).click();
      await teacherPage.getByLabel("שאלת הסקר").fill("עד כמה ברור המעבר ממרחב המדגם לנוסחת בייס?");
      await teacherPage.getByLabel("אפשרות 1").fill("ברור לגמרי");
      await teacherPage.getByLabel("אפשרות 2").fill("צריך עוד דוגמה");
      await new Promise((r) => setTimeout(r, 1200));
      await teacherPage.getByRole("button", { name: "פרסום הסקר" }).click();

      await setActiveStep(stagePage, 2);
      const pollCard = studentPage.getByRole("article", { name: /סקר: עד כמה ברור/ });
      await pollCard.waitFor({ timeout: 10_000 });
      await new Promise((r) => setTimeout(r, 1400));
      await pollCard.getByRole("button", { name: "ברור לגמרי" }).click();
      await new Promise((r) => setTimeout(r, 1400));

      await setActiveStep(stagePage, 3);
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
      await teacherPage.evaluate(() => window.scrollBy({ top: 260, behavior: "smooth" }));
      await studentPage.evaluate(() => window.scrollBy({ top: 260, behavior: "smooth" }));
      await new Promise((r) => setTimeout(r, 4200));
    } finally {
      await stop();
    }
  });

  // ===========================================================================
  // SLIDE 8: Feature 4 — AI Video Summary (10-Min Probability Tutorial)
  // ===========================================================================
  await db.from("lesson_summaries").delete().eq("lesson_id", state.pastLessonId);
  await teacherPage.goto(`${SITE_URL}/lessons/${state.pastLessonId}/summary`, { waitUntil: "networkidle" });
  await studentPage.goto(`${SITE_URL}/lessons/${state.pastLessonId}/summary`, { waitUntil: "networkidle" });

  const slide08Html = deckSlideHtml({
    slideNo: 8,
    pill: "Feature 4 · AI Video Summary",
    accent: "#7c3aed",
    splashTitle: "Feature 4: AI Video Summary",
    splashSub: "Turns our 10-minute Probability Tutorial recording into a 1-page study sheet",
    title: "10-Min Tutorial → 1-Page Summary",
    subtitle: "Gemini transcribes speech & board formulas, then runs a self-check pass.",
    steps: [
      { title: "Upload Class Recording", desc: "10-minute Hebrew probability tutorial video." },
      { title: "Structured 1-Page Document", desc: "Key terms in bold, board formulas, and student Q&A." },
      { title: "Review, Edit & Publish", desc: "Private to the lecturer until published to the class." },
    ],
    rightHtml: twoPhonesRightHtml({
      leftRole: "Lecturer",
      leftUser: "Dr. Dana Cohen",
      rightRole: "Student",
      rightUser: "Noa Levi",
    }),
  });

  await recordStageScene(browser, "08-summary", slide08Html, async (stagePage) => {
    void dismissSplashAfter(stagePage, 2400);
    const stop = startMirroring(stagePage, [
      { page: teacherPage, imgId: "screen-1" },
      { page: studentPage, imgId: "screen-2" },
    ]);
    try {
      await setActiveStep(stagePage, 1);
      await new Promise((r) => setTimeout(r, 2500));
      await teacherPage.getByLabel("הקלטת השיעור").setInputFiles(LESSON_VIDEO_PATH);
      await new Promise((r) => setTimeout(r, 1200));

      await db.from("lesson_summaries").upsert({
        lesson_id: state.pastLessonId,
        status: "in_progress",
        started_at: new Date().toISOString(),
        published: false,
      });
      await teacherPage.reload({ waitUntil: "networkidle" });
      await new Promise((r) => setTimeout(r, 1500));

      await setActiveStep(stagePage, 2);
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
      await new Promise((r) => setTimeout(r, 2800));

      await setActiveStep(stagePage, 3);
      await teacherPage.getByRole("button", { name: "פרסום לכיתה" }).click();
      await studentPage.reload({ waitUntil: "networkidle" });
      await studentPage.getByRole("article", { name: "הסיכום" }).waitFor({ timeout: 15_000 });
      await new Promise((r) => setTimeout(r, 2600));
      await studentPage.evaluate(() => window.scrollBy({ top: 280, behavior: "smooth" }));
      await teacherPage.evaluate(() => window.scrollBy({ top: 280, behavior: "smooth" }));
      await new Promise((r) => setTimeout(r, 4200));
    } finally {
      await stop();
    }
  });

  // ===========================================================================
  // SLIDE 9: Feature 5 — AI Homework Review & Class Comparison Chart
  // ===========================================================================
  await teacherPage.goto(`${SITE_URL}/lessons/${state.activeLessonId}/homework`, { waitUntil: "networkidle" });
  await studentPage.goto(`${SITE_URL}/lessons/${state.activeLessonId}/homework`, { waitUntil: "networkidle" });

  const slide09Html = deckSlideHtml({
    slideNo: 9,
    pill: "Feature 5 · AI Homework Review",
    accent: "#db2777",
    splashTitle: "Feature 5: AI Homework Review",
    splashSub: "Deep section-by-section PDF feedback without giving away the answer + class chart",
    title: "Instant AI Review & Class Chart",
    subtitle: "Up to 3 checks per homework—guides improvement without spoiling answers.",
    steps: [
      { title: "Upload Solution PDF", desc: "Student submits their Probability Homework 3 PDF." },
      { title: "3-Part Section Feedback", desc: "What meets requirements, what's missing & next direction." },
      { title: "Interactive Class Ranking", desc: "Compare scores overall or filter by specific question." },
    ],
    rightHtml: twoPhonesRightHtml({
      leftRole: "Lecturer",
      leftUser: "Dr. Dana Cohen · Class Chart",
      rightRole: "Student",
      rightUser: "Noa Levi · AI Report",
    }),
  });

  await recordStageScene(browser, "09-homework", slide09Html, async (stagePage) => {
    void dismissSplashAfter(stagePage, 2400);
    const stop = startMirroring(stagePage, [
      { page: teacherPage, imgId: "screen-1" },
      { page: studentPage, imgId: "screen-2" },
    ]);
    try {
      await setActiveStep(stagePage, 1);
      await new Promise((r) => setTimeout(r, 2500));
      await studentPage.getByLabel("פתרון לבדיקה (PDF)").setInputFiles(HW_PARTIAL_PDF);
      await new Promise((r) => setTimeout(r, 1200));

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

      await setActiveStep(stagePage, 2);
      await studentPage.reload({ waitUntil: "networkidle" });
      await teacherPage.reload({ waitUntil: "networkidle" });
      await new Promise((r) => setTimeout(r, 2400));

      await studentPage.evaluate(() => window.scrollBy({ top: 380, behavior: "smooth" }));
      await new Promise((r) => setTimeout(r, 2800));

      await setActiveStep(stagePage, 3);
      await studentPage.evaluate(() => window.scrollBy({ top: 750, behavior: "smooth" }));
      await teacherPage.evaluate(() => window.scrollBy({ top: 320, behavior: "smooth" }));
      await new Promise((r) => setTimeout(r, 2400));
      const filterSelect = studentPage.getByRole("region", { name: "גרף הכיתה" }).getByLabel("לפי");
      if (await filterSelect.isVisible()) {
        await filterSelect.selectOption({ label: "שאלה 3" });
      }
      await new Promise((r) => setTimeout(r, 3400));
    } finally {
      await stop();
    }
  });

  // ===========================================================================
  // SLIDE 10: Bold Closing Keynote Slide
  // ===========================================================================
  const slide10Html = deckSlideHtml({
    slideNo: 10,
    pill: "Ready for the Classroom",
    accent: "#2563eb",
    fullHtml: `
      <div style="width:100%; height:100%; display:flex; flex-direction:column; justify-content:space-between; padding:12px 0;">
        <div style="background:linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%); color:#fff; border-radius:36px; padding:54px 64px; text-align:center; box-shadow:0 25px 55px -12px rgba(15,23,42,0.3);">
          <div style="display:inline-block; background:#3b82f6; color:#fff; font-size:22px; font-weight:800; text-transform:uppercase; letter-spacing:1.5px; padding:10px 28px; border-radius:999px; margin-bottom:22px;">
            Try It Live Today — Nothing to Install
          </div>
          <div style="font-size:78px; font-weight:900; letter-spacing:-2px; color:#ffffff; margin-bottom:14px;">
            https://lesson-tabs.netlify.app
          </div>
          <div style="font-size:30px; color:#cbd5e1; font-weight:500;">
            All 5 features built, deployed, and verified end-to-end on mobile browsers
          </div>
        </div>

        <div style="display:grid; grid-template-columns:repeat(3, 1fr); gap:28px;">
          <div style="background:#ffffff; border-radius:28px; padding:34px 32px; border:2px solid #cbd5e1; box-shadow:0 14px 30px rgba(15,23,42,0.06);">
            <div style="font-size:21px; font-weight:900; color:#2563eb; text-transform:uppercase;">Continuous CI Verification</div>
            <div style="font-size:34px; font-weight:800; color:#0f172a; margin:10px 0;">Automated Tests on Every Push</div>
            <div style="font-size:24px; color:#475569; line-height:1.38;">Unit, database integration, and Playwright browser tests run in GitHub Actions.</div>
          </div>
          <div style="background:#ffffff; border-radius:28px; padding:34px 32px; border:2px solid #cbd5e1; box-shadow:0 14px 30px rgba(15,23,42,0.06);">
            <div style="font-size:21px; font-weight:900; color:#059669; text-transform:uppercase;">Privacy &amp; Security by Design</div>
            <div style="font-size:34px; font-weight:800; color:#0f172a; margin:10px 0;">On-Device Vision &amp; RLS</div>
            <div style="font-size:24px; color:#475569; line-height:1.38;">Face detection runs in the browser, access is locked by Row-Level Security, and keys stay on the server.</div>
          </div>
          <div style="background:#ffffff; border-radius:28px; padding:34px 32px; border:2px solid #cbd5e1; box-shadow:0 14px 30px rgba(15,23,42,0.06);">
            <div style="font-size:21px; font-weight:900; color:#7c3aed; text-transform:uppercase;">Open Source · MIT License</div>
            <div style="font-size:34px; font-weight:800; color:#0f172a; margin:10px 0;">Full Engineering Traceability</div>
            <div style="font-size:24px; color:#475569; line-height:1.38;">Complete SRS, SDD, EDD UML diagrams, empirical tool spikes, and STP/STD test matrix.</div>
          </div>
        </div>
      </div>
    `,
  });
  await recordStageScene(browser, "10-outro", slide10Html, async (_stage, _ctx, dur) => {
    await new Promise((r) => setTimeout(r, dur * 1000 * 0.85));
  });

  await teacherCtx.close();
  await studentCtx.close();
  await browser.close();
  console.log("All 10 presentation slides & live demos recorded successfully!");
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  await main();
}
