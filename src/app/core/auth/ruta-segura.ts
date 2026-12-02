const RUTA_CONOCIDA = /^\/(?:(?:cuenta|administracion)(?:\/[A-Za-z0-9\-_/]*)?)?$/;

/** `?volver=` solo admite rutas internas conocidas (evita redirecciones abiertas). */
export function rutaInternaSegura(ruta: unknown): string | null {
  if (typeof ruta !== 'string' || ruta.length > 200) return null;
  if (!ruta.startsWith('/') || ruta.startsWith('//') || ruta.includes('\\') || ruta.includes(':')) return null;
  return RUTA_CONOCIDA.test(ruta) ? ruta : null;
}
