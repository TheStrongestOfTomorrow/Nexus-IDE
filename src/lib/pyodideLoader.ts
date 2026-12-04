/**
 * Loads the Pyodide runtime on demand.
 *
 * The runtime is a ~10 MB third-party bundle served from jsDelivr. Loading it
 * from a blocking <script> in index.html made every page view wait on that CDN,
 * which can leave the app blank on slow or filtered networks. Only the Python
 * execution paths need it, so they call this loader instead.
 */

const PYODIDE_URL = 'https://cdn.jsdelivr.net/pyodide/v0.25.0/full/pyodide.js';

interface PyodideGlobal {
  loadPyodide?: () => Promise<any>;
}

let runtimePromise: Promise<any> | null = null;

function injectRuntimeScript(): Promise<void> {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[data-nexus-pyodide]');
    const script = existing ?? document.createElement('script');

    const cleanup = () => {
      script.removeEventListener('load', handleLoad);
      script.removeEventListener('error', handleError);
    };
    const handleLoad = () => {
      cleanup();
      resolve();
    };
    const handleError = () => {
      cleanup();
      reject(new Error('Failed to download the Pyodide runtime'));
    };

    script.addEventListener('load', handleLoad);
    script.addEventListener('error', handleError);

    if (!existing) {
      script.src = PYODIDE_URL;
      script.crossOrigin = 'anonymous';
      script.async = true;
      script.dataset.nexusPyodide = 'true';
      document.head.appendChild(script);
    }
  });
}

export function loadPyodideRuntime(): Promise<any> {
  if (runtimePromise) return runtimePromise;

  runtimePromise = (async () => {
    const scope = window as unknown as PyodideGlobal;
    if (typeof scope.loadPyodide !== 'function') {
      await injectRuntimeScript();
    }
    if (typeof scope.loadPyodide !== 'function') {
      throw new Error('Pyodide runtime is unavailable');
    }
    return scope.loadPyodide();
  })().catch((error) => {
    // Allow a later attempt (e.g. after the network recovers).
    runtimePromise = null;
    throw error;
  });

  return runtimePromise;
}
