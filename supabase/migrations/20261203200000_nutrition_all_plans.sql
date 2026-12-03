-- El plan alimenticio va incluido en todos los planes (decisión de Victor, 3 dic 2026).
-- STARTER gana la función 'nutrition' y lo dice en sus beneficios. PRO y ELITE ya la tenían.
update public.membership_plans
set features = array_append(features, 'nutrition')
where id = 'starter' and not ('nutrition' = any(features));

update public.membership_plans
set benefits = array['Rutinas de entrenamiento personalizadas', 'Plan alimenticio personalizado', 'Registro de peso y progreso', 'Biblioteca de ejercicios']
where id = 'starter' and not ('Plan alimenticio personalizado' = any(benefits));
