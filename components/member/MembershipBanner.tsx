import Link from 'next/link';
import { date } from '@/lib/billing/format';

export function MembershipBanner({ reason, graceUntil, periodEnd, cancelAtEnd }: { reason: string; graceUntil: string | null; periodEnd: string | null; cancelAtEnd: boolean }) {
  if (reason === 'grace_period') return <p className="alert bad">No pudimos cobrar tu última renovación. Conservas el acceso hasta el {date(graceUntil)}. <Link href="/dashboard/membership" style={{ textDecoration: 'underline' }}>Actualiza tu tarjeta</Link> para evitar la interrupción.</p>;
  if (reason === 'past_due' || reason === 'unpaid') return <p className="alert bad">Tu acceso premium está pausado por un pago pendiente. <Link href="/dashboard/membership" style={{ textDecoration: 'underline' }}>Actualiza tu tarjeta</Link> y lo reactivaremos en cuanto Stripe confirme el cobro.</p>;
  if (reason === 'suspended') return <p className="alert bad">Tu acceso premium fue suspendido por un administrador. Escríbenos para revisarlo.</p>;
  if (reason === 'incomplete') return <p className="alert info">Estamos esperando la confirmación de tu pago. Si no se completa, puedes intentarlo de nuevo desde MY MEMBERSHIP.</p>;
  if (cancelAtEnd) return <p className="alert info">Tu membresía no se renovará. Conservas el acceso hasta el {date(periodEnd)}.</p>;
  return null;
}
