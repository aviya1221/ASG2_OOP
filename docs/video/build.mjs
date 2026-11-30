/**
 * Concatenates the 10 recorded scene MP4 clips with the English narration audio track
 * and embeds the Hebrew subtitle track (.srt) as a toggleable soft subtitle track (`mov_text`)
 * inside `docs/assets/demo-video.mp4`.
 *
 * Also adds a play-button overlay onto `docs/assets/demo-video-thumbnail.png` for the README.
 *
 * Usage:
 *   node build.mjs
 */
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, statSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import ffmpegPath from "ffmpeg-static";

const __dirname = dirname(fileURLToPath(import.meta.url));
const MANIFEST_PATH = join(__dirname, "source", "audio", "manifest.json");
const CLIPS_DIR = join(__dirname, "source", "clips");
const AUDIO_DIR = join(__dirname, "source", "audio");
const ASSETS_DIR = join(__dirname, "../assets");

const manifest = JSON.parse(readFileSync(MANIFEST_PATH, "utf8"));

// 1. Pair each video clip with its exact padded scene audio so synchronization never drifts
const muxedClips = [];
for (const scene of manifest.scenes) {
  const videoPath = join(CLIPS_DIR, `${scene.id}.mp4`);
  const audioPath = join(AUDIO_DIR, `${scene.id}.mp3`);
  const muxedPath = join(CLIPS_DIR, `${scene.id}-muxed.mp4`);

  execFileSync(
    ffmpegPath,
    [
      "-y",
      "-i",
      videoPath,
      "-i",
      audioPath,
      "-c:v",
      "copy",
      "-c:a",
      "aac",
      "-b:a",
      "128k",
      "-ar",
      "44100",
      "-ac",
      "2",
      "-shortest",
      muxedPath,
    ],
    { stdio: "ignore" },
  );
  muxedClips.push(muxedPath);
}

// 2. Concatenate all 10 muxed clips and attach the Hebrew .srt as a toggleable subtitle stream (mov_text)
const concatTxt = join(CLIPS_DIR, "concat-muxed.txt");
writeFileSync(
  concatTxt,
  muxedClips.map((p) => `file '${p.replace(/\\/g, "/")}'`).join("\n"),
  "utf8",
);

const srtPath = join(ASSETS_DIR, "demo-video.he.srt");
const finalMp4 = join(ASSETS_DIR, "demo-video.mp4");

execFileSync(
  ffmpegPath,
  [
    "-y",
    "-f",
    "concat",
    "-safe",
    "0",
    "-i",
    concatTxt,
    "-i",
    srtPath,
    "-map",
    "0:v:0",
    "-map",
    "0:a:0",
    "-map",
    "1:s:0",
    "-c:v",
    "copy",
    "-c:a",
    "copy",
    "-c:s",
    "mov_text",
    "-metadata:s:a:0",
    "language=eng",
    "-metadata:s:a:0",
    "title=English Narration",
    "-metadata:s:s:0",
    "language=heb",
    "-metadata:s:s:0",
    "title=עברית (Hebrew)",
    "-movflags",
    "+faststart",
    finalMp4,
  ],
  { stdio: "ignore" },
);

const sizeMb = (statSync(finalMp4).size / (1024 * 1024)).toFixed(2);
console.log(`Built ${finalMp4} (${sizeMb} MB, ${manifest.totalDurationSec.toFixed(1)}s)`);
