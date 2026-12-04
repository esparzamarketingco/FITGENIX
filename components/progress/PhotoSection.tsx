'use client';
import { useMemo, useRef, useState, useTransition } from 'react';
import { deletePhoto, uploadPhoto, type ActionResult } from '@/app/dashboard/progreso/actions';
import { POSES, shortDate, type Pose, type ProgressPhoto } from '@/lib/progress';
import { DeleteButton } from './BodySection';

/** Reduce la foto en el teléfono antes de subirla (lado mayor 1600 px, JPG) para que suba rápido y pese poco. */
async function shrink(file: File): Promise<Blob> {
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bmp.width * k); canvas.height = Math.round(bmp.height * k);
    canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    bmp.close();
    const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/jpeg', 0.86));
    if (blob) return blob;
  } catch { /* formato que el navegador no puede leer: se manda tal cual y el servidor decide */ }
  return file;
}

export function PhotoSection({ photos, canUpload, today, readOnly }: { photos: ProgressPhoto[]; canUpload: boolean; today: string | null; readOnly: boolean }) {
  const dates = useMemo(() => [...new Set(photos.map((p) => p.taken_on))].sort(), [photos]);
  const [before, setBefore] = useState<string>('');
  const [after, setAfter] = useState<string>('');
  const [pose, setPose] = useState<Pose>('frente');
  const b = dates.includes(before) ? before : dates[0];
  const a = dates.includes(after) ? after : dates[dates.length - 1];
  const find = (d: string | undefined, p: Pose) => photos.find((x) => x.taken_on === d && x.pose === p);

  return (
    <section className="stack" aria-labelledby="photos-h">
      <div className="card stack">
        <div className="card-head" style={{ marginBottom: 0 }}>
          <div><p className="eyebrow">Fotos de progreso</p><h2 id="photos-h" style={{ marginTop: 4 }}>{dates.length > 1 ? 'Antes y después' : 'Tus fotos'}</h2></div>
          <span className="tiny muted">🔒 Solo {readOnly ? 'el cliente y tú' : 'tú y tu coach'} pueden verlas</span>
        </div>

        {dates.length > 1 && (
          <>
            <div className="row" style={{ gap: 10 }}>
              <label className="field grow" style={{ minWidth: 130 }}>Antes
                <select className="input sm" value={b} onChange={(e) => setBefore(e.target.value)}>{dates.map((d) => <option key={d} value={d}>{shortDate(d, true)}</option>)}</select>
              </label>
              <label className="field grow" style={{ minWidth: 130 }}>Después
                <select className="input sm" value={a} onChange={(e) => setAfter(e.target.value)}>{dates.map((d) => <option key={d} value={d}>{shortDate(d, true)}</option>)}</select>
              </label>
            </div>
            <div className="row" style={{ gap: 6 }} role="group" aria-label="Pose">
              {POSES.map((p) => <button key={p.key} type="button" className="chip" aria-pressed={pose === p.key} onClick={() => setPose(p.key)}>{p.label}</button>)}
            </div>
            <div className="compare">
              {[{ d: b, t: 'Antes' }, { d: a, t: 'Después' }].map(({ d, t }) => {
                const ph = find(d, pose);
                return (
                  <figure key={t} className="ph">
                    {ph?.url ? <img src={ph.url} alt={`${t}: ${pose}, ${shortDate(d!, true)}`} /> : <div className="ph-empty">Sin foto de {POSES.find((x) => x.key === pose)!.label.toLowerCase()} ese día</div>}
                    <figcaption><b>{t}</b> · {shortDate(d!, true)}</figcaption>
                  </figure>
                );
              })}
            </div>
          </>
        )}

        {!photos.length && <div className="empty">{readOnly ? 'Este cliente aún no sube fotos.' : 'Aún no tienes fotos. Toma una de frente, de lado y de espalda cada mes, con la misma luz y la misma ropa.'}</div>}
      </div>

      {!readOnly && (canUpload ? <Uploader today={today} /> : (
        <div className="card lime"><p className="small">Las fotos de progreso vienen en los planes <b>PRO</b> y <b>ELITE</b>.{photos.length ? ' Tus fotos se conservan.' : ''}</p></div>
      ))}

      {dates.length > 0 && (
        <div className="card stack">
          <h3>Todas las fotos</h3>
          {[...dates].reverse().map((d) => (
            <div key={d} className="stack-sm">
              <p className="small muted">{shortDate(d, true)}</p>
              <div className="ph-row">
                {POSES.map((p) => {
                  const ph = find(d, p.key);
                  if (!ph) return null;
                  return (
                    <figure key={p.key} className="ph sm">
                      {ph.url ? <a href={ph.url} target="_blank" rel="noreferrer"><img src={ph.url} alt={`${p.label}, ${shortDate(d, true)}`} loading="lazy" /></a> : <div className="ph-empty">No disponible</div>}
                      <figcaption className="row between" style={{ flexWrap: 'nowrap' }}>{p.label}{!readOnly && <DeleteButton onDelete={() => deletePhoto(ph.id)} label="✕" />}</figcaption>
                    </figure>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function Uploader({ today }: { today: string | null }) {
  const input = useRef<HTMLInputElement>(null);
  const [pose, setPose] = useState<Pose>('frente');
  const [date, setDate] = useState('');
  const [preview, setPreview] = useState<string | null>(null);
  const [state, setState] = useState<ActionResult | null>(null);
  const [pending, start] = useTransition();

  function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    setState(null);
    setPreview((old) => { if (old) URL.revokeObjectURL(old); return f ? URL.createObjectURL(f) : null; });
  }
  function submit(e: React.FormEvent) {
    e.preventDefault();
    const f = input.current?.files?.[0];
    if (!f) { setState({ ok: false, error: 'Elige una foto.' }); return; }
    start(async () => {
      const blob = await shrink(f);
      const fd = new FormData();
      fd.set('photo', blob instanceof File ? blob : new File([blob], 'foto.jpg', { type: blob.type || 'image/jpeg' }));
      fd.set('pose', pose);
      fd.set('taken_on', date || today || '');
      const r = await uploadPhoto(null, fd);
      setState(r);
      if (r.ok) {
        if (input.current) input.current.value = '';
        setPreview((old) => { if (old) URL.revokeObjectURL(old); return null; });
        setPose(POSES[(POSES.findIndex((p) => p.key === pose) + 1) % POSES.length].key);
      }
    });
  }

  return (
    <form className="card stack" onSubmit={submit}>
      <h3>Subir foto</h3>
      <div className="row" style={{ gap: 6 }} role="group" aria-label="Pose">
        {POSES.map((p) => <button key={p.key} type="button" className="chip" aria-pressed={pose === p.key} onClick={() => setPose(p.key)}>{p.label}</button>)}
      </div>
      <div className="grid g2">
        <label className="field">Foto<input ref={input} className="input file" type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" onChange={pick} /></label>
        <label className="field">Fecha<input className="input" type="date" value={date || today || ''} max={today ?? undefined} onChange={(e) => setDate(e.target.value)} required /></label>
      </div>
      {preview && <img src={preview} alt="Vista previa" className="ph-preview" />}
      {state && !state.ok && <p className="alert bad" role="alert">{state.error}</p>}
      {state?.ok && <p className="alert ok" role="status">{state.message}</p>}
      <div className="row"><button className="btn primary" disabled={pending || !today}>{pending ? 'Subiendo…' : `Subir foto de ${POSES.find((p) => p.key === pose)!.label.toLowerCase()}`}</button></div>
    </form>
  );
}
