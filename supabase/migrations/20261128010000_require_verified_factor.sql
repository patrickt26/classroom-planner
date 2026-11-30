-- has_role runs as authenticated. Expose only the decision for the caller.
create function public.has_required_assurance() returns boolean
language sql stable security definer set search_path = ''
return (select auth.uid()) is not null and (
  coalesce((select auth.jwt()->>'aal'), 'aal1') = 'aal2'
  or not exists (
    select 1 from auth.mfa_factors
    where user_id = (select auth.uid()) and status = 'verified'
  )
);

revoke all on function public.has_required_assurance() from public, anon, authenticated, service_role;
grant execute on function public.has_required_assurance() to authenticated;

create or replace function public.has_role(ws uuid, required_role public.workspace_role) returns boolean
language sql stable security invoker set search_path = '' as $$
  select (select public.has_required_assurance()) and (select public.has_current_terms()) and exists (
    select 1 from public.memberships
    where workspace_id = ws and user_id = (select auth.uid()) and role = required_role
  );
$$;

-- Onboarding reads memberships (also used by read_workspace) and records terms
-- before has_role can succeed. These policies apply independently of the terms version.
create policy membership_assurance on public.memberships as restrictive for select to authenticated
using ((select public.has_required_assurance()));

create policy acceptance_assurance on public.terms_acceptances as restrictive for all to authenticated
using ((select public.has_required_assurance()))
with check ((select public.has_required_assurance()));
