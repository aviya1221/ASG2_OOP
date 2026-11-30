import { Pencil, Save, X } from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { formatTime, localDay } from "../lessons/lessons.ts";
import { supabase } from "../lib/supabase.ts";
import { ICON, IconButton } from "../ui/Icon.tsx";
import { DAYS } from "./courseForm.ts";

interface LessonRow {
  id: string;
  lecture_number: number;
  starts_at: string;
  ends_at: string;
}

interface Draft {
  date: string;
  start: string;
  end: string;
}

const MOVE_ERRORS: Record<string, string> = {
  not_admin: "רק מנהל המערכת יכול לשנות שיעור.",
  bad_hours: "שעת הסיום צריכה להיות אחרי שעת ההתחלה.",
  lesson_has_attendance: "הכיתה בשיעור הזה כבר צולמה לנוכחות, ולכן אי אפשר להזיז אותו.",
  not_found: "השיעור לא נמצא.",
};

function draftOf(lesson: LessonRow): Draft {
  return { date: localDay(new Date(lesson.starts_at)).key, start: formatTime(new Date(lesson.starts_at)), end: formatTime(new Date(lesson.ends_at)) };
}

function whenText(lesson: LessonRow): string {
  const { key, weekday } = localDay(new Date(lesson.starts_at));
  const [year, month, day] = key.split("-");
  return `יום ${DAYS[weekday]} ${day}.${month}.${year}, ${formatTime(new Date(lesson.starts_at))}–${formatTime(new Date(lesson.ends_at))}`;
}

/** The admin moves one lesson of a course to another day or other hours (UC-07, 2a). */
export function LessonEditor({ courses }: { courses: { id: string; number: string; name: string }[] }) {
  const [courseId, setCourseId] = useState("");
  const [lessons, setLessons] = useState<LessonRow[]>([]);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft>({ date: "", start: "", end: "" });
  const [message, setMessage] = useState<{ text: string; problem: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!courseId) return setLessons([]);
    const { data } = await supabase.from("lessons").select("id, lecture_number, starts_at, ends_at").eq("course_id", courseId).order("starts_at");
    setLessons((data ?? []) as LessonRow[]);
  }, [courseId]);

  useEffect(() => {
    setEditing(null);
    setMessage(null);
    void load();
  }, [load]);

  function edit(lesson: LessonRow) {
    setEditing(lesson.id);
    setDraft(draftOf(lesson));
    setMessage(null);
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!editing) return;
    if (!draft.date || !draft.start || !draft.end || draft.start >= draft.end) {
      setMessage({ text: MOVE_ERRORS.bad_hours!, problem: true });
      return;
    }
    setBusy(true);
    const { error } = await supabase.rpc("move_lesson", { p_lesson: editing, p_date: draft.date, p_start: draft.start, p_end: draft.end });
    setBusy(false);
    if (error) {
      setMessage({ text: MOVE_ERRORS[error.message] ?? "השמירה נכשלה. כדאי לנסות שוב.", problem: true });
      return;
    }
    setEditing(null);
    setMessage({ text: "השיעור עודכן.", problem: false });
    await load();
  }

  return (
    <section className="stack" aria-label="עריכת שיעור">
      <h2>עריכת שיעור</h2>
      <label className="field">
        <span>קורס</span>
        <select value={courseId} onChange={(e) => setCourseId(e.target.value)}>
          <option value="">בחירת קורס</option>
          {courses.map((course) => (
            <option key={course.id} value={course.id}>
              {course.number} · {course.name}
            </option>
          ))}
        </select>
      </label>
      {message && (
        <p className={message.problem ? "problem" : "saved"} role={message.problem ? "alert" : "status"}>
          {message.text}
        </p>
      )}
      <ul className="stack plain">
        {lessons.map((lesson) =>
          editing === lesson.id ? (
            <li key={lesson.id} className="card framed">
              <form className="stack" onSubmit={save}>
                <b>שיעור {lesson.lecture_number}</b>
                <label className="field">
                  <span>תאריך</span>
                  <input type="date" value={draft.date} onChange={(e) => setDraft({ ...draft, date: e.target.value })} />
                </label>
                <div className="actions">
                  <label className="field">
                    <span>התחלה</span>
                    <input type="time" value={draft.start} onChange={(e) => setDraft({ ...draft, start: e.target.value })} />
                  </label>
                  <label className="field">
                    <span>סיום</span>
                    <input type="time" value={draft.end} onChange={(e) => setDraft({ ...draft, end: e.target.value })} />
                  </label>
                </div>
                <div className="actions">
                  <button className="primary" type="submit" disabled={busy}>
                    <Save {...ICON} />
                    שמירה
                  </button>
                  <button className="secondary" type="button" onClick={() => setEditing(null)}>
                    <X {...ICON} />
                    ביטול
                  </button>
                </div>
              </form>
            </li>
          ) : (
            <li key={lesson.id} className="card framed row-between">
              <span>
                <b>שיעור {lesson.lecture_number}</b> · {whenText(lesson)}
              </span>
              <IconButton icon={Pencil} label={`עריכת שיעור ${lesson.lecture_number}`} onClick={() => edit(lesson)} />
            </li>
          ),
        )}
      </ul>
    </section>
  );
}
