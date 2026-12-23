'use client';

import 'bootstrap-icons/font/bootstrap-icons.min.css';
import './globals.css';
import { RouteError } from '@/components/ui/RouteError';

/**
 * Last-resort boundary for errors thrown by a root layout. It replaces the whole document, so it renders
 * its own <html> and <body> and cannot export metadata (the React <title> element is used instead).
 */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="en">
      <body className="bg-paper font-sans text-ink antialiased">
        <title>Something went wrong · Emirate08</title>
        <main id="main">
          <RouteError error={error} retry={retry} fullHeight />
        </main>
      </body>
    </html>
  );
}
