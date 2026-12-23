import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { obtenerDispositivoId } from '../auth/dispositivo';
import { Api } from '../http/api';
import { CalendarioGoogle, EstadoGoogle, GuardarCalendarios } from './google.models';

/** La única dirección a la que la web acepta navegar para dar permiso (fail-secure ante una respuesta inesperada). */
export const ORIGEN_GOOGLE = 'https://accounts.google.com';

/**
 * Importación única de eventos de Google como bloqueos (`/agenda/google`).
 * Los tokens viven solo en el servidor. `withCredentials` solo en `POST /conexion` (la cookie `dentapp_goauth`
 * liga el permiso a este navegador). Estos comandos no llevan `opId` (como el resto de la configuración).
 */
@Injectable({ providedIn: 'root' })
export class GoogleService {
  private readonly api = inject(Api);
  private readonly cabeceras = () => ({ 'X-Dispositivo-Id': obtenerDispositivoId() });

  estado(): Promise<EstadoGoogle> {
    return firstValueFrom(this.api.get<EstadoGoogle>('/agenda/google'));
  }

  /** Calendarios de la cuenta conectada (se consultan en vivo a Google). */
  async calendarios(): Promise<CalendarioGoogle[]> {
    const r = await firstValueFrom(this.api.get<{ calendarios: CalendarioGoogle[] }>('/agenda/google/calendarios'));
    return r.calendarios ?? [];
  }

  /** Devuelve la URL de Google a la que hay que ir; rechaza cualquier otro destino. */
  async iniciarConexion(): Promise<string> {
    const r = await firstValueFrom(this.api.post<{ url?: unknown }>('/agenda/google/conexion', {}, true, this.cabeceras()));
    if (typeof r?.url !== 'string' || !urlDeGoogleValida(r.url)) throw new Error('URL de Google no válida');
    return r.url;
  }

  /** Guarda los calendarios elegidos; con ello el servidor empieza la importación. */
  guardarCalendarios(datos: GuardarCalendarios): Promise<EstadoGoogle> {
    return firstValueFrom(this.api.put<EstadoGoogle>('/agenda/google/calendarios', datos, this.cabeceras()));
  }

  reintentarImportacion(): Promise<EstadoGoogle> {
    return firstValueFrom(this.api.post<EstadoGoogle>('/agenda/google/importacion/reintentar', {}, false, this.cabeceras()));
  }

  /** `revocadoEnGoogle: false` = se desconectó aquí, pero Google no confirmó quitar el permiso. */
  desconectar(): Promise<{ revocadoEnGoogle: boolean }> {
    return firstValueFrom(this.api.delete<{ revocadoEnGoogle: boolean }>('/agenda/google/conexion', undefined, this.cabeceras()));
  }
}

export function urlDeGoogleValida(url: string): boolean {
  try {
    const u = new URL(url);
    return u.origin === ORIGEN_GOOGLE;
  } catch {
    return false;
  }
}
