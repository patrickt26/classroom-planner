create or replace function public.current_terms_version() returns text
language sql immutable security invoker set search_path = ''
return '2026-11-30'::text;

revoke all on function public.current_terms_version() from public, anon, authenticated, service_role;
grant execute on function public.current_terms_version() to authenticated;
