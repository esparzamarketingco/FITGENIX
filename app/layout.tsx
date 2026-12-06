import type { Metadata, Viewport } from 'next';
import './globals.css';
import { AuthHashHandler } from '@/components/AuthHashHandler';

export const metadata: Metadata = {
  title: { default: 'FITGENIX', template: '%s · FITGENIX' },
  description: 'Membresías de entrenamiento y nutrición FITGENIX: STARTER, PRO y ELITE.',
  icons: { icon: '/icon.svg' },
};

export const viewport: Viewport = { themeColor: '#05080D', width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-US">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Sora:wght@500;600;700;800&family=IBM+Plex+Mono:wght@500;600&family=Inter:wght@400;500;600;700&display=swap"
        />
      </head>
      <body>
        <AuthHashHandler />
        {children}
      </body>
    </html>
  );
}
