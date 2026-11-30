/**
 * Seeds a temporary demo course on the live Supabase database for recording the 2-minute feature video,
 * and cleans it up completely when called with `--delete`.
 *
 * Usage:
 *   node --env-file=../../app/.env.render seed.mjs
 *   node --env-file=../../app/.env.render seed.mjs --delete
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createClient } from "@supabase/supabase-js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const STATE_PATH = join(__dirname, "source", "seed-state.json");
const COURSE_NUMBER = "DEMO-999";
const PASSWORD = "demo-video-password";

const url = process.env.SUPABASE_URL;
const secretKey = process.env.SUPABASE_SECRET_KEY;
if (!url || !secretKey) throw new Error("SUPABASE_URL and SUPABASE_SECRET_KEY are required");

const db = createClient(url, secretKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const TEACHER = { email: "demo.teacher@users.lesson.invalid", name: 'ד״ר דנה כהן', role: "teacher" };
const STUDENTS = [
  { email: "demo.s01@users.lesson.invalid", name: "נועה לוי" },
  { email: "demo.s02@users.lesson.invalid", name: "איתי מזרחי" },
  { email: "demo.s03@users.lesson.invalid", name: "שירה אברהם" },
  { email: "demo.s04@users.lesson.invalid", name: "עומר פרץ" },
  { email: "demo.s05@users.lesson.invalid", name: "מאיה כץ" },
  { email: "demo.s06@users.lesson.invalid", name: "יונתן ביטון" },
  { email: "demo.s07@users.lesson.invalid", name: "תמר דהן" },
  { email: "demo.s08@users.lesson.invalid", name: "רועי חדד" },
  { email: "demo.s09@users.lesson.invalid", name: "יעל גבאי" },
  { email: "demo.s10@users.lesson.invalid", name: "דניאל פרידמן" },
  { email: "demo.s11@users.lesson.invalid", name: "הילה שפירא" },
  { email: "demo.s12@users.lesson.invalid", name: "אורי סויסה" },
  { email: "demo.s13@users.lesson.invalid", name: "ליאור מלכה" },
  { email: "demo.s14@users.lesson.invalid", name: "גיא אלון" },
  { email: "demo.s15@users.lesson.invalid", name: "עدي רוזנברג" },
  { email: "demo.s16@users.lesson.invalid", name: "נדב שמעוני" },
  { email: "demo.s17@users.lesson.invalid", name: "רותם אוחיון" },
  { email: "demo.s18@users.lesson.invalid", name: "תומר נחמיאס" },
  { email: "demo.s19@users.lesson.invalid", name: "שני ברק" },
  { email: "demo.s20@users.lesson.invalid", name: "אביב גולן" },
  { email: "demo.s21@users.lesson.invalid", name: "דנה סגל" },
  { email: "demo.s22@users.lesson.invalid", name: "אيلון צור" },
  { email: "demo.s23@users.lesson.invalid", name: "מיכל ארזי" },
  { email: "demo.s24@users.lesson.invalid", name: "עידו לביא" },
  { email: "demo.s25@users.lesson.invalid", name: "קרן מור" },
  { email: "demo.s26@users.lesson.invalid", name: "אלעד שטרן" },
  { email: "demo.s27@users.lesson.invalid", name: "נעה זיו" },
  { email: "demo.s28@users.lesson.invalid", name: "אסף הראל" },
  { email: "demo.s29@users.lesson.invalid", name: "טל בן־דוד" },
  { email: "demo.s30@users.lesson.invalid", name: "אופיר קליין" },
].map((s) => ({ ...s, name: s.name.replace("עدي", "עדי").replace("אيلון", "אילון"), role: "student" }));

const ALL_PEOPLE = [TEACHER, ...STUDENTS];

async function cleanUp() {
  console.log("Cleaning up demo course and demo accounts...");
  const { data: courses } = await db.from("courses").select("id").eq("number", COURSE_NUMBER);
  for (const c of courses ?? []) {
    const { data: lessons } = await db.from("lessons").select("id").eq("course_id", c.id);
    for (const l of lessons ?? []) {
      const { data: shared } = await db.from("shared_photos").select("file_path").eq("lesson_id", l.id);
      if (shared?.length) await db.storage.from("class-photos").remove(shared.map((s) => s.file_path));
      const { data: hw } = await db.from("homework").select("file_path").eq("lesson_id", l.id);
      if (hw?.length) await db.storage.from("homework").remove(hw.map((h) => h.file_path));
    }
    await db.from("courses").delete().eq("id", c.id);
  }

  const emails = ALL_PEOPLE.map((p) => p.email);
  const { data: existingPeople } = await db.from("people").select("id, email, user_id").in("email", emails);
  for (const p of existingPeople ?? []) {
    if (p.user_id) {
      await db.auth.admin.deleteUser(p.user_id).catch(() => {});
    }
  }
  await db.from("people").delete().in("email", emails);
  console.log("Cleaned up demo data.");
}

if (process.argv.includes("--delete")) {
  await cleanUp();
  process.exit(0);
}

await cleanUp();

console.log("Inserting demo people...");
const { error: peopleErr } = await db.from("people").insert(ALL_PEOPLE);
if (peopleErr) throw new Error(`inserting people: ${peopleErr.message}`);

console.log("Creating auth accounts...");
for (let i = 0; i < ALL_PEOPLE.length; i += 6) {
  await Promise.all(
    ALL_PEOPLE.slice(i, i + 6).map(async (p) => {
      const { error } = await db.auth.admin.createUser({
        email: p.email,
        password: PASSWORD,
        email_confirm: true,
      });
      if (error) throw new Error(`auth ${p.email}: ${error.message}`);
    }),
  );
}

const { data: peopleRows, error: readErr } = await db.from("people").select("id, email, name, role").in("email", ALL_PEOPLE.map((p) => p.email));
if (readErr) throw new Error(readErr.message);
const byEmail = new Map(peopleRows.map((r) => [r.email, r]));
const teacherId = byEmail.get(TEACHER.email).id;
const studentIds = STUDENTS.map((s) => byEmail.get(s.email).id);

const now = new Date();
const day = now.getDay();
const { data: courseRow, error: courseErr } = await db
  .from("courses")
  .insert({
    number: COURSE_NUMBER,
    name: "מבוא להסתברות",
    teacher_id: teacherId,
    weekly_hours: [{ day, start: "09:00", end: "11:00" }],
  })
  .select("id")
  .single();
if (courseErr) throw new Error(`course: ${courseErr.message}`);
const courseId = courseRow.id;

const { error: enrollErr } = await db.from("course_students").insert(
  studentIds.map((student_id) => ({ course_id: courseId, student_id })),
);
if (enrollErr) throw new Error(`enroll: ${enrollErr.message}`);

// Lecture 1: ended 2 days ago (for Lesson Summary)
// Lecture 2: in progress right now (for Attendance, Forum, Polls, Homework)
const pastStart = new Date(now.getTime() - 48 * 3600_000 - 2 * 3600_000);
const pastEnd = new Date(now.getTime() - 48 * 3600_000);
const nowStart = new Date(now.getTime() - 30 * 60_000);
const nowEnd = new Date(now.getTime() + 90 * 60_000);

const { data: l1, error: l1Err } = await db
  .from("lessons")
  .insert({
    course_id: courseId,
    lecture_number: 1,
    topic: "מרחב מדגם והסתברות מותנית",
    starts_at: pastStart.toISOString(),
    ends_at: pastEnd.toISOString(),
  })
  .select("id")
  .single();
if (l1Err) throw new Error(`lesson 1: ${l1Err.message}`);

const { data: l2, error: l2Err } = await db
  .from("lessons")
  .insert({
    course_id: courseId,
    lecture_number: 2,
    topic: "נוסחת ההסתברות השלמה וחוק בייס",
    starts_at: nowStart.toISOString(),
    ends_at: nowEnd.toISOString(),
  })
  .select("id")
  .single();
if (l2Err) throw new Error(`lesson 2: ${l2Err.message}`);

// Seed Homework 3 (Probability) on Lecture 1 so it shows in every lesson of the course
const hwPdfPath = join(__dirname, "../../app/spikes/homework-review/pdf/probability/homework.pdf");
const guidePath = join(__dirname, "../../app/spikes/homework-review/results/guides/probability.json");
const hwPdf = readFileSync(hwPdfPath);
const guide = JSON.parse(readFileSync(guidePath, "utf8"));

const storagePath = `${l1.id}/probability-hw3.pdf`;
const { error: upErr } = await db.storage.from("homework").upload(storagePath, hwPdf, {
  contentType: "application/pdf",
  upsert: true,
});
if (upErr) throw new Error(`hw upload: ${upErr.message}`);

const { data: hwRow, error: hwErr } = await db
  .from("homework")
  .insert({
    lesson_id: l1.id,
    title: "מטלה 3: הסתברות מותנית ונוסחת בייס",
    file_path: storagePath,
  })
  .select("id")
  .single();
if (hwErr) throw new Error(`hw insert: ${hwErr.message}`);

const { error: guideErr } = await db.from("review_guides").insert({
  homework_id: hwRow.id,
  questions: guide.questions,
  system_prompt: guide.system_prompt,
});
if (guideErr) throw new Error(`guide insert: ${guideErr.message}`);

// Pre-seed checks for 5 classmates so the ClassChart has realistic rankings
function makeCheck(studentId, q1Scores, q2Scores, q3Scores, feedbackMap) {
  const sections = [
    { id: "q1_a", question: 1, section: 1, score: q1Scores[0] },
    { id: "q1_b", question: 1, section: 2, score: q1Scores[1] },
    { id: "q1_c", question: 1, section: 3, score: q1Scores[2] },
    { id: "q2_a", question: 2, section: 1, score: q2Scores[0] },
    { id: "q2_b", question: 2, section: 2, score: q2Scores[1] },
    { id: "q3_a", question: 3, section: 1, score: q3Scores[0] },
    { id: "q3_b", question: 3, section: 2, score: q3Scores[1] },
  ];
  const q1 = Math.round((q1Scores[0] + q1Scores[1] + q1Scores[2]) / 3);
  const q2 = Math.round((q2Scores[0] + q2Scores[1]) / 2);
  const q3 = Math.round((q3Scores[0] + q3Scores[1]) / 2);
  const overall = Math.max(1, Math.round((q1 + q2 + q3) / 3));
  return {
    homework_id: hwRow.id,
    student_id: studentId,
    check_number: 1,
    overall,
    section_scores: sections,
    question_scores: [
      { id: "q1", question: 1, score: q1 },
      { id: "q2", question: 2, score: q2 },
      { id: "q3", question: 3, score: q3 },
    ],
    report: {
      sections: sections.map((s) => {
        const fb = feedbackMap?.[s.id] ?? {
          answered: s.score > 0,
          meets: "הדרך והתוצאה הוצגו כנדרש.",
          missing: s.score === 100 ? "אין חוסרים." : "פירוט חלקי של שלבי הביניים.",
          direction: s.score === 100 ? "פתרון מלא ומדויק." : "כדאי לפרט את הגדרת המאורעות לפני ההצבה בנוסחה.",
        };
        return { ...s, ...fb };
      }),
    },
  };
}

const classmateChecks = [
  makeCheck(studentIds[1], [100, 100, 100], [100, 100], [100, 100]), // איתי מזרחי - 100
  makeCheck(studentIds[2], [95, 100, 90], [90, 95], [90, 85]),       // שירה אברהם - 92
  makeCheck(studentIds[3], [85, 90, 75], [80, 70], [75, 65]),        // עומר פרץ - 77
  makeCheck(studentIds[4], [75, 85, 50], [60, 0], [50, 20]),         // מאיה כץ - 45 (partial)
  makeCheck(studentIds[5], [20, 15, 10], [40, 50], [20, 15]),        // יונתן ביטון - 26 (weak)
];
const { error: checksErr } = await db.from("homework_checks").insert(classmateChecks);
if (checksErr) throw new Error(`checks insert: ${checksErr.message}`);

const state = {
  courseId,
  courseNumber: COURSE_NUMBER,
  password: PASSWORD,
  pastLessonId: l1.id,
  activeLessonId: l2.id,
  homeworkId: hwRow.id,
  teacher: { ...TEACHER, id: teacherId },
  students: STUDENTS.map((s, idx) => ({ ...s, id: studentIds[idx] })),
};

writeFileSync(STATE_PATH, JSON.stringify(state, null, 2), "utf8");
console.log("Seeded demo course successfully:", {
  courseId,
  pastLessonId: l1.id,
  activeLessonId: l2.id,
  homeworkId: hwRow.id,
  teacherId,
  studentCount: studentIds.length,
});

