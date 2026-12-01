import Link from "next/link";
import { requerirRestaurante } from "@/lib/panel";
import { SECCIONES, type Modulo, type Seccion } from "@/lib/salon";
import { Icono } from "@/components/Icono";
import { PERIODOS, PLANES } from "@/components/inicio/datos";
import {
  NOMBRE_PLAN,
  PAGA_CADA,
  cicloDe,
  PLAN_DE_PRUEBA,
  PLAN_PEDIDOS_WHATSAPP,
  enlaceContratar,
  estadoPrueba,
  planDeModulo,
  planDeSeccion,
  type PlanPago,
} from "@/lib/planes";
import { formatoPrecio } from "@/lib/utils";
import { EnlaceAvisado } from "@/components/EnlaceAvisado";
import { NOMBRE_SELLOS, PRECIO_SELLOS, sellosContratado } from "@/lib/sellos/tipos";
import { createAdminClient } from "@/lib/supabase/admin";
import { FLOW_MODO, flowConfigurado, periodoDisponible, precioPeriodo, sincronizar, type FilaSuscripcion } from "@/lib/flow";
import { CancelarTarjeta, ContratarTarjeta } from "./PagoTarjeta";

export const metadata = { title: "Tu plan · Platovi" };
export const dynamic = "force-dynamic";

const NOMBRE_MODULO: Record<Modulo, string> = {
  salon: "Salón y mesas",
  llevar: "Para llevar y delivery",
  cocina: "Pantalla de cocina",
  cobros: "Cobros y caja",
  pedidos_mesa: "Pedidos desde la mesa",
  reservas: "Reservas y lista de espera",
  clientes: "Clientes frecuentes",
  estadisticas: "Estadísticas",
  sucursales: "Sucursales",
  equipo: "Equipo",
};

// Qué pidió ver: una sección (?s=salon), un módulo de Personalizar (?m=cocina) o los pedidos por WhatsApp (?s=pedidos).
function pedido(s?: string, m?: string): { nombre: string; plan: PlanPago } | null {
  if (s === "pedidos") return { nombre: "Pedidos por WhatsApp", plan: PLAN_PEDIDOS_WHATSAPP };
  const seccion = SECCIONES.find((x) => x.id === s);
  if (seccion) return { nombre: seccion.texto, plan: planDeSeccion(seccion.id as Seccion) };
  if (m && m in NOMBRE_MODULO) return { nombre: NOMBRE_MODULO[m as Modulo], plan: planDeModulo(m as Modulo) };
  return null;
}

const fecha = (d: Date | string) => new Date(d).toLocaleDateString("es-CL", { day: "numeric", month: "long", year: "numeric" });

// Mensajes al volver de Flow (?flow=...).
const AVISO_FLOW: Record<string, { ok: boolean; texto: string }> = {
  ok: { ok: true, texto: "¡Listo! Tu tarjeta quedó registrada y el pago automático está activo." },
  "tarjeta-rechazada": { ok: false, texto: "Flow no pudo registrar tu tarjeta. Prueba de nuevo o con otra tarjeta." },
  "ya-suscrito": {
    ok: false,
    texto: "Ya pagas con tarjeta. Para cambiar de plan escríbenos y lo hacemos sin cobrarte dos veces.",
  },
  "sin-configurar": { ok: false, texto: "El pago con tarjeta todavía no está disponible. Escríbenos y te ayudamos." },
  "sin-correo": { ok: false, texto: "Tu cuenta no tiene correo, y Flow lo necesita para registrarte." },
  permiso: { ok: false, texto: "Solo el administrador del restaurante puede contratar el plan." },
  error: { ok: false, texto: "No se pudo completar el pago con tarjeta. Prueba de nuevo en unos minutos." },
};

const ESTADO_SUSCRIPCION: Record<string, string> = {
  pendiente: "Esperando el primer cobro",
  activa: "Al día",
  morosa: "Cobro pendiente: Flow lo reintentará",
  cancelada: "Cancelado",
};

export default async function PaginaPlan({ searchParams }: { searchParams: Promise<{ s?: string; m?: string; flow?: string }> }) {
  const { restaurante, supabase, admin: esAdmin, esSuperadmin } = await requerirRestaurante();
  const { s, m, flow } = await searchParams;
  const avisoFlow = flow ? AVISO_FLOW[flow] : undefined;

  // Pago con tarjeta (Flow): se lee lo que dice Flow cada vez que se abre esta página.
  const { data: filaFlow } = await supabase
    .from("flow_suscripciones")
    .select("*")
    .eq("restaurante_id", restaurante.id)
    .maybeSingle()
    .then(
      (r) => r,
      () => ({ data: null }),
    );
  let suscripcion = (filaFlow as FilaSuscripcion | null) ?? null;
  if (suscripcion?.subscription_id && suscripcion.modo === FLOW_MODO && flowConfigurado()) {
    const db = createAdminClient();
    if (db) suscripcion = await sincronizar(db, suscripcion).catch(() => suscripcion);
  }
  const conTarjeta = !!suscripcion?.subscription_id && suscripcion.modo === FLOW_MODO && suscripcion.estado !== "cancelada";
  const precios = PLANES.flatMap((p) =>
    PERIODOS.filter((c) => periodoDisponible(p.id, c.id)).map((c) => ({
      plan: p.id,
      nombre: p.nombre,
      ciclo: c.id,
      ...precioPeriodo(p.id, c.id),
    })),
  );
  const quiere = pedido(s, m);
  // Abrió algo que su plan no tiene: queda en la campanita de /admin (buen momento para ofrecerle el plan).
  if (quiere && quiere.plan !== restaurante.plan) {
    await supabase
      .rpc("registrar_notificacion_admin", {
        p_restaurante: restaurante.id,
        p_tipo: "interes",
        p_detalle: `Abrió «${quiere.nombre}» (plan ${NOMBRE_PLAN[quiere.plan]}; tiene ${NOMBRE_PLAN[restaurante.plan]})`,
      })
      .then(
        () => null,
        () => null,
      );
  }
  const prueba = estadoPrueba(restaurante);
  const enPrueba = restaurante.plan === "free";

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold">Tu plan</h1>
        <p className="text-sm text-suave">Lo que incluye tu plan y lo que suma cada uno.</p>
      </div>

      {quiere && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-amber-900">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-100">
            <Icono nombre="candado" className="h-5 w-5" />
          </span>
          <div>
            <p className="font-semibold">
              {quiere.nombre} está disponible en el plan {NOMBRE_PLAN[quiere.plan]}
            </p>
            <p className="text-sm opacity-80">
              Tu plan actual es {NOMBRE_PLAN[restaurante.plan]}. Al cambiar de plan se activa al instante, con todo lo que ya
              tenías configurado.
            </p>
          </div>
        </div>
      )}

      <section className="tarjeta flex flex-wrap items-center gap-4 p-5">
        <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-marca-claro text-marca-tinta">
          <Icono nombre={enPrueba ? "reloj" : "estrella"} className="h-6 w-6" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs uppercase tracking-wide text-suave">Plan actual</p>
          <p className="text-lg font-semibold">{NOMBRE_PLAN[restaurante.plan]}</p>
          {enPrueba && prueba && (
            <p className="text-sm text-suave">
              {prueba.vencida
                ? "Tu prueba terminó y tu carta está pausada."
                : `Te ${prueba.quedan === 1 ? "queda 1 día" : `quedan ${prueba.quedan} días`} · termina el ${fecha(prueba.fin)}.`}{" "}
              Durante la prueba usas todo lo del plan {NOMBRE_PLAN[PLAN_DE_PRUEBA]}.
            </p>
          )}
          {enPrueba && !prueba && <p className="text-sm text-suave">Usas todo lo del plan {NOMBRE_PLAN[PLAN_DE_PRUEBA]}.</p>}
          {!enPrueba && restaurante.plan_inicio && (
            <p className="text-sm text-suave">Desde el {fecha(`${restaurante.plan_inicio}T12:00:00`)}.</p>
          )}
        </div>
      </section>

      {avisoFlow && (
        <p
          className={`rounded-2xl p-4 text-sm ${avisoFlow.ok ? "bg-emerald-50 text-emerald-900" : "bg-red-50 text-red-800"}`}
          role="status"
        >
          {avisoFlow.texto}
        </p>
      )}

      {conTarjeta && suscripcion && (
        <section className="tarjeta flex flex-wrap items-start gap-4 p-5">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-800">
            <Icono nombre="caja" className="h-6 w-6" />
          </span>
          <div className="min-w-0 flex-1 basis-60 space-y-1">
            <p className="text-xs uppercase tracking-wide text-suave">Pago automático con tarjeta</p>
            <p className="text-lg font-semibold">
              Plan {NOMBRE_PLAN[suscripcion.plan]}, {cicloDe(suscripcion.ciclo).nombre.toLowerCase()}
            </p>
            <p className="text-sm text-suave">
              {ESTADO_SUSCRIPCION[suscripcion.estado] ?? suscripcion.estado}
              {suscripcion.tarjeta ? ` · ${suscripcion.tarjeta}` : ""} ·{" "}
              {formatoPrecio(precioPeriodo(suscripcion.plan, suscripcion.ciclo).total, "CLP")} IVA incluido{" "}
              {PAGA_CADA[suscripcion.ciclo]}
            </p>
            {suscripcion.pagado_hasta && (
              <p className="text-sm text-suave">Pagado hasta el {fecha(`${suscripcion.pagado_hasta}T12:00:00`)}.</p>
            )}
            {suscripcion.cancela_al_fin ? (
              <p className="text-sm text-amber-800">Cancelaste el pago automático: no se te cobrará más.</p>
            ) : (
              (suscripcion.proximo_cobro || suscripcion.inicio) && (
                <p className="text-sm text-suave">
                  Próximo cobro: {fecha(`${suscripcion.proximo_cobro ?? suscripcion.inicio}T12:00:00`)}.
                </p>
              )
            )}
          </div>
          {esAdmin && !suscripcion.cancela_al_fin && <CancelarTarjeta />}
        </section>
      )}

      {/* En modo de prueba de Flow solo lo ves tú (superadmin), para que ningún cliente pague con tarjetas de prueba. */}
      {esAdmin &&
        flowConfigurado() &&
        (FLOW_MODO === "produccion" || esSuperadmin) &&
        (!conTarjeta || suscripcion?.cancela_al_fin) && (
          <ContratarTarjeta
            precios={precios}
            periodos={PERIODOS.map((p) => ({ id: p.id, nombre: p.nombre, descuento: p.descuento }))}
            planActual={restaurante.plan}
            sandbox={FLOW_MODO === "sandbox"}
          />
        )}

      <section className="grid gap-4 md:grid-cols-3">
        {PLANES.map((p) => {
          const actual = p.id === restaurante.plan;
          const destacado = quiere ? p.id === quiere.plan : "destacado" in p && p.destacado;
          const contratar = enlaceContratar(restaurante.nombre, p.nombre);
          return (
            <div
              key={p.id}
              className={`tarjeta flex flex-col p-5 ${destacado ? "ring-2 ring-marca-claro" : ""} ${actual ? "ring-2 ring-marca" : ""}`}
            >
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="text-lg font-semibold">{p.nombre}</h2>
                {actual && <span className="rounded-full bg-marca px-2 py-0.5 text-xs font-semibold text-white">Tu plan</span>}
              </div>
              <p className="mt-1 text-sm text-suave">{p.para}</p>
              <p className="mt-3 text-2xl font-semibold tabular-nums">
                {formatoPrecio(p.precio, "CLP")}
                <span className="text-sm font-normal text-suave"> /mes + IVA</span>
              </p>
              <ul className="mt-3 flex-1 space-y-1.5 text-sm">
                {p.incluye.map((i) => (
                  <li key={i} className="flex gap-2">
                    <Icono nombre="check" className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    {i}
                  </li>
                ))}
              </ul>
              {!actual &&
                (contratar ? (
                  <EnlaceAvisado
                    href={contratar}
                    target="_blank"
                    restaurante={restaurante.id}
                    tipo="plan"
                    detalle={`Tocó «Quiero el plan ${p.nombre}» (tiene ${NOMBRE_PLAN[restaurante.plan]})`}
                    className={`mt-4 ${destacado ? "boton" : "boton-secundario"}`}
                  >
                    Quiero el plan {p.nombre}
                  </EnlaceAvisado>
                ) : (
                  <p className="mt-4 text-center text-xs text-suave">Escríbenos para activarlo.</p>
                ))}
            </div>
          );
        })}
      </section>

      <section className="tarjeta flex flex-wrap items-center gap-4 p-5">
        <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-100 text-amber-800">
          <Icono nombre="sellos" className="h-6 w-6" />
        </span>
        <div className="min-w-0 flex-1 basis-60">
          <p className="text-xs uppercase tracking-wide text-suave">Complemento</p>
          <p className="text-lg font-semibold">{NOMBRE_SELLOS}</p>
          <p className="text-sm text-suave">
            {sellosContratado(restaurante)
              ? `Activo${restaurante.complementos?.sellos?.desde ? ` desde el ${fecha(`${restaurante.complementos.sellos.desde}T12:00:00`)}` : ""}. Tus clientes juntan sellos en el celular.`
              : `Tarjeta de sellos en el celular de tus clientes. ${formatoPrecio(
                  restaurante.plan === "grupo" ? PRECIO_SELLOS.grupo : PRECIO_SELLOS.local,
                  "CLP",
                )} + IVA al mes${restaurante.plan === "grupo" ? " para todas tus sucursales" : " por local"}, aparte de tu plan.`}
          </p>
        </div>
        <Link href="/panel/sellos" className={sellosContratado(restaurante) ? "boton-secundario" : "boton"}>
          {sellosContratado(restaurante) ? "Ir a la tarjeta" : "Conocer más"}
        </Link>
      </section>

      <p className="text-center text-sm text-suave">
        ¿Dudas?{" "}
        <Link href="/#precios" className="text-marca hover:underline">
          Mira los planes en detalle
        </Link>
        .
      </p>
    </div>
  );
}
