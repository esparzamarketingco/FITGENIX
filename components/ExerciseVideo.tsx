'use client';
import { useState } from 'react';
import { youtubeEmbedUrl, youtubeThumb, youtubeWatchUrl } from '@/lib/youtube';

/**
 * Video de YouTube que solo se carga al darle play (la página no descarga el reproductor de 13 ejercicios a la vez,
 * y YouTube no recibe nada hasta que la persona decide verlo).
 */
export function ExerciseVideo({ id, title }: { id: string | null; title: string }) {
  const [playing, setPlaying] = useState(false);
  if (!id) {
    return (
      <div className="video video-empty" role="img" aria-label={`Video de ${title} próximamente`}>
        <span className="small muted">Video próximamente</span>
      </div>
    );
  }
  if (playing) {
    return (
      <div className="video">
        <iframe
          src={youtubeEmbedUrl(id)}
          title={`Cómo hacer: ${title}`}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
          loading="lazy"
          referrerPolicy="strict-origin-when-cross-origin"
        />
      </div>
    );
  }
  return (
    <div className="video">
      <button type="button" className="video-play" onClick={() => setPlaying(true)} aria-label={`Ver video: ${title}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={youtubeThumb(id)} alt="" loading="lazy" />
        <span className="video-btn" aria-hidden>
          <svg width="22" height="22" viewBox="0 0 24 24"><path d="M8 5v14l11-7z" fill="currentColor" /></svg>
        </span>
      </button>
      <a className="video-yt tiny" href={youtubeWatchUrl(id)} target="_blank" rel="noopener noreferrer">Abrir en YouTube</a>
    </div>
  );
}
