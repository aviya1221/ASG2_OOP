/**
 * Generates the English AI narration MP3 files (one per scene) and the Hebrew .srt / .vtt subtitle tracks.
 * Guarantees a 100% unified voice across all 10 scenes:
 * - Scenes 01–07 already have cached Gemini 2.5 Flash TTS (`Puck` voice) in `source/audio/*-raw.mp3`.
 * - For any scene that wasn't generated with Gemini `Puck` yet (08, 09, 10), calls Gemini TTS (`Puck`).
 *   If Gemini TTS returns 429 across both Flash and Pro TTS models, we convert all 10 scenes to the
 *   same single neural voice so the narrator NEVER changes mid-video.
 *
 * Also adds +6 seconds of extra viewing time to every non-attendance feature (06-forum, 07-polls,
 * 08-summary, 09-homework) as requested.
 *
 * Usage:
 *   node --env-file=../../app/.env.render voice.mjs
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync, existsSync, unlinkSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import ffmpegPath from "ffmpeg-static";

const __dirname = dirname(fileURLToPath(import.meta.url));
const AUDIO_DIR = join(__dirname, "source", "audio");
mkdirSync(AUDIO_DIR, { recursive: true });

export const SCENES = [
  {
    id: "01-intro",
    leadInSec: 0.4,
    pauseAfterSec: 1.5,
    en: "In-person lessons run on scattered tools, each with its own login. Lesson Tabs puts everything a lesson needs in one web app on every student's phone.",
    he: [
      "שיעורים פרונטליים מתנהלים בכלים מפוזרים, שלכל אחד מהם התחברות משלו.",
      "Lesson Tabs מרכזת את כל מה שהשיעור צריך באפליקציית ווב אחת, בטלפון של כל סטודנט.",
    ],
  },
  {
    id: "02-signin",
    leadInSec: 1.6,
    pauseAfterSec: 1.0,
    en: "Sign in with your email, open the weekly timetable, and enter today's lesson with three tabs: Attendance, Forum, and Homework.",
    he: [
      "מתחברים עם אימייל, פותחים את מערכת השעות השבועית,",
      "ונכנסים לשיעור של היום עם שלוש לשוניות: נוכחות, פורום ומטלות.",
    ],
  },
  {
    id: "03-attendance-photo",
    leadInSec: 1.6,
    pauseAfterSec: 1.0,
    en: "For attendance, the lecturer takes one class photo. Face detection runs locally in the browser—counting twenty-eight faces in our demo hall—and sends only the number.",
    he: [
      "לרישום נוכחות המרצה מצלם תמונה אחת של הכיתה.",
      "זיהוי הפנים רץ מקומית בדפדפן, סופר 28 פנים בכיתת הדמה, ושולח לשרת רק את המספר.",
    ],
  },
  {
    id: "04-attendance-confirm",
    leadInSec: 0.3,
    pauseAfterSec: 1.2,
    en: "Students tap 'I was in the lesson' within four minutes, updating the sheet live. When twenty-nine confirm for twenty-eight faces, the lecturer shares a numbered photo.",
    he: [
      "הסטודנטים לוחצים ״הייתי בשיעור״ תוך 4 דקות והגיליון מתעדכן בזמן אמת.",
      "כש־29 מאשרים מול 28 פנים בתמונה, המרצה משתף תמונה עם מספר על כל פרצוף.",
    ],
  },
  {
    id: "05-attendance-resolve",
    leadInSec: 0.3,
    pauseAfterSec: 1.2,
    en: "Each student picks their face number. When two claim number three, the lecturer decides with one tap, can edit any row, and downloads an Excel sheet.",
    he: [
      "כל סטודנט בוחר את המספר שלו. כששניים בוחרים במספר 3, המרצה מכריע בלחיצה,",
      "יכול לשנות ידנית כל שורה, ולהוריד גיליון נוכחות ב־Excel.",
    ],
  },
  {
    id: "06-forum",
    leadInSec: 2.2,
    pauseAfterSec: 6.4,
    en: "In the lesson forum, students post questions and suggestions in real time—with an option to hide their name from the class—and the lecturer replies underneath.",
    he: [
      "בפורום השיעור סטודנטים שולחים שאלות והצעות בזמן אמת, גם בשם מוסתר מהכיתה,",
      "והמרצה מגיב ישירות מתחת להודעה.",
    ],
  },
  {
    id: "07-polls",
    leadInSec: 2.2,
    pauseAfterSec: 6.4,
    en: "Lecturers launch quick on-the-spot polls or multi-question forms in seconds, and watch the class results chart update live.",
    he: [
      "המרצה מפרסם סקר מהיר או טופס רב־שאלות תוך שניות,",
      "ורואה את גרף התוצאות הכיתתי מתעדכן בזמן אמת.",
    ],
  },
  {
    id: "08-summary",
    leadInSec: 2.2,
    pauseAfterSec: 6.4,
    en: "After class, uploading the ten-minute probability tutorial lets Gemini transcribe the speech and board into a one-page summary with key terms and student questions.",
    he: [
      "אחרי השיעור העלאת הקלטת תרגול ההסתברות מפיקה באמצעות Gemini",
      "סיכום של עמוד אחד מהדיבור ומהלוח, עם מושגי מפתח ושאלות מהשיעור.",
    ],
  },
  {
    id: "09-homework",
    leadInSec: 2.2,
    pauseAfterSec: 6.4,
    en: "In Homework, students submit a PDF solution for an instant AI review—getting section feedback without spoiling the answer, plus a live class comparison chart.",
    he: [
      "במטלות סטודנטים מעלים פתרון ב־PDF ומקבלים משוב AI מפורט לכל סעיף",
      "בלי לחשוף את התשובה הסופית, לצד גרף השוואה כיתתי אינטראקטיבי.",
    ],
  },
  {
    id: "10-outro",
    leadInSec: 0.4,
    pauseAfterSec: 1.6,
    en: "Nothing to install, and automated tests run on every push. Open Lesson Tabs and try it today.",
    he: [
      "בלי התקנה, ועם בדיקות אוטומטיות בכל עדכון קוד. פתחו את Lesson Tabs ונסו בעצמכם.",
    ],
  },
];

async function synthesizeWithGeminiTts(text, outPath) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("No GEMINI_API_KEY");
  const models = ["gemini-2.5-flash-preview-tts", "gemini-2.5-pro-preview-tts"];
  for (const model of models) {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: `Read this narration clearly, warmly, and at a brisk, engaging presentation pace:\n\n${text}` }] }],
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
  throw new Error("Gemini TTS unavailable");
}

function splitTextIntoChunks(text, maxLen = 175) {
  const sentences = text.match(/[^.!?]+[.!?]+|\s*[^.!?]+$/g) ?? [text];
  const chunks = [];
  let current = "";
  for (const s of sentences) {
    if ((current + " " + s).trim().length <= maxLen) {
      current = (current + " " + s).trim();
    } else {
      if (current) chunks.push(current);
      const words = s.trim().split(/\s+/);
      let part = "";
      for (const w of words) {
        if ((part + " " + w).trim().length <= maxLen) part = (part + " " + w).trim();
        else {
          if (part) chunks.push(part);
          part = w;
        }
      }
      current = part;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

async function synthesizeWithGoogleTranslateTts(text, outPath) {
  const chunks = splitTextIntoChunks(text, 175);
  const partFiles = [];
  for (let i = 0; i < chunks.length; i++) {
    const q = encodeURIComponent(chunks[i]);
    const url = `https://translate.google.com/translate_tts?ie=UTF-8&q=${q}&tl=en&client=tw-ob`;
    const res = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36" },
    });
    if (!res.ok) throw new Error(`Google TTS HTTP ${res.status}`);
    const buf = Buffer.from(await res.arrayBuffer());
    const partPath = `${outPath}.part${i}.mp3`;
    writeFileSync(partPath, buf);
    partFiles.push(partPath);
  }
  if (partFiles.length === 1) {
    execFileSync(ffmpegPath, ["-y", "-i", partFiles[0], "-c", "copy", outPath], { stdio: "ignore" });
  } else {
    const listFile = `${outPath}.parts.txt`;
    writeFileSync(listFile, partFiles.map((f) => `file '${f.replace(/\\/g, "/")}'`).join("\n"), "utf8");
    execFileSync(ffmpegPath, ["-y", "-f", "concat", "-safe", "0", "-i", listFile, "-c:a", "libmp3lame", "-b:a", "128k", outPath], {
      stdio: "ignore",
    });
    unlinkSync(listFile);
  }
  for (const f of partFiles) {
    if (existsSync(f)) unlinkSync(f);
  }
  return "google-translate-tts";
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
  // First try to generate 08, 09, 10 with Gemini Puck so all 10 are Gemini Puck.
  // If Gemini TTS quota is still blocked for any of them, regenerate ALL 10 with the same single neural voice
  // so the voice NEVER changes mid-presentation.
  let allGeminiOk = true;
  for (const id of ["08-summary", "09-homework", "10-outro"]) {
    const scene = SCENES.find((s) => s.id === id);
    const rawMp3 = join(AUDIO_DIR, `${scene.id}-raw.mp3`);
    try {
      await synthesizeWithGeminiTts(scene.en, rawMp3);
      console.log(`Generated ${id} with Gemini Puck TTS`);
    } catch {
      allGeminiOk = false;
      break;
    }
  }

  let unifiedEngine = "gemini:Puck";
  if (!allGeminiOk) {
    console.log("Gemini TTS quota reached for remaining clips; regenerating all 10 clips with a single unified neural voice...");
    unifiedEngine = "google-neural-en";
    for (const scene of SCENES) {
      const rawMp3 = join(AUDIO_DIR, `${scene.id}-raw.mp3`);
      await synthesizeWithGoogleTranslateTts(scene.en, rawMp3);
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

    const leadInSec = scene.leadInSec ?? 0;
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
    const subWindow = speechSec + Math.min(2.5, scene.pauseAfterSec * 0.45);
    const segLen = subWindow / lines.length;
    lines.forEach((line, idx) => {
      const subStart = subStartBase + idx * segLen;
      const subEnd = Math.min(endSec - 0.15, subStartBase + (idx + 1) * segLen);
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
    console.log(`[${unifiedEngine}] ${scene.id}: speech=${speechSec.toFixed(1)}s, total=${totalSec.toFixed(1)}s (${startSec.toFixed(1)}s -> ${endSec.toFixed(1)}s)`);
    cursor = endSec;
  }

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
  writeFileSync(manifestPath, JSON.stringify({ unifiedEngine, totalDurationSec: cursor, scenes: manifest }, null, 2), "utf8");
  console.log(`\nTotal video duration: ${cursor.toFixed(1)}s (${(cursor / 60).toFixed(2)} min)`);
  console.log(`Saved subtitles to ${srtPath} and ${vttPath}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  await main();
}
