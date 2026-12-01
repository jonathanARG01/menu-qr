"use client";

import { useState, useTransition } from "react";
import { Icono } from "@/components/Icono";
import { formatoPrecio } from "@/lib/utils";
import { cancelarPagoTarjeta } from "./actions";

const CADA: Record<string, string> = {
  mensual: "cada mes",
  trimestral: "cada 3 meses",
  semestral: "cada 6 meses",
  anual: "cada año",
};

type Precio = { plan: string; nombre: string; ciclo: string; neto: number; total: number; mensual: number };
type Periodo = { id: string; nombre: string; descuento: number };

// Elegir plan y período y pagar con tarjeta (Flow). El formulario va a /api/flow/suscribir, que lleva a Flow.
export function ContratarTarjeta({
  precios,
  periodos,
  planActual,
  sandbox,
}: {
  precios: Precio[];
  periodos: Periodo[];
  planActual: string;
  sandbox: boolean;
}) {
  // Solo los períodos con algún plan bajo el tope de Flow por transacción.
  const conPlanes = periodos.filter((p) => precios.some((x) => x.ciclo === p.id));
  const [ciclo, setCiclo] = useState(conPlanes[0]?.id ?? "mensual");
  const [eleccion, setPlan] = useState(planActual === "free" ? "pro" : planActual);
  const [enviando, setEnviando] = useState(false);
  const disponibles = precios.filter((p) => p.ciclo === ciclo);
  const plan = disponibles.some((p) => p.plan === eleccion) ? eleccion : (disponibles[0]?.plan ?? eleccion);
  const elegido = disponibles.find((p) => p.plan === plan);

  return (
    <form action="/api/flow/suscribir" method="post" onSubmit={() => setEnviando(true)} className="tarjeta space-y-4 p-5">
      <div className="flex items-start gap-3">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-marca-claro text-marca-tinta">
          <Icono nombre="caja" className="h-6 w-6" />
        </span>
        <div>
          <h2 className="text-lg font-semibold">Paga con tarjeta</h2>
          <p className="text-sm text-suave">
            Registras tu tarjeta de crédito o débito una vez en Flow y el cobro se hace solo cada período. Puedes cancelarlo
            cuando quieras.
          </p>
        </div>
      </div>

      {sandbox && (
        <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">
          Modo de prueba de Flow: no se cobra dinero real. Usa las tarjetas de prueba de Flow.
        </p>
      )}

      <fieldset>
        <legend className="mb-2 text-xs uppercase tracking-wide text-suave">Cada cuánto pagas</legend>
        <div className="flex flex-wrap gap-2">
          {conPlanes.map((p) => (
            <label
              key={p.id}
              className={`cursor-pointer rounded-full border px-3 py-1.5 text-sm ${ciclo === p.id ? "border-marca bg-marca text-white" : "border-borde"}`}
            >
              <input
                type="radio"
                name="ciclo"
                value={p.id}
                checked={ciclo === p.id}
                onChange={() => setCiclo(p.id)}
                className="sr-only"
              />
              {p.nombre}
              {p.descuento > 0 && <span className="ml-1 opacity-80">−{Math.round(p.descuento * 100)} %</span>}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-2 text-xs uppercase tracking-wide text-suave">Plan</legend>
        <div className="grid gap-2 sm:grid-cols-3">
          {disponibles.map((p) => (
            <label
              key={p.plan}
              className={`cursor-pointer rounded-2xl border p-3 ${plan === p.plan ? "border-marca ring-2 ring-marca-claro" : "border-borde"}`}
            >
              <input
                type="radio"
                name="plan"
                value={p.plan}
                checked={plan === p.plan}
                onChange={() => setPlan(p.plan)}
                className="sr-only"
              />
              <span className="block font-semibold">{p.nombre}</span>
              <span className="block text-sm tabular-nums text-suave">{formatoPrecio(p.mensual, "CLP")} /mes + IVA</span>
            </label>
          ))}
        </div>
      </fieldset>

      {elegido && (
        <p className="text-sm">
          Se cobran <strong className="tabular-nums">{formatoPrecio(elegido.total, "CLP")}</strong> IVA incluido{" "}
          {CADA[ciclo] ?? ""} ({formatoPrecio(elegido.neto, "CLP")} + IVA).{" "}
          {planActual === "free" && "El primer cobro es el día que termina tu prueba."}
        </p>
      )}

      <button type="submit" className="boton w-full sm:w-auto" disabled={enviando}>
        {enviando ? "Abriendo Flow…" : "Registrar tarjeta y contratar"}
      </button>
      <p className="text-xs text-suave">
        El pago lo procesa Flow (flow.cl). Platovi no ve ni guarda los datos de tu tarjeta. Recibirás la factura de Brote Digital
        SpA en tu correo.
      </p>
    </form>
  );
}

// Dejar de pagar con tarjeta: dos toques para que no se cancele por error.
export function CancelarTarjeta() {
  const [seguro, setSeguro] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();
  if (!seguro) {
    return (
      <button type="button" className="boton-secundario" onClick={() => setSeguro(true)}>
        Cancelar pago automático
      </button>
    );
  }
  return (
    <div className="space-y-2">
      <p className="text-sm">No se te cobrará más. Tu plan sigue hasta el fin del período que ya pagaste.</p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className="boton"
          disabled={pendiente}
          onClick={() => iniciar(async () => setError(await cancelarPagoTarjeta()))}
        >
          {pendiente ? "Cancelando…" : "Sí, cancelar"}
        </button>
        <button type="button" className="boton-secundario" onClick={() => setSeguro(false)}>
          No, seguir pagando
        </button>
      </div>
      {error && <p className="text-sm text-red-700">{error}</p>}
    </div>
  );
}
