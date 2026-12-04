import type { Category, SiteConfig } from '../config/types';

export const COOKIE_NAME = 'doppio_consent';
const MAX_AGE_SECONDS = 180 * 24 * 60 * 60;
export const REQUIRED_CATEGORY = 'necessary';

/** Estado efectivo: categoría → concedida. */
export type Consent = Readonly<Record<string, boolean>>;

/** Decisión guardada en la cookie. No contiene nada que identifique a la persona. */
export interface Decision {
  /** Versión de la política aceptada o rechazada. */
  policy: number;
  /** Categorías que existían al decidir. */
  known: string[];
  accepted: string[];
}

const isStrings = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((item) => typeof item === 'string');

const keysOf = (categories: Category[]): string[] =>
  categories.map((category) => category.key).sort();

export function readDecision(): Decision | null {
  const entry = document.cookie.split('; ').find((part) => part.startsWith(`${COOKIE_NAME}=`));
  if (!entry) return null;

  try {
    const value = JSON.parse(decodeURIComponent(entry.slice(COOKIE_NAME.length + 1))) as Decision;
    return typeof value.policy === 'number' && isStrings(value.known) && isStrings(value.accepted)
      ? value
      : null;
  } catch {
    return null;
  }
}

export function writeDecision(config: SiteConfig, accepted: string[]): Decision {
  const decision: Decision = {
    policy: config.policy.version,
    known: keysOf(config.banner.categories),
    accepted,
  };
  const secure = location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `${COOKIE_NAME}=${encodeURIComponent(JSON.stringify(decision))}; Path=/; Max-Age=${MAX_AGE_SECONDS}; SameSite=Lax${secure}`;

  return decision;
}

/** Una decisión deja de valer si cambia la versión de la política o las categorías. */
export function isCurrent(decision: Decision, config: SiteConfig): boolean {
  return (
    decision.policy === config.policy.version &&
    decision.known.join() === keysOf(config.banner.categories).join()
  );
}

export function consentFor(config: SiteConfig, decision: Decision | null): Consent {
  const accepted = decision && isCurrent(decision, config) ? decision.accepted : [];

  return Object.freeze(
    Object.fromEntries(
      config.banner.categories.map(({ key }) => [
        key,
        key === REQUIRED_CATEGORY || accepted.includes(key),
      ]),
    ),
  );
}
