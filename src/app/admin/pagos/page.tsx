import { createClient } from "@/lib/supabase/server";
import { NOMBRE_PLAN, cicloDe } from "@/lib/planes";
import { IVA } from "@/lib/flow";
import { formatoPrecio } from "@/lib/utils";
import { FilaFactura } from "./FilaFactura";

export const metadata = { title: "Pagos · Administración" };
export const dynamic = "force-dynamic";

type Pago = {
  id: number;
  modo: string;
  monto: number;
  plan: keyof typeof NOMBRE_PLAN | null;
  ciclo: string | null;
  periodo_inicio: string | null;
  periodo_fin: string | null;
  pagado_at: string | null;
  created_at: string;
  facturado: boolean;
  factura_folio: string | null;
  restaurantes: { nombre: string; slug: string } | null;
};

const fecha = (d: string | null) =>
  d
    ? new Date(d.length === 10 ? `${d}T12:00:00` : d).toLocaleDateString("es-CL", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "—";

// Pagos con tarjeta que llegaron por Flow. Flow no factura las ventas: aquí ves qué falta facturar (Brote Digital SpA)
// y anotas el folio cuando la emites en el SII.
export default async function PaginaPagos() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("flow_pagos")
    .select(
      "id, modo, monto, plan, ciclo, periodo_inicio, periodo_fin, pagado_at, created_at, facturado, factura_folio, restaurantes(nombre, slug)",
    )
    .order("created_at", { ascending: false })
    .limit(300);

  if (error) {
    return (
      <p className="tarjeta p-5 text-sm text-red-700">
        {/flow_pagos/.test(error.message) ? "Falta ejecutar el SQL 0043_cobro_flow.sql en Supabase." : error.message}
      </p>
    );
  }
  const pagos = (data ?? []) as unknown as Pago[];
  const porFacturar = pagos.filter((p) => !p.facturado && p.modo === "produccion");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold">Pagos con tarjeta</h1>
        <p className="text-sm text-suave">
          Lo que cobró Flow por los planes. Emite la factura de cada pago en el SII y anota el folio.{" "}
          {porFacturar.length > 0 && <strong>{porFacturar.length} por facturar.</strong>}
        </p>
      </div>
      {pagos.length === 0 ? (
        <p className="tarjeta p-5 text-sm text-suave">Todavía no hay pagos.</p>
      ) : (
        <div className="tarjeta overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-suave">
              <tr>
                <th className="p-3">Restaurante</th>
                <th className="p-3">Plan</th>
                <th className="p-3">Período</th>
                <th className="p-3 text-right">Neto</th>
                <th className="p-3 text-right">IVA</th>
                <th className="p-3 text-right">Total</th>
                <th className="p-3">Factura</th>
              </tr>
            </thead>
            <tbody>
              {pagos.map((p) => {
                const neto = Math.round(Number(p.monto) / (1 + IVA));
                return (
                  <tr key={p.id} className="border-t border-borde align-top">
                    <td className="p-3">
                      <span className="font-medium">{p.restaurantes?.nombre ?? "—"}</span>
                      {p.modo === "sandbox" && (
                        <span className="ml-2 rounded bg-amber-100 px-1.5 text-xs text-amber-900">prueba</span>
                      )}
                      <span className="block text-xs text-suave">Pagado {fecha(p.pagado_at ?? p.created_at)}</span>
                    </td>
                    <td className="p-3">
                      {p.plan ? NOMBRE_PLAN[p.plan] : "—"}
                      <span className="block text-xs text-suave">{p.ciclo ? cicloDe(p.ciclo).nombre : ""}</span>
                    </td>
                    <td className="p-3 whitespace-nowrap">
                      {fecha(p.periodo_inicio)} – {fecha(p.periodo_fin)}
                    </td>
                    <td className="p-3 text-right tabular-nums">{formatoPrecio(neto, "CLP")}</td>
                    <td className="p-3 text-right tabular-nums">{formatoPrecio(Number(p.monto) - neto, "CLP")}</td>
                    <td className="p-3 text-right font-medium tabular-nums">{formatoPrecio(Number(p.monto), "CLP")}</td>
                    <td className="p-3">
                      <FilaFactura id={p.id} facturado={p.facturado} folio={p.factura_folio ?? ""} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
