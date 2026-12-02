// Imagen 3D del alimento (ilustraciones Fluent Emoji de Microsoft, MIT) sobre una base de vidrio.
import { food3dSrc, foodEmoji } from '@/lib/food3d';

export function Food3D({ food, size = 44 }: { food: { name: string; icon?: string | null; category: string }; size?: number }) {
  const emoji = foodEmoji(food);
  const src = food3dSrc(emoji);
  return (
    <span className="food3d" style={{ width: size, height: size }} aria-hidden>
      {src
        ? <img src={src} alt="" width={Math.round(size * 0.78)} height={Math.round(size * 0.78)} loading="lazy" decoding="async" />
        : <span style={{ fontSize: Math.round(size * 0.55) }}>{emoji}</span>}
    </span>
  );
}
