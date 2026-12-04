-- FITGENIX · Progreso del cliente: peso y medidas, fotos de progreso y entrenamientos completados.
-- El cliente escribe solo lo suyo (RLS) y solo si su plan incluye la función:
--   progress        → peso y medidas
--   progress_photos → fotos (bucket privado "progress-photos", carpeta = id del cliente)
--   workouts        → marcar días de la rutina como hechos
-- El historial siempre se puede leer y borrar aunque la membresía venza: vencer nunca borra datos.
-- El coach (administrador) solo lee.

-- ============ PESO Y MEDIDAS (libras y pulgadas) ============
create table public.body_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  logged_on date not null,
  weight_lb numeric(5,1) check (weight_lb is null or weight_lb between 50 and 800),
  waist_in numeric(4,1) check (waist_in is null or waist_in between 10 and 90),
  hip_in numeric(4,1) check (hip_in is null or hip_in between 10 and 90),
  chest_in numeric(4,1) check (chest_in is null or chest_in between 10 and 90),
  arm_in numeric(4,1) check (arm_in is null or arm_in between 4 and 40),
  thigh_in numeric(4,1) check (thigh_in is null or thigh_in between 6 and 60),
  note text not null default '' check (length(note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, logged_on),
  check (coalesce(weight_lb, waist_in, hip_in, chest_in, arm_in, thigh_in) is not null)
);
create trigger body_logs_touch before update on public.body_logs for each row execute function public.touch_updated_at();

-- ============ FOTOS DE PROGRESO ============
create table public.progress_photos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  taken_on date not null,
  pose text not null check (pose in ('frente','lado','espalda')),
  path text not null unique,
  created_at timestamptz not null default now(),
  unique (user_id, taken_on, pose),
  check (split_part(path, '/', 1) = user_id::text)
);

-- ============ ENTRENAMIENTOS COMPLETADOS ============
-- Se guarda el número y el nombre del día (no el id) porque el coach reemplaza los días al editar la rutina.
create table public.workout_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  done_on date not null,
  day_number int not null check (day_number between 1 and 7),
  day_name text not null default '' check (length(day_name) <= 120),
  created_at timestamptz not null default now(),
  unique (user_id, done_on, day_number)
);
create index on public.workout_logs (user_id, done_on desc);

-- ============ PERMISOS (RLS) ============
alter table public.body_logs enable row level security;
alter table public.progress_photos enable row level security;
alter table public.workout_logs enable row level security;

create policy body_logs_read on public.body_logs for select using (user_id = (select auth.uid()) or public.is_admin());
create policy body_logs_insert on public.body_logs for insert with check (user_id = (select auth.uid())
  and public.has_feature('progress') and logged_on between date '2020-01-01' and current_date + 1);
create policy body_logs_update on public.body_logs for update using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and public.has_feature('progress') and logged_on between date '2020-01-01' and current_date + 1);
create policy body_logs_delete on public.body_logs for delete using (user_id = (select auth.uid()));

create policy progress_photos_read on public.progress_photos for select using (user_id = (select auth.uid()) or public.is_admin());
create policy progress_photos_insert on public.progress_photos for insert with check (user_id = (select auth.uid())
  and public.has_feature('progress_photos') and taken_on between date '2020-01-01' and current_date + 1);
create policy progress_photos_delete on public.progress_photos for delete using (user_id = (select auth.uid()));

create policy workout_logs_read on public.workout_logs for select using (user_id = (select auth.uid()) or public.is_admin());
create policy workout_logs_insert on public.workout_logs for insert with check (user_id = (select auth.uid())
  and public.has_feature('workouts') and done_on between current_date - 2 and current_date + 1);
create policy workout_logs_delete on public.workout_logs for delete using (user_id = (select auth.uid()));

revoke all on public.body_logs, public.progress_photos, public.workout_logs from anon;
revoke update on public.progress_photos, public.workout_logs from authenticated;

-- ============ ARCHIVOS DE LAS FOTOS (Supabase Storage) ============
-- Bucket privado: las fotos solo se ven con enlaces firmados que pide la sesión del cliente o del coach.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('progress-photos', 'progress-photos', false, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

create policy fitgenix_progress_photos_read on storage.objects for select to authenticated using (
  bucket_id = 'progress-photos' and ((storage.foldername(name))[1] = (select auth.uid())::text or public.is_admin()));
create policy fitgenix_progress_photos_insert on storage.objects for insert to authenticated with check (
  bucket_id = 'progress-photos' and (storage.foldername(name))[1] = (select auth.uid())::text and public.has_feature('progress_photos'));
create policy fitgenix_progress_photos_delete on storage.objects for delete to authenticated using (
  bucket_id = 'progress-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
