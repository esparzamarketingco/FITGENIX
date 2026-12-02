-- FITGENIX · biblioteca de ejercicios con video de YouTube.
-- El administrador da de alta cada ejercicio y pega el enlace de YouTube; se guarda solo el id del video (11 caracteres).
-- La ven los miembros con la función 'workouts' (todos los planes) y los administradores.

create table public.exercises (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 2 and 80),
  muscle_group text not null check (muscle_group in ('pecho','espalda','piernas','gluteos','hombros','brazos','core','cardio','movilidad')),
  equipment text not null default '' check (length(equipment) <= 60),
  level text not null default 'principiante' check (level in ('principiante','intermedio','avanzado')),
  instructions text not null default '' check (length(instructions) <= 1500),
  youtube_id text check (youtube_id ~ '^[A-Za-z0-9_-]{11}$'),
  position int not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index exercises_name_unique on public.exercises (lower(name));
create index on public.exercises (muscle_group, position, name);

alter table public.exercises enable row level security;
create policy exercises_read on public.exercises for select
  using ((active and public.has_feature('workouts')) or public.is_admin());
-- Solo el servidor escribe (acciones de administrador con service role, que además quedan en el registro).
revoke insert, update, delete on public.exercises from anon, authenticated;
revoke all on public.exercises from anon;

-- Ejercicios base. Los videos los agrega el administrador desde Admin › Ejercicios.
insert into public.exercises (name, muscle_group, equipment, level, position, instructions) values
  ('Press de banca con barra', 'pecho', 'Barra y banco', 'intermedio', 1,
   'Escápulas juntas y pies firmes en el piso. Baja la barra a la mitad del pecho y empuja sin despegar la cadera del banco.'),
  ('Flexiones de pecho', 'pecho', 'Peso corporal', 'principiante', 2,
   'Manos un poco más abiertas que los hombros y cuerpo en línea recta. Baja hasta casi tocar el piso y sube sin arquear la espalda.'),
  ('Remo con barra', 'espalda', 'Barra', 'intermedio', 1,
   'Cadera atrás y espalda neutra. Lleva la barra hacia el ombligo apretando la espalda y baja con control.'),
  ('Dominadas', 'espalda', 'Barra fija', 'avanzado', 2,
   'Agarre al ancho de los hombros. Sube hasta pasar la barbilla sobre la barra y baja completo sin balancearte.'),
  ('Sentadilla con barra', 'piernas', 'Barra y rack', 'intermedio', 1,
   'Barra sobre la espalda alta y pies al ancho de los hombros. Baja con el pecho arriba hasta que la cadera pase la rodilla y sube empujando el piso.'),
  ('Peso muerto rumano', 'piernas', 'Barra o mancuernas', 'intermedio', 2,
   'Rodillas un poco flexionadas. Lleva la cadera atrás con la espalda recta hasta sentir el estiramiento en los isquiotibiales y regresa.'),
  ('Zancadas con mancuernas', 'piernas', 'Mancuernas', 'principiante', 3,
   'Da un paso largo y baja hasta que ambas rodillas formen 90 grados. Empuja con el talón de adelante para volver.'),
  ('Hip thrust', 'gluteos', 'Barra y banco', 'intermedio', 1,
   'Espalda alta apoyada en el banco y barra sobre la cadera. Sube apretando los glúteos hasta alinear tronco y muslos.'),
  ('Press militar con mancuernas', 'hombros', 'Mancuernas', 'principiante', 1,
   'Sentado o de pie con el abdomen firme. Empuja las mancuernas sobre la cabeza sin arquear la espalda baja.'),
  ('Elevaciones laterales', 'hombros', 'Mancuernas', 'principiante', 2,
   'Codos un poco flexionados. Sube los brazos a los lados hasta la altura de los hombros y baja despacio.'),
  ('Curl de bíceps con mancuernas', 'brazos', 'Mancuernas', 'principiante', 1,
   'Codos pegados al cuerpo. Sube girando la muñeca hacia afuera y baja en tres segundos.'),
  ('Fondos en paralelas', 'brazos', 'Paralelas', 'intermedio', 2,
   'Hombros abajo y lejos de las orejas. Baja hasta que los codos lleguen a 90 grados y sube sin bloquear.'),
  ('Plancha abdominal', 'core', 'Peso corporal', 'principiante', 1,
   'Codos bajo los hombros y cuerpo en línea recta. Aprieta abdomen y glúteos y respira sin dejar caer la cadera.');
