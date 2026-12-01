import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { CICLOS, type Ciclo, type PlanPago } from "@/lib/planes";
import { FLOW_MODO, crearSuscripcion, estadoRegistro, firmaRetorno, sincronizar, type FilaSuscripcion } from "@/lib/flow";
import { UUID } from "@/lib/mercadopago";

export const runtime = "nodejs";

const PLANES_PAGO: PlanPago[] = ["carta", "pro", "grupo"];
const DIA = 86400000;
const fechaChile = (ms: number) => new Date(ms).toLocaleDateString("en-CA", { timeZone: "America/Santiago" });

// Vuelta del registro de tarjeta en Flow (Flow manda "token"). Se consulta a Flow si la tarjeta quedó, y se crea
// la suscripción. Si todavía está en la prueba, el primer cobro es el día en que termina la prueba.
async function procesar(request: Request, token: string | null) {
  const sitio = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") || new URL(request.url).origin;
  const volver = (motivo: string) => NextResponse.redirect(`${sitio}/panel/plan?flow=${motivo}`, 303);

  const q = new URL(request.url).searchParams;
  const id = q.get("r") ?? "";
  const plan = (q.get("p") ?? "") as PlanPago;
  const ciclo = (q.get("c") ?? "") as Ciclo;
  const firma = q.get("f") ?? "";
  if (!UUID.test(id) || !PLANES_PAGO.includes(plan) || !CICLOS.some((c) => c.id === ciclo) || !token) return volver("error");
  const esperada = Buffer.from(firmaRetorno(id, plan, ciclo));
  if (esperada.length !== Buffer.from(firma).length || !timingSafeEqual(esperada, Buffer.from(firma))) return volver("error");

  const db = createAdminClient();
  if (!db) return volver("sin-configurar");

  try {
    const { data } = await db.from("flow_suscripciones").select("*").eq("restaurante_id", id).maybeSingle();
    const fila = data as FilaSuscripcion | null;
    if (!fila || fila.modo !== FLOW_MODO) return volver("error");
    // Ya se creó (Flow puede mandar la vuelta dos veces, o el dueño recargó la página).
    if (fila.subscription_id) return volver("ok");

    const registro = await estadoRegistro(token);
    if (!registro.ok || registro.customerId !== fila.customer_id) return volver("tarjeta-rechazada");

    // Primer cobro: al terminar la prueba, o al terminar lo que ya tenía pagado; si no, hoy.
    const { data: r } = await db.from("restaurantes").select("plan, prueba_fin").eq("id", id).single();
    const ahora = Date.now();
    const finPrueba = r?.plan === "free" && r.prueba_fin ? Date.parse(r.prueba_fin) : 0;
    const finPagado = fila.pagado_hasta ? Date.parse(`${fila.pagado_hasta}T12:00:00Z`) + DIA : 0;
    const inicioMs = Math.max(finPrueba, finPagado);
    const inicio = inicioMs > ahora + DIA / 2 ? fechaChile(inicioMs) : undefined;

    const sub = await crearSuscripcion(plan, ciclo, fila.customer_id!, sitio, inicio);
    await db
      .from("flow_suscripciones")
      .update({
        subscription_id: sub.subscriptionId,
        plan,
        ciclo,
        estado: "pendiente",
        tarjeta: registro.tarjeta,
        inicio: inicio ?? fechaChile(ahora),
        datos: sub,
        updated_at: new Date().toISOString(),
      })
      .eq("restaurante_id", id);

    // Si el primer cobro es al fin de la prueba, la prueba dura 2 días más: así la carta no se pausa mientras Flow
    // procesa ese primer cobro.
    if (finPrueba && inicio) {
      await db
        .from("restaurantes")
        .update({ prueba_fin: new Date(finPrueba + 2 * DIA).toISOString() })
        .eq("id", id);
    }

    await sincronizar(db, { ...fila, subscription_id: sub.subscriptionId, plan, ciclo }).catch(() => null);
    return volver("ok");
  } catch (e) {
    console.error("Flow tarjeta", e);
    return volver("error");
  }
}

export async function POST(request: Request) {
  const form = await request.formData().catch(() => null);
  return procesar(request, form ? String(form.get("token") ?? "") || null : null);
}

export async function GET(request: Request) {
  return procesar(request, new URL(request.url).searchParams.get("token"));
}
