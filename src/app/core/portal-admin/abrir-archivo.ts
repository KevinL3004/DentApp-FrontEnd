import { urlComprobanteSegura } from '../pacientes/cuenta.util';

/** La URL temporal del archivo no es https (ni `http://localhost` en desarrollo): no se abre. */
export class UrlArchivoNoSegura extends Error {}

/**
 * Abre un archivo con URL temporal (≈ 5 min) en otra pestaña con el patrón seguro de «Ver comprobante» de la cuenta: la ventana se abre dentro
 * del clic (si no, el navegador la bloquea tras el `await`), con `opener = null`, y solo se navega a `https` (o `http://localhost` si
 * `permitirLocal`, que por defecto es `isDevMode()`). `vigente` se consulta tras el `await`: si devuelve `false` no se navega y la ventana se cierra. Devuelve el enlace de respaldo si el navegador bloqueó la ventana; `null` si se abrió.
 * Lanza el error de la API o `UrlArchivoNoSegura`; en ambos casos la ventana en blanco se cierra.
 */
export async function abrirUrlArchivo(obtener: () => Promise<{ url: string }>, permitirLocal?: boolean, vigente: () => boolean = () => true): Promise<string | null> {
  const ventana = window.open('about:blank', '_blank');
  if (ventana) ventana.opener = null;
  try {
    const r = await obtener();
    // Si mientras tanto se cerró la sesión o el diálogo, no se navega: la ventana en blanco se cierra y no queda nada.
    if (!vigente()) {
      ventana?.close();
      return null;
    }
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
