import { test } from 'node:test';
import assert from 'node:assert/strict';
import { youtubeEmbedUrl, youtubeId } from '../lib/youtube.ts';

test('youtube: reconoce los formatos comunes de enlace', () => {
  const id = 'dQw4w9WgXcQ';
  for (const s of [
    id,
    `https://www.youtube.com/watch?v=${id}`,
    `https://youtube.com/watch?v=${id}&t=42s&list=PL123`,
    `https://m.youtube.com/watch?v=${id}`,
    `youtube.com/watch?v=${id}`,
    `https://youtu.be/${id}`,
    `https://youtu.be/${id}?si=abc123`,
    `https://www.youtube.com/shorts/${id}`,
    `https://www.youtube.com/embed/${id}`,
    `https://www.youtube.com/live/${id}?feature=share`,
    `  https://youtu.be/${id}  `,
  ]) assert.equal(youtubeId(s), id, s);
});

test('youtube: rechaza lo que no es un video de YouTube', () => {
  for (const s of ['', null, undefined, 'hola', 'https://vimeo.com/123456789',
    'https://youtube.com.evil.com/watch?v=dQw4w9WgXcQ', 'https://www.youtube.com/watch?v=corto',
    'https://www.youtube.com/channel/UC123', 'javascript:alert(1)'])
    assert.equal(youtubeId(s as string), null, String(s));
});

test('youtube: el reproductor usa el dominio sin cookies', () => {
  assert.match(youtubeEmbedUrl('dQw4w9WgXcQ'), /^https:\/\/www\.youtube-nocookie\.com\/embed\/dQw4w9WgXcQ\?/);
});
