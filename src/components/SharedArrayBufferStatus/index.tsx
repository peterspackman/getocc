import { useEffect, useState } from 'react';

/**
 * The OCC WebAssembly build is compiled with threads, so its memory is a
 * SharedArrayBuffer. Browsers only expose that on cross-origin-isolated pages
 * (COOP/COEP headers), so without it the module cannot load at all.
 */
export interface SharedArrayBufferSupport {
  hasSharedArrayBuffer: boolean;
  isCrossOriginIsolated: boolean;
  hasWorker: boolean;
  isSupported: boolean;
}

export function checkSharedArrayBufferSupport(): SharedArrayBufferSupport {
  const hasSharedArrayBuffer = typeof SharedArrayBuffer !== 'undefined';
  const isCrossOriginIsolated = typeof window !== 'undefined' && window.crossOriginIsolated;
  const hasWorker = typeof Worker !== 'undefined';

  return {
    hasSharedArrayBuffer,
    isCrossOriginIsolated,
    hasWorker,
    isSupported: hasSharedArrayBuffer && isCrossOriginIsolated,
  };
}

/** Null until mounted, so server and first client render agree. */
export function useSharedArrayBufferSupport(): SharedArrayBufferSupport | null {
  const [support, setSupport] = useState<SharedArrayBufferSupport | null>(null);
  useEffect(() => {
    setSupport(checkSharedArrayBufferSupport());
  }, []);
  return support;
}
