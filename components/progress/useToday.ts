'use client';
import { useEffect, useState } from 'react';
import { localISO } from '@/lib/progress';

/** Fecha de hoy en el aparato de quien mira (después de montar, para no chocar con el render del servidor). */
export function useToday() {
  const [today, setToday] = useState<string | null>(null);
  useEffect(() => setToday(localISO()), []);
  return today;
}
