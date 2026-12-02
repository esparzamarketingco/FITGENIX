-- FITGENIX · planes del coach: plan alimenticio y rutina por cliente, biblioteca de alimentos,
-- y ejercicios sin video (se muestra el músculo trabajado en 3D).
-- El coach es el administrador. Todo se escribe con funciones que revisan is_admin() y dejan registro;
-- el cliente solo lee lo publicado, y solo si su plan incluye la función (nutrition o workouts).

-- ============ EJERCICIOS: sin video, más grupos musculares ============
alter table public.exercises drop column if exists youtube_id;
alter table public.exercises drop constraint if exists exercises_muscle_group_check;
alter table public.exercises add constraint exercises_muscle_group_check check (muscle_group in (
  'pecho','espalda','hombros','biceps','triceps','brazos','piernas','cuadriceps','femoral','gluteos','pantorrillas',
  'core','cardio','movilidad','cuerpo_completo'));
update public.exercises set muscle_group = 'biceps' where lower(name) = lower('Curl de bíceps con mancuernas') and muscle_group = 'brazos';
update public.exercises set muscle_group = 'triceps' where lower(name) = lower('Fondos en paralelas') and muscle_group = 'brazos';

-- ============ ALIMENTOS (valores por 100 g) ============
create table public.foods (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 2 and 80),
  category text not null check (category in ('Proteínas','Lácteos','Carbohidratos','Grasas saludables','Legumbres',
    'Verduras y fibra','Frutas','Proteína en polvo','Suplementos')),
  kcal numeric(6,1) not null check (kcal between 0 and 1000),
  protein numeric(5,1) not null check (protein between 0 and 100),
  carbs numeric(5,1) not null check (carbs between 0 and 100),
  fat numeric(5,1) not null check (fat between 0 and 100),
  fiber numeric(5,1) not null default 0 check (fiber between 0 and 100),
  unit_grams numeric(6,1) check (unit_grams is null or (unit_grams > 0 and unit_grams <= 2000)), -- si se mide en piezas
  unit_label text check (unit_label is null or length(unit_label) <= 30),
  icon text check (icon is null or length(icon) <= 8),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create unique index foods_name_unique on public.foods (lower(name));
create index on public.foods (category, name);

-- ============ PLAN ALIMENTICIO ============
create table public.meal_plans (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.profiles(id) on delete cascade,
  coach_id uuid references public.profiles(id) on delete set null,
  title text not null default 'Plan alimenticio',
  notes text not null default '',
  status text not null default 'draft' check (status in ('draft','published')),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.meal_plans (client_id, created_at desc);
create trigger meal_plans_touch before update on public.meal_plans for each row execute function public.touch_updated_at();

create table public.meals (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.meal_plans(id) on delete cascade,
  position int not null,
  name text not null default '',
  time text not null default '',
  comment text not null default ''
);
create index on public.meals (plan_id);

create table public.meal_items (
  id uuid primary key default gen_random_uuid(),
  meal_id uuid not null references public.meals(id) on delete cascade,
  food_id uuid not null references public.foods(id) on delete restrict,
  quantity numeric(7,1) not null check (quantity > 0 and quantity <= 5000), -- gramos, o piezas si el alimento tiene unit_grams
  position int not null default 0,
  comment text not null default ''
);
create index on public.meal_items (meal_id);
create index on public.meal_items (food_id);

-- ============ RUTINA ============
create table public.routines (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.profiles(id) on delete cascade,
  coach_id uuid references public.profiles(id) on delete set null,
  days_per_week int not null default 4 check (days_per_week between 2 and 7),
  notes text not null default '',
  status text not null default 'draft' check (status in ('draft','published')),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.routines (client_id, created_at desc);
create trigger routines_touch before update on public.routines for each row execute function public.touch_updated_at();

create table public.routine_days (
  id uuid primary key default gen_random_uuid(),
  routine_id uuid not null references public.routines(id) on delete cascade,
  day_number int not null check (day_number between 1 and 7),
  name text not null default '',
  comment text not null default '',
  unique (routine_id, day_number)
);

create table public.routine_exercises (
  id uuid primary key default gen_random_uuid(),
  day_id uuid not null references public.routine_days(id) on delete cascade,
  exercise_id uuid not null references public.exercises(id) on delete restrict,
  position int not null default 0,
  sets int not null default 3 check (sets between 1 and 20),
  reps text not null default '12',
  suggested_weight text not null default '',
  rest text not null default '60 s',
  comment text not null default ''
);
create index on public.routine_exercises (day_id);
create index on public.routine_exercises (exercise_id);

create table public.cardio_sessions (
  id uuid primary key default gen_random_uuid(),
  day_id uuid not null references public.routine_days(id) on delete cascade,
  cardio_type text not null check (cardio_type in ('Caminadora','Bicicleta estática','Elíptica','Escaladora',
    'Caminata al aire libre','Correr','Saltar la cuerda','Bicicleta exterior')),
  duration_min int not null check (duration_min between 1 and 300),
  intensity text not null default 'Moderada' check (intensity in ('Baja','Moderada','Alta','Intervalos')),
  comment text not null default ''
);
create index on public.cardio_sessions (day_id);

-- ============ LECTURA (RLS) ============
alter table public.foods enable row level security;
alter table public.meal_plans enable row level security;
alter table public.meals enable row level security;
alter table public.meal_items enable row level security;
alter table public.routines enable row level security;
alter table public.routine_days enable row level security;
alter table public.routine_exercises enable row level security;
alter table public.cardio_sessions enable row level security;

create policy foods_read on public.foods for select using (public.is_admin() or public.has_feature('nutrition'));

create policy meal_plans_read on public.meal_plans for select using (public.is_admin()
  or (client_id = (select auth.uid()) and status = 'published' and public.has_feature('nutrition')));
create policy meals_read on public.meals for select using (public.is_admin() or exists (
  select 1 from public.meal_plans p where p.id = plan_id
    and p.client_id = (select auth.uid()) and p.status = 'published' and public.has_feature('nutrition')));
create policy meal_items_read on public.meal_items for select using (public.is_admin() or exists (
  select 1 from public.meals m join public.meal_plans p on p.id = m.plan_id where m.id = meal_id
    and p.client_id = (select auth.uid()) and p.status = 'published' and public.has_feature('nutrition')));

create policy routines_read on public.routines for select using (public.is_admin()
  or (client_id = (select auth.uid()) and status = 'published' and public.has_feature('workouts')));
create policy routine_days_read on public.routine_days for select using (public.is_admin() or exists (
  select 1 from public.routines r where r.id = routine_id
    and r.client_id = (select auth.uid()) and r.status = 'published' and public.has_feature('workouts')));
create policy routine_exercises_read on public.routine_exercises for select using (public.is_admin() or exists (
  select 1 from public.routine_days d join public.routines r on r.id = d.routine_id where d.id = day_id
    and r.client_id = (select auth.uid()) and r.status = 'published' and public.has_feature('workouts')));
create policy cardio_sessions_read on public.cardio_sessions for select using (public.is_admin() or exists (
  select 1 from public.routine_days d join public.routines r on r.id = d.routine_id where d.id = day_id
    and r.client_id = (select auth.uid()) and r.status = 'published' and public.has_feature('workouts')));

-- El cliente también ve los ejercicios de su rutina publicada aunque el coach los haya ocultado de la biblioteca.
drop policy exercises_read on public.exercises;
create policy exercises_read on public.exercises for select using (public.is_admin()
  or (public.has_feature('workouts') and (active or exists (
    select 1 from public.routine_exercises re
      join public.routine_days d on d.id = re.day_id
      join public.routines r on r.id = d.routine_id
    where re.exercise_id = exercises.id and r.client_id = (select auth.uid()) and r.status = 'published'))));

-- Nadie escribe directo: solo las funciones de abajo (que exigen administrador).
revoke insert, update, delete on public.foods, public.meal_plans, public.meals, public.meal_items,
  public.routines, public.routine_days, public.routine_exercises, public.cardio_sessions from anon, authenticated;
revoke all on public.foods, public.meal_plans, public.meals, public.meal_items,
  public.routines, public.routine_days, public.routine_exercises, public.cardio_sessions from anon;

-- ============ ESCRITURA (solo coach / administrador) ============
create or replace function public.coach_create_food(p_name text, p_category text, p_kcal numeric, p_protein numeric,
  p_carbs numeric, p_fat numeric, p_fiber numeric, p_unit_grams numeric, p_unit_label text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if not public.is_admin() then raise exception 'Solo el coach puede agregar alimentos'; end if;
  insert into foods (name, category, kcal, protein, carbs, fat, fiber, unit_grams, unit_label, created_by)
  values (btrim(p_name), p_category, p_kcal, p_protein, p_carbs, p_fat, coalesce(p_fiber, 0), p_unit_grams,
          case when p_unit_grams is null then null else coalesce(nullif(btrim(p_unit_label), ''), 'pieza') end, auth.uid())
  returning id into v_id;
  insert into admin_audit_log (actor_id, action, details) values (auth.uid(), 'food.create', jsonb_build_object('food_id', v_id, 'name', btrim(p_name)));
  return v_id;
end $$;

-- Un plan alimenticio por cliente: se reemplazan sus comidas en una sola transacción.
create or replace function public.save_meal_plan(p_client uuid, p_title text, p_notes text, p_meals jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_plan uuid; v_meal uuid; m jsonb; it jsonb; i int := 0; j int; v_items int := 0;
begin
  if not public.is_admin() then raise exception 'Solo el coach puede editar planes'; end if;
  if not exists (select 1 from profiles where id = p_client and role = 'member') then raise exception 'Cliente no encontrado'; end if;
  if jsonb_typeof(p_meals) <> 'array' or jsonb_array_length(p_meals) > 12 then raise exception 'Formato inválido'; end if;
  select id into v_plan from meal_plans where client_id = p_client order by created_at desc limit 1;
  if v_plan is null then
    insert into meal_plans (client_id, coach_id, title, notes)
    values (p_client, auth.uid(), left(coalesce(nullif(btrim(p_title), ''), 'Plan alimenticio'), 120), left(coalesce(p_notes, ''), 4000))
    returning id into v_plan;
  else
    update meal_plans set title = left(coalesce(nullif(btrim(p_title), ''), 'Plan alimenticio'), 120),
      notes = left(coalesce(p_notes, ''), 4000), coach_id = auth.uid() where id = v_plan;
    delete from meals where plan_id = v_plan;
  end if;
  for m in select * from jsonb_array_elements(p_meals) loop
    i := i + 1;
    insert into meals (plan_id, position, name, time, comment)
    values (v_plan, i, left(coalesce(m->>'name', ''), 120), left(coalesce(m->>'time', ''), 20), left(coalesce(m->>'comment', ''), 2000))
    returning id into v_meal;
    j := 0;
    for it in select * from jsonb_array_elements(coalesce(m->'items', '[]'::jsonb)) loop
      j := j + 1;
      if j > 40 then raise exception 'Demasiados alimentos en una comida'; end if;
      insert into meal_items (meal_id, food_id, quantity, position, comment)
      values (v_meal, (it->>'food_id')::uuid, (it->>'quantity')::numeric, j, left(coalesce(it->>'comment', ''), 500));
    end loop;
    v_items := v_items + j;
  end loop;
  insert into admin_audit_log (actor_id, action, target_user, details)
  values (auth.uid(), 'meal_plan.save', p_client, jsonb_build_object('plan_id', v_plan, 'meals', i, 'items', v_items));
  return v_plan;
end $$;

-- Una rutina por cliente: se reemplazan días, ejercicios y cardio en una sola transacción.
create or replace function public.save_routine(p_client uuid, p_days_per_week int, p_notes text, p_days jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_routine uuid; v_day uuid; d jsonb; ex jsonb; c jsonb; j int; v_ex int := 0;
begin
  if not public.is_admin() then raise exception 'Solo el coach puede editar rutinas'; end if;
  if not exists (select 1 from profiles where id = p_client and role = 'member') then raise exception 'Cliente no encontrado'; end if;
  if p_days_per_week is null or p_days_per_week not between 2 and 7 then raise exception 'Días por semana: 2 a 7'; end if;
  if jsonb_typeof(p_days) <> 'array' then raise exception 'Formato inválido'; end if;
  select id into v_routine from routines where client_id = p_client order by created_at desc limit 1;
  if v_routine is null then
    insert into routines (client_id, coach_id, days_per_week, notes)
    values (p_client, auth.uid(), p_days_per_week, left(coalesce(p_notes, ''), 4000))
    returning id into v_routine;
  else
    update routines set days_per_week = p_days_per_week, notes = left(coalesce(p_notes, ''), 4000), coach_id = auth.uid() where id = v_routine;
    delete from routine_days where routine_id = v_routine;
  end if;
  for d in select * from jsonb_array_elements(p_days) loop
    if (d->>'day_number')::int not between 1 and p_days_per_week then continue; end if;
    insert into routine_days (routine_id, day_number, name, comment)
    values (v_routine, (d->>'day_number')::int, left(coalesce(d->>'name', ''), 120), left(coalesce(d->>'comment', ''), 2000))
    returning id into v_day;
    j := 0;
    for ex in select * from jsonb_array_elements(coalesce(d->'exercises', '[]'::jsonb)) loop
      j := j + 1;
      if j > 30 then raise exception 'Demasiados ejercicios en un día'; end if;
      insert into routine_exercises (day_id, exercise_id, position, sets, reps, suggested_weight, rest, comment)
      values (v_day, (ex->>'exercise_id')::uuid, j, coalesce((ex->>'sets')::int, 3), left(coalesce(nullif(ex->>'reps', ''), '12'), 30),
              left(coalesce(ex->>'suggested_weight', ''), 30), left(coalesce(nullif(ex->>'rest', ''), '60 s'), 30), left(coalesce(ex->>'comment', ''), 500));
    end loop;
    v_ex := v_ex + j;
    c := d->'cardio';
    if c is not null and jsonb_typeof(c) = 'object' then
      insert into cardio_sessions (day_id, cardio_type, duration_min, intensity, comment)
      values (v_day, c->>'cardio_type', (c->>'duration_min')::int, coalesce(nullif(c->>'intensity', ''), 'Moderada'), left(coalesce(c->>'comment', ''), 500));
    end if;
  end loop;
  insert into admin_audit_log (actor_id, action, target_user, details)
  values (auth.uid(), 'routine.save', p_client, jsonb_build_object('routine_id', v_routine, 'days_per_week', p_days_per_week, 'exercises', v_ex));
  return v_routine;
end $$;

-- Publica el último plan y/o la última rutina del cliente y le deja un aviso en la app.
create or replace function public.publish_plans(p_client uuid, p_meal boolean, p_routine boolean)
returns void language plpgsql security definer set search_path = public as $$
declare v_plan uuid; v_routine uuid; was boolean;
begin
  if not public.is_admin() then raise exception 'Solo el coach puede publicar'; end if;
  if not exists (select 1 from profiles where id = p_client and role = 'member') then raise exception 'Cliente no encontrado'; end if;
  if not coalesce(p_meal, false) and not coalesce(p_routine, false) then raise exception 'Nada que publicar'; end if;
  if p_meal then
    select id, published_at is not null into v_plan, was from meal_plans where client_id = p_client order by created_at desc limit 1;
    if v_plan is null then raise exception 'Primero guarda un plan alimenticio'; end if;
    update meal_plans set status = 'published', published_at = now() where id = v_plan;
    insert into notifications (user_id, kind, title, body) values (p_client, case when was then 'plan_update' else 'meal_plan' end,
      case when was then 'Tu coach actualizó tu plan alimenticio' else 'Tu plan alimenticio está listo' end, 'Revísalo en Mi Nutrición.');
  end if;
  if p_routine then
    select id, published_at is not null into v_routine, was from routines where client_id = p_client order by created_at desc limit 1;
    if v_routine is null then raise exception 'Primero guarda una rutina'; end if;
    update routines set status = 'published', published_at = now() where id = v_routine;
    insert into notifications (user_id, kind, title, body) values (p_client, case when was then 'plan_update' else 'routine' end,
      case when was then 'Tu coach actualizó tu rutina' else 'Tu rutina de entrenamiento está lista' end, 'Revísala en Mi Entrenamiento.');
  end if;
  insert into admin_audit_log (actor_id, action, target_user, details)
  values (auth.uid(), 'plans.publish', p_client, jsonb_build_object('meal_plan_id', v_plan, 'routine_id', v_routine));
end $$;

revoke execute on function public.coach_create_food(text,text,numeric,numeric,numeric,numeric,numeric,numeric,text) from public, anon;
grant execute on function public.coach_create_food(text,text,numeric,numeric,numeric,numeric,numeric,numeric,text) to authenticated;
revoke execute on function public.save_meal_plan(uuid,text,text,jsonb) from public, anon;
grant execute on function public.save_meal_plan(uuid,text,text,jsonb) to authenticated;
revoke execute on function public.save_routine(uuid,int,text,jsonb) from public, anon;
grant execute on function public.save_routine(uuid,int,text,jsonb) to authenticated;
revoke execute on function public.publish_plans(uuid,boolean,boolean) from public, anon;
grant execute on function public.publish_plans(uuid,boolean,boolean) to authenticated;

-- ============ BIBLIOTECA INICIAL ============
-- Alimentos (valores por 100 g; unit_grams = gramos por pieza cuando se mide en piezas).
insert into public.foods (name, category, kcal, protein, carbs, fat, fiber, unit_grams, unit_label, icon) values
  ('Amaranto', 'Carbohidratos', 371.0, 13.6, 65.0, 7.0, 6.7, null, NULL, '🌾'),
  ('Arroz blanco (cocido)', 'Carbohidratos', 130.0, 2.7, 28.0, 0.3, 0.4, null, NULL, '🍚'),
  ('Arroz integral (cocido)', 'Carbohidratos', 112.0, 2.6, 23.0, 0.9, 1.8, null, NULL, '🍚'),
  ('Avena', 'Carbohidratos', 389.0, 16.9, 66.0, 6.9, 10.6, null, NULL, '🥣'),
  ('Camote', 'Carbohidratos', 86.0, 1.6, 20.0, 0.1, 3.0, null, NULL, '🍠'),
  ('Crema de arroz (en polvo)', 'Carbohidratos', 370.0, 6.0, 82.0, 0.5, 1.2, null, NULL, '🍚'),
  ('Elote', 'Carbohidratos', 86.0, 3.3, 19.0, 1.4, 2.7, null, NULL, '🌽'),
  ('Galletas de arroz', 'Carbohidratos', 387.0, 8.0, 81.0, 3.0, 4.0, 9.0, 'pza', '🍘'),
  ('Granola', 'Carbohidratos', 471.0, 10.0, 64.0, 20.0, 7.0, null, NULL, '🥣'),
  ('Miel', 'Carbohidratos', 304.0, 0.3, 82.0, 0.0, 0.2, 21.0, 'cucharada', '🍯'),
  ('Pan integral', 'Carbohidratos', 247.0, 13.0, 41.0, 3.4, 7.0, 35.0, 'rebanada', '🍞'),
  ('Pan árabe integral', 'Carbohidratos', 266.0, 9.8, 55.0, 2.6, 7.4, 60.0, 'pza', '🫓'),
  ('Papa', 'Carbohidratos', 77.0, 2.0, 17.0, 0.1, 2.2, null, NULL, '🥔'),
  ('Pasta (cocida)', 'Carbohidratos', 131.0, 5.0, 25.0, 1.1, 1.8, null, NULL, '🍝'),
  ('Pasta integral (cocida)', 'Carbohidratos', 149.0, 6.0, 30.0, 1.7, 4.0, null, NULL, '🍝'),
  ('Plátano macho', 'Carbohidratos', 122.0, 1.3, 32.0, 0.4, 2.3, null, NULL, '🍌'),
  ('Quinoa (cocida)', 'Carbohidratos', 120.0, 4.4, 21.0, 1.9, 2.8, null, NULL, '🥣'),
  ('Tortilla de harina integral', 'Carbohidratos', 300.0, 9.0, 49.0, 7.0, 7.0, 45.0, 'pza', '🫓'),
  ('Tortilla de maíz', 'Carbohidratos', 218.0, 5.7, 44.6, 2.9, 6.3, 30.0, 'pza', '🫓'),
  ('Yuca (cocida)', 'Carbohidratos', 160.0, 1.4, 38.0, 0.3, 1.8, null, NULL, '🍠'),
  ('Arándanos', 'Frutas', 57.0, 0.7, 14.0, 0.3, 2.4, null, NULL, '🫐'),
  ('Durazno', 'Frutas', 39.0, 0.9, 10.0, 0.3, 1.5, 150.0, 'pza', '🍑'),
  ('Dátiles', 'Frutas', 282.0, 2.5, 75.0, 0.4, 8.0, 24.0, 'pza', '🌴'),
  ('Frambuesas', 'Frutas', 52.0, 1.2, 12.0, 0.7, 6.5, null, NULL, '🍓'),
  ('Fresas', 'Frutas', 32.0, 0.7, 7.7, 0.3, 2.0, null, NULL, '🍓'),
  ('Guayaba', 'Frutas', 68.0, 2.6, 14.0, 1.0, 5.4, 55.0, 'pza', '🍐'),
  ('Kiwi', 'Frutas', 61.0, 1.1, 15.0, 0.5, 3.0, 75.0, 'pza', '🥝'),
  ('Mango', 'Frutas', 60.0, 0.8, 15.0, 0.4, 1.6, null, NULL, '🥭'),
  ('Manzana', 'Frutas', 52.0, 0.3, 14.0, 0.2, 2.4, 180.0, 'pza', '🍎'),
  ('Melón', 'Frutas', 34.0, 0.8, 8.2, 0.2, 0.9, null, NULL, '🍈'),
  ('Naranja', 'Frutas', 47.0, 0.9, 12.0, 0.1, 2.4, 130.0, 'pza', '🍊'),
  ('Papaya', 'Frutas', 43.0, 0.5, 11.0, 0.3, 1.7, null, NULL, '🥭'),
  ('Pera', 'Frutas', 57.0, 0.4, 15.0, 0.1, 3.1, 178.0, 'pza', '🍐'),
  ('Piña', 'Frutas', 50.0, 0.5, 13.0, 0.1, 1.4, null, NULL, '🍍'),
  ('Plátano', 'Frutas', 89.0, 1.1, 23.0, 0.3, 2.6, 118.0, 'pza', '🍌'),
  ('Sandía', 'Frutas', 30.0, 0.6, 7.6, 0.2, 0.4, null, NULL, '🍉'),
  ('Toronja', 'Frutas', 42.0, 0.8, 11.0, 0.1, 1.6, null, NULL, '🍊'),
  ('Uvas', 'Frutas', 69.0, 0.7, 18.0, 0.2, 0.9, null, NULL, '🍇'),
  ('Aceite de coco', 'Grasas saludables', 862.0, 0.0, 0.0, 100.0, 0.0, null, NULL, '🥥'),
  ('Aceite de oliva', 'Grasas saludables', 884.0, 0.0, 0.0, 100.0, 0.0, null, NULL, '🫒'),
  ('Aceitunas', 'Grasas saludables', 115.0, 0.8, 6.0, 11.0, 3.2, null, NULL, '🫒'),
  ('Aguacate', 'Grasas saludables', 160.0, 2.0, 8.5, 14.7, 6.7, null, NULL, '🥑'),
  ('Almendras', 'Grasas saludables', 579.0, 21.0, 22.0, 50.0, 12.5, null, NULL, '🌰'),
  ('Cacahuates', 'Grasas saludables', 567.0, 26.0, 16.0, 49.0, 8.5, null, NULL, '🥜'),
  ('Chocolate amargo 70-85%', 'Grasas saludables', 598.0, 7.8, 46.0, 43.0, 11.0, null, NULL, '🍫'),
  ('Crema de almendra', 'Grasas saludables', 614.0, 21.0, 19.0, 56.0, 10.0, null, NULL, '🌰'),
  ('Crema de cacahuate', 'Grasas saludables', 588.0, 25.0, 20.0, 50.0, 6.0, null, NULL, '🥜'),
  ('Nueces', 'Grasas saludables', 654.0, 15.0, 14.0, 65.0, 6.7, null, NULL, '🌰'),
  ('Nuez de la India', 'Grasas saludables', 553.0, 18.0, 30.0, 44.0, 3.3, null, NULL, '🥜'),
  ('Pistaches', 'Grasas saludables', 560.0, 20.0, 28.0, 45.0, 10.0, null, NULL, '🥜'),
  ('Semillas de calabaza', 'Grasas saludables', 559.0, 30.0, 11.0, 49.0, 6.0, null, NULL, '🎃'),
  ('Semillas de chía', 'Grasas saludables', 486.0, 17.0, 42.0, 31.0, 34.0, null, NULL, '🌱'),
  ('Semillas de girasol', 'Grasas saludables', 584.0, 21.0, 20.0, 51.0, 8.6, null, NULL, '🌻'),
  ('Semillas de linaza', 'Grasas saludables', 534.0, 18.0, 29.0, 42.0, 27.0, null, NULL, '🌱'),
  ('Chícharos', 'Legumbres', 81.0, 5.4, 14.0, 0.4, 5.7, null, NULL, '🫛'),
  ('Edamame', 'Legumbres', 121.0, 11.9, 8.9, 5.2, 5.2, null, NULL, '🫛'),
  ('Frijoles (cocidos)', 'Legumbres', 127.0, 8.7, 22.8, 0.5, 6.4, null, NULL, '🫘'),
  ('Frijoles negros (cocidos)', 'Legumbres', 132.0, 8.9, 23.7, 0.5, 8.7, null, NULL, '🫘'),
  ('Garbanzos (cocidos)', 'Legumbres', 164.0, 8.9, 27.0, 2.6, 7.6, null, NULL, '🫘'),
  ('Habas (cocidas)', 'Legumbres', 110.0, 7.6, 19.7, 0.4, 5.4, null, NULL, '🫛'),
  ('Hummus', 'Legumbres', 166.0, 7.9, 14.3, 9.6, 6.0, null, NULL, '🫘'),
  ('Lentejas (cocidas)', 'Legumbres', 116.0, 9.0, 20.0, 0.4, 7.9, null, NULL, '🫘'),
  ('Kéfir natural', 'Lácteos', 41.0, 3.8, 4.5, 1.0, 0.0, null, NULL, '🥛'),
  ('Leche de almendra sin azúcar', 'Lácteos', 15.0, 0.6, 0.3, 1.2, 0.2, null, NULL, '🥛'),
  ('Leche descremada', 'Lácteos', 34.0, 3.4, 5.0, 0.1, 0.0, null, NULL, '🥛'),
  ('Leche entera', 'Lácteos', 61.0, 3.2, 4.8, 3.3, 0.0, null, NULL, '🥛'),
  ('Queso Oaxaca', 'Lácteos', 300.0, 22.0, 2.0, 22.0, 0.0, null, NULL, '🧀'),
  ('Queso panela', 'Lácteos', 250.0, 19.0, 2.0, 18.0, 0.0, null, NULL, '🧀'),
  ('Yogur natural bajo en grasa', 'Lácteos', 63.0, 5.3, 7.0, 1.6, 0.0, null, NULL, '🥛'),
  ('Barra de proteína', 'Proteína en polvo', 333.0, 33.0, 37.0, 12.0, 10.0, 60.0, 'barra', '🍫'),
  ('Caseína micelar', 'Proteína en polvo', 364.0, 73.0, 9.0, 3.0, 0.0, 33.0, 'scoop', '🥤'),
  ('Colágeno hidrolizado', 'Proteína en polvo', 360.0, 90.0, 0.0, 0.0, 0.0, 10.0, 'scoop', '✨'),
  ('Ganador de peso (mass gainer)', 'Proteína en polvo', 380.0, 15.0, 76.0, 1.4, 1.0, 85.0, 'scoop', '💪'),
  ('Proteína de huevo (albúmina)', 'Proteína en polvo', 367.0, 80.0, 6.0, 0.3, 0.0, 30.0, 'scoop', '🥚'),
  ('Proteína vegetal (chícharo y arroz)', 'Proteína en polvo', 400.0, 70.0, 10.0, 8.0, 3.0, 30.0, 'scoop', '🌱'),
  ('Proteína whey aislada', 'Proteína en polvo', 367.0, 83.0, 3.0, 1.7, 0.0, 30.0, 'scoop', '🥤'),
  ('Proteína whey concentrada', 'Proteína en polvo', 393.0, 78.0, 8.0, 6.0, 0.0, 30.0, 'scoop', '🥤'),
  ('Proteína whey hidrolizada', 'Proteína en polvo', 370.0, 84.0, 3.0, 1.5, 0.0, 30.0, 'scoop', '🥤'),
  ('Atún en agua', 'Proteínas', 116.0, 26.0, 0.0, 1.0, 0.0, null, NULL, '🐟'),
  ('Bistec de res (cocido)', 'Proteínas', 200.0, 29.0, 0.0, 9.0, 0.0, null, NULL, '🥩'),
  ('Camarones', 'Proteínas', 99.0, 24.0, 0.2, 0.3, 0.0, null, NULL, '🍤'),
  ('Carne magra de res', 'Proteínas', 176.0, 26.0, 0.0, 8.0, 0.0, null, NULL, '🥩'),
  ('Carne molida 90/10 (cocida)', 'Proteínas', 217.0, 26.0, 0.0, 12.0, 0.0, null, NULL, '🥩'),
  ('Claras de huevo', 'Proteínas', 52.0, 11.0, 0.7, 0.2, 0.0, null, NULL, '🍳'),
  ('Huevo entero', 'Proteínas', 155.0, 13.0, 1.1, 11.0, 0.0, 50.0, 'pza', '🥚'),
  ('Jamón de pavo', 'Proteínas', 104.0, 17.0, 2.0, 3.0, 0.0, 20.0, 'rebanada', '🥓'),
  ('Lomo de cerdo (cocido)', 'Proteínas', 143.0, 26.0, 0.0, 3.5, 0.0, null, NULL, '🥩'),
  ('Muslo de pollo sin piel (cocido)', 'Proteínas', 209.0, 26.0, 0.0, 10.9, 0.0, null, NULL, '🍗'),
  ('Pavo', 'Proteínas', 135.0, 30.0, 0.0, 1.0, 0.0, null, NULL, '🦃'),
  ('Pechuga de pollo', 'Proteínas', 165.0, 31.0, 0.0, 3.6, 0.0, null, NULL, '🍗'),
  ('Pescado blanco', 'Proteínas', 90.0, 20.0, 0.0, 1.0, 0.0, null, NULL, '🐟'),
  ('Queso cottage', 'Proteínas', 98.0, 11.0, 3.4, 4.3, 0.0, null, NULL, '🧀'),
  ('Salmón', 'Proteínas', 208.0, 20.0, 0.0, 13.0, 0.0, null, NULL, '🍣'),
  ('Sardinas en lata', 'Proteínas', 208.0, 25.0, 0.0, 11.0, 0.0, null, NULL, '🐟'),
  ('Tilapia (cocida)', 'Proteínas', 128.0, 26.0, 0.0, 2.7, 0.0, null, NULL, '🐟'),
  ('Tofu firme', 'Proteínas', 144.0, 17.0, 3.0, 9.0, 2.0, null, NULL, '🧈'),
  ('Yogur griego natural', 'Proteínas', 59.0, 10.0, 3.6, 0.4, 0.0, null, NULL, '🥛'),
  ('Ashwagandha', 'Suplementos', 0.0, 0.0, 0.0, 0.0, 0.0, 0.6, 'cápsula', '🌿'),
  ('BCAA', 'Suplementos', 0.0, 0.0, 0.0, 0.0, 0.0, 7.0, 'scoop', '🧪'),
  ('Beta-alanina', 'Suplementos', 0.0, 0.0, 0.0, 0.0, 0.0, 3.0, 'porción', '⚡'),
  ('CLA (ácido linoleico conjugado)', 'Suplementos', 900.0, 0.0, 0.0, 100.0, 0.0, 1.0, 'cápsula', '💊'),
  ('Cafeína', 'Suplementos', 0.0, 0.0, 0.0, 0.0, 0.0, 0.2, 'cápsula', '☕'),
  ('Carbohidratos en polvo (ciclodextrina)', 'Suplementos', 380.0, 0.0, 95.0, 0.0, 0.0, 25.0, 'scoop', '🥤'),
  ('Citrulina malato', 'Suplementos', 0.0, 0.0, 0.0, 0.0, 0.0, 6.0, 'porción', '🧪'),
  ('Creatina monohidratada', 'Suplementos', 0.0, 0.0, 0.0, 0.0, 0.0, 5.0, 'porción', '⚡'),
  ('EAA (aminoácidos esenciales)', 'Suplementos', 0.0, 0.0, 0.0, 0.0, 0.0, 12.0, 'scoop', '🧪'),
  ('Electrolitos', 'Suplementos', 0.0, 0.0, 0.0, 0.0, 0.0, 5.0, 'sobre', '💧'),
  ('Glutamina', 'Suplementos', 0.0, 0.0, 0.0, 0.0, 0.0, 5.0, 'porción', '🧪'),
  ('L-carnitina', 'Suplementos', 0.0, 0.0, 0.0, 0.0, 0.0, 2.0, 'porción', '💧'),
  ('Magnesio', 'Suplementos', 0.0, 0.0, 0.0, 0.0, 0.0, 1.0, 'cápsula', '💊'),
  ('Multivitamínico', 'Suplementos', 0.0, 0.0, 0.0, 0.0, 0.0, 1.5, 'tableta', '💊'),
  ('Omega 3 (aceite de pescado)', 'Suplementos', 900.0, 0.0, 0.0, 100.0, 0.0, 1.0, 'cápsula', '🐟'),
  ('Pre-entreno', 'Suplementos', 40.0, 0.0, 10.0, 0.0, 0.0, 10.0, 'scoop', '🔥'),
  ('Vitamina D3', 'Suplementos', 0.0, 0.0, 0.0, 0.0, 0.0, 0.5, 'cápsula', '☀️'),
  ('ZMA', 'Suplementos', 0.0, 0.0, 0.0, 0.0, 0.0, 1.0, 'cápsula', '💊'),
  ('Apio', 'Verduras y fibra', 16.0, 0.7, 3.0, 0.2, 1.6, null, NULL, '🥬'),
  ('Arúgula', 'Verduras y fibra', 25.0, 2.6, 3.7, 0.7, 1.6, null, NULL, '🥬'),
  ('Betabel', 'Verduras y fibra', 43.0, 1.6, 10.0, 0.2, 2.8, null, NULL, '🥗'),
  ('Brócoli', 'Verduras y fibra', 34.0, 2.8, 7.0, 0.4, 2.6, null, NULL, '🥦'),
  ('Calabacita', 'Verduras y fibra', 17.0, 1.2, 3.1, 0.3, 1.0, null, NULL, '🥒'),
  ('Cebolla', 'Verduras y fibra', 40.0, 1.1, 9.3, 0.1, 1.7, null, NULL, '🧅'),
  ('Champiñones', 'Verduras y fibra', 22.0, 3.1, 3.3, 0.3, 1.0, null, NULL, '🍄'),
  ('Chayote', 'Verduras y fibra', 19.0, 0.8, 4.5, 0.1, 1.7, null, NULL, '🥒'),
  ('Col', 'Verduras y fibra', 25.0, 1.3, 5.8, 0.1, 2.5, null, NULL, '🥬'),
  ('Coliflor', 'Verduras y fibra', 25.0, 1.9, 5.0, 0.3, 2.0, null, NULL, '🥦'),
  ('Ejotes', 'Verduras y fibra', 31.0, 1.8, 7.0, 0.2, 2.7, null, NULL, '🫛'),
  ('Espinacas', 'Verduras y fibra', 23.0, 2.9, 3.6, 0.4, 2.2, null, NULL, '🥬'),
  ('Espárragos', 'Verduras y fibra', 20.0, 2.2, 3.9, 0.1, 2.1, null, NULL, '🥬'),
  ('Jitomate', 'Verduras y fibra', 18.0, 0.9, 3.9, 0.2, 1.2, null, NULL, '🍅'),
  ('Kale', 'Verduras y fibra', 49.0, 4.3, 8.8, 0.9, 3.6, null, NULL, '🥬'),
  ('Lechuga', 'Verduras y fibra', 15.0, 1.4, 2.9, 0.2, 1.3, null, NULL, '🥬'),
  ('Nopales', 'Verduras y fibra', 16.0, 1.3, 3.3, 0.1, 2.2, null, NULL, '🌵'),
  ('Pepino', 'Verduras y fibra', 15.0, 0.7, 3.6, 0.1, 0.5, null, NULL, '🥒'),
  ('Pimiento morrón', 'Verduras y fibra', 31.0, 1.0, 6.0, 0.3, 2.1, null, NULL, '🫑'),
  ('Zanahoria', 'Verduras y fibra', 41.0, 0.9, 10.0, 0.2, 2.8, null, NULL, '🥕')

on conflict ((lower(name))) do nothing;

-- Ejercicios por grupo muscular (los que ya existían se conservan tal cual; se omiten los que repetirían uno existente).
insert into public.exercises (name, muscle_group, equipment, level, position, instructions) values
  ('Bicicleta abdominal', 'core', 'Peso corporal', 'principiante', 11, 'Abdomen y oblicuos. Lleva el codo hacia la rodilla contraria alternando lados.'),
  ('Crunch abdominal', 'core', 'Peso corporal', 'principiante', 12, 'Flexión de tronco en el piso. Manos al pecho, despega los hombros redondeando la espalda alta.'),
  ('Crunch en máquina', 'core', 'Máquina', 'principiante', 13, 'Flexión de tronco con carga guiada. Redondea la columna hacia las rodillas, no tires con los brazos.'),
  ('Crunch en polea', 'core', 'Polea', 'principiante', 14, 'Flexión de tronco con carga. Redondea la columna, no tires con los brazos.'),
  ('Elevación de piernas colgado', 'core', 'Peso corporal', 'principiante', 15, 'Abdomen inferior. Sube las piernas sin balanceo.'),
  ('Elevación de rodillas en paralelas', 'core', 'Peso corporal', 'principiante', 16, 'Abdomen inferior. Apoyado en los antebrazos, sube las rodillas al pecho sin balanceo.'),
  ('Giros rusos con mancuerna', 'core', 'Mancuernas', 'principiante', 17, 'Oblicuos. Sentado con torso inclinado, gira llevando la mancuerna de lado a lado.'),
  ('Leñador en polea', 'core', 'Polea', 'principiante', 18, 'Oblicuos con rotación. Tira la polea en diagonal de arriba hacia abajo girando el torso.'),
  ('Plancha lateral', 'core', 'Peso corporal', 'principiante', 20, 'Oblicuos y estabilidad lateral. Apoyo en antebrazo, cadera arriba y cuerpo en línea recta.'),
  ('Rueda abdominal', 'core', 'Otro', 'principiante', 21, 'Estabilidad del core con rueda. De rodillas, rueda al frente con abdomen firme y regresa sin arquear.'),
  ('Curl alterno con mancuernas', 'biceps', 'Mancuernas', 'principiante', 11, 'Flexión de codo alternando brazos. Gira la palma hacia arriba al subir, codos fijos al costado.'),
  ('Curl con barra', 'biceps', 'Barra', 'intermedio', 12, 'Flexión de codo con barra. Codos pegados al cuerpo, sin balanceo.'),
  ('Curl con barra Z', 'biceps', 'Barra', 'intermedio', 13, 'Curl con menos tensión en muñecas. Agarre en la parte angulada, codos fijos, sin balanceo.'),
  ('Curl concentrado', 'biceps', 'Mancuernas', 'principiante', 14, 'Aislamiento del bíceps sentado. Codo apoyado en el muslo, sube lento y aprieta arriba.'),
  ('Curl en polea baja', 'biceps', 'Polea', 'principiante', 15, 'Tensión constante en el bíceps. Codos al costado, sube la barra hasta el pecho y baja lento.'),
  ('Curl inclinado con mancuernas', 'biceps', 'Mancuernas', 'principiante', 16, 'Estiramiento máximo del bíceps. Banco a 45°, brazos colgando, sube sin adelantar los codos.'),
  ('Curl martillo', 'biceps', 'Mancuernas', 'principiante', 17, 'Bíceps braquial y antebrazo. Agarre neutro, sube controlado.'),
  ('Curl martillo en polea con cuerda', 'biceps', 'Polea', 'principiante', 18, 'Braquial y antebrazo. Agarre neutro en la cuerda, sube hasta el pecho.'),
  ('Curl predicador en máquina', 'biceps', 'Máquina', 'principiante', 19, 'Bíceps sin balanceo. Brazos apoyados en el cojín, baja casi a extensión completa.'),
  ('Burpees', 'cuerpo_completo', 'Peso corporal', 'principiante', 11, 'Acondicionamiento metabólico. Aterriza suave y mantén el abdomen firme.'),
  ('Cargada y press con mancuernas', 'cuerpo_completo', 'Mancuernas', 'principiante', 12, 'Potencia y fuerza. Sube las mancuernas de las rodillas a los hombros de un tirón y empuja arriba.'),
  ('Escaladores', 'cuerpo_completo', 'Peso corporal', 'principiante', 13, 'Acondicionamiento metabólico. En plancha alta, lleva las rodillas al pecho alternando rápido.'),
  ('Goblet squat con kettlebell', 'cuerpo_completo', 'Kettlebell', 'principiante', 14, 'Sentadilla con kettlebell al pecho. Sostén la kettlebell por los cuernos y baja con el torso erguido.'),
  ('Kettlebell swing', 'cuerpo_completo', 'Kettlebell', 'principiante', 15, 'Potencia de cadera. Empuja con la cadera, los brazos solo guían.'),
  ('Paseo del granjero', 'cuerpo_completo', 'Mancuernas', 'principiante', 16, 'Agarre y core. Camina erguido con una mancuerna pesada en cada mano.'),
  ('Remo ergómetro', 'cuerpo_completo', 'Máquina', 'principiante', 17, 'Cardio y fuerza en máquina de remo. Empuja con piernas, luego cadera y al final jala con brazos.'),
  ('Sentadilla con salto', 'cuerpo_completo', 'Peso corporal', 'principiante', 18, 'Potencia de piernas. Baja en sentadilla y salta, aterriza suave.'),
  ('Thruster con mancuernas', 'cuerpo_completo', 'Mancuernas', 'principiante', 19, 'Sentadilla más press. Baja en sentadilla con mancuernas en los hombros y empuja arriba al subir.'),
  ('Extensión de cuádriceps', 'cuadriceps', 'Máquina', 'principiante', 11, 'Aislamiento de cuádriceps. Pausa de 1 s arriba y baja controlado.'),
  ('Extensión de cuádriceps a una pierna', 'cuadriceps', 'Máquina', 'principiante', 12, 'Aislamiento unilateral del cuádriceps. Extiende una pierna a la vez y pausa 1 s arriba.'),
  ('Prensa de piernas con pies bajos', 'cuadriceps', 'Máquina', 'principiante', 13, 'Prensa con énfasis en cuádriceps. Pies en la parte baja de la plataforma, rodillas siguiendo la punta del pie.'),
  ('Sentadilla frontal', 'cuadriceps', 'Barra', 'intermedio', 14, 'Sentadilla con barra al frente. Codos altos, torso erguido, baja a paralelo.'),
  ('Step-up con mancuernas', 'cuadriceps', 'Mancuernas', 'principiante', 15, 'Subida al cajón. Sube empujando con el talón del pie de arriba, baja controlado.'),
  ('Dominadas', 'espalda', 'Peso corporal', 'principiante', 11, 'Tracción vertical con peso corporal. Agarre prono, pecho hacia la barra, sin balanceo.'),
  ('Dominadas asistidas en máquina', 'espalda', 'Máquina', 'principiante', 12, 'Dominadas con ayuda de contrapeso. Rodillas en la plataforma, sube el pecho hacia la barra y baja en 3 s.'),
  ('Encogimientos con mancuernas', 'espalda', 'Mancuernas', 'principiante', 13, 'Trapecio superior. Sube los hombros hacia las orejas, pausa 1 s y baja lento.'),
  ('Hiperextensiones', 'espalda', 'Máquina', 'principiante', 14, 'Zona lumbar y glúteo. Cadera en el borde del soporte, sube hasta alinear el cuerpo sin arquear de más.'),
  ('Jalón al pecho', 'espalda', 'Polea', 'principiante', 15, 'Tracción vertical en polea. Baja la barra a la clavícula llevando los codos hacia abajo.'),
  ('Jalón con agarre cerrado', 'espalda', 'Polea', 'principiante', 16, 'Tracción vertical con agarre neutro. Baja el triángulo al pecho llevando codos pegados al cuerpo.'),
  ('Jalón con brazos rectos en polea', 'espalda', 'Polea', 'principiante', 17, 'Aislamiento del dorsal. Brazos casi rectos, baja la barra hasta los muslos con el abdomen firme.'),
  ('Peso muerto convencional', 'espalda', 'Barra', 'intermedio', 18, 'Cadena posterior completa. Barra sobre el medio del pie, espalda neutra, empuja el piso y extiende cadera y rodillas a la vez.'),
  ('Remo con barra', 'espalda', 'Barra', 'intermedio', 19, 'Tracción horizontal para grosor de espalda. Bisagra de cadera, espalda neutra, tira la barra hacia el ombligo.'),
  ('Remo con mancuerna a una mano', 'espalda', 'Mancuernas', 'principiante', 20, 'Dorsal y espalda media unilateral. Rodilla y mano en el banco, tira la mancuerna hacia la cadera sin girar el torso.'),
  ('Remo con mancuernas en banco inclinado', 'espalda', 'Mancuernas', 'principiante', 21, 'Espalda media sin cargar la zona lumbar. Pecho apoyado en banco a 30°, tira los codos hacia atrás y junta escápulas.'),
  ('Remo en T', 'espalda', 'Barra', 'intermedio', 22, 'Grosor de espalda con barra en T. Bisagra de cadera, espalda neutra, tira hacia el abdomen.'),
  ('Remo en máquina', 'espalda', 'Máquina', 'principiante', 23, 'Tracción horizontal guiada. Pecho contra el soporte, tira hasta llevar los codos atrás y pausa 1 s.'),
  ('Remo en polea baja', 'espalda', 'Polea', 'principiante', 24, 'Tracción horizontal sentado. Torso estable, pausa de 1 s al contraer.'),
  ('Buenos días', 'femoral', 'Barra', 'intermedio', 11, 'Bisagra de cadera con barra en la espalda. Rodillas semiflexionadas, lleva la cadera atrás con espalda neutra.'),
  ('Curl femoral acostado', 'femoral', 'Máquina', 'principiante', 12, 'Flexión de rodilla en máquina. Controla la bajada en 3 s.'),
  ('Curl femoral de pie', 'femoral', 'Máquina', 'principiante', 13, 'Femoral unilateral. Flexiona una pierna a la vez sin mover la cadera.'),
  ('Curl femoral sentado', 'femoral', 'Máquina', 'principiante', 14, 'Flexión de rodilla sentado. Rodillo sobre el tobillo, flexiona y controla la subida en 3 s.'),
  ('Peso muerto rumano', 'femoral', 'Barra', 'intermedio', 15, 'Bisagra de cadera para femorales y glúteo. Cadera atrás, rodillas semiflexionadas, barra pegada a las piernas.'),
  ('Peso muerto rumano con mancuernas', 'femoral', 'Mancuernas', 'principiante', 16, 'Bisagra de cadera con mancuernas. Mancuernas pegadas a las piernas, cadera atrás, espalda neutra.'),
  ('Abducción con banda', 'gluteos', 'Banda', 'principiante', 11, 'Glúteo medio con liga. Liga arriba de las rodillas, abre las rodillas en sentadilla parcial o acostado de lado.'),
  ('Abducción de cadera en máquina', 'gluteos', 'Máquina', 'principiante', 12, 'Glúteo medio. Abre las piernas contra los cojines, pausa y regresa lento.'),
  ('Hip thrust', 'gluteos', 'Barra', 'intermedio', 13, 'Extensión de cadera con barra. Mentón al pecho, empuja con talones y aprieta glúteos arriba.'),
  ('Hip thrust en máquina', 'gluteos', 'Máquina', 'principiante', 14, 'Extensión de cadera guiada. Espalda alta apoyada, empuja con talones y aprieta glúteos arriba 1 s.'),
  ('Patada de glúteo en máquina', 'gluteos', 'Máquina', 'principiante', 15, 'Aislamiento del glúteo mayor. Empuja la plataforma hacia atrás con el talón sin arquear la espalda.'),
  ('Patada de glúteo en polea', 'gluteos', 'Polea', 'principiante', 16, 'Aislamiento de glúteo. Pelvis estable, extiende la cadera sin arquear la espalda.'),
  ('Puente de glúteo con mancuerna', 'gluteos', 'Mancuernas', 'principiante', 17, 'Extensión de cadera en el piso. Mancuerna sobre la cadera, empuja con talones hasta alinear rodillas, cadera y hombros.'),
  ('Sentadilla sumo con mancuerna', 'gluteos', 'Mancuernas', 'principiante', 18, 'Glúteo y aductores. Pies abiertos con puntas afuera, mancuerna colgando al centro, baja con el torso erguido.'),
  ('Deltoide posterior en máquina', 'hombros', 'Máquina', 'principiante', 11, 'Pec deck invertido para hombro posterior. Pecho contra el respaldo, abre los brazos hacia atrás y aprieta 1 s.'),
  ('Elevaciones frontales con mancuernas', 'hombros', 'Mancuernas', 'principiante', 12, 'Deltoide anterior. Sube las mancuernas al frente hasta la altura del hombro, sin balanceo.'),
  ('Elevaciones laterales', 'hombros', 'Mancuernas', 'principiante', 13, 'Aislamiento del deltoide medio. Sube hasta la altura del hombro con codos ligeramente flexionados.'),
  ('Elevaciones laterales en máquina', 'hombros', 'Máquina', 'principiante', 14, 'Deltoide medio en máquina. Codos contra los rodillos, sube hasta la altura del hombro.'),
  ('Elevación lateral en polea', 'hombros', 'Polea', 'principiante', 15, 'Deltoide medio con tensión constante. Polea baja del lado contrario, sube el brazo hasta la altura del hombro.'),
  ('Face pull', 'hombros', 'Polea', 'principiante', 16, 'Deltoide posterior y manguito rotador. Codos altos, tira hacia la cara y abre las manos al final.'),
  ('Press Arnold', 'hombros', 'Mancuernas', 'principiante', 17, 'Deltoide anterior y medio con rotación. Inicia con palmas hacia ti y gira mientras empujas hasta palmas al frente.'),
  ('Press de hombro con mancuernas', 'hombros', 'Mancuernas', 'principiante', 18, 'Empuje vertical sentado. Respaldo vertical, empuja las mancuernas sobre la cabeza sin arquear la espalda.'),
  ('Press de hombro en máquina', 'hombros', 'Máquina', 'principiante', 19, 'Empuje vertical guiado. Manijas a la altura del hombro, empuja arriba sin bloquear codos.'),
  ('Press militar', 'hombros', 'Barra', 'intermedio', 20, 'Empuje vertical para deltoides. Abdomen y glúteos firmes, empuja sobre la cabeza sin arquear la espalda.'),
  ('Pájaros con mancuernas', 'hombros', 'Mancuernas', 'principiante', 21, 'Deltoide posterior. Torso inclinado al frente, abre los brazos en arco con codos semiflexionados.'),
  ('Remo al mentón', 'hombros', 'Barra', 'intermedio', 22, 'Deltoide medio y trapecio. Agarre al ancho de hombros, sube la barra hasta el pecho con codos altos.'),
  ('Elevación de talones con mancuernas', 'pantorrillas', 'Mancuernas', 'principiante', 11, 'Gemelos de pie con mancuernas. Puntas sobre un escalón, sube y baja lento con pausa arriba.'),
  ('Elevación de talones de pie', 'pantorrillas', 'Máquina', 'principiante', 12, 'Gemelos. Rango completo, pausa abajo y arriba.'),
  ('Elevación de talones en prensa', 'pantorrillas', 'Máquina', 'principiante', 13, 'Gemelos en la prensa de piernas. Puntas de los pies en la orilla de la plataforma, empuja con rango completo.'),
  ('Elevación de talones sentado', 'pantorrillas', 'Máquina', 'principiante', 14, 'Sóleo. Movimiento lento y controlado.'),
  ('Aperturas con mancuernas', 'pecho', 'Mancuernas', 'principiante', 11, 'Aislamiento del pectoral. Codos ligeramente flexionados, abre en arco sin bajar de la línea del hombro.'),
  ('Aperturas en máquina (pec deck)', 'pecho', 'Máquina', 'principiante', 12, 'Aislamiento del pectoral en máquina. Codos ligeramente flexionados, junta las manijas al frente y aprieta 1 s.'),
  ('Cruce de poleas', 'pecho', 'Polea', 'principiante', 13, 'Aislamiento del pecho con tensión constante. Paso al frente, lleva las manos hacia abajo y al centro en arco, sin mover los codos.'),
  ('Cruce de poleas de abajo hacia arriba', 'pecho', 'Polea', 'principiante', 14, 'Énfasis en el pecho superior. Poleas abajo, sube las manos en arco hasta la altura del pecho.'),
  ('Fondos en paralelas', 'pecho', 'Peso corporal', 'principiante', 15, 'Empuje con peso corporal. Inclina el torso al frente y baja hasta 90° en el codo.'),
  ('Lagartijas', 'pecho', 'Peso corporal', 'principiante', 16, 'Empuje con peso corporal. Cuerpo en línea recta, baja el pecho casi al piso con codos a 45°.'),
  ('Press de banca con mancuernas', 'pecho', 'Mancuernas', 'principiante', 18, 'Empuje horizontal con mayor rango de movimiento. Baja las mancuernas a los lados del pecho con codos a 45° y empuja juntándolas arriba.'),
  ('Press de pecho en máquina', 'pecho', 'Máquina', 'principiante', 19, 'Empuje horizontal guiado, ideal para principiantes. Ajusta el asiento para que las manijas queden a la altura media del pecho; empuja sin bloquear codos.'),
  ('Press declinado con mancuernas', 'pecho', 'Mancuernas', 'principiante', 20, 'Énfasis en la parte baja del pecho. Banco declinado, baja controlado hasta estirar el pecho y empuja sin chocar las mancuernas.'),
  ('Press inclinado con barra', 'pecho', 'Barra', 'intermedio', 21, 'Pecho superior con barra. Banco a 30°, baja la barra a la parte alta del pecho y empuja en línea recta.'),
  ('Press inclinado con mancuernas', 'pecho', 'Mancuernas', 'principiante', 22, 'Énfasis en la porción superior del pecho. Banco a 30°, codos a 45° del torso, baja controlado hasta estirar el pecho.'),
  ('Press inclinado en máquina', 'pecho', 'Máquina', 'principiante', 23, 'Pecho superior con trayectoria guiada. Espalda pegada al respaldo, empuja hacia arriba y al frente, baja en 2-3 s.'),
  ('Press inclinado en máquina Smith', 'pecho', 'Máquina', 'principiante', 24, 'Pecho superior con barra guiada. Banco a 30° bajo la barra, baja a la clavícula y empuja controlado.'),
  ('Pullover con mancuerna', 'pecho', 'Mancuernas', 'principiante', 25, 'Pecho y dorsal con una mancuerna. Acostado en el banco, baja la mancuerna detrás de la cabeza con codos semiflexionados y regresa sobre el pecho.'),
  ('Prensa de piernas', 'piernas', 'Máquina', 'principiante', 11, 'Empuje de piernas guiado. Espalda apoyada, no bloquees las rodillas arriba.'),
  ('Sentadilla búlgara con mancuernas', 'piernas', 'Mancuernas', 'principiante', 13, 'Trabajo unilateral de pierna y glúteo. Pie trasero en el banco, baja la rodilla trasera hacia el piso.'),
  ('Sentadilla en máquina Smith', 'piernas', 'Máquina', 'principiante', 14, 'Sentadilla guiada. Pies un poco adelante de la barra, baja a paralelo y empuja con todo el pie.'),
  ('Sentadilla goblet', 'piernas', 'Mancuernas', 'principiante', 15, 'Sentadilla con mancuerna al pecho. Sostén la mancuerna pegada al pecho, baja con el torso erguido.'),
  ('Sentadilla hack', 'piernas', 'Máquina', 'principiante', 16, 'Sentadilla en máquina inclinada. Espalda contra el respaldo, baja profundo sin despegar los talones.'),
  ('Zancadas caminando con mancuernas', 'piernas', 'Mancuernas', 'principiante', 17, 'Zancadas en desplazamiento. Paso largo, rodilla trasera cerca del piso, avanza alternando piernas.'),
  ('Extensiones de tríceps en polea', 'triceps', 'Polea', 'principiante', 11, 'Extensión de codo en polea alta. Codos fijos, extiende por completo abajo.'),
  ('Extensión de tríceps con cuerda', 'triceps', 'Polea', 'principiante', 12, 'Tríceps en polea alta con cuerda. Codos fijos, extiende y separa la cuerda abajo.'),
  ('Extensión de tríceps con mancuerna sobre la cabeza', 'triceps', 'Mancuernas', 'principiante', 13, 'Cabeza larga del tríceps. Sostén una mancuerna con ambas manos detrás de la cabeza y extiende los codos arriba.'),
  ('Fondos en banco', 'triceps', 'Peso corporal', 'principiante', 14, 'Tríceps con peso corporal. Manos en el banco detrás de ti, baja hasta 90° de codo y sube.'),
  ('Fondos en máquina', 'triceps', 'Máquina', 'principiante', 15, 'Empuje hacia abajo guiado. Torso erguido, empuja las manijas hasta extender los codos.'),
  ('Patada de tríceps con mancuerna', 'triceps', 'Mancuernas', 'principiante', 16, 'Aislamiento del tríceps. Torso inclinado, codo pegado al cuerpo, extiende el brazo hacia atrás.'),
  ('Press cerrado en banca', 'triceps', 'Barra', 'intermedio', 17, 'Press de banca con agarre cerrado. Manos al ancho de hombros, codos cerca del cuerpo.'),
  ('Press francés', 'triceps', 'Barra', 'intermedio', 18, 'Cabeza larga del tríceps. Baja la barra detrás de la frente manteniendo los codos quietos.'),
  ('Press francés con mancuernas', 'triceps', 'Mancuernas', 'principiante', 19, 'Tríceps acostado con mancuernas. Palmas enfrentadas, baja las mancuernas junto a la cabeza sin mover los codos.')

on conflict ((lower(name))) do nothing;
