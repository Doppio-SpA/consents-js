export const MAX_AGE_SECONDS = 180 * 24 * 60 * 60;

export function readCookie(name: string): string | null {
  const entry = document.cookie.split('; ').find((part) => part.startsWith(`${name}=`));
  return entry ? entry.slice(name.length + 1) : null;
}

/** Cookie propia del sitio, solo para este host. */
export function writeCookie(name: string, value: string): void {
  const secure = location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `${name}=${value}; Path=/; Max-Age=${MAX_AGE_SECONDS}; SameSite=Lax${secure}`;
}

/**
 * Borra cookies por nombre exacto. Solo alcanza las del propio sitio que no son `HttpOnly` y que
 * usan `Path=/`.
 */
export function deleteCookies(names: string[], hostname: string): void {
  const labels = hostname.split('.');
  const domains = labels
    .slice(0, -1)
    .map((_, index) => `; Domain=.${labels.slice(index).join('.')}`);

  for (const name of names) {
    for (const domain of ['', ...domains]) {
      document.cookie = `${name}=; Path=/; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT${domain}`;
    }
  }
}
