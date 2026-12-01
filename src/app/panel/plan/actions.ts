"use server";

import { revalidatePath } from "next/cache";
import { obtenerContexto } from "@/lib/panel";
import { createAdminClient } from "@/lib/supabase/admin";
import { FLOW_MODO, cancelarSuscripcion, sincronizar, type FilaSuscripcion } from "@/lib/flow";
import { mensajeError } from "@/lib/utils";

// El dueño deja de pagar con tarjeta: Flow no cobra más y la carta sigue hasta el fin del período ya pagado.
export async function cancelarPagoTarjeta(): Promise<string | null> {
  const { restaurante, admin: esAdmin, supabase } = await obtenerContexto();
  if (!restaurante || !esAdmin) return "Solo el administrador del restaurante.";
  const db = createAdminClient();
  if (!db) return "Falta configurar el servidor.";
  try {
    const { data } = await db.from("flow_suscripciones").select("*").eq("restaurante_id", restaurante.id).maybeSingle();
    const fila = data as FilaSuscripcion | null;
    if (!fila?.subscription_id || fila.modo !== FLOW_MODO) return "No tienes un pago con tarjeta activo.";
    await cancelarSuscripcion(fila.subscription_id);
    await db
      .from("flow_suscripciones")
      .update({ cancela_al_fin: true, proximo_cobro: null })
      .eq("restaurante_id", restaurante.id);
    await sincronizar(db, fila).catch(() => null);
    await supabase
      .rpc("registrar_notificacion_admin", {
        p_restaurante: restaurante.id,
        p_tipo: "plan",
        p_detalle: "Canceló el pago automático con tarjeta (Flow)",
      })
      .then(
        () => null,
        () => null,
      );
  } catch (e) {
    return mensajeError(e);
  }
  revalidatePath("/panel/plan");
  return null;
}
