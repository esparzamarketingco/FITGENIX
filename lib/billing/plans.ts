// Funcionalidades que un plan puede incluir. El administrador elige cuáles da cada plan;
// la base de datos (has_feature / membership_for) es la que decide el acceso.
export const FEATURES = [
  { key: 'workouts', label: 'Rutinas de entrenamiento' },
  { key: 'progress', label: 'Registro de progreso' },
  { key: 'nutrition', label: 'Plan de nutrición' },
  { key: 'progress_photos', label: 'Fotos de progreso' },
  { key: 'coaching', label: 'Seguimiento 1:1' },
  { key: 'priority_support', label: 'Soporte prioritario' },
] as const;
export type FeatureKey = (typeof FEATURES)[number]['key'];
export const FEATURE_KEYS: readonly string[] = FEATURES.map((f) => f.key);
export function featureLabel(key: string) {
  return FEATURES.find((f) => f.key === key)?.label ?? key;
}
