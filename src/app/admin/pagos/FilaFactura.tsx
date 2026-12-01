"use client";

import { useState, useTransition } from "react";
import { marcarFacturado } from "./actions";

// Folio de la factura emitida en el SII. Vacío y sin marcar: falta facturar.
export function FilaFactura({ id, facturado, folio: inicial }: { id: number; facturado: boolean; folio: string }) {
  const [folio, setFolio] = useState(inicial);
  const [error, setError] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();
  const guardar = (marcar: boolean) => iniciar(async () => setError(await marcarFacturado(id, marcar, folio)));

  if (facturado) {
    return (
      <div className="flex items-center gap-2">
        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-800">
          Folio {inicial || "s/n"}
        </span>
        <button type="button" className="text-xs text-suave hover:underline" disabled={pendiente} onClick={() => guardar(false)}>
          Deshacer
        </button>
      </div>
    );
  }
  return (
    <div className="flex items-center gap-2">
      <input
        value={folio}
        onChange={(e) => setFolio(e.target.value)}
        placeholder="Folio"
        className="campo w-24 py-1 text-sm"
        aria-label="Folio de la factura"
      />
      <button type="button" className="boton-secundario py-1 text-xs" disabled={pendiente} onClick={() => guardar(true)}>
        {pendiente ? "…" : "Facturada"}
      </button>
      {error && <span className="text-xs text-red-700">{error}</span>}
    </div>
  );
}
