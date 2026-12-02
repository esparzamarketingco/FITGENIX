export type Role = 'admin' | 'member';

export type Profile = {
  id: string;
  role: Role;
  first_name: string;
  last_name: string;
  email: string;
  access_suspended: boolean;
  suspended_reason: string;
  created_at: string;
};

export type SubscriptionStatus =
  | 'incomplete' | 'incomplete_expired' | 'trialing' | 'active' | 'past_due' | 'canceled' | 'unpaid' | 'paused';

export type Plan = {
  id: string;
  name: string;
  tagline: string;
  benefits: string[];
  features: string[];
  amount_cents: number;
  currency: string;
  rank: number;
  recommended: boolean;
  active: boolean;
  stripe_product_id: string | null;
  stripe_price_id: string | null;
  synced_at: string | null;
};

export type Subscription = {
  id: string;
  user_id: string;
  stripe_customer_id: string;
  plan_id: string | null;
  stripe_price_id: string | null;
  amount_cents: number | null;
  currency: string;
  status: SubscriptionStatus;
  cancel_at_period_end: boolean;
  cancel_at: string | null;
  canceled_at: string | null;
  ended_at: string | null;
  trial_end: string | null;
  started_at: string | null;
  current_period_start: string | null;
  current_period_end: string | null;
  payment_failed_at: string | null;
  grace_until: string | null;
  pm_brand: string | null;
  pm_last4: string | null;
  pm_exp_month: number | null;
  pm_exp_year: number | null;
};

export type Membership = {
  plan_id: string | null;
  plan_rank: number | null;
  features: string[];
  /** Estado de Stripe, o 'manual' (pago fuera de la app vigente) / 'expired' (pago manual vencido). */
  status: SubscriptionStatus | 'manual' | 'expired' | null;
  has_access: boolean;
  reason: string;
  subscription_id: string | null;
  current_period_end: string | null;
  grace_until: string | null;
  cancel_at_period_end: boolean;
};

export type Invoice = {
  id: string;
  number: string | null;
  status: string | null;
  total: number;
  tax: number;
  amount_paid: number;
  currency: string;
  hosted_invoice_url: string | null;
  invoice_pdf: string | null;
  period_start: string | null;
  period_end: string | null;
  paid_at: string | null;
  stripe_created_at: string;
};

export type Payment = {
  id: string;
  status: 'succeeded' | 'pending' | 'failed';
  amount: number;
  amount_refunded: number;
  fee: number;
  currency: string;
  failure_message: string | null;
  pm_brand: string | null;
  pm_last4: string | null;
  stripe_created_at: string;
};

export type ManualMembership = {
  id: string;
  user_id: string;
  plan_id: string;
  method: 'zelle' | 'cash' | 'other' | 'courtesy';
  reference: string;
  amount_cents: number;
  months: number;
  starts_at: string;
  ends_at: string;
  request_id: string | null;
  created_at: string;
  revoked_at: string | null;
  revoke_reason: string;
};

export type ManualRequest = {
  id: string;
  user_id: string;
  plan_id: string;
  amount_cents: number;
  method: 'zelle' | 'other';
  reference: string;
  status: 'pending' | 'approved' | 'rejected' | 'canceled';
  review_note: string;
  reviewed_at: string | null;
  created_at: string;
};

export const METHOD_LABEL: Record<string, string> = { zelle: 'Zelle', cash: 'Efectivo', other: 'Otro medio', courtesy: 'Cortesía (sin cobro)' };

export function fullName(p: Pick<Profile, 'first_name' | 'last_name'>) {
  return `${p.first_name} ${p.last_name}`.trim() || 'Sin nombre';
}

export type Exercise = {
  id: string; name: string; muscle_group: string; equipment: string; level: 'principiante' | 'intermedio' | 'avanzado';
  instructions: string; position: number; active: boolean; created_at: string; updated_at: string;
};
export const MUSCLE_GROUPS: { key: string; label: string }[] = [
  { key: 'pecho', label: 'Pecho' }, { key: 'espalda', label: 'Espalda' }, { key: 'hombros', label: 'Hombros' },
  { key: 'biceps', label: 'Bíceps' }, { key: 'triceps', label: 'Tríceps' }, { key: 'brazos', label: 'Brazos' },
  { key: 'piernas', label: 'Piernas' }, { key: 'cuadriceps', label: 'Cuádriceps' }, { key: 'femoral', label: 'Femoral' },
  { key: 'gluteos', label: 'Glúteos' }, { key: 'pantorrillas', label: 'Pantorrillas' }, { key: 'core', label: 'Core' },
  { key: 'cardio', label: 'Cardio' }, { key: 'movilidad', label: 'Movilidad' }, { key: 'cuerpo_completo', label: 'Cuerpo completo' },
];
export const LEVEL_LABEL: Record<string, string> = { principiante: 'Principiante', intermedio: 'Intermedio', avanzado: 'Avanzado' };
export function muscleLabel(key: string) { return MUSCLE_GROUPS.find((g) => g.key === key)?.label ?? key; }

// ---------- Planes del coach ----------
export const FOOD_CATEGORIES = ['Proteínas', 'Lácteos', 'Carbohidratos', 'Grasas saludables', 'Legumbres', 'Verduras y fibra', 'Frutas', 'Proteína en polvo', 'Suplementos'] as const;
export const CARDIO_TYPES = ['Caminadora', 'Bicicleta estática', 'Elíptica', 'Escaladora', 'Caminata al aire libre', 'Correr', 'Saltar la cuerda', 'Bicicleta exterior'] as const;
export const INTENSITIES = ['Baja', 'Moderada', 'Alta', 'Intervalos'] as const;

export type Food = {
  id: string; name: string; category: string;
  kcal: number; protein: number; carbs: number; fat: number; fiber: number;
  unit_grams: number | null; unit_label: string | null; icon: string | null;
};

export type MealItemDraft = { food_id: string; quantity: number; comment: string };
export type MealDraft = { name: string; time: string; comment: string; items: MealItemDraft[] };
export type RoutineExerciseDraft = { exercise_id: string; sets: number; reps: string; suggested_weight: string; rest: string; comment: string };
export type CardioDraft = { cardio_type: string; duration_min: number; intensity: string; comment: string };
export type RoutineDayDraft = { day_number: number; name: string; comment: string; exercises: RoutineExerciseDraft[]; cardio: CardioDraft | null };
