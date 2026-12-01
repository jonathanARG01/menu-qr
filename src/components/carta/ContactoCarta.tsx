"use client";

import type { Restaurante } from "@/lib/types";
import { useCarta } from "./contexto";

type Datos = { titulo?: string; direccion: string; horario: string; telefono: string; correo: string; whatsapp: string };

const mapa = (direccion: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(direccion)}`;

// Información de contacto al final de la carta: dirección (con enlace a Google Maps), horario, WhatsApp, teléfono y correo.
// Sale de Panel > Marca; si el local tiene sucursales, cada una usa su dirección, horario y WhatsApp.
// Toma el color del texto de cada diseño.
export function ContactoCarta({ restaurante }: { restaurante: Restaurante }) {
  const { ajustes, sucursales, sucursal, t } = useCarta();
  const c = ajustes.contacto;
  const general: Datos = { ...c, whatsapp: restaurante.whatsapp ?? "" };
  const desde = (s: (typeof sucursales)[number]): Datos => ({
    titulo: sucursales.length > 1 ? s.nombre : undefined,
    direccion: s.direccion || c.direccion,
    horario: s.horario || c.horario,
    telefono: c.telefono,
    correo: c.correo,
    whatsapp: s.whatsapp || general.whatsapp,
  });
  const activas = sucursales.filter((s) => s.activa !== false);
  const bloques: Datos[] = sucursal ? [desde(sucursal)] : activas.length ? activas.map(desde) : [general];
  const conDatos = bloques.filter((b) => b.direccion || b.horario || b.telefono || b.correo || b.whatsapp);
  if (conDatos.length === 0) return null;

  return (
    <section aria-label={t("contacto")} className="relative mx-auto max-w-2xl px-6 pt-12 text-center">
      <p className="text-xs font-semibold uppercase tracking-[0.2em] opacity-70">{t("contacto")}</p>
      <div className={`mt-4 grid gap-6 ${conDatos.length > 1 ? "@xl:grid-cols-2" : ""}`}>
        {conDatos.map((b, i) => (
          <div key={i} className="space-y-2 text-sm leading-relaxed">
            {b.titulo && <p className="font-semibold">{b.titulo}</p>}
            {b.direccion && (
              <p>
                <span aria-hidden>📍 </span>
                {b.direccion}
                <br />
                <a
                  href={mapa(b.direccion)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs font-semibold underline underline-offset-4 opacity-80 hover:opacity-100"
                >
                  {t("comoLlegar")}
                </a>
              </p>
            )}
            {b.horario && (
              <p className="whitespace-pre-line opacity-85">
                <span aria-hidden>🕒 </span>
                {b.horario}
              </p>
            )}
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              {b.whatsapp && (
                <a
                  href={`https://wa.me/${b.whatsapp.replace(/\D/g, "")}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-full px-4 py-2 text-xs font-semibold ring-1 ring-current/40 transition hover:ring-current/80"
                >
                  💬 {t("escribenos")}
                </a>
              )}
              {b.telefono && (
                <a
                  href={`tel:${b.telefono.replace(/[^\d+]/g, "")}`}
                  className="rounded-full px-4 py-2 text-xs font-semibold ring-1 ring-current/40 transition hover:ring-current/80"
                >
                  📞 {t("llamar")} {b.telefono}
                </a>
              )}
              {b.correo && (
                <a
                  href={`mailto:${b.correo}`}
                  className="rounded-full px-4 py-2 text-xs font-semibold ring-1 ring-current/40 transition hover:ring-current/80"
                >
                  ✉️ {b.correo}
                </a>
              )}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
