begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(11);

\set teacher '00000000-0000-4000-8000-000000000141'
\set other_teacher '00000000-0000-4000-8000-000000000142'
insert into auth.users (id) values (:'teacher'), (:'other_teacher');
select workspace_id as ws from memberships where user_id = :'teacher' \gset
insert into students (workspace_id, name, hourly_rate) values (:'ws', 'Aluno A', 5000);
insert into terms_acceptances (user_id, terms_version) values (:'teacher', current_terms_version());
insert into auth.mfa_factors (id, user_id, factor_type, status, created_at, updated_at)
values (gen_random_uuid(), :'other_teacher', 'totp', 'verified', now(), now());

set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', :'teacher', 'aal', 'aal1')::text, true);
select is((select name from students), 'Aluno A', 'Sem fator, aal1 basta mesmo com fator em outra conta');

reset role;
insert into auth.mfa_factors (id, user_id, factor_type, status, created_at, updated_at)
values (gen_random_uuid(), :'teacher', 'totp', 'unverified', now(), now());
set local role authenticated;
select is((select name from students), 'Aluno A', 'Ativação pendente mantém o acesso em aal1');

reset role;
update auth.mfa_factors set status = 'verified' where user_id = :'teacher';
set local role authenticated;
select ok(not public.has_role(:'ws'::uuid, 'teacher'::public.workspace_role), 'O papel exige aal2 após a ativação');
select is_empty('select * from students', 'A API não lê alunos em aal1');
select is_empty('select * from workspaces', 'A API não lê o espaço em aal1');
select is_empty('select * from memberships', 'A API não lê vínculos em aal1');
select is_empty('select * from terms_acceptances', 'A API não lê aceites em aal1');
select throws_ok(format('insert into students (workspace_id, name, hourly_rate) values (%L, %L, 5000)', :'ws', 'Aluno B'),
  '42501', null, 'A escrita continua bloqueada em aal1');

select set_config('request.jwt.claims', json_build_object('sub', :'teacher', 'aal', 'aal2')::text, true);
select ok(public.has_role(:'ws'::uuid, 'teacher'::public.workspace_role), 'O papel é reconhecido em aal2 com aceite vigente');
select is((select name from students), 'Aluno A', 'A API libera o próprio aluno em aal2');
reset role;
delete from terms_acceptances where user_id = :'teacher';
set local role authenticated;
select is_empty('select * from students', 'aal2 ainda exige o aceite vigente');

select * from finish();
rollback;
