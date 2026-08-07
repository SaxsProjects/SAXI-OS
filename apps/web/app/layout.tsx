import './globals.css';
import type { ReactNode } from 'react';

export const metadata = {
  title: 'SAXI OS',
  description: 'SAXS Projects — AI-powered business operating system',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
