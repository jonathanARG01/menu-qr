"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { Restaurante, Seccion } from "@/lib/types";
import { gruposDe } from "@/lib/opciones";
import { formatoPrecio } from "@/lib/utils";
import { Agregar } from "./Agregar";
import { Etiquetas, SinFoto, precio } from "./comun";
import { useCarta } from "./contexto";

// Variables de color del diseño que se copian al detalle, que se muestra fuera del diseño.
export const VARIABLES = ["--acento", "--sobre-acento", "--pie-bg", "--pie-text"];

type Abierto = { id: string; estilo: React.CSSProperties };

// Al tocar un plato (cualquier elemento con data-plato dentro de la carta) se abre su detalle con la foto grande.
// Los botones y enlaces del plato (agregar, cantidades…) siguen funcionando sin abrirlo.
export function useDetallePlato() {
  const [abierto, setAbierto] = useState<Abierto | null>(null);
  const cerrar = useCallback(() => setAbierto(null), []);

  function abrirDesde(objetivo: EventTarget | null) {
    if (!(objetivo instanceof Element)) return false;
    if (objetivo.closest("button, a, input, select, textarea, label, [data-detalle]")) return false;
    const el = objetivo.closest<HTMLElement>("[data-plato]");
    if (!el?.dataset.plato) return false;
    const css = getComputedStyle(el);
    const estilo: Record<string, string> = { fontFamily: css.fontFamily };
    for (const v of VARIABLES) {
      const valor = css.getPropertyValue(v).trim();
      if (valor) estilo[v] = valor;
    }
    setAbierto({ id: el.dataset.plato, estilo: estilo as React.CSSProperties });
    return true;
  }

  return {
    abierto,
    cerrar,
    onClick: (e: React.MouseEvent) => {
      abrirDesde(e.target);
    },
    onKeyDown: (e: React.KeyboardEvent) => {
      if ((e.key === "Enter" || e.key === " ") && (e.target as HTMLElement).dataset?.plato && abrirDesde(e.target)) e.preventDefault();
    },
  };
}

export function DetallePlato({
  abierto,
  restaurante,
  secciones,
  onCerrar,
}: {
  abierto: Abierto;
  restaurante: Restaurante;
  secciones: Seccion[];
  onCerrar: () => void;
}) {
  const { t, moneda } = useCarta();
  // Al cerrar, primero se anima la salida y después se quita.
  const [saliendo, setSaliendo] = useState(false);
  const cerrar = useCallback(() => {
    setSaliendo(true);
    window.setTimeout(onCerrar, 190);
  }, [onCerrar]);
  const plato = useMemo(() => secciones.flatMap((s) => s.platos).find((p) => p.id === abierto.id), [secciones, abierto.id]);

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && cerrar();
    const antes = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", tecla);
    return () => {
      document.body.style.overflow = antes;
      window.removeEventListener("keydown", tecla);
    };
  }, [cerrar]);

  if (!plato) return null;
  const grupos = gruposDe(plato);

  return (
    <div
      data-detalle
      role="dialog"
      aria-modal="true"
      aria-label={plato.nombre}
      className={`animar-fondo fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-[2px] sm:items-center sm:p-6 ${saliendo ? "detalle-saliendo" : ""}`}
      style={abierto.estilo}
      onClick={(e) => e.target === e.currentTarget && cerrar()}
    >
      <div
        className="animar-detalle relative flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl shadow-2xl sm:rounded-3xl"
        style={{ background: "var(--pie-bg, #fff)", color: "var(--pie-text, #1c1917)" }}
      >
        <button
          type="button"
          onClick={cerrar}
          aria-label={t("cerrar")}
          className="absolute right-3 top-3 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-black/55 text-xl leading-none text-white backdrop-blur"
        >
          ×
        </button>
        <div className="overflow-y-auto">
          {plato.foto_url ? (
            <div className="overflow-hidden">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={plato.foto_url} alt={plato.nombre} className="animar-foto-detalle aspect-[4/3] w-full bg-black/20 object-cover" />
            </div>
          ) : (
            <span aria-hidden className="flex aspect-[2/1] w-full items-center justify-center text-7xl" style={{ background: "color-mix(in srgb, currentColor 7%, transparent)" }}>
              <SinFoto plato={plato} />
            </span>
          )}
          <div className="space-y-3 p-5 pb-6">
            <div className="flex items-start justify-between gap-4">
              <h2 className="text-xl font-semibold leading-tight">{plato.nombre}</h2>
              <span className="shrink-0 text-lg font-bold tabular-nums" style={{ color: "var(--acento)" }}>
                {precio(plato, restaurante)}
              </span>
            </div>
            {plato.descripcion && <p className="whitespace-pre-line text-[15px] leading-relaxed opacity-80">{plato.descripcion}</p>}
            {grupos.length > 0 && (
              <div className="space-y-2 text-sm">
                {grupos.map((g) => (
                  <div key={g.nombre}>
                    <p className="font-semibold">{g.nombre}</p>
                    <p className="opacity-75">
                      {g.valores.map((v) => (v.precio ? `${v.nombre} (+${formatoPrecio(v.precio, moneda)})` : v.nombre)).join(" · ")}
                    </p>
                  </div>
                ))}
              </div>
            )}
            <div className="flex items-center justify-between gap-3 pt-1">
              <Etiquetas plato={plato} />
              <Agregar plato={plato} className="ml-auto" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
