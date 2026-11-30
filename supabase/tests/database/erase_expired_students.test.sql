begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
set local timezone = 'UTC';
select plan(10);

insert into auth.users (id) values
  ('14300000-0000-4000-8000-000000000011'),
  ('14300000-0000-4000-8000-000000000012');
select workspace_id as ws from memberships where user_id = '14300000-0000-4000-8000-000000000011' \gset
select workspace_id as other_ws from memberships where user_id = '14300000-0000-4000-8000-000000000012' \gset
select gen_random_uuid() as expired, gen_random_uuid() as boundary,
  gen_random_uuid() as upcoming, gen_random_uuid() as restored \gset

insert into students (workspace_id, id, name, hourly_rate, archived_at, notes) values
  (:'ws', :'expired', 'Aluno vencido', 8000, now() - interval '2 years 1 second', 'Observação fictícia'),
  (:'ws', :'boundary', 'Aluno no limite', 8000, now() - interval '2 years', null),
  (:'ws', :'upcoming', 'Aluno a vencer', 8000, now() - interval '2 years' + interval '15 days', null),
  (:'ws', :'restored', 'Aluno reativado', 8000, now() - interval '3 years', null),
  (:'other_ws', :'expired', 'Aluno de outro espaço', 8000, now() - interval '1 year', 'Observação fictícia');

insert into guardians (workspace_id, id, name)
select workspace_id, id, 'Responsável de exemplo' from students
where workspace_id in (:'ws', :'other_ws');
insert into student_guardians (workspace_id, student_id, guardian_id, relationship)
select workspace_id, id, id, 'Tutor' from students where workspace_id in (:'ws', :'other_ws');
update students set archived_at = null where workspace_id = :'ws' and id = :'restored';

select is(
  (select command from cron.job
   where jobname = 'erase-expired-students' and active and username = 'postgres' and schedule = '45 3 * * *'),
  'select private.erase_expired_students()',
  'Job diário ativo executa a rotina privada como postgres'
);
select is(private.erase_expired_students(), 1::bigint, 'Processa somente um aluno vencido');
select ok((select anonymized_at is not null and name = 'Aluno removido' and notes is null
  from students where workspace_id = :'ws' and id = :'expired'), 'Remove os dados pessoais do aluno vencido');
select is((select count(*) from student_guardians where workspace_id = :'ws' and student_id = :'expired'),
  0::bigint, 'Remove o vínculo com o responsável');
select ok((select anonymized_at is null from students where workspace_id = :'ws' and id = :'boundary'),
  'Preserva aluno com exatamente dois anos de arquivamento');
select ok((select anonymized_at is null from students where workspace_id = :'ws' and id = :'upcoming'),
  'Preserva aluno cujo prazo ainda está para vencer');
select ok((select archived_at is null and anonymized_at is null
  from students where workspace_id = :'ws' and id = :'restored'), 'Preserva aluno desarquivado');
select ok((select anonymized_at is null and notes = 'Observação fictícia'
  from students where workspace_id = :'other_ws' and id = :'expired'), 'Preserva dados com o mesmo ID em outro espaço');
select is((select count(*) from student_guardians where workspace_id = :'other_ws' and student_id = :'expired'),
  1::bigint, 'Preserva o vínculo com o responsável no outro espaço');
select is(private.erase_expired_students(), 0::bigint, 'A segunda execução é idempotente');

set constraints all immediate;
select * from finish();
rollback;
