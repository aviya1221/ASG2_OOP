/**
 * Generates the English AI narration MP3 files (one per scene) and the Hebrew .srt / .vtt subtitle tracks.
 *
 * Key guarantees:
 * 1. Continuous speech with ZERO dead silence: `leadInSec = 0.25s`, `pauseAfterSec = 0.45s`.
 *    Every scene's duration matches its spoken narration, and features 06–09 have fuller spoken
 *    descriptions (~14–16s of continuous narration) so there is plenty of reading time without
 *    any silent gaps.
 * 2. 100% unified narrator voice across all 10 scenes (`Gemini 2.5 Flash/Pro TTS — Puck`, with
 *    automatic rate-limit backoff so all 10 clips use the exact same voice).
 *
 * Usage:
 *   node --env-file=../../app/.env.render voice.mjs
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync, existsSync, unlinkSync, readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import ffmpegPath from "ffmpeg-static";

const __dirname = dirname(fileURLToPath(import.meta.url));
const AUDIO_DIR = join(__dirname, "source", "audio");
mkdirSync(AUDIO_DIR, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export const SCENES = [
  {
    id: "01-intro",
    leadInSec: 0.2,
    pauseAfterSec: 0.45,
    en: "In-person lessons run on scattered tools, each with its own login. Lesson Tabs puts everything a lesson needs in one web app on every student's phone.",
    he: [
      "שיעורים פרונטליים מתנהלים בכלים מפוזרים, שלכל אחד מהם התחברות משלו.",
      "Lesson Tabs מרכזת את כל מה שהשיעור צריך באפליקציית ווב אחת, בטלפון של כל סטודנט.",
    ],
  },
  {
    id: "02-signin",
    leadInSec: 0.25,
    pauseAfterSec: 0.45,
    en: "Sign in with your email, open the weekly timetable, and enter today's lesson with three tabs: Attendance, Forum, and Homework.",
    he: [
      "מתחברים עם אימייל, פותחים את מערכת השעות השבועית,",
      "ונכנסים לשיעור של היום עם שלוש לשוניות: נוכחות, פורום ומטלות.",
    ],
  },
  {
    id: "03-attendance-photo",
    leadInSec: 0.25,
    pauseAfterSec: 0.45,
    en: "For attendance, the lecturer takes one class photo. Face detection runs locally in the browser—counting twenty-eight faces in our demo hall—and sends only the number.",
    he: [
      "לרישום נוכחות המרצה מצלם תמונה אחת של הכיתה.",
      "זיהוי הפנים רץ מקומית בדפדפן, סופר 28 פנים בכיתת הדמה, ושולח לשרת רק את המספר.",
    ],
  },
  {
    id: "04-attendance-confirm",
    leadInSec: 0.25,
    pauseAfterSec: 0.45,
    en: "Students tap 'I was in the lesson' within four minutes, updating the sheet live. When twenty-nine confirm for twenty-eight faces, the lecturer shares a numbered photo.",
    he: [
      "הסטודנטים לוחצים ״הייתי בשיעור״ תוך 4 דקות והגיליון מתעדכן בזמן אמת.",
      "כש־29 מאשרים מול 28 פנים בתמונה, המרצה משתף תמונה עם מספר על כל פרצוף.",
    ],
  },
  {
    id: "05-attendance-resolve",
    leadInSec: 0.25,
    pauseAfterSec: 0.45,
    en: "Each student picks their face number. When two claim number three, the lecturer decides with one tap, can edit any row, and downloads an Excel sheet.",
    he: [
      "כל סטודנט בוחר את המספר שלו. כששניים בוחרים במספר 3, המרצה מכריע בלחיצה,",
      "יכול לשנות ידנית כל שורה, ולהוריד גיליון נוכחות ב־Excel.",
    ],
  },
  {
    id: "06-forum",
    leadInSec: 0.25,
    pauseAfterSec: 0.45,
    en: "In the lesson forum, a student writes a question on the right phone and checks the box to hide their name from classmates. Once sent, it appears immediately on the lecturer's phone on the left, where the lecturer posts a direct reply underneath.",
    he: [
      "בפורום השיעור סטודנטית כותבת שאלה בטלפון הימני ומסמנת הסתרת שם מהכיתה.",
      "ההודעה מופיעה מיד אצל המרצה משמאל, שמגיבה ישירות מתחת לשאלה.",
    ],
  },
  {
    id: "07-polls",
    leadInSec: 0.25,
    pauseAfterSec: 0.45,
    en: "From the same forum, the lecturer opens the poll composer on the left and publishes a quick comprehension question. It pops up right away on the student's phone on the right, and as the class votes, the bar chart updates live on both screens.",
    he: [
      "מתוך הפורום המרצה פותחת משמאל סקר הבנה מהיר ומפרסמת אותו לכיתה.",
      "הסקר מופיע מיד אצל הסטודנטית מימין, וגרף התוצאות מתעדכן בזמן אמת בשני המסכים.",
    ],
  },
  {
    id: "08-summary",
    leadInSec: 0.25,
    pauseAfterSec: 0.45,
    en: "After class, the lecturer uploads our ten-minute probability tutorial recording on the left. Gemini transcribes the Hebrew speech and board formulas into a structured one-page summary with bold key terms and student questions, and publishing makes it visible to every student on the right.",
    he: [
      "אחרי השיעור המרצה מעלה משמאל את הקלטת תרגול ההסתברות בת 10 הדקות.",
      "מודל Gemini מפיק סיכום של עמוד אחד עם מושגי מפתח, נוסחאות ושאלות, והפרסום חושף אותו לסטודנטית מימין.",
    ],
  },
  {
    id: "09-homework",
    leadInSec: 0.25,
    pauseAfterSec: 0.45,
    en: "In the Homework tab, the student uploads a PDF solution on the right and receives a three-part AI review for every section—what meets the requirements, what is missing, and how to improve without spoiling the answer—while both screens show the interactive class comparison chart.",
    he: [
      "בלשונית המטלות הסטודנטית מעלה מימין פתרון ב־PDF ומקבלת משוב AI בשלושה חלקים לכל סעיף",
      "בלי לחשוף את התשובה הסופית, ובשני המסכים מוצג גרף ההשוואה הכיתתי לפי שאלות.",
    ],
  },
  {
    id: "10-outro",
    leadInSec: 0.2,
    pauseAfterSec: 0.5,
    en: "Nothing to install, and automated tests run on every push. Open Lesson Tabs and try it today.",
    he: [
      "בלי התקנה, ועם בדיקות אוטומטיות בכל עדכון קוד. פתחו את Lesson Tabs ונסו בעצמכם.",
    ],
  },
];

function textHash(text) {
  return createHash("sha256").update(`gemini:Puck:${text}`).digest("hex").slice(0, 16);
}

async function synthesizeWithGeminiTts(text, outPath) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("No GEMINI_API_KEY");
  const models = ["gemini-2.5-flash-preview-tts", "gemini-2.5-pro-preview-tts"];
  for (let attempt = 1; attempt <= 6; attempt++) {
    for (const model of models) {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: `Read this narration clearly, warmly, and at a steady, engaging presentation pace:\n\n${text}` }] }],
          generationConfig: {
            responseModalities: ["AUDIO"],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: "Puck" },
              },
            },
          },
        }),
      });
      if (res.status === 429 || res.status === 503) continue;
      if (!res.ok) continue;
      const json = await res.json();
      const part = json.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data);
      if (!part) continue;
      const pcmBuf = Buffer.from(part.inlineData.data, "base64");
      const rawPcmPath = `${outPath}.pcm`;
      writeFileSync(rawPcmPath, pcmBuf);
      execFileSync(
        ffmpegPath,
        ["-y", "-f", "s16le", "-ar", "24000", "-ac", "1", "-i", rawPcmPath, "-c:a", "libmp3lame", "-b:a", "128k", outPath],
        { stdio: "ignore" },
      );
      unlinkSync(rawPcmPath);
      return `gemini:${model}`;
    }
    const waitSec = 22 * attempt;
    console.log(`  Gemini TTS rate-limited, waiting ${waitSec}s to preserve unified Puck voice...`);
    await sleep(waitSec * 1000);
  }
  throw new Error("Gemini TTS exhausted retries");
}

function getAudioDurationSec(filePath) {
  try {
    execFileSync(ffmpegPath, ["-i", filePath], { stdio: ["ignore", "pipe", "pipe"] });
  } catch (err) {
    const stderr = err.stderr?.toString("utf8") ?? "";
    const m = /Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/.exec(stderr);
    if (m) return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
  }
  throw new Error(`Could not determine duration of ${filePath}`);
}

function formatSrtTime(seconds) {
  const ms = Math.round(seconds * 1000);
  const h = Math.floor(ms / 3600_000);
  const m = Math.floor((ms % 3600_000) / 60_000);
  const s = Math.floor((ms % 60_000) / 1000);
  const rem = ms % 1000;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")},${String(rem).padStart(3, "0")}`;
}

function formatVttTime(seconds) {
  return formatSrtTime(seconds).replace(",", ".");
}

async function main() {
  const hashFile = join(AUDIO_DIR, "hashes.json");
  const savedHashes = existsSync(hashFile) ? JSON.parse(readFileSync(hashFile, "utf8")) : {};

  // Seed initial hashes for scenes 01–05 & 10 that are already Gemini Puck in source/audio
  const preExistingGeminiIds = ["01-intro", "02-signin", "03-attendance-photo", "04-attendance-confirm", "05-attendance-resolve", "10-outro"];
  for (const id of preExistingGeminiIds) {
    const sc = SCENES.find((s) => s.id === id);
    const rawMp3 = join(AUDIO_DIR, `${id}-raw.mp3`);
    if (sc && existsSync(rawMp3) && !savedHashes[id]) {
      savedHashes[id] = textHash(sc.en);
    }
  }

  const manifest = [];
  let cursor = 0;
  const srtEntries = [];
  const vttEntries = ["WEBVTT", ""];
  let cueIndex = 1;

  for (const scene of SCENES) {
    const rawMp3 = join(AUDIO_DIR, `${scene.id}-raw.mp3`);
    const paddedMp3 = join(AUDIO_DIR, `${scene.id}.mp3`);
    const expectedHash = textHash(scene.en);
    let engineUsed = "gemini:Puck (cached)";

    if (!existsSync(rawMp3) || savedHashes[scene.id] !== expectedHash) {
      engineUsed = await synthesizeWithGeminiTts(scene.en, rawMp3);
      savedHashes[scene.id] = expectedHash;
      writeFileSync(hashFile, JSON.stringify(savedHashes, null, 2), "utf8");
    }

    const leadInSec = scene.leadInSec ?? 0.2;
    const leadInMs = Math.round(leadInSec * 1000);
    const speechSec = getAudioDurationSec(rawMp3);
    const totalSec = Number((leadInSec + speechSec + scene.pauseAfterSec).toFixed(2));

    execFileSync(
      ffmpegPath,
      [
        "-y",
        "-i",
        rawMp3,
        "-af",
        `adelay=${leadInMs}|${leadInMs},apad=pad_dur=${scene.pauseAfterSec}`,
        "-t",
        String(totalSec),
        "-ar",
        "44100",
        "-ac",
        "2",
        "-b:a",
        "128k",
        paddedMp3,
      ],
      { stdio: "ignore" },
    );

    const startSec = cursor;
    const endSec = Number((cursor + totalSec).toFixed(2));

    const lines = scene.he;
    const subStartBase = startSec + leadInSec;
    const subWindow = speechSec + 0.25;
    const segLen = subWindow / lines.length;
    lines.forEach((line, idx) => {
      const subStart = subStartBase + idx * segLen;
      const subEnd = Math.min(endSec - 0.08, subStartBase + (idx + 1) * segLen);
      const rtlLine = `\u200F${line}`;
      srtEntries.push(`${cueIndex}\n${formatSrtTime(subStart)} --> ${formatSrtTime(subEnd)}\n${rtlLine}\n`);
      vttEntries.push(`${cueIndex}\n${formatVttTime(subStart)} --> ${formatVttTime(subEnd)}\n${rtlLine}\n`);
      cueIndex++;
    });

    manifest.push({
      id: scene.id,
      leadInSec,
      speechSec: Number(speechSec.toFixed(2)),
      totalSec,
      startSec: Number(startSec.toFixed(2)),
      endSec,
      audioPath: paddedMp3,
      en: scene.en,
      he: scene.he,
    });
    console.log(`[${engineUsed}] ${scene.id}: speech=${speechSec.toFixed(1)}s, total=${totalSec.toFixed(1)}s (${startSec.toFixed(1)}s -> ${endSec.toFixed(1)}s)`);
    cursor = endSec;
  }

  writeFileSync(hashFile, JSON.stringify(savedHashes, null, 2), "utf8");

  const concatListPath = join(AUDIO_DIR, "concat.txt");
  writeFileSync(
    concatListPath,
    manifest.map((m) => `file '${m.audioPath.replace(/\\/g, "/")}'`).join("\n"),
    "utf8",
  );
  const fullAudioPath = join(AUDIO_DIR, "narration.mp3");
  execFileSync(
    ffmpegPath,
    ["-y", "-f", "concat", "-safe", "0", "-i", concatListPath, "-c:a", "libmp3lame", "-b:a", "128k", fullAudioPath],
    { stdio: "ignore" },
  );

  const srtPath = join(__dirname, "../assets/demo-video.he.srt");
  const vttPath = join(__dirname, "../assets/demo-video.he.vtt");
  writeFileSync(srtPath, srtEntries.join("\n"), "utf8");
  writeFileSync(vttPath, vttEntries.join("\n"), "utf8");

  const manifestPath = join(AUDIO_DIR, "manifest.json");
  writeFileSync(manifestPath, JSON.stringify({ unifiedEngine: "gemini:Puck", totalDurationSec: cursor, scenes: manifest }, null, 2), "utf8");
  console.log(`\nTotal video duration: ${cursor.toFixed(1)}s (${(cursor / 60).toFixed(2)} min)`);
  console.log(`Saved subtitles to ${srtPath} and ${vttPath}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  await main();
}
