-- Cutover only. Apply after the app that calls the RPC functions is deployed.
-- Until then the previous app still writes these four tables directly.
--
-- Reads and realtime stay open. Direct inserts, updates, deletes, and truncates
-- from the anon and authenticated keys stop. The security definer RPC functions
-- from the previous migration keep writing as the table owner.

alter table public.sessions enable row level security;
alter table public.visit_counts enable row level security;
alter table public.history enable row level security;
alter table public.hidden enable row level security;

create policy sessions_select_family
  on public.sessions
  for select
  to anon, authenticated
  using (true);

create policy visit_counts_select_family
  on public.visit_counts
  for select
  to anon, authenticated
  using (true);

create policy history_select_family
  on public.history
  for select
  to anon, authenticated
  using (true);

create policy hidden_select_family
  on public.hidden
  for select
  to anon, authenticated
  using (true);

grant select on table
  public.sessions,
  public.visit_counts,
  public.history,
  public.hidden
to anon, authenticated;

revoke insert, update, delete, truncate on table public.sessions from anon;
revoke insert, update, delete, truncate on table public.sessions from authenticated;
revoke insert, update, delete, truncate on table public.sessions from public;

revoke insert, update, delete, truncate on table public.visit_counts from anon;
revoke insert, update, delete, truncate on table public.visit_counts from authenticated;
revoke insert, update, delete, truncate on table public.visit_counts from public;

revoke insert, update, delete, truncate on table public.history from anon;
revoke insert, update, delete, truncate on table public.history from authenticated;
revoke insert, update, delete, truncate on table public.history from public;

revoke insert, update, delete, truncate on table public.hidden from anon;
revoke insert, update, delete, truncate on table public.hidden from authenticated;
revoke insert, update, delete, truncate on table public.hidden from public;

notify pgrst, 'reload schema';
