import { PlanEditor } from '@/components/admin/PlanEditor';
import { SettingsForm, SyncAllButton } from '@/components/admin/SettingsForms';
import { requireAdmin } from '@/lib/auth';
import type { Plan } from '@/lib/types';

export const metadata = { title: 'Planes y precios' };
export const dynamic = 'force-dynamic';

export default async function PlansPage() {
  const { supabase } = await requireAdmin();
  const [{ data: plans }, { data: settings }] = await Promise.all([
    supabase.from('membership_plans').select('*').order('rank'),
    supabase.from('billing_settings').select('*').eq('id', true).single(),
  ]);
  return (
    <div className="stack">
      <div className="pagehead">
        <div><p className="eyebrow">Catálogo</p><h1>Planes y precios</h1></div>
        <SyncAllButton />
      </div>
      <p className="small muted">Cada cambio se guarda aquí y se sincroniza con el producto y el precio de Stripe. Si cambias un precio, Stripe crea un precio nuevo y archiva el anterior: los clientes actuales conservan lo que contrataron.</p>
      <div className="plans">{((plans ?? []) as Plan[]).map((p) => <PlanEditor key={p.id} plan={p} />)}</div>
      <SettingsForm grace={settings?.grace_period_days ?? 7} trial={settings?.trial_days ?? 0} />
    </div>
  );
}
