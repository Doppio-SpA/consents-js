import type { ScriptRule } from '../config/types';

export type Rule = Pick<ScriptRule, 'category' | 'pattern'>;

export interface Guard {
  setRules(rules: Rule[]): void;
  /** Exime un script que la propia librería está activando. */
  allow(script: HTMLScriptElement): void;
  uninstall(): void;
}

export const BLOCKED_TYPE = 'text/plain';

/**
 * Respaldo para scripts que el sitio no marcó.
 *
 * Un script insertado desde JavaScript se ejecuta aunque un MutationObserver lo modifique después,
 * así que se marca al asignarle `src`, antes de insertarlo. El observer cubre los que escribe el
 * HTML; en ese caso el navegador puede haber descargado ya el archivo.
 */
export function installGuard(isGranted: (category: string) => boolean): Guard {
  let rules: Rule[] = [];
  const allowed = new WeakSet<HTMLScriptElement>();
  const prototype = HTMLScriptElement.prototype;
  const nativeSrc = Object.getOwnPropertyDescriptor(prototype, 'src');
  const nativeSetAttribute = Element.prototype.setAttribute;
  const ownSetAttribute = Object.getOwnPropertyDescriptor(prototype, 'setAttribute');

  const blockedCategory = (src: string): string | undefined => {
    let url = src;
    try {
      url = new URL(src, document.baseURI).href;
    } catch {
      // Una URL inválida se compara tal como viene.
    }
    return rules.find(
      ({ category, pattern }) =>
        pattern !== '' && (src.includes(pattern) || url.includes(pattern)) && !isGranted(category),
    )?.category;
  };

  const inspect = (script: HTMLScriptElement, src: string): void => {
    // Lo que el sitio ya marcó con `data-consent` manda sobre los patrones.
    if (allowed.has(script) || script.hasAttribute('data-consent')) return;

    const category = blockedCategory(src);
    if (category === undefined) return;

    const type = script.getAttribute('type');
    if (type && type !== BLOCKED_TYPE) nativeSetAttribute.call(script, 'data-type', type);
    nativeSetAttribute.call(script, 'data-consent', category);
    nativeSetAttribute.call(script, 'type', BLOCKED_TYPE);
    // Que un `script.type = …` posterior no lo desbloquee.
    Object.defineProperty(script, 'type', {
      configurable: true,
      get: () => BLOCKED_TYPE,
      set: (value: string) => nativeSetAttribute.call(script, 'data-type', value),
    });
  };

  if (nativeSrc?.set) {
    const set = nativeSrc.set;
    Object.defineProperty(prototype, 'src', {
      ...nativeSrc,
      set(this: HTMLScriptElement, value: string) {
        inspect(this, String(value));
        set.call(this, value);
      },
    });
  }

  prototype.setAttribute = function (name: string, value: string) {
    const attribute = name.toLowerCase();
    if (attribute === 'src') inspect(this, String(value));
    if (attribute === 'type' && Object.hasOwn(this, 'type')) {
      nativeSetAttribute.call(this, 'data-type', value);
      return;
    }
    nativeSetAttribute.call(this, name, value);
  };

  const inspectNode = (node: Node): void => {
    if (node instanceof HTMLScriptElement) {
      const src = node.getAttribute('src');
      if (src) inspect(node, src);
    }
  };
  const observer = new MutationObserver((mutations) => {
    for (const mutation of mutations) mutation.addedNodes.forEach(inspectNode);
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });

  return {
    setRules(next) {
      rules = next;
    },
    allow(script) {
      allowed.add(script);
    },
    uninstall() {
      observer.disconnect();
      if (nativeSrc) Object.defineProperty(prototype, 'src', nativeSrc);
      if (ownSetAttribute) Object.defineProperty(prototype, 'setAttribute', ownSetAttribute);
      else delete (prototype as { setAttribute?: unknown }).setAttribute;
    },
  };
}
