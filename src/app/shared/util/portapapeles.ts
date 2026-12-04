const BORRAR_MS = 60_000;

/**
 * Copia texto al portapapeles; devuelve false si el navegador lo impide.
 * Es para datos secretos (clave TOTP, códigos, contraseña temporal): a los 60 s intenta vaciarlo
 * si el documento sigue enfocado (el navegador no permite escribir sin foco).
 */
export async function copiar(texto: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(texto);
  } catch {
    return false;
  }
  setTimeout(() => {
    if (document.hasFocus()) navigator.clipboard.writeText('').catch(() => undefined);
  }, BORRAR_MS);
  return true;
}
