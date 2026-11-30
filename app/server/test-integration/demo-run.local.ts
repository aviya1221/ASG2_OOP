// The demo scenario on the local copy: 2 synthetic teachers, 7 synthetic students. Prints what happened.
// Run in app/server, with the local database up: node ../scripts/with-local-env.mjs npx tsx test-integration/demo-run.local.ts
// It deletes the two demo courses at the end.
import type { AddressInfo } from "node:net";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { AttendanceRoutes } from "../src/attendance/AttendanceRoutes.ts";
import { AttendanceRules } from "../src/attendance/AttendanceRules.ts";
import { AttendanceService } from "../src/attendance/AttendanceService.ts";
import { createApp } from "../src/http/app.ts";
import { SupabaseAttendanceRepository } from "../src/integrations/supabase/SupabaseAttendanceRepository.ts";
import { SupabaseNotificationRepository } from "../src/integrations/supabase/SupabaseNotificationRepository.ts";
import { SupabaseUserVerifier } from "../src/integrations/supabase/SupabaseUserVerifier.ts";
import { SilentSender } from "../src/integrations/webpush/WebPushSender.ts";
import { NotificationService } from "../src/notifications/NotificationService.ts";
import { PASSWORD, publicClient, secretClient } from "./helpers.ts";

const secret = secretClient();
const T1 = "200000001";
const T2 = "200000002";
const STUDENTS = Array.from({ length: 7 }, (_, i) => `30000000${i + 1}`);
const clients = new Map<string, SupabaseClient>();

async function as(id: string): Promise<SupabaseClient> {
  if (!clients.has(id)) {
    const client = publicClient();
    const { error } = await client.auth.signInWithPassword({ email: `${id}@users.lesson.invalid`, password: PASSWORD });
    if (error) throw new Error(`sign-in ${id}: ${error.message}`);
    clients.set(id, client);
  }
  return clients.get(id)!;
}
function ok<T>(result: { data: T; error: unknown }, what: string): NonNullable<T> {
  if (result.error) throw new Error(`${what}: ${JSON.stringify(result.error)}`);
  return result.data as NonNullable<T>;
}

const notifications = new NotificationService(new SupabaseNotificationRepository(secret), new SilentSender());
const verifier = new SupabaseUserVerifier(secret);
const service = new AttendanceService({ repository: new SupabaseAttendanceRepository(secret), rules: new AttendanceRules(), notifications });
const app = createApp({ webOrigins: ["http://localhost"], verifier, routers: [new AttendanceRoutes(service, notifications, verifier).router()] });
const server = app.listen(0, "127.0.0.1");
await new Promise((resolve) => server.once("listening", resolve));
const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
async function token(id: string) {
  return (await (await as(id)).auth.getSession()).data.session!.access_token;
}

// Two courses, each with its own teacher and the same 7 students, and a lesson in progress in each.
const stamp = String(Date.now()).slice(-6);
const courses: string[] = [];
const lessons: string[] = [];
for (const [teacher, name] of [[T1, "הדגמה א"], [T2, "הדגמה ב"]] as const) {
  const course = ok(await secret.from("courses").insert({ number: `D${stamp}${teacher.slice(-1)}`, name, teacher_id: teacher, weekly_hours: [] }).select("id").single(), "course");
  courses.push(course.id);
  ok(await secret.from("course_students").insert(STUDENTS.map((student_id) => ({ course_id: course.id, student_id }))), "students");
  const now = Date.now();
  const lesson = ok(await secret.from("lessons").insert({ course_id: course.id, lecture_number: 1, starts_at: new Date(now - 1_800_000).toISOString(), ends_at: new Date(now + 5_400_000).toISOString() }).select("id").single(), "lesson");
  lessons.push(lesson.id);
}
const [lessonA, lessonB] = lessons as [string, string];
const report: Record<string, unknown> = {};

try {
  // Attendance in lesson A: 6 faces, 7 confirmations.
  let res = await fetch(`${base}/attendance/class`, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${await token(T1)}` }, body: JSON.stringify({ lessonId: lessonA, faceCount: 6 }) });
  report.photo = res.status;
  for (const student of STUDENTS) ok(await (await as(student)).from("attendance_confirmations").insert({ lesson_id: lessonA, student_id: student }), "confirm");
  ok(await secret.from("attendance_rounds").update({ expires_at: new Date(Date.now() - 1000).toISOString() }).eq("lesson_id", lessonA), "end 4 minutes");

  const form = new FormData();
  form.set("lessonId", lessonA);
  form.set("photoNos", JSON.stringify([0]));
  form.set("numbers", JSON.stringify(Array.from({ length: 6 }, (_, f) => ({ number: f + 1, photoNo: 0, faceNo: f, box: [f * 50, 0, 40, 40] }))));
  form.append("photos", new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46])], { type: "image/jpeg" }), "0.jpg");
  res = await fetch(`${base}/attendance/photos`, { method: "POST", headers: { authorization: `Bearer ${await token(T1)}` }, body: form });
  report.share = res.status;

  const picks = [1, 2, 3, 4, 5, 6, 3]; // students 3 and 7 both pick number 3
  for (const [i, student] of STUDENTS.entries()) ok(await (await as(student)).from("number_claims").insert({ lesson_id: lessonA, student_id: student, number: picks[i] }), "pick");
  const teacherA = await as(T1);
  const beforeDecision = ok(await teacherA.from("attendance_sheet").select("student_id, attendance").eq("lesson_id", lessonA), "sheet");
  report.beforeDecision = Object.fromEntries(beforeDecision.map((r) => [r.student_id, r.attendance]));
  ok(await teacherA.from("number_claims").update({ status: "approved" }).eq("lesson_id", lessonA).eq("student_id", STUDENTS[2]), "approve");
  ok(await teacherA.from("number_claims").update({ status: "rejected" }).eq("lesson_id", lessonA).eq("student_id", STUDENTS[6]), "reject");
  const sheet = ok(await teacherA.from("attendance_sheet").select("student_id, attendance, decided_by, flagged").eq("lesson_id", lessonA).order("student_id"), "sheet");
  report.sheet = sheet;

  // Forum in lesson A: 5 student messages (one with the name hidden) and 2 teacher replies.
  const ids: string[] = [];
  for (const [i, student] of STUDENTS.slice(0, 5).entries()) {
    const id = ok(await (await as(student)).rpc("post_message", { p_lesson: lessonA, p_text: `שאלה ${i + 1} על השיעור`, p_reply_to: null, p_show_name: i !== 1 }), "post");
    const row = (Array.isArray(id) ? id[0] : id) as { id?: string } | string;
    ids.push(typeof row === "string" ? row : String(row.id));
  }
  for (const replyTo of ids.slice(0, 2)) ok(await teacherA.rpc("post_message", { p_lesson: lessonA, p_text: "תשובת המרצה", p_reply_to: replyTo, p_show_name: true }), "reply");
  const messages = ok(await secret.from("forum_messages").select("writer_name, writer_is_teacher, reply_to").eq("lesson_id", lessonA), "messages");
  report.forum = { total: messages.length, hiddenName: messages.filter((m) => !m.writer_name).length, byTeacher: messages.filter((m) => m.writer_is_teacher).length, replies: messages.filter((m) => m.reply_to).length };

  // Poll in lesson B, by the second teacher: 6 of the 7 students answer.
  const poll = ok(await (await as(T2)).from("surveys").insert({ lesson_id: lessonB, kind: "poll", status: "open", allow_change: false, questions: [{ id: "q1", type: "single", text: "מה הבנתם?", options: ["הכול", "חלק"] }] }).select("id").single(), "poll");
  for (const [i, student] of STUDENTS.slice(0, 6).entries()) ok(await (await as(student)).from("answers").insert({ survey_id: poll.id, student_id: student, value: { q1: i < 4 ? 0 : 1 } }), "answer");
  report.poll = ok(await secret.from("poll_totals").select("option_no, count").eq("survey_id", poll.id), "totals");

  // Each teacher sees only their own course.
  report.t2SeesSheetOfA = (await (await as(T2)).from("attendance_sheet").select("student_id").eq("lesson_id", lessonA)).data?.length ?? 0;
  report.t1SeesAnswersOfB = (await teacherA.from("answers").select("student_id").eq("survey_id", poll.id)).data?.length ?? 0;
  report.t2SeesAnswersOfB = (await (await as(T2)).from("answers").select("student_id").eq("survey_id", poll.id)).data?.length ?? 0;
} finally {
  console.log(JSON.stringify(report, null, 1));
  await secret.from("courses").delete().in("id", courses);
  server.close();
}
