const CLAVE = 'dentapp.dispositivoId';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

let enMemoria: string | null = null;

/**
 * UUID estable de este navegador (no es un secreto). Se persiste en localStorage; si el
 * almacenamiento no está disponible se usa uno en memoria para la vida de la página.
 */
export function obtenerDispositivoId(): string {
  try {
    const guardado = localStorage.getItem(CLAVE);
    if (guardado && UUID.test(guardado)) return guardado;
  } catch {
    // almacenamiento bloqueado o ausente
  }
  enMemoria ??= crypto.randomUUID();
  try {
    localStorage.setItem(CLAVE, enMemoria);
  } catch {
    // se queda en memoria
  }
  return enMemoria;
}

/** Solo para pruebas. */
export function reiniciarDispositivoIdEnMemoria(): void {
  enMemoria = null;
}
