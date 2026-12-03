/**
 * El API guarda el User-Agent truncado como nombre del dispositivo. Se resume a "Navegador en Sistema"
 * (p. ej. "Chrome en macOS"); si no se reconoce, "Dispositivo sin nombre".
 */
export function nombreDispositivo(userAgent: string | null | undefined): string {
  const ua = userAgent ?? '';
  const navegador = /Edg\//.test(ua) ? 'Edge' : /OPR\/|Opera/.test(ua) ? 'Opera' : /Firefox\//.test(ua) ? 'Firefox'
    : /Chrome\/|CriOS\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : '';
  const sistema = /Android/.test(ua) ? 'Android' : /iPhone|iPad|iPod/.test(ua) ? 'iOS' : /Windows/.test(ua) ? 'Windows'
    : /Mac OS X|Macintosh/.test(ua) ? 'macOS' : /CrOS/.test(ua) ? 'ChromeOS' : /Linux/.test(ua) ? 'Linux' : '';
  if (navegador && sistema) return `${navegador} en ${sistema}`;
  return navegador || sistema || 'Dispositivo sin nombre';
}
