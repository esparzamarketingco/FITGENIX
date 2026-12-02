// Alimentos con ilustración 3D en public/food3d (Fluent Emoji de Microsoft, licencia MIT). Clave: código del emoji en hexadecimal.
export const FOOD_3D = new Set([
  '1f330', '1f331', '1f334', '1f335', '1f33b', '1f33d', '1f33e', '1f33f', '1f344', '1f345', '1f347', '1f348',
  '1f349', '1f34a', '1f34c', '1f34d', '1f34e', '1f350', '1f351', '1f353', '1f357', '1f358', '1f35a', '1f35d',
  '1f35e', '1f360', '1f363', '1f364', '1f36b', '1f36f', '1f373', '1f37d', '1f383', '1f41f', '1f48a', '1f4a7',
  '1f4aa', '1f525', '1f951', '1f952', '1f953', '1f954', '1f955', '1f957', '1f95a', '1f95b', '1f95c', '1f95d',
  '1f963', '1f964', '1f965', '1f966', '1f969', '1f96c', '1f96d', '1f983', '1f9c0', '1f9c5', '1f9c8', '1f9ea',
  '1fad0', '1fad1', '1fad2', '1fad3', '1fad8', '1fadb', '2600', '2615', '26a1', '2728',
]);

const BY_CATEGORY: Record<string, string> = {
  'Proteínas': '🍗', 'Lácteos': '🥛', 'Carbohidratos': '🍚', 'Grasas saludables': '🥑', 'Legumbres': '🫘',
  'Verduras y fibra': '🥦', 'Frutas': '🍎', 'Proteína en polvo': '🥤', 'Suplementos': '💊',
};

/** Emoji del alimento: el suyo o el de su categoría. */
export function foodEmoji(food: { icon?: string | null; category: string }) {
  return food.icon || BY_CATEGORY[food.category] || '🍽️';
}

/** Ruta de la ilustración 3D del emoji, o null si no hay. */
export function food3dSrc(emoji: string): string | null {
  const cp = [...emoji.replace(/️/g, '')];
  if (cp.length !== 1) return null;
  const hex = cp[0].codePointAt(0)!.toString(16);
  return FOOD_3D.has(hex) ? `/food3d/${hex}.webp` : null;
}
