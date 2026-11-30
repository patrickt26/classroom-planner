create function private.erase_student(target_workspace_id uuid, target_student_id uuid)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  guardian_ids uuid[];
  deleted_notes integer := 0;
  deleted_plans integer := 0;
  deleted_subjects integer := 0;
  deleted_links integer := 0;
  deleted_guardians integer := 0;
  deleted_lessons integer := 0;
  deleted_recurrences integer := 0;
  cleared_lessons integer := 0;
  cleared_payments integer := 0;
  cleared_students integer := 0;
begin
  -- Both callers lock the student and check eligibility before calling.
  if exists (
    select 1 from public.students
    where workspace_id = target_workspace_id and id = target_student_id and anonymized_at is null
  ) then
    delete from public.lesson_notes n using public.lessons l
    where (n.workspace_id, n.lesson_id) = (l.workspace_id, l.id)
      and l.workspace_id = target_workspace_id and l.student_id = target_student_id;
    get diagnostics deleted_notes = row_count;
    delete from public.lesson_plans p using public.lessons l
    where (p.workspace_id, p.lesson_id) = (l.workspace_id, l.id)
      and l.workspace_id = target_workspace_id and l.student_id = target_student_id;
    get diagnostics deleted_plans = row_count;

    -- Detach retained rows first. A single DELETE can then remove all
    -- unbilled rescheduling chains, including their self-references.
    update public.lessons l set meeting_url = null, rescheduled_from_id = null, recurrence_id = null
    where l.workspace_id = target_workspace_id and l.student_id = target_student_id
      and (l.meeting_url is not null or l.rescheduled_from_id is not null or l.recurrence_id is not null)
      and exists (select from public.charges c where (c.workspace_id, c.lesson_id) = (l.workspace_id, l.id));
    get diagnostics cleared_lessons = row_count;
    delete from public.lessons l
    where l.workspace_id = target_workspace_id and l.student_id = target_student_id
      and not exists (select from public.charges c where (c.workspace_id, c.lesson_id) = (l.workspace_id, l.id));
    get diagnostics deleted_lessons = row_count;
    delete from public.recurrences where workspace_id = target_workspace_id and student_id = target_student_id;
    get diagnostics deleted_recurrences = row_count;
    update public.payments set note = ''
    where workspace_id = target_workspace_id and student_id = target_student_id and note <> '';
    get diagnostics cleared_payments = row_count;

    delete from public.student_subjects where workspace_id = target_workspace_id and student_id = target_student_id;
    get diagnostics deleted_subjects = row_count;
    update public.students set name = 'Aluno removido', birth_date = null, grade_id = null, school = null,
      notes = null, guardian_consent_at = null, anonymized_at = now()
    where workspace_id = target_workspace_id and id = target_student_id;
    get diagnostics cleared_students = row_count;

    -- Lock only this student's contacts, in stable order, before unlinking.
    select array_agg(locked.id) into guardian_ids from (
      select g.id from public.guardians g join public.student_guardians sg
        on (sg.workspace_id, sg.guardian_id) = (g.workspace_id, g.id)
      where sg.workspace_id = target_workspace_id and sg.student_id = target_student_id
      order by g.id for update of g
    ) locked;
    delete from public.student_guardians where workspace_id = target_workspace_id and student_id = target_student_id;
    get diagnostics deleted_links = row_count;
    delete from public.guardians g where g.workspace_id = target_workspace_id and g.id = any(guardian_ids)
      and not exists (select from public.student_guardians sg
        where (sg.workspace_id, sg.guardian_id) = (g.workspace_id, g.id));
    get diagnostics deleted_guardians = row_count;
  end if;

  return jsonb_build_object(
    'deleted', jsonb_build_object('lesson_notes', deleted_notes, 'lesson_plans', deleted_plans,
      'student_subjects', deleted_subjects, 'student_guardians', deleted_links, 'guardians', deleted_guardians,
      'lessons', deleted_lessons, 'recurrences', deleted_recurrences),
    'anonymized', jsonb_build_object('students', cleared_students, 'payments', cleared_payments, 'lessons', cleared_lessons)
  );
end;
$$;
revoke all on function private.erase_student(uuid, uuid) from public, anon, authenticated, service_role;

create or replace function public.erase_student_data(target_workspace_id uuid, target_student_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  student public.students%rowtype;
begin
  if not public.has_role(target_workspace_id, 'teacher') then
    raise exception using errcode = '42501', message = 'teacher_required';
  end if;
  select * into student from public.students
  where workspace_id = target_workspace_id and id = target_student_id for update;
  if not found or student.archived_at is null then
    raise exception using errcode = '23514', message = 'archived_student_required';
  end if;

  if student.anonymized_at is null then
    -- PostgREST supplies the fingerprint of the typed name with this request.
    -- Compare under the row lock so a rename invalidates a stale confirmation.
    if (nullif(current_setting('request.headers', true), '')::jsonb ->> 'x-student-name-sha256')
      is distinct from encode(sha256(convert_to(student.name, 'UTF8')), 'hex') then
      raise exception using errcode = '23514', message = 'student_name_mismatch';
    end if;
  end if;

  return private.erase_student(target_workspace_id, target_student_id);
end;
$$;

create function private.erase_expired_students()
returns bigint language plpgsql security invoker set search_path = '' set timezone = 'UTC' as $$
declare
  student record;
  cutoff timestamptz := now() - interval '2 years';
  processed bigint := 0;
begin
  -- Leave rows locked by a concurrent operation for the next run.
  for student in
    select workspace_id, id from public.students
    where archived_at < cutoff and anonymized_at is null
    order by workspace_id, id
    for update skip locked
  loop
    perform private.erase_student(student.workspace_id, student.id);
    processed := processed + 1;
  end loop;

  raise log 'erase_expired_students: % students processed', processed;
  return processed;
end;
$$;
revoke all on function private.erase_expired_students() from public, anon, authenticated, service_role;

select cron.schedule('erase-expired-students', '45 3 * * *', 'select private.erase_expired_students()');
