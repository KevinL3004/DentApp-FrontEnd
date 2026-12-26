import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { Api } from '../http/api';
import { NotificacionPortal, TipoNotificacion } from './portal.models';

/**
 * Avisos del paciente. Los endpoints son del bloque B5 (aún no están en `main` del backend): se consumen según el contrato
 * `docs/api/lanzamiento.md` §8 desde este servicio aislado para que un cambio se arregle en un solo sitio.
 * Si el endpoint no existe (404) o falla, la UI de avisos se degrada en silencio (el sondeo nunca alerta).
 */
@Injectable({ providedIn: 'root' })
export class PortalNotificacionesService {
  private readonly api = inject(Api);
  private generacion = 0;

  private readonly _lista = signal<NotificacionPortal[]>([]);
  readonly lista = this._lista.asReadonly();
  readonly noLeidas = computed(() => this._lista().filter((n) => !n.leidaEn).length);

  listar(): Promise<NotificacionPortal[]> {
    return firstValueFrom(this.api.get<NotificacionPortal[]>('/portal/notificaciones'));
  }

  /** Recarga la lista (la insignia del encabezado y la pantalla de avisos la comparten). Lanza si falla; el sondeo lo silencia. */
  async refrescar(): Promise<void> {
    const mia = this.generacion;
    const lista = await this.listar();
    if (mia === this.generacion) this._lista.set(lista); // una respuesta posterior al cierre de sesión se descarta
  }

  marcarLeidas(ids: string[]): Promise<void> {
    if (ids.length === 0) return Promise.resolve();
    return firstValueFrom(this.api.post<void>('/portal/notificaciones/leidas', { ids }));
  }

  /** Marca localmente como leídas las notificaciones que se acaban de enviar al servidor. */
  marcarLeidasLocal(ids: string[]): void {
    const ahora = new Date().toISOString();
    this._lista.update((l) => l.map((n) => (ids.includes(n.id) ? { ...n, leidaEn: ahora } : n)));
  }

  /** Se llama al cerrar sesión o cambiar de cuenta: nada de la sesión anterior queda en memoria. */
  limpiar(): void {
    this.generacion++;
    this._lista.set([]);
  }
}

/** Texto fijo por tipo: nunca lleva datos clínicos ni motivo de cita (PP-42). Tipo desconocido: texto neutro. */
const TEXTO: Record<TipoNotificacion, string> = {
  SOLICITUD_APROBADA: 'Tu solicitud fue aprobada. Ya puedes entrar.',
  SOLICITUD_DENEGADA: 'No pudimos activar tu cuenta. Llama a la clínica.',
  CITA_APARTADA: 'Tu cita quedó apartada. Falta pagar la reserva.',
  COMPROBANTE_RECIBIDO: 'Recibimos tu comprobante.',
  COMPROBANTE_RECHAZADO: 'Tu comprobante no fue aceptado. Sube otro.',
  CITA_CONFIRMADA: 'Tu cita fue confirmada.',
  CITA_CANCELADA: 'La clínica canceló tu cita. Llámanos para reprogramar.',
  TUTOR_ACCESO_POR_TERMINAR: 'Tu acceso como tutor termina pronto.',
  NUEVO_INICIO_SESION: 'Se inició sesión en tu cuenta.',
  PASSWORD_CAMBIADA: 'Tu contraseña fue cambiada.',
  PASSWORD_TEMPORAL_ASIGNADA: 'La clínica te asignó una contraseña temporal.',
};

export function textoNotificacion(tipo: string): string {
  return TEXTO[tipo as TipoNotificacion] ?? 'Tienes un aviso nuevo.';
}
