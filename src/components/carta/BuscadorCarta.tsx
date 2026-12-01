"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Plato } from "@/lib/types";
import { formatoPrecio } from "@/lib/utils";
import { SinFoto } from "./comun";
import { useCarta } from "./contexto";
import { VARIABLES } from "./DetallePlato";

type Categoria = { id: string; nombre: string; platos?: Plato[] };

const normalizar = (texto: string) => texto.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

// Lupa en la barra de categorías: abre un buscador que encuentra platos por nombre, descripción o categoría
// (en el idioma que está viendo el cliente). Al tocar un resultado se abre el detalle del plato.
// El panel va en un portal (la barra tiene desenfoque, que encierra a los elementos fijos) y copia los colores del diseño.
export function BuscadorCarta({ categorias }: { categorias: Categoria[] }) {
  const { t, moneda } = useCarta();
  const [abierto, setAbierto] = useState(false);
  const [texto, setTexto] = useState("");
  const [estilo, setEstilo] = useState<React.CSSProperties>({});
  const boton = useRef<HTMLButtonElement>(null);
  const campo = useRef<HTMLInputElement>(null);

  const todos = useMemo(
    () =>
      categorias.flatMap((c) =>
        (c.platos ?? []).map((p) => ({
          plato: p,
          categoria: c.nombre,
          // También por el nombre en los otros idiomas: un turista puede escribir "toast" o "tostada".
          clave: normalizar(
            `${p.nombre} ${p.descripcion ?? ""} ${c.nombre} ${Object.values(p.traducciones ?? {})
              .map((tr) => tr?.nombre ?? "")
              .join(" ")}`,
          ),
        })),
      ),
    [categorias],
  );
  const palabras = normalizar(texto).split(/\s+/).filter(Boolean);
  const resultados = palabras.length ? todos.filter((r) => palabras.every((w) => r.clave.includes(w))).slice(0, 40) : [];

  function abrir() {
    const el = boton.current;
    if (el) {
      const css = getComputedStyle(el);
      const copia: Record<string, string> = { fontFamily: css.fontFamily };
      for (const v of VARIABLES) {
        const valor = css.getPropertyValue(v).trim();
        if (valor) copia[v] = valor;
      }
      setEstilo(copia as React.CSSProperties);
    }
    setTexto("");
    setAbierto(true);
  }

  useEffect(() => {
    if (!abierto) return;
    campo.current?.focus();
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && setAbierto(false);
    const antes = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", tecla);
    return () => {
      document.body.style.overflow = antes;
      window.removeEventListener("keydown", tecla);
    };
  }, [abierto]);

  if (todos.length === 0) return null;

  return (
    <>
      <button
        ref={boton}
        type="button"
        onClick={abrir}
        aria-label={t("buscar")}
        title={t("buscar")}
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition active:scale-95"
        style={{ background: "var(--chip-bg)", color: "var(--chip-text)" }}
      >
        <Lupa className="h-[18px] w-[18px]" />
      </button>
      {abierto &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t("buscar")}
            className="animar-fondo fixed inset-0 z-50 flex justify-center bg-black/60 backdrop-blur-[2px] sm:p-6"
            style={estilo}
            onClick={(e) => e.target === e.currentTarget && setAbierto(false)}
          >
            <div
              className="animar-detalle flex h-full w-full max-w-lg flex-col overflow-hidden shadow-2xl sm:h-auto sm:max-h-[85dvh] sm:rounded-3xl"
              style={{ background: "var(--pie-bg, #fff)", color: "var(--pie-text, #1c1917)" }}
            >
              <div className="flex items-center gap-2 border-b border-current/10 p-3">
                <Lupa className="ml-1 h-5 w-5 shrink-0 opacity-60" />
                <input
                  ref={campo}
                  type="search"
                  value={texto}
                  onChange={(e) => setTexto(e.target.value)}
                  placeholder={t("buscarPlato")}
                  enterKeyHint="search"
                  className="min-w-0 flex-1 bg-transparent px-1 py-2 text-base outline-none placeholder:opacity-50 [&::-webkit-search-cancel-button]:hidden"
                  style={{ color: "inherit" }}
                />
                <button
                  type="button"
                  onClick={() => setAbierto(false)}
                  aria-label={t("cerrar")}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xl leading-none ring-1 ring-current/20"
                >
                  ×
                </button>
              </div>
              <ul className="flex-1 overflow-y-auto p-2">
                {resultados.map(({ plato, categoria }) => (
                  <li
                    key={plato.id}
                    data-plato={plato.id}
                    role="button"
                    tabIndex={0}
                    // El clic sigue hasta la carta, que abre el detalle del plato; el buscador se cierra.
                    onClick={() => setAbierto(false)}
                    onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && setAbierto(false)}
                    className="flex cursor-pointer items-center gap-3 rounded-2xl p-2 transition hover:bg-current/5"
                  >
                    {plato.foto_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={plato.foto_url} alt="" loading="lazy" className="h-14 w-14 shrink-0 rounded-xl object-cover" />
                    ) : (
                      <span
                        aria-hidden
                        className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-current/5 text-2xl"
                      >
                        <SinFoto plato={plato} />
                      </span>
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold leading-snug [overflow-wrap:anywhere]">{plato.nombre}</span>
                      <span className="block truncate text-xs opacity-60">{categoria}</span>
                    </span>
                    <span
                      className={`shrink-0 text-sm font-bold tabular-nums ${plato.agotado ? "line-through opacity-50" : ""}`}
                      style={{ color: "var(--acento)" }}
                    >
                      {formatoPrecio(plato.precio, moneda)}
                    </span>
                  </li>
                ))}
                {palabras.length > 0 && resultados.length === 0 && (
                  <li className="px-4 py-10 text-center text-sm opacity-70">{t("sinResultados").replace("{q}", texto.trim())}</li>
                )}
              </ul>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}

function Lupa({ className }: { className: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      className={className}
      aria-hidden
    >
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
  );
}
