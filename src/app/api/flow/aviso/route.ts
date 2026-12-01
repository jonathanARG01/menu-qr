import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { sincronizarTodas } from "@/lib/flow";

export const runtime = "nodejs";

// Flow avisa aquí (urlCallback de cada plan) cuando se paga un cobro de una suscripción. No se confía en lo que
// trae el aviso: se vuelven a leer en Flow las suscripciones activas y se anota lo que digan. Siempre responde 200
// para que Flow no reintente sin fin; si algo falla, el cron diario lo vuelve a revisar.
export async function POST() {
  const admin = createAdminClient();
  if (admin) await sincronizarTodas(admin).catch((e) => console.error("Flow aviso", e));
  return NextResponse.json({ ok: true });
}

export async function GET() {
  return NextResponse.json({ ok: true });
}
