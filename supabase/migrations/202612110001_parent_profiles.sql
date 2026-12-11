-- Polski Świat Kids: parent accounts, shared child profiles and learning progress.
-- Apply through the Supabase SQL editor after an adult account owner creates the project.
-- Child profiles should use nicknames only; do not store a child's email, address or school.

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 50),
  created_at timestamptz not null default now()
);

create table public.children (
  id uuid primary key default gen_random_uuid(),
  display_name text not null check (char_length(display_name) between 1 and 40),
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now()
);

create table public.child_guardians (
  child_id uuid not null references public.children(id) on delete cascade,
  parent_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner', 'guardian')),
  created_at timestamptz not null default now(),
  primary key (child_id, parent_id)
);

create unique index child_guardians_one_owner
  on public.child_guardians(child_id) where role = 'owner';

create index child_guardians_parent_lookup on public.child_guardians(parent_id, child_id);

create table public.child_invites (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references public.children(id) on delete cascade,
  created_by uuid not null references auth.users(id) on delete cascade,
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  expires_at timestamptz not null,
  accepted_by uuid references auth.users(id) on delete set null,
  accepted_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.word_progress (
  child_id uuid not null references public.children(id) on delete cascade,
  language text not null check (language in ('pl', 'en')),
  word_id text not null check (char_length(word_id) between 1 and 80),
  seen integer not null default 0 check (seen >= 0),
  first_try_correct integer not null default 0 check (first_try_correct >= 0),
  errors integer not null default 0 check (errors >= 0),
  streak integer not null default 0 check (streak >= 0),
  mastered boolean not null default false,
  last_seen_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (child_id, language, word_id)
);

create table public.lesson_progress (
  child_id uuid not null references public.children(id) on delete cascade,
  language text not null check (language in ('pl', 'en')),
  lesson_id text not null check (char_length(lesson_id) between 1 and 80),
  status text not null default 'started' check (status in ('started', 'completed')),
  stars integer not null default 0 check (stars between 0 and 3),
  xp integer not null default 0 check (xp >= 0),
  completed_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (child_id, language, lesson_id)
);

create or replace function public.is_child_guardian(p_child_id uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.child_guardians cg
    where cg.child_id = p_child_id
      and cg.parent_id = (select auth.uid())
  );
$$;

create or replace function public.is_child_owner(p_child_id uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.child_guardians cg
    where cg.child_id = p_child_id
      and cg.parent_id = (select auth.uid())
      and cg.role = 'owner'
  );
$$;

create or replace function public.add_child_owner()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  insert into public.child_guardians(child_id, parent_id, role)
  values (new.id, new.created_by, 'owner');
  return new;
end;
$$;

create trigger children_add_owner
after insert on public.children
for each row execute function public.add_child_owner();

-- Invite codes are random one-time values generated in the browser.
-- Only their SHA-256 hashes are stored; raw codes are never stored in the database.
create or replace function public.create_child_invite(
  p_child_id uuid,
  p_token_hash text,
  p_expires_at timestamptz
)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  v_invite_id uuid;
begin
  if (select auth.uid()) is null then
    raise exception 'authentication_required';
  end if;
  if not public.is_child_owner(p_child_id) then
    raise exception 'owner_permission_required';
  end if;
  if p_token_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'invalid_invite_hash';
  end if;
  if p_expires_at <= now() or p_expires_at > now() + interval '7 days' then
    raise exception 'invalid_invite_expiry';
  end if;

  insert into public.child_invites(child_id, created_by, token_hash, expires_at)
  values (p_child_id, (select auth.uid()), p_token_hash, p_expires_at)
  returning id into v_invite_id;

  return v_invite_id;
end;
$$;

create or replace function public.accept_child_invite(p_token_hash text)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  v_child_id uuid;
begin
  if (select auth.uid()) is null then
    raise exception 'authentication_required';
  end if;
  if p_token_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'invalid_or_expired_invite';
  end if;

  select ci.child_id into v_child_id
  from public.child_invites ci
  where ci.token_hash = p_token_hash
    and ci.accepted_at is null
    and ci.expires_at > now()
  for update;

  if v_child_id is null then
    raise exception 'invalid_or_expired_invite';
  end if;
  if exists (
    select 1 from public.child_guardians cg
    where cg.child_id = v_child_id and cg.parent_id = (select auth.uid())
  ) then
    raise exception 'already_linked';
  end if;

  insert into public.child_guardians(child_id, parent_id, role)
  values (v_child_id, (select auth.uid()), 'guardian');

  update public.child_invites
  set accepted_by = (select auth.uid()), accepted_at = now()
  where token_hash = p_token_hash;

  return v_child_id;
end;
$$;

revoke all on function public.is_child_guardian(uuid) from public;
revoke all on function public.is_child_owner(uuid) from public;
revoke all on function public.add_child_owner() from public;
grant execute on function public.is_child_guardian(uuid) to authenticated;
grant execute on function public.is_child_owner(uuid) to authenticated;

revoke all on function public.create_child_invite(uuid, text, timestamptz) from public;
revoke all on function public.accept_child_invite(text) from public;
grant execute on function public.create_child_invite(uuid, text, timestamptz) to authenticated;
grant execute on function public.accept_child_invite(text) to authenticated;

alter table public.profiles enable row level security;
alter table public.children enable row level security;
alter table public.child_guardians enable row level security;
alter table public.child_invites enable row level security;
alter table public.word_progress enable row level security;
alter table public.lesson_progress enable row level security;

create policy "parents read own profile" on public.profiles
  for select to authenticated using (id = (select auth.uid()));
create policy "parents create own profile" on public.profiles
  for insert to authenticated with check (id = (select auth.uid()));
create policy "parents update own profile" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

create policy "parents read linked children" on public.children
  for select to authenticated using (public.is_child_guardian(id));
create policy "parents create child profiles" on public.children
  for insert to authenticated with check (created_by = (select auth.uid()));
create policy "owners update child profiles" on public.children
  for update to authenticated
  using (public.is_child_owner(id))
  with check (public.is_child_owner(id));
create policy "owners delete child profiles" on public.children
  for delete to authenticated using (public.is_child_owner(id));

create policy "parents read their child links" on public.child_guardians
  for select to authenticated using (parent_id = (select auth.uid()));

create policy "guardians read word progress" on public.word_progress
  for select to authenticated using (public.is_child_guardian(child_id));
create policy "guardians add word progress" on public.word_progress
  for insert to authenticated with check (public.is_child_guardian(child_id));
create policy "guardians update word progress" on public.word_progress
  for update to authenticated
  using (public.is_child_guardian(child_id))
  with check (public.is_child_guardian(child_id));
create policy "guardians delete word progress" on public.word_progress
  for delete to authenticated using (public.is_child_guardian(child_id));

create policy "guardians read lesson progress" on public.lesson_progress
  for select to authenticated using (public.is_child_guardian(child_id));
create policy "guardians add lesson progress" on public.lesson_progress
  for insert to authenticated with check (public.is_child_guardian(child_id));
create policy "guardians update lesson progress" on public.lesson_progress
  for update to authenticated
  using (public.is_child_guardian(child_id))
  with check (public.is_child_guardian(child_id));
create policy "guardians delete lesson progress" on public.lesson_progress
  for delete to authenticated using (public.is_child_guardian(child_id));

grant select, insert, update on public.profiles to authenticated;
grant select, insert, update, delete on public.children to authenticated;
grant select on public.child_guardians to authenticated;
grant select, insert, update, delete on public.word_progress to authenticated;
grant select, insert, update, delete on public.lesson_progress to authenticated;
