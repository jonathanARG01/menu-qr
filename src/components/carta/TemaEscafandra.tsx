import { textoSobre } from "@/lib/utils";
import type { Plato } from "@/lib/types";
import { CartaVacia, Etiquetas, FotoRedonda, IconoPlato, Logo, precio, idSeccion, type PropsTema } from "./comun";
import { Agregar } from "./Agregar";
import { Destacados } from "./Destacados";
import { useCarta } from "./contexto";
import { NavCategorias } from "./NavCategorias";
import { SelectorIdioma } from "./SelectorIdioma";

// Grafito con bronce, como un casco de buzo: la carta "baja" hacia el mar a medida que se recorre.
const GRAFITO = "#3a3839";
const PROFUNDO = "#16191d";
const TEXTO = "#ece6d6";
const SUAVE = "#b9b2a2";
const BRONCE_CLARO = "#e6d58e";
const BRONCE_OSCURO = "#6f6326";

// Burbujas que suben desde el fondo del encabezado.
const BURBUJAS: [number, number, number][] = [
  [8, 82, 5],
  [14, 60, 3],
  [20, 30, 7],
  [27, 70, 2.5],
  [74, 22, 4],
  [80, 58, 6],
  [86, 36, 2.5],
  [92, 74, 4.5],
  [70, 84, 3],
];

function Burbujas({ color }: { color: string }) {
  return (
    <svg aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full">
      {BURBUJAS.map(([x, y, r], i) => (
        <g key={i} opacity={0.18 + (i % 3) * 0.08}>
          <ellipse cx={x} cy={y} rx={r * 0.55} ry={r * 0.55 * 1.6} fill="none" stroke={color} strokeWidth={0.35} />
          <ellipse cx={x - r * 0.18} cy={y - r * 0.35} rx={r * 0.12} ry={r * 0.2} fill={color} opacity={0.7} />
        </g>
      ))}
    </svg>
  );
}

function Olas({ color, className = "" }: { color: string; className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 240 16" className={className}>
      <path
        d="M0 8 Q 15 0 30 8 T 60 8 T 90 8 T 120 8 T 150 8 T 180 8 T 210 8 T 240 8"
        fill="none"
        stroke={color}
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

// Anillo de bronce con remaches, como el ojo de buey del casco.
function OjoDeBuey({ plato, className, acento }: { plato: Plato; className: string; acento: string }) {
  const remaches = Array.from({ length: 10 }, (_, i) => (i / 10) * Math.PI * 2);
  return (
    <div
      className={`relative shrink-0 rounded-full p-[9px] ${className}`}
      style={{
        background: `conic-gradient(from 210deg, ${BRONCE_CLARO}, ${acento}, ${BRONCE_OSCURO}, ${acento}, ${BRONCE_CLARO})`,
        boxShadow: "0 10px 22px -8px rgba(0,0,0,0.75), inset 0 0 0 1px rgba(0,0,0,0.25)",
      }}
    >
      {remaches.map((a) => (
        <span
          key={a}
          aria-hidden
          className="absolute h-[5px] w-[5px] rounded-full"
          style={{
            left: `${(50 + Math.cos(a) * 45.5).toFixed(2)}%`,
            top: `${(50 + Math.sin(a) * 45.5).toFixed(2)}%`,
            transform: "translate(-50%, -50%)",
            background: `radial-gradient(circle at 35% 35%, ${BRONCE_CLARO}, ${BRONCE_OSCURO})`,
          }}
        />
      ))}
      <div className="h-full w-full overflow-hidden rounded-full" style={{ boxShadow: `0 0 0 2px ${PROFUNDO}`, background: "#2a2829" }}>
        <FotoRedonda plato={plato} className="h-full w-full text-3xl" />
      </div>
    </div>
  );
}

// Grafito y bronce con fotos en ojos de buey: pensado para restaurantes de mar con coctelería.
export function TemaEscafandra({ restaurante, secciones, vistaPrevia, pie }: PropsTema) {
  const acento = restaurante.color_primario;
  const { t } = useCarta();

  return (
    <div
      className={`f-montserrat pb-28 ${vistaPrevia ? "" : "min-h-screen"}`}
      style={
        {
          color: TEXTO,
          backgroundColor: PROFUNDO,
          backgroundImage: `linear-gradient(180deg, ${GRAFITO} 0%, #2b2a2c 30%, #1f2226 65%, ${PROFUNDO} 100%)`,
          "--acento": acento,
          "--sobre-acento": textoSobre(acento),
          "--nav-bg": "rgba(42,41,43,0.92)",
          "--chip-bg": "rgba(255,255,255,0.05)",
          "--chip-text": SUAVE,
          "--chip-activo-bg": acento,
          "--chip-activo-text": textoSobre(acento),
          "--pie-bg": "#24252a",
          "--pie-text": TEXTO,
        } as React.CSSProperties
      }
    >
      <header className="relative overflow-hidden px-6 pb-8 pt-12 text-center">
        <Burbujas color={acento} />
        <SelectorIdioma className="absolute right-4 top-4 z-10" style={{ background: "rgba(255,255,255,0.08)", color: TEXTO }} />
        <div className="relative">
          <Logo restaurante={restaurante} className="mx-auto h-36 w-36 rounded-full object-cover @md:h-44 @md:w-44 @5xl:h-52 @5xl:w-52" />
          {!restaurante.logo_url && (
            <h1 className="text-4xl font-normal uppercase tracking-[0.3em]" style={{ color: acento }}>
              {restaurante.nombre}
            </h1>
          )}
          <p className="mt-4 text-[11px] font-medium uppercase tracking-[0.55em]" style={{ color: acento }}>
            {t("carta")}
          </p>
          {restaurante.descripcion && (
            <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed" style={{ color: SUAVE }}>
              {restaurante.descripcion}
            </p>
          )}
          <Olas color={acento} className="mx-auto mt-6 h-3 w-40 opacity-70" />
        </div>
      </header>

      {secciones.length > 0 && <NavCategorias categorias={secciones} claseChip="uppercase tracking-[0.12em] text-[12px]" claseAncho="max-w-6xl" />}

      <main className="mx-auto max-w-6xl px-5 @5xl:px-8">
        {secciones.length === 0 && <CartaVacia />}
        <Destacados
          restaurante={restaurante}
          secciones={secciones}
          className="pt-8"
          claseTitulo="uppercase tracking-[0.25em] text-xl font-medium"
          style={{ "--dest-bg": "#2c2b2e", "--dest-text": TEXTO } as React.CSSProperties}
        />
        {secciones.map((seccion, i) => {
          const conFoto = seccion.platos.filter((p) => p.foto_url);
          const sinFoto = seccion.platos.filter((p) => !p.foto_url);
          return (
            <section key={seccion.id} id={idSeccion(seccion.id)} className="scroll-mt-16 pt-12">
              {/* Placa de bronce con la profundidad: cada categoría baja 10 metros. */}
              <h2 className="mb-6 flex items-center gap-3">
                <span className="h-px flex-1" style={{ background: `linear-gradient(90deg, transparent, ${acento}99)` }} />
                <span
                  className="relative rounded-sm px-5 py-1.5 text-center text-[15px] font-semibold uppercase tracking-[0.22em]"
                  style={{
                    color: "#1c1b1c",
                    background: `linear-gradient(180deg, ${BRONCE_CLARO}, ${acento} 55%, ${BRONCE_OSCURO})`,
                    boxShadow: "0 6px 14px -6px rgba(0,0,0,0.8), inset 0 1px 0 rgba(255,255,255,0.4)",
                  }}
                >
                  <span aria-hidden className="absolute left-1.5 top-1/2 h-1.5 w-1.5 -translate-y-1/2 rounded-full bg-[#3b3415]/60" />
                  {seccion.nombre}
                  <span aria-hidden className="absolute right-1.5 top-1/2 h-1.5 w-1.5 -translate-y-1/2 rounded-full bg-[#3b3415]/60" />
                </span>
                <span className="h-px flex-1" style={{ background: `linear-gradient(270deg, transparent, ${acento}99)` }} />
              </h2>
              <p aria-hidden className="-mt-4 mb-5 text-center text-[10px] tracking-[0.4em] tabular-nums" style={{ color: `${acento}aa` }}>
                − {(i + 1) * 10} m
              </p>

              {conFoto.length > 0 && (
                <ul className="grid gap-x-8 gap-y-6 @2xl:grid-cols-2 @5xl:grid-cols-3 @5xl:gap-x-10 @5xl:gap-y-8">
                  {conFoto.map((plato) => (
                    <li key={plato.id} className="flex items-center gap-4">
                      <OjoDeBuey plato={plato} acento={acento} className="h-[6.5rem] w-[6.5rem]" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-3">
                          <h3 className="text-[15px] font-semibold uppercase leading-snug tracking-wide">{plato.nombre}</h3>
                          <span className="shrink-0 font-semibold tabular-nums" style={{ color: acento }}>
                            {precio(plato, restaurante)}
                          </span>
                        </div>
                        {plato.descripcion && (
                          <p className="mt-1 line-clamp-4 text-[12.5px] leading-snug" style={{ color: SUAVE }}>
                            {plato.descripcion}
                          </p>
                        )}
                        <div className="mt-1.5 flex items-center justify-between gap-3">
                          <Etiquetas plato={plato} className="opacity-80" />
                          <Agregar plato={plato} className="ml-auto" />
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}

              {sinFoto.length > 0 && (
                <ul className={`grid gap-x-10 gap-y-4 rounded-xl px-4 py-4 @3xl:grid-cols-2 @3xl:px-6 @6xl:grid-cols-3 ${conFoto.length ? "mt-8" : ""}`} style={{ background: "rgba(255,255,255,0.03)", border: `1px solid ${acento}33` }}>
                  {sinFoto.map((plato) => (
                    <li key={plato.id}>
                      <div className="flex items-baseline gap-3">
                        <IconoPlato plato={plato} className="h-6 w-6 self-center" />
                        <h3 className="text-[14px] font-semibold uppercase tracking-wide">{plato.nombre}</h3>
                        <span className="mb-1 flex-1 border-b border-dotted" style={{ borderColor: `${acento}66` }} />
                        <span className="font-semibold tabular-nums" style={{ color: acento }}>
                          {precio(plato, restaurante)}
                        </span>
                      </div>
                      {plato.descripcion && (
                        <p className="mt-0.5 text-[12.5px] leading-snug" style={{ color: SUAVE }}>
                          {plato.descripcion}
                        </p>
                      )}
                      <div className="mt-1 flex items-center justify-between gap-3">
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
        <Olas color={acento} className="mx-auto mt-14 h-3 w-56 opacity-50" />
      </main>
      {pie}
    </div>
  );
}
