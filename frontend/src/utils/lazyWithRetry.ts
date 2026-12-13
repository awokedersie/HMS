import React from 'react';

const RELOAD_KEY = 'akeh_chunk_reload_at';

function isChunkLoadError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err || '');
  return (
    msg.includes('Failed to fetch dynamically imported module') ||
    msg.includes('Importing a module script failed') ||
    msg.includes('Loading chunk') ||
    msg.includes('ChunkLoadError')
  );
}

/**
 * Wraps React.lazy with automatic transient retry and a guarded single page reload
 * if hashed chunks became stale after a fresh deployment or Vite HMR rebuild.
 */
export function lazyWithRetry<T extends React.ComponentType<any>>(
  factory: () => Promise<{ default: T }>
): React.LazyExoticComponent<T> {
  return React.lazy(async () => {
    try {
      const mod = await factory();
      if (typeof window !== 'undefined') {
        sessionStorage.removeItem(RELOAD_KEY);
      }
      return mod;
    } catch (firstErr) {
      // Short retry for transient Vite dev transform or brief network glitch
      await new Promise((resolve) => setTimeout(resolve, 250));
      try {
        const retryMod = await factory();
        if (typeof window !== 'undefined') {
          sessionStorage.removeItem(RELOAD_KEY);
        }
        return retryMod;
      } catch (secondErr) {
        if (typeof window !== 'undefined' && isChunkLoadError(secondErr)) {
          const lastReload = Number(sessionStorage.getItem(RELOAD_KEY) || '0');
          if (Date.now() - lastReload > 15000) {
            sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
            window.location.reload();
            return new Promise<never>(() => {});
          }
        }
        throw secondErr;
      }
    }
  });
}

export default lazyWithRetry;
