import { BLOCKED_TYPE, type Guard } from './guard';

const SELECTOR = `script[type="${BLOCKED_TYPE}"][data-consent]`;

const domReady = (): Promise<void> =>
  document.readyState === 'loading'
    ? new Promise((done) =>
        document.addEventListener('DOMContentLoaded', () => done(), { once: true }),
      )
    : Promise.resolve();

/** Los navegadores no ejecutan un script al cambiarle el tipo: hay que reemplazarlo por otro. */
function activate(blocked: HTMLScriptElement, guard: Guard): Promise<void> {
  const script = document.createElement('script');
  guard.allow(script);

  for (const { name, value } of Array.from(blocked.attributes)) {
    if (name !== 'type' && name !== 'data-consent' && name !== 'data-type') {
      script.setAttribute(name, value);
    }
  }
  const type = blocked.getAttribute('data-type');
  if (type) script.setAttribute('type', type);
  if (blocked.nonce) script.nonce = blocked.nonce;
  script.onload = blocked.onload;
  script.onerror = blocked.onerror;
  script.text = blocked.text;

  const waits = script.hasAttribute('src') && !blocked.hasAttribute('async');
  if (!blocked.hasAttribute('async')) script.async = false;
  const done = waits
    ? new Promise<void>((resolve) => {
        script.addEventListener('load', () => resolve());
        script.addEventListener('error', () => resolve());
      })
    : Promise.resolve();

  blocked.replaceWith(script);

  return done;
}

/**
 * Activa los scripts marcados cuya categoría está concedida, en el orden del documento, y vigila
 * los que se agreguen después. Devuelve la función que vuelve a revisar el documento.
 */
export function createActivator(
  isGranted: (category: string) => boolean,
  guard: Guard,
): () => Promise<void> {
  let queue: Promise<void> = Promise.resolve();
  let watching = false;

  const run = (): Promise<void> => {
    queue = queue.then(async () => {
      await domReady();
      for (const script of Array.from(document.querySelectorAll<HTMLScriptElement>(SELECTOR))) {
        if (isGranted(script.dataset.consent ?? '')) await activate(script, guard);
      }
    });

    if (!watching) {
      watching = true;
      new MutationObserver((mutations) => {
        const added = mutations.some((mutation) =>
          Array.from(mutation.addedNodes).some(
            (node) =>
              node instanceof Element && (node.matches(SELECTOR) || node.querySelector(SELECTOR)),
          ),
        );
        if (added) void run();
      }).observe(document.documentElement, { childList: true, subtree: true });
    }

    return queue;
  };

  return run;
}
