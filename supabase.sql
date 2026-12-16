-- Pega todo esto en Supabase > SQL Editor > New query, y presiona RUN.
-- Crea las tablas y hace que cada persona vea SOLO sus propios datos.

create table if not exists public.movimientos (
  id          text primary key,
  user_id     uuid not null default auth.uid() references auth.users on delete cascade,
  tipo        text,
  monto       bigint,
  descripcion text,
  fecha       text,
  categoria   text,
  ambito      text,
  intencion   text,
  destino     text,
  creado      text
);
alter table public.movimientos enable row level security;
create policy "cada uno lo suyo" on public.movimientos
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create table if not exists public.ajustes (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  clave   text not null,
  data    jsonb,
  primary key (user_id, clave)
);
alter table public.ajustes enable row level security;
create policy "cada uno lo suyo" on public.ajustes
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
