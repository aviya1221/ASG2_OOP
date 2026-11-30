-- Attendance: the confirmations count everyone present only when they match the faces in the class photo.
-- More confirmations than faces, even by one, or more than 5% more faces than confirmations, and every
-- student who confirmed picks their own face (docs/features/F1-attendance-strategy.md).

create function public.counts_match(confirmations bigint, faces integer) returns boolean
language sql immutable set search_path = '' as $$
  select confirmations <= faces and faces * 100 <= confirmations * 105
$$;

-- Each student's attendance, as before, with the rule above in its two places.
create or replace view public.attendance_status as
 SELECT l.id AS lesson_id,
    cs.student_id,
    o.present AS teacher_present,
    k.student_id IS NOT NULL AS confirmed,
    c.number AS claim_number,
    c.status AS claim_status,
    COALESCE(c.status = 'pending'::public.request_status AND c.number IS NOT NULL AND rivals.total > 0, false) AS claim_contested,
        CASE
            WHEN o.present THEN 'present'::text
            WHEN NOT o.present THEN 'absent'::text
            WHEN r.lesson_id IS NULL THEN 'no_photo'::text
            WHEN r.expires_at > now() THEN
            CASE
                WHEN k.student_id IS NULL THEN 'waiting'::text
                ELSE 'confirmed'::text
            END
            WHEN k.student_id IS NULL THEN 'absent'::text
            WHEN public.counts_match(counts.total, r.face_count) THEN 'present'::text
            WHEN c.status = 'approved'::public.request_status THEN 'present'::text
            WHEN c.status = 'rejected'::public.request_status THEN 'absent'::text
            WHEN c.status = 'pending'::public.request_status AND c.number IS NOT NULL AND rivals.total = 0 THEN 'present'::text
            WHEN c.status = 'pending'::public.request_status THEN 'pending'::text
            WHEN shared.expires_at <= now() THEN 'absent'::text
            ELSE 'pending'::text
        END AS attendance,
        CASE
            WHEN o.present IS NOT NULL THEN 'teacher'::text
            WHEN r.lesson_id IS NULL OR r.expires_at > now() OR k.student_id IS NULL THEN NULL::text
            WHEN public.counts_match(counts.total, r.face_count) THEN 'confirmation'::text
            WHEN c.status = ANY (ARRAY['approved'::public.request_status, 'rejected'::public.request_status]) THEN 'teacher'::text
            WHEN c.status = 'pending'::public.request_status AND c.number IS NOT NULL AND rivals.total = 0 THEN 'photo_number'::text
            ELSE NULL::text
        END AS decided_by
   FROM public.lessons l
     JOIN public.course_students cs ON cs.course_id = l.course_id
     LEFT JOIN public.attendance_rounds r ON r.lesson_id = l.id
     LEFT JOIN public.attendance_overrides o ON o.lesson_id = l.id AND o.student_id = cs.student_id
     LEFT JOIN public.attendance_confirmations k ON k.lesson_id = l.id AND k.student_id = cs.student_id
     LEFT JOIN public.number_claims c ON c.lesson_id = l.id AND c.student_id = cs.student_id
     LEFT JOIN LATERAL ( SELECT count(*) AS total
           FROM public.attendance_confirmations a
          WHERE a.lesson_id = l.id) counts ON true
     LEFT JOIN LATERAL ( SELECT min(sp.expires_at) AS expires_at
           FROM public.shared_photos sp
          WHERE sp.lesson_id = l.id) shared ON true
     LEFT JOIN LATERAL ( SELECT count(*) AS total
           FROM public.number_claims oc
          WHERE oc.lesson_id = l.id AND oc.number = c.number AND oc.student_id <> cs.student_id AND oc.status <> 'rejected'::public.request_status) rivals ON true;
