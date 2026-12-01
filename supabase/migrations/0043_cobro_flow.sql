-- Platovi · cobro automático de los planes con Flow (flow.cl): tarjeta registrada + suscripción mensual,
-- trimestral, semestral o anual. Requiere 0016 (prueba) y 0017 (ciclos). Se puede ejecutar más de una vez.
-- Ejecutar en Supabase: SQL Editor > New query > pegar todo y Run.
--
-- Cómo funciona:
--   · El dueño elige plan y período en /panel/plan y registra su tarjeta en Flow. Flow le cobra solo cada período.
--   · Lo que diga Flow manda: la app consulta la suscripción (al volver de Flow, cuando Flow avisa un pago y una vez
--     al día con el cron) y la anota aquí. Con el período pagado al día, el restaurante queda con ese plan.
--   · Si no paga: Flow reintenta; pasados 7 días desde el fin del período pagado, la carta se pausa con
--     pausa_motivo = 'pago'. Al pagar vuelve sola.
--   · Los pagos quedan en flow_pagos para que Brote Digital emita la factura (Flow no factura las ventas).
--   · El plan, la prueba y la pausa solo los cambian el superadmin, el servidor o estas funciones: el dueño ya no
--     puede tocarlos aunque escriba directo a la base.

-- ─────────────────────────────────────────────
-- Pausa por falta de pago
-- ─────────────────────────────────────────────

alter table public.restaurantes drop constraint if exists restaurantes_pausa_motivo_check;
alter table public.restaurantes add constraint restaurantes_pausa_motivo_check
  check (pausa_motivo is null or pausa_motivo in ('prueba', 'manual', 'pago'));

-- ─────────────────────────────────────────────
-- Suscripción de cada restaurante
-- ─────────────────────────────────────────────

create table if not exists public.flow_suscripciones (
  restaurante_id  uuid primary key references public.restaurantes (id) on delete cascade,
  -- 'sandbox' (pruebas) o 'produccion'. Si cambia el modo, se parte de cero con un cliente nuevo.
  modo            text not null default 'sandbox' check (modo in ('sandbox', 'produccion')),
  customer_id     text,
  subscription_id text,
  plan            text not null check (plan in ('carta', 'pro', 'grupo')),
  ciclo           text not null default 'mensual' check (ciclo in ('mensual', 'trimestral', 'semestral', 'anual')),
  -- sin_tarjeta: empezó el registro · pendiente: suscrito, sin el primer pago · activa · morosa · cancelada
  estado          text not null default 'sin_tarjeta'
                    check (estado in ('sin_tarjeta', 'pendiente', 'activa', 'morosa', 'cancelada')),
  tarjeta         text,          -- "Visa ···· 1234"
  inicio          date,          -- primer cobro
  pagado_hasta    date,          -- fin del último período pagado
  proximo_cobro   date,
  cancela_al_fin  boolean not null default false,
  datos           jsonb,         -- última respuesta de Flow (para revisar si algo no cuadra)
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists flow_suscripciones_sub_idx on public.flow_suscripciones (subscription_id);
alter table public.flow_suscripciones enable row level security;

drop policy if exists "admin: ver su suscripcion" on public.flow_suscripciones;
create policy "admin: ver su suscripcion" on public.flow_suscripciones
  for select to authenticated using (public.es_admin(restaurante_id) or public.es_superadmin());
-- Nadie la escribe desde el navegador: solo el servidor con la clave de servicio.

-- ─────────────────────────────────────────────
-- Pagos recibidos (para emitir la factura)
-- ─────────────────────────────────────────────

create table if not exists public.flow_pagos (
  id              bigserial primary key,
  restaurante_id  uuid references public.restaurantes (id) on delete set null,
  modo            text not null default 'sandbox',
  -- Id del cobro (invoice) en Flow: el mismo cobro nunca se anota dos veces.
  invoice_id      text not null,
  subscription_id text,
  plan            text,
  ciclo           text,
  monto           numeric not null,           -- lo cobrado, con IVA
  periodo_inicio  date,
  periodo_fin     date,
  pagado_at       timestamptz,
  facturado       boolean not null default false,
  factura_folio   text,
  datos           jsonb,
  created_at      timestamptz not null default now(),
  unique (modo, invoice_id)
);
create index if not exists flow_pagos_restaurante_idx on public.flow_pagos (restaurante_id, created_at desc);
alter table public.flow_pagos enable row level security;

drop policy if exists "admin: ver sus pagos" on public.flow_pagos;
create policy "admin: ver sus pagos" on public.flow_pagos
  for select to authenticated using (public.es_admin(restaurante_id) or public.es_superadmin());

-- El superadmin marca la factura emitida (y su folio).
create or replace function public.admin_pago_facturado(p_id bigint, p_facturado boolean, p_folio text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.es_superadmin() then
    raise exception 'Solo para administradores';
  end if;
  update public.flow_pagos
  set facturado = coalesce(p_facturado, false),
      factura_folio = case when p_facturado then nullif(trim(coalesce(p_folio, '')), '') end
  where id = p_id;
end;
$$;
revoke all on function public.admin_pago_facturado(bigint, boolean, text) from public, anon;
grant execute on function public.admin_pago_facturado(bigint, boolean, text) to authenticated;

-- ─────────────────────────────────────────────
-- Aplicar lo que dice Flow al restaurante (solo el servidor)
--   p_al_dia true: plan y período quedan como la suscripción; si estaba pausado por la prueba o por pago, vuelve.
--   p_al_dia false: si la carta se ve y nadie la pausó a mano, se pausa por falta de pago.
-- ─────────────────────────────────────────────

create or replace function public.aplicar_cobro_flow(p_restaurante uuid, p_plan text, p_ciclo text, p_al_dia boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_al_dia then
    update public.restaurantes
    set plan = p_plan,
        ciclo = p_ciclo,
        plan_inicio = coalesce(plan_inicio, (now() at time zone public.zona_restaurante(p_restaurante))::date),
        activo = case when pausa_motivo in ('prueba', 'pago') then true else activo end,
        pausa_motivo = case when pausa_motivo in ('prueba', 'pago') then null else pausa_motivo end
    where id = p_restaurante;
  else
    update public.restaurantes
    set activo = false, pausa_motivo = 'pago'
    where id = p_restaurante and activo and pausa_motivo is null;
  end if;
end;
$$;
revoke all on function public.aplicar_cobro_flow(uuid, text, text, boolean) from public, anon, authenticated;
grant execute on function public.aplicar_cobro_flow(uuid, text, text, boolean) to service_role;

-- La carta pausada por pago se muestra igual que las otras pausas (carta_pausada ya mira "not activo").

-- ─────────────────────────────────────────────
-- Candado: el dueño no puede cambiarse el plan, la prueba ni la pausa escribiendo directo a la base
-- (antes la política "admin: editar su restaurante" lo permitía). El superadmin, el servidor y las funciones
-- de arriba siguen pudiendo.
-- ─────────────────────────────────────────────

create or replace function public.proteger_cobro_restaurante()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if coalesce(auth.role(), '') <> 'authenticated' or public.es_superadmin() then
    return new;
  end if;
  if (new.plan, new.ciclo, new.plan_inicio, new.prueba_inicio, new.prueba_fin, new.pausa_motivo, new.complementos)
       is distinct from
     (old.plan, old.ciclo, old.plan_inicio, old.prueba_inicio, old.prueba_fin, old.pausa_motivo, old.complementos)
     or (new.activo is distinct from old.activo and old.pausa_motivo is not null) then
    raise exception 'El plan y la pausa los cambia Platovi';
  end if;
  return new;
end;
$$;
drop trigger if exists proteger_cobro_restaurante on public.restaurantes;
create trigger proteger_cobro_restaurante before update on public.restaurantes
  for each row execute function public.proteger_cobro_restaurante();

notify pgrst, 'reload schema';
