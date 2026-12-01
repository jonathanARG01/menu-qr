import { createHmac } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { PERIODOS, PLANES } from "@/components/inicio/datos";
import type { Ciclo, PlanPago } from "./planes";

// Flow (flow.cl): cobro automático de los planes de Platovi. Solo en el servidor.
// Variables en Vercel (nunca en el repositorio):
//   FLOW_API_KEY, FLOW_SECRET_KEY  → "Mis datos" > Integraciones, en sandbox.flow.cl o en www.flow.cl
//   FLOW_API_URL                   → https://sandbox.flow.cl/api (pruebas) o https://www.flow.cl/api (real)
// Flow no factura las ventas: Brote Digital emite la factura de cada pago (ver /admin/pagos).

const limpiar = (v: string | undefined) => (v ?? "").replace(/[^\x21-\x7E]/g, "");
const API_KEY = limpiar(process.env.FLOW_API_KEY);
const SECRETO = limpiar(process.env.FLOW_SECRET_KEY);
export const FLOW_API = (limpiar(process.env.FLOW_API_URL) || "https://sandbox.flow.cl/api").replace(/\/$/, "");
export const FLOW_MODO: "sandbox" | "produccion" = FLOW_API.includes("sandbox") ? "sandbox" : "produccion";
export const flowConfigurado = () => Boolean(API_KEY && SECRETO);

export const IVA = 0.19;
// Días que la carta sigue viéndose después del período pagado mientras Flow reintenta el cobro.
export const DIAS_GRACIA = 7;
// Versión de los planes en Flow: el monto de un plan no se puede cambiar con suscripciones activas, así que si
// cambian los precios se sube la versión y se crean planes nuevos (los suscritos siguen con el anterior).
const VERSION_PLANES = "v1";

// ── Firma ─────────────────────────────────────
// Todos los parámetros menos "s", ordenados por nombre, pegados nombre+valor sin separadores; HMAC-SHA256 en hex.
export function firmar(params: Record<string, string>, secreto = SECRETO) {
  const texto = Object.keys(params)
    .filter((k) => k !== "s")
    .sort()
    .map((k) => `${k}${params[k]}`)
    .join("");
  return createHmac("sha256", secreto).update(texto).digest("hex");
}

export class ErrorFlow extends Error {
  constructor(
    message: string,
    public codigo?: number,
  ) {
    super(message);
  }
}

type Valor = string | number | boolean | null | undefined;

async function llamar<T>(metodo: "GET" | "POST", ruta: string, datos: Record<string, Valor> = {}): Promise<T> {
  if (!flowConfigurado()) throw new ErrorFlow("Falta configurar Flow (FLOW_API_KEY y FLOW_SECRET_KEY).");
  const params: Record<string, string> = { apiKey: API_KEY };
  for (const [k, v] of Object.entries(datos)) if (v !== undefined && v !== null && v !== "") params[k] = String(v);
  params.s = firmar(params);
  const cuerpo = new URLSearchParams(params);
  const res = await fetch(metodo === "GET" ? `${FLOW_API}/${ruta}?${cuerpo}` : `${FLOW_API}/${ruta}`, {
    method: metodo,
    headers: metodo === "POST" ? { "Content-Type": "application/x-www-form-urlencoded" } : undefined,
    body: metodo === "POST" ? cuerpo : undefined,
    cache: "no-store",
  });
  const texto = await res.text();
  let json: unknown = null;
  try {
    json = JSON.parse(texto);
  } catch {
    // Flow respondió algo que no es JSON (caído o URL equivocada).
  }
  if (!res.ok) {
    const e = json as { code?: number; message?: string } | null;
    throw new ErrorFlow(e?.message || `Flow respondió ${res.status}`, e?.code);
  }
  return json as T;
}

// ── Precios ───────────────────────────────────
// Lo que cobra Flow en cada período, con IVA: precio mensual × meses, con el descuento del período, + 19 %.
// El neto mensual se redondea a decenas como en la lista de precios del sitio.
export function precioPeriodo(plan: PlanPago, ciclo: Ciclo) {
  const lista = PLANES.find((p) => p.id === plan)!.precio;
  const periodo = PERIODOS.find((p) => p.id === ciclo)!;
  const mensual = Math.round((lista * (1 - periodo.descuento)) / 10) * 10;
  const neto = mensual * periodo.meses;
  const iva = Math.round(neto * IVA);
  return { neto, iva, total: neto + iva, mensual, meses: periodo.meses };
}

// Flow cobra hasta $250.000 por transacción si no le pides más (soporte de Flow). Los períodos que pasan el tope
// no se ofrecen hasta que subas FLOW_MONTO_MAXIMO en Vercel con el nuevo límite.
export const MONTO_MAXIMO = Number(limpiar(process.env.FLOW_MONTO_MAXIMO)) || 250000;
export const periodoDisponible = (plan: PlanPago, ciclo: Ciclo) => precioPeriodo(plan, ciclo).total <= MONTO_MAXIMO;

// Flow: interval 3 = mensual, 4 = anual; interval_count = cada cuántos.
const INTERVALO: Record<Ciclo, { interval: number; interval_count: number }> = {
  mensual: { interval: 3, interval_count: 1 },
  trimestral: { interval: 3, interval_count: 3 },
  semestral: { interval: 3, interval_count: 6 },
  anual: { interval: 4, interval_count: 1 },
};

export const idPlanFlow = (plan: PlanPago, ciclo: Ciclo) => `platovi-${plan}-${ciclo}-${VERSION_PLANES}`;

// Crea el plan en Flow si todavía no existe (la primera vez que alguien lo contrata).
async function asegurarPlan(plan: PlanPago, ciclo: Ciclo, sitio: string) {
  const planId = idPlanFlow(plan, ciclo);
  try {
    await llamar("GET", "plans/get", { planId });
    return planId;
  } catch (e) {
    if (!(e instanceof ErrorFlow)) throw e;
  }
  const nombre = PLANES.find((p) => p.id === plan)!.nombre;
  const periodo = PERIODOS.find((p) => p.id === ciclo)!;
  await llamar("POST", "plans/create", {
    planId,
    name: `Platovi ${nombre} (${periodo.nombre.toLowerCase()})`,
    currency: "CLP",
    amount: precioPeriodo(plan, ciclo).total,
    ...INTERVALO[ciclo],
    trial_period_days: 0,
    days_until_due: 3,
    charges_retries_number: 3,
    urlCallback: `${sitio}/api/flow/aviso`,
  });
  return planId;
}

// ── Cliente y tarjeta ─────────────────────────
type Cliente = { customerId: string };
export async function crearCliente(nombre: string, email: string, restauranteId: string) {
  // externalId único por intento: si el registro anterior quedó a medias, Flow no deja repetirlo.
  const c = await llamar<Cliente>("POST", "customer/create", {
    name: nombre.slice(0, 80),
    email,
    externalId: `${restauranteId}-${Date.now().toString(36)}`,
  });
  return c.customerId;
}

// Devuelve la página de Flow donde el dueño registra su tarjeta. Al terminar, Flow manda "token" a url_return.
export async function urlRegistroTarjeta(customerId: string, urlRetorno: string) {
  const r = await llamar<{ url: string; token: string }>("POST", "customer/register", { customerId, url_return: urlRetorno });
  return `${r.url}?token=${encodeURIComponent(r.token)}`;
}

type EstadoRegistro = {
  status: string | number;
  customerId: string;
  creditCardType?: string;
  last4CardDigits?: string;
};
export async function estadoRegistro(token: string) {
  const r = await llamar<EstadoRegistro>("GET", "customer/getRegisterStatus", { token });
  return {
    ok: String(r.status) === "1",
    customerId: r.customerId,
    tarjeta: r.last4CardDigits ? `${r.creditCardType ?? "Tarjeta"} ···· ${r.last4CardDigits}` : (r.creditCardType ?? null),
  };
}

// ── Suscripción ───────────────────────────────
type Cobro = {
  id: number | string;
  amount?: number | string;
  status?: number | string;
  period_start?: string | null;
  period_end?: string | null;
  due_date?: string | null;
  attemp_count?: number;
  payment?: { flowOrder?: number; requestDate?: string; paymentData?: { date?: string } } | null;
};
export type SuscripcionFlow = {
  subscriptionId: string;
  planId?: string;
  customerId?: string;
  subscription_start?: string | null;
  period_end?: string | null;
  next_invoice_date?: string | null;
  cancel_at_period_end?: number | string;
  status?: number | string; // 1 activa, 2 en prueba, 4 cancelada
  morose?: number | string; // 0 al día, 1 morosa
  invoices?: Cobro[];
};

export async function crearSuscripcion(plan: PlanPago, ciclo: Ciclo, customerId: string, sitio: string, inicio?: string) {
  const planId = await asegurarPlan(plan, ciclo, sitio);
  return llamar<SuscripcionFlow>("POST", "subscription/create", { planId, customerId, subscription_start: inicio });
}

export const leerSuscripcion = (subscriptionId: string) => llamar<SuscripcionFlow>("GET", "subscription/get", { subscriptionId });

// Al final del período ya pagado (no se devuelve nada): la carta sigue hasta esa fecha.
export const cancelarSuscripcion = (subscriptionId: string) =>
  llamar<SuscripcionFlow>("POST", "subscription/cancel", { subscriptionId, at_period_end: 1 });

// ── Sincronizar con la base ───────────────────
const dia = (v: string | null | undefined) => (v && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : null);
const hoy = () => new Date().toISOString().slice(0, 10);
const sumarDias = (d: string, n: number) => new Date(Date.parse(`${d}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

export type FilaSuscripcion = {
  restaurante_id: string;
  modo: string;
  customer_id: string | null;
  subscription_id: string | null;
  plan: PlanPago;
  ciclo: Ciclo;
  estado: string;
  tarjeta: string | null;
  inicio: string | null;
  pagado_hasta: string | null;
  proximo_cobro: string | null;
  cancela_al_fin: boolean;
};

// Lee la suscripción en Flow, anota los cobros pagados y deja el restaurante con el plan que corresponde.
// Lo único que manda es Flow: nunca se confía en lo que trae el navegador ni el aviso.
export async function sincronizar(admin: SupabaseClient, fila: FilaSuscripcion) {
  if (!fila.subscription_id || fila.modo !== FLOW_MODO) return fila;
  const sub = await leerSuscripcion(fila.subscription_id);
  const cobros = sub.invoices ?? [];
  const pagados = cobros.filter((c) => String(c.status) === "1");

  if (pagados.length) {
    await admin.from("flow_pagos").upsert(
      pagados.map((c) => ({
        restaurante_id: fila.restaurante_id,
        modo: fila.modo,
        invoice_id: String(c.id),
        subscription_id: fila.subscription_id,
        plan: fila.plan,
        ciclo: fila.ciclo,
        monto: Number(c.amount ?? 0),
        periodo_inicio: dia(c.period_start),
        periodo_fin: dia(c.period_end),
        pagado_at: c.payment?.paymentData?.date ?? c.payment?.requestDate ?? null,
        datos: c,
      })),
      { onConflict: "modo,invoice_id", ignoreDuplicates: true },
    );
  }

  const pagadoHasta =
    pagados
      .map((c) => dia(c.period_end))
      .filter((d): d is string => !!d)
      .sort()
      .pop() ?? null;
  const cancelada = String(sub.status) === "4";
  const morosa = String(sub.morose ?? "0") !== "0";
  const estado = cancelada ? "cancelada" : !pagadoHasta ? "pendiente" : morosa ? "morosa" : "activa";
  const cancelaAlFin = cancelada || String(sub.cancel_at_period_end ?? "0") === "1";

  await admin
    .from("flow_suscripciones")
    .update({
      estado,
      pagado_hasta: pagadoHasta,
      proximo_cobro: cancelaAlFin ? null : dia(sub.next_invoice_date),
      inicio: dia(sub.subscription_start) ?? fila.inicio,
      cancela_al_fin: cancelaAlFin,
      datos: sub,
      updated_at: new Date().toISOString(),
    })
    .eq("restaurante_id", fila.restaurante_id);

  // Al día: hasta DIAS_GRACIA después del fin del período pagado. Sin ningún pago todavía no se toca nada
  // (sigue la prueba, o la pausa de la prueba si ya venció).
  if (pagadoHasta) {
    const alDia = hoy() <= sumarDias(pagadoHasta, DIAS_GRACIA);
    const { error } = await admin.rpc("aplicar_cobro_flow", {
      p_restaurante: fila.restaurante_id,
      p_plan: fila.plan,
      p_ciclo: fila.ciclo,
      p_al_dia: alDia,
    });
    if (error) throw error;
  }
  return { ...fila, estado, pagado_hasta: pagadoHasta, cancela_al_fin: cancelaAlFin };
}

// Todas las suscripciones con algo que vigilar (el cron diario y cada aviso de Flow).
export async function sincronizarTodas(admin: SupabaseClient) {
  if (!flowConfigurado()) return { revisadas: 0, errores: 0 };
  const { data } = await admin
    .from("flow_suscripciones")
    .select("*")
    .eq("modo", FLOW_MODO)
    .not("subscription_id", "is", null)
    .limit(500);
  let errores = 0;
  const filas = (data ?? []) as FilaSuscripcion[];
  // Las canceladas cuyo período ya terminó hace rato no cambian más; igual se revisan hasta pausarlas.
  const vigilar = filas.filter(
    (f) => f.estado !== "cancelada" || !f.pagado_hasta || hoy() <= sumarDias(f.pagado_hasta, DIAS_GRACIA + 2),
  );
  for (const f of vigilar) {
    try {
      await sincronizar(admin, f);
    } catch {
      errores++;
    }
  }
  return { revisadas: vigilar.length, errores };
}

// ── Enlace firmado para volver de Flow ────────
// La vuelta del registro de tarjeta trae el restaurante en la URL; la firma evita que alguien cambie el id.
export const firmaRetorno = (restauranteId: string, plan: string, ciclo: string) =>
  createHmac("sha256", SECRETO).update(`retorno:${restauranteId}:${plan}:${ciclo}`).digest("hex").slice(0, 32);
