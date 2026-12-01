"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { mensajeError } from "@/lib/utils";

// Marca la factura de un pago como emitida (con su folio) o la desmarca. La base comprueba que seas superadmin.
export async function marcarFacturado(id: number, facturado: boolean, folio: string) {
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_pago_facturado", { p_id: id, p_facturado: facturado, p_folio: folio });
  if (error) return mensajeError(error);
  revalidatePath("/admin/pagos");
  return null;
}
