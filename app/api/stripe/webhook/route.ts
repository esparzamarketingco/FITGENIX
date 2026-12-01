import { NextResponse } from 'next/server';
import { getStripe, stripeIsLive } from '@/lib/stripe';
import { createAdminClient } from '@/lib/supabase/admin';
import { claimEvent, finishEvent, processEvent } from '@/lib/billing/webhook';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Único punto que concede o retira acceso premium: eventos firmados por Stripe.
export async function POST(request: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) return NextResponse.json({ error: 'Webhook no configurado' }, { status: 500 });
  const signature = request.headers.get('stripe-signature');
  if (!signature) return NextResponse.json({ error: 'Falta la firma' }, { status: 400 });

  const stripe = getStripe();
  const raw = await request.text(); // cuerpo sin modificar: la firma se calcula sobre estos bytes
  let event;
  try {
    event = stripe.webhooks.constructEvent(raw, signature, secret, 300);
  } catch {
    return NextResponse.json({ error: 'Firma inválida' }, { status: 400 });
  }
  // Un evento de modo prueba nunca debe tocar producción, ni al revés.
  if (event.livemode !== stripeIsLive()) {
    return NextResponse.json({ error: 'Modo (test/live) no coincide' }, { status: 400 });
  }

  const db = createAdminClient();
  let claim;
  try {
    claim = await claimEvent(db, event);
  } catch (e) {
    console.error(`[stripe] no se pudo registrar ${event.id}:`, e instanceof Error ? e.message : e);
    return NextResponse.json({ error: 'Error al registrar el evento' }, { status: 500 }); // Stripe reintenta
  }
  if (claim === 'duplicate') return NextResponse.json({ received: true, duplicate: true });
  if (claim === 'in_progress') return NextResponse.json({ error: 'En proceso' }, { status: 409 });

  try {
    const result = await processEvent(db, stripe, event);
    await finishEvent(db, event.id, result);
    return NextResponse.json({ received: true, result });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error(`[stripe] ${event.type} ${event.id} falló:`, msg);
    await finishEvent(db, event.id, 'failed', msg);
    // 500 => Stripe reintenta automáticamente con backoff.
    return NextResponse.json({ error: 'Error al procesar' }, { status: 500 });
  }
}
