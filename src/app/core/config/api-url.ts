/** Hosts locales (hostname de URL, en minúsculas) para los que se permite http (solo desarrollo). */
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

/**
 * Valida la apiUrl leída de config.json (fail-secure).
 * Devuelve `origin + pathname` normalizado (sin barra final) o `null` si no debe usarse:
 * - URL absoluta http(s), sin credenciales, sin query ni fragmento;
 * - http solo si la página Y el host de la API son locales (localhost, 127.0.0.1, [::1]).
 */
export function resolveApiUrl(raw: unknown, pageHostname: string): string | null {
  if (typeof raw !== 'string') return null;
  const value = raw.trim();
  if (!value) return null;

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }

  if (url.username || url.password) return null;
  if (url.search || url.hash || value.includes('?') || value.includes('#')) return null;
  if (url.protocol === 'http:') {
    if (!LOCAL_HOSTS.has(pageHostname.toLowerCase()) || !LOCAL_HOSTS.has(url.hostname)) return null;
  } else if (url.protocol !== 'https:') {
    return null;
  }

  return (url.origin + url.pathname).replace(/\/+$/, '');
}
