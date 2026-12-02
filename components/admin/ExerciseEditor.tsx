'use client';
import { useActionState } from 'react';
import { deleteExercise, saveExercise } from '@/app/admin/actions';
import { FormMessage, SubmitButton, type FormState } from '@/components/ui';
import { LEVEL_LABEL, MUSCLE_GROUPS, type Exercise } from '@/lib/types';
import { youtubeWatchUrl } from '@/lib/youtube';

/** Formulario para crear (sin `exercise`) o editar un ejercicio. El admin pega el enlace de YouTube tal cual. */
export function ExerciseForm({ exercise }: { exercise?: Exercise }) {
  const [state, action] = useActionState<FormState, FormData>(saveExercise.bind(null, exercise?.id ?? null), null);
  return (
    <form action={action} className="stack-sm">
      <div className="grid g2">
        <label className="field">Nombre<input className="input" name="name" defaultValue={exercise?.name} maxLength={80} required /></label>
        <label className="field">Enlace de YouTube
          <input className="input" name="youtube" defaultValue={exercise?.youtube_id ? youtubeWatchUrl(exercise.youtube_id) : ''} placeholder="https://youtu.be/…" inputMode="url" />
        </label>
        <label className="field">Grupo muscular
          <select className="input" name="muscle_group" defaultValue={exercise?.muscle_group ?? 'pecho'}>
            {MUSCLE_GROUPS.map((g) => <option key={g.key} value={g.key}>{g.label}</option>)}
          </select>
        </label>
        <label className="field">Nivel
          <select className="input" name="level" defaultValue={exercise?.level ?? 'principiante'}>
            {Object.entries(LEVEL_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
        <label className="field">Equipo<input className="input" name="equipment" defaultValue={exercise?.equipment} maxLength={60} placeholder="Mancuernas, barra, peso corporal…" /></label>
        <label className="field">Orden<input className="input" name="position" type="number" min={0} max={9999} step={1} defaultValue={exercise?.position ?? 0} /></label>
      </div>
      <label className="field">Indicaciones (puntos clave de la técnica)<textarea className="input" name="instructions" rows={3} maxLength={1500} defaultValue={exercise?.instructions} /></label>
      <label className="check"><input type="checkbox" name="active" defaultChecked={exercise?.active ?? true} />Visible para los miembros</label>
      <FormMessage state={state} />
      <div className="row"><SubmitButton pendingText="Guardando…">{exercise ? 'Guardar cambios' : 'Agregar ejercicio'}</SubmitButton></div>
    </form>
  );
}

export function DeleteExercise({ id, name }: { id: string; name: string }) {
  const [state, action] = useActionState<FormState, FormData>(deleteExercise.bind(null, id), null);
  return (
    <form action={action} className="row" onSubmit={(e) => { if (!confirm(`¿Eliminar "${name}"? Esta acción no se puede deshacer. Si solo quieres esconderlo, desmarca "Visible para los miembros".`)) e.preventDefault(); }}>
      <FormMessage state={state} />
      <SubmitButton className="btn sm danger" pendingText="Eliminando…">Eliminar ejercicio</SubmitButton>
    </form>
  );
}
