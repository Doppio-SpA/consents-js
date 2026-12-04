import type { Rule } from '../blocking/guard';
import { readCache } from './cache';

/**
 * Patrones de la copia guardada, **sin verificar la firma**: están disponibles de forma síncrona y
 * solo sirven para bloquear. Nada se activa a partir de ellos.
 */
export function cachedRules(siteKey: string): Rule[] {
  try {
    const payload = JSON.parse(readCache(siteKey)?.envelope.payload ?? 'null') as {
      banner?: { scripts?: unknown };
    } | null;
    return toRules(payload?.banner?.scripts);
  } catch {
    return [];
  }
}

export function toRules(scripts: unknown): Rule[] {
  if (!Array.isArray(scripts)) return [];

  return (scripts as Partial<Rule>[]).flatMap((script) =>
    typeof script?.category === 'string' &&
    typeof script.pattern === 'string' &&
    script.category !== 'necessary'
      ? [{ category: script.category, pattern: script.pattern }]
      : [],
  );
}
