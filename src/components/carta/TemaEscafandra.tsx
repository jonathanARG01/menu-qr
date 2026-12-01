import { useEffect, useRef } from "react";
import { textoSobre } from "@/lib/utils";
import type { Plato } from "@/lib/types";
import { CartaVacia, Etiquetas, FotoRedonda, IconoPlato, Logo, precio, idSeccion, type PropsTema } from "./comun";
import { Agregar } from "./Agregar";
import { Destacados } from "./Destacados";
import { useCarta } from "./contexto";
import { NavCategorias } from "./NavCategorias";
import { SelectorIdioma } from "./SelectorIdioma";

// Un muro verde de enredadera con el letrero de neón encendido, como el de la terraza: la carta se lee sobre el muro
// y las fotos van en ojos de buey de bronce, como el casco de buzo.
const OSCURO = "#0a170f";
const TEXTO = "#f4ecdc";
const SUAVE = "#bcc5b2";
const BRONCE_CLARO = "#e6d58e";
const BRONCE = "#b9a548";
const BRONCE_OSCURO = "#6f6326";

// Textura de seto (hojas chicas de distintos verdes) generada una sola vez y siempre igual, en un SVG que se repite.
const MURO = (() => {
  let semilla = 7;
  const azar = () => ((semilla = (semilla * 16807) % 2147483647) - 1) / 2147483646;
  const verdes = ["#1d4a22", "#24592a", "#2f6d30", "#3b7f35", "#4a933d", "#1a3f1e", "#5aa646"];
  const lado = 64;
  const hojas: string[] = [];
  for (let i = 0; i < 260; i++) {
    const x = azar() * lado;
    const y = azar() * lado;
    const rx = 1.5 + azar() * 1.9;
    const ry = rx * (0.45 + azar() * 0.2);
    const giro = Math.round(azar() * 180);
    const color = verdes[Math.floor(azar() * verdes.length)];
    // Las hojas del borde se repiten del otro lado para que el patrón no muestre costuras.
    for (const dx of [-lado, 0, lado])
      for (const dy of [-lado, 0, lado]) {
        const cx = x + dx;
        const cy = y + dy;
        if (cx < -6 || cx > lado + 6 || cy < -6 || cy > lado + 6) continue;
        hojas.push(
          `<ellipse cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" rx="${rx.toFixed(1)}" ry="${ry.toFixed(1)}" fill="${color}" transform="rotate(${giro} ${cx.toFixed(1)} ${cy.toFixed(1)})"/>`,
        );
      }
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${lado}" height="${lado}"><rect width="${lado}" height="${lado}" fill="#0f2913"/>${hojas.join("")}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
})();

const brillo = (acento: string) => `0 0 4px ${acento}, 0 0 12px ${acento}cc, 0 0 28px ${acento}88`;

function Olas({ color, className = "" }: { color: string; className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 240 16" className={className} style={{ filter: `drop-shadow(0 0 3px ${color}) drop-shadow(0 0 8px ${color}99)` }}>
      <path
        d="M0 8 Q 15 0 30 8 T 60 8 T 90 8 T 120 8 T 150 8 T 180 8 T 210 8 T 240 8"
        fill="none"
        stroke="#ffe7c7"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

// Burbujas que suben por el encabezado (solo CSS): [izquierda %, tamaño px, duración s, retraso s, deriva px].
const BURBUJAS: [number, number, number, number, number][] = [
  [6, 10, 9, 0, 14],
  [14, 6, 7, 3, -10],
  [23, 14, 11, 6, 18],
  [77, 8, 8, 1.5, -14],
  [85, 12, 10, 4.5, 12],
  [93, 6, 7.5, 7, -8],
  [64, 7, 9.5, 9, 10],
];

function Burbujas({ color }: { color: string }) {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden" style={{ color }}>
      {BURBUJAS.map(([x, t, dur, retraso, deriva], i) => (
        <span
          key={i}
          className="burbuja"
          style={
            {
              left: `${x}%`,
              width: t,
              height: t,
              "--dur": `${dur}s`,
              "--retraso": `${retraso}s`,
              "--deriva": `${deriva}px`,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
}

// Los platos y letreros aparecen al llegar a la pantalla (los ojos de buey entran girando, como si se atornillaran).
function useRevelar() {
  const raiz = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = raiz.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const obs = new IntersectionObserver(
      (entradas) => {
        for (const e of entradas)
          if (e.isIntersecting) {
            e.target.classList.add("visto");
            obs.unobserve(e.target);
          }
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.12 },
    );
    const mirar = () => el.querySelectorAll("[data-revelar]:not(.visto)").forEach((n) => obs.observe(n));
    mirar();
    el.classList.add("esc-anim");
    // Si cambian los platos (otro idioma, carta en vivo), los nuevos también se revelan.
    const cambios = new MutationObserver(mirar);
    cambios.observe(el, { childList: true, subtree: true });
    return () => {
      obs.disconnect();
      cambios.disconnect();
    };
  }, []);
  return raiz;
}

// Anillo de bronce con remaches, como el ojo de buey del casco.
function OjoDeBuey({ plato, className }: { plato: Plato; className: string }) {
  const remaches = Array.from({ length: 10 }, (_, i) => (i / 10) * Math.PI * 2);
  return (
    <div
      className={`ojo-buey relative shrink-0 rounded-full p-[10px] ${className}`}
      style={{
        background: `conic-gradient(from 210deg, ${BRONCE_CLARO}, ${BRONCE}, ${BRONCE_OSCURO}, ${BRONCE}, ${BRONCE_CLARO})`,
        boxShadow: "0 10px 22px -8px rgba(0,0,0,0.85), inset 0 0 0 1px rgba(0,0,0,0.25)",
      }}
    >
      {remaches.map((a) => (
        <span
          key={a}
          aria-hidden
          className="absolute h-[6px] w-[6px] rounded-full"
          style={{
            left: `${(50 + Math.cos(a) * 46.5).toFixed(2)}%`,
            top: `${(50 + Math.sin(a) * 46.5).toFixed(2)}%`,
            transform: "translate(-50%, -50%)",
            background: `radial-gradient(circle at 35% 35%, ${BRONCE_CLARO}, ${BRONCE_OSCURO})`,
          }}
        />
      ))}
      <div className="h-full w-full overflow-hidden rounded-full" style={{ boxShadow: `0 0 0 2px ${OSCURO}`, background: "#132a1b" }}>
        <FotoRedonda plato={plato} className="h-full w-full text-3xl" />
      </div>
    </div>
  );
}

// Muro verde, letrero de neón y ojos de buey: pensado para terrazas y bares de mar con coctelería.
export function TemaEscafandra({ restaurante, secciones, vistaPrevia, pie }: PropsTema) {
  const acento = restaurante.color_primario;
  const { t, ajustes } = useCarta();
  const portada = ajustes.portada;
  const neon = `drop-shadow(0 0 14px ${acento}55)`;
  const tarjetaPlato = "cursor-pointer rounded-2xl hover:bg-white/[0.04] focus-visible:outline focus-visible:outline-2";
  const raiz = useRevelar();

  return (
    <div
      ref={raiz}
      className={`f-montserrat pb-28 ${vistaPrevia ? "" : "min-h-screen"}`}
      style={
        {
          color: TEXTO,
          backgroundColor: OSCURO,
          backgroundImage: `linear-gradient(180deg, rgba(9,20,13,0.9), rgba(8,18,12,0.95) 40%, rgba(6,14,9,0.97)), ${MURO}`,
          backgroundSize: "auto, 72px 72px",
          "--acento": acento,
          "--sobre-acento": textoSobre(acento),
          "--nav-bg": "rgba(9,22,14,0.93)",
          "--chip-bg": "rgba(255,255,255,0.06)",
          "--chip-text": SUAVE,
          "--chip-activo-bg": acento,
          "--chip-activo-text": textoSobre(acento),
          "--pie-bg": "#0f2417",
          "--pie-text": TEXTO,
        } as React.CSSProperties
      }
    >
      <header
        className="relative overflow-hidden text-center"
        style={{
          backgroundImage: `radial-gradient(ellipse 50% 45% at 50% 55%, ${acento}26, transparent 70%), linear-gradient(180deg, rgba(4,12,6,0.55), rgba(4,12,6,0.65) 70%, rgba(9,20,13,0.92)), ${MURO}`,
          backgroundSize: "auto, auto, 72px 72px",
        }}
      >
        <Burbujas color={acento} />
        <SelectorIdioma
          className="absolute right-4 top-4 z-20"
          style={{ background: "rgba(0,0,0,0.45)", color: TEXTO, backdropFilter: "blur(4px)" }}
        />
        <div className={`relative mx-auto max-w-6xl ${portada ? "@5xl:grid @5xl:grid-cols-[1fr_1.15fr] @5xl:items-center @5xl:gap-12 @5xl:px-8 @5xl:py-14" : ""}`}>
          {/* La foto de portada: arriba en el celular, como una ventana sobre el muro en pantallas anchas. */}
          {portada && (
            <div
              className="relative h-56 [mask-image:linear-gradient(180deg,#000_55%,transparent)] @md:h-80 @5xl:order-2 @5xl:h-[26rem] @5xl:overflow-hidden @5xl:rounded-[2rem] @5xl:shadow-[0_30px_60px_-25px_rgba(0,0,0,0.9)] @5xl:[mask-image:none]"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={portada} alt="" className="portada-anim h-full w-full object-cover" />
            </div>
          )}
          {/* El letrero de neón sobre la enredadera. */}
          <div className={`relative px-6 pb-10 ${portada ? "-mt-6 @5xl:mt-0 @5xl:pb-0" : "pt-12"}`}>
            {restaurante.logo_url ? (
              <Logo
                restaurante={restaurante}
                className="neon-letrero mx-auto h-52 w-auto max-w-[85%] object-contain @md:h-64 @5xl:h-72"
                style={{ filter: neon }}
              />
            ) : (
              <h1
                className="neon-letrero text-4xl font-light uppercase tracking-[0.3em] @md:text-5xl"
                style={{ color: "#fff1dc", textShadow: brillo(acento) }}
              >
                {restaurante.nombre}
              </h1>
            )}
            <p className="mt-5 text-[11px] font-semibold uppercase tracking-[0.55em]" style={{ color: "#ffe2bf", textShadow: brillo(acento) }}>
              {t("carta")}
            </p>
            {restaurante.descripcion && (
              <p
                className="mx-auto mt-4 max-w-md rounded-2xl px-4 py-3 text-sm leading-relaxed"
                style={{ color: TEXTO, background: "rgba(5,14,8,0.66)", backdropFilter: "blur(3px)" }}
              >
                {restaurante.descripcion}
              </p>
            )}
            <Olas color={acento} className="mx-auto mt-6 h-3 w-40" />
          </div>
        </div>
      </header>

      {secciones.length > 0 && <NavCategorias categorias={secciones} claseChip="uppercase tracking-[0.12em] text-[12px]" claseAncho="max-w-6xl" conIconos />}

      <main className="mx-auto max-w-6xl px-5 @5xl:px-8">
        {secciones.length === 0 && <CartaVacia />}
        <Destacados
          restaurante={restaurante}
          secciones={secciones}
          className="-mx-5 pt-8 @5xl:-mx-8"
          claseTitulo="px-5 uppercase tracking-[0.2em] text-xl font-medium @5xl:px-8"
          claseFila="px-5 scroll-px-5 @5xl:px-8 @5xl:scroll-px-8"
          style={{ "--dest-bg": "#122b1b", "--dest-text": TEXTO } as React.CSSProperties}
        />
        {secciones.map((seccion, i) => {
          const conFoto = seccion.platos.filter((p) => p.foto_url);
          const sinFoto = seccion.platos.filter((p) => !p.foto_url);
          return (
            <section key={seccion.id} id={idSeccion(seccion.id)} className="scroll-mt-16 pt-12">
              {/* Cada categoría es un letrero de neón; abajo, la profundidad: cada una baja 10 metros. */}
              <h2 data-revelar className="mb-6 flex items-center gap-3">
                <span className="h-px flex-1" style={{ background: `linear-gradient(90deg, transparent, ${acento}aa)` }} />
                <span
                  className="letrero max-w-[85%] rounded-full px-4 py-1.5 text-center text-[14px] font-semibold uppercase tracking-[0.16em] [overflow-wrap:anywhere] @md:px-5 @md:text-[15px] @md:tracking-[0.22em]"
                  style={{
                    color: "#fff1dc",
                    border: "2px solid #ffd6a6",
                    textShadow: brillo(acento),
                    boxShadow: `0 0 6px ${acento}, 0 0 16px ${acento}88, inset 0 0 8px ${acento}66`,
                    background: "rgba(5,14,8,0.55)",
                  }}
                >
                  {seccion.nombre}
                </span>
                <span className="h-px flex-1" style={{ background: `linear-gradient(270deg, transparent, ${acento}aa)` }} />
              </h2>
              <p aria-hidden className="-mt-4 mb-5 whitespace-nowrap text-center text-[10px] tracking-[0.15em] tabular-nums" style={{ color: `${acento}bb` }}>
                {`−${(i + 1) * 10}\u00a0m`}
              </p>

              {conFoto.length > 0 && (
                <ul className="grid grid-cols-1 gap-x-6 gap-y-4 @3xl:grid-cols-2 @6xl:gap-x-10 @6xl:gap-y-6">
                  {conFoto.map((plato, n) => (
                    <li
                      key={plato.id}
                      data-plato={plato.id}
                      data-revelar
                      style={{ outlineColor: acento, "--retraso": `${(n % 2) * 90}ms` } as React.CSSProperties}
                      role="button"
                      tabIndex={0}
                      aria-label={plato.nombre}
                      className={`flex min-w-0 items-center gap-3 p-1.5 @md:gap-4 @md:p-2 ${tarjetaPlato}`}
                    >
                      <OjoDeBuey plato={plato} className="h-28 w-28 shrink-0 @sm:h-32 @sm:w-32 @md:h-40 @md:w-40 @5xl:h-44 @5xl:w-44" />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                          <h3 className="min-w-0 text-[15px] font-semibold uppercase leading-snug tracking-wide [overflow-wrap:anywhere] @md:text-base @5xl:text-lg">{plato.nombre}</h3>
                          <span className="shrink-0 text-base font-semibold tabular-nums @5xl:text-lg" style={{ color: acento }}>
                            {precio(plato, restaurante)}
                          </span>
                        </div>
                        {plato.descripcion && (
                          <p className="mt-1 line-clamp-4 text-[13.5px] leading-snug @5xl:text-sm" style={{ color: SUAVE }}>
                            {plato.descripcion}
                          </p>
                        )}
                        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
                          <Etiquetas plato={plato} className="opacity-80" />
                          <Agregar plato={plato} className="ml-auto" />
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}

              {sinFoto.length > 0 && (
                <ul
                  className={`grid gap-x-8 gap-y-1 rounded-2xl px-2 py-3 @3xl:grid-cols-2 @3xl:px-4 @6xl:grid-cols-3 ${conFoto.length ? "mt-8" : ""}`}
                  style={{ background: "rgba(5,14,8,0.55)", border: `1px solid ${acento}40`, backdropFilter: "blur(2px)" }}
                >
                  {sinFoto.map((plato, n) => (
                    <li
                      key={plato.id}
                      data-plato={plato.id}
                      data-revelar
                      style={{ outlineColor: acento, "--retraso": `${(n % 3) * 60}ms` } as React.CSSProperties}
                      role="button"
                      tabIndex={0}
                      aria-label={plato.nombre}
                      className={`px-2 py-2 ${tarjetaPlato}`}
                    >
                      <div className="flex items-baseline gap-3">
                        <IconoPlato plato={plato} className="h-6 w-6 self-center" />
                        <h3 className="min-w-0 text-[14px] font-semibold uppercase tracking-wide [overflow-wrap:anywhere]">{plato.nombre}</h3>
                        <span className="mb-1 flex-1 border-b border-dotted" style={{ borderColor: `${acento}66` }} />
                        <span className="shrink-0 whitespace-nowrap font-semibold tabular-nums" style={{ color: acento }}>
                          {precio(plato, restaurante)}
                        </span>
                      </div>
                      {plato.descripcion && (
                        <p className="mt-0.5 line-clamp-2 text-[12.5px] leading-snug" style={{ color: SUAVE }}>
                          {plato.descripcion}
                        </p>
                      )}
                      <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
                        <Etiquetas plato={plato} className="opacity-80" />
                        <Agregar plato={plato} className="ml-auto" />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          );
        })}
        <Olas color={acento} className="mx-auto mt-14 h-3 w-56 opacity-70" />
      </main>
      {pie}
    </div>
  );
}
