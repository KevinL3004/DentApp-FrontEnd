import { urlComprobanteSegura } from '../pacientes/cuenta.util';

/** La URL temporal del archivo no es https (ni `http://localhost` en desarrollo): no se abre. */
export class UrlArchivoNoSegura extends Error {}

/**
 * Abre un archivo con URL temporal (≈ 5 min) en otra pestaña con el patrón seguro de «Ver comprobante» de la cuenta: la ventana se abre dentro
 * del clic (si no, el navegador la bloquea tras el `await`), con `opener = null`, y solo se navega a `https` (o `http://localhost` si
 * `permitirLocal`, que por defecto es `isDevMode()`). Devuelve el enlace de respaldo si el navegador bloqueó la ventana; `null` si se abrió.
 * Lanza el error de la API o `UrlArchivoNoSegura`; en ambos casos la ventana en blanco se cierra.
 */
export async function abrirUrlArchivo(obtener: () => Promise<{ url: string }>, permitirLocal?: boolean): Promise<string | null> {
  const ventana = window.open('about:blank', '_blank');
  if (ventana) ventana.opener = null;
  try {
    const r = await obtener();
    const url = urlComprobanteSegura(r?.url, permitirLocal);
    if (!url) throw new UrlArchivoNoSegura();
    if (!ventana) return url;
    ventana.location.replace(url);
    return null;
  } catch (e) {
    ventana?.close();
    throw e;
  }
}
