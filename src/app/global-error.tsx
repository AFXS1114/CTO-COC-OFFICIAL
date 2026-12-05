'use client';

import { useEffect } from 'react';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('Unhandled global application error:', error);
  }, [error]);

  return (
    <html lang="en">
      <body className="flex min-h-screen w-full flex-col items-center justify-center bg-background p-4 font-sans text-foreground antialiased">
        <div className="w-full max-w-md rounded-lg border bg-card p-6 text-center shadow-sm">
          <h2 className="text-2xl font-bold">Application Error</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            {error.message || 'An unexpected error occurred. Details have been logged to the console.'}
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <button
              type="button"
              onClick={reset}
              className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90"
            >
              Try Again
            </button>
          </div>
        </div>
      </body>
    </html>
  );
}
