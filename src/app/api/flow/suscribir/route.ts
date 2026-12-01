import { NextResponse } from "next/server";
import { obtenerContexto } from "@/lib/panel";
import { createAdminClient } from "@/lib/supabase/admin";
import { CICLOS, type Ciclo, type PlanPago } from "@/lib/planes";
import {
  FLOW_MODO,
  crearCliente,
  periodoDisponible,
  firmaRetorno,
  flowConfigurado,
  urlRegistroTarjeta,
  type FilaSuscripcion,
} from "@/lib/flow";

export const runtime = "nodejs";

const PLANES_PAGO: PlanPago[] = ["carta", "pro", "grupo"];

// El dueño eligió plan y período en /panel/plan: se crea (o reutiliza) su cliente en Flow y se lo manda a registrar
// la tarjeta. La suscripción se crea a la vuelta (/api/flow/tarjeta), cuando Flow confirma la tarjeta.
export async function POST(request: Request) {
  const sitio = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") || new URL(request.url).origin;
  const volver = (motivo: string) => NextResponse.redirect(`${sitio}/panel/plan?flow=${motivo}`, 303);

  const form = await request.formData();
  const plan = String(form.get("plan")) as PlanPago;
  const ciclo = String(form.get("ciclo")) as Ciclo;
  if (!PLANES_PAGO.includes(plan) || !CICLOS.some((c) => c.id === ciclo) || !periodoDisponible(plan, ciclo)) {
    return volver("error");
  }

  const { restaurante, admin: esAdmin, user, esSuperadmin } = await obtenerContexto();
  if (!restaurante || !esAdmin) return volver("permiso");
  // En modo de prueba solo el superadmin, para que ningún cliente "pague" con tarjetas de prueba.
  if (FLOW_MODO === "sandbox" && !esSuperadmin) return volver("sin-configurar");
  const db = createAdminClient();
  if (!db || !flowConfigurado()) return volver("sin-configurar");
  if (!user.email) return volver("sin-correo");

  const { data: previa } = await db.from("flow_suscripciones").select("*").eq("restaurante_id", restaurante.id).maybeSingle();
  const fila = previa as FilaSuscripcion | null;
  // Ya paga con tarjeta: el cambio de plan lo hacemos nosotros por ahora (para no cobrar dos veces).
  if (fila?.subscription_id && fila.modo === FLOW_MODO && fila.estado !== "cancelada" && !fila.cancela_al_fin) {
    return volver("ya-suscrito");
  }

  try {
    const customerId =
      fila?.customer_id && fila.modo === FLOW_MODO
        ? fila.customer_id
        : await crearCliente(restaurante.nombre, user.email, restaurante.id);
    const { error } = await db.from("flow_suscripciones").upsert({
      restaurante_id: restaurante.id,
      modo: FLOW_MODO,
      customer_id: customerId,
      subscription_id: null,
      plan,
      ciclo,
      estado: "sin_tarjeta",
      pagado_hasta: fila?.modo === FLOW_MODO ? (fila?.pagado_hasta ?? null) : null,
      proximo_cobro: null,
      cancela_al_fin: false,
      updated_at: new Date().toISOString(),
    });
    if (error) throw error;
    const retorno = new URL(`${sitio}/api/flow/tarjeta`);
    retorno.search = new URLSearchParams({
      r: restaurante.id,
      p: plan,
      c: ciclo,
      f: firmaRetorno(restaurante.id, plan, ciclo),
    }).toString();
    return NextResponse.redirect(await urlRegistroTarjeta(customerId, retorno.toString()), 303);
  } catch (e) {
    console.error("Flow suscribir", e);
    return volver("error");
  }
}
