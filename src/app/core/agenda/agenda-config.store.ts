import { Injectable, inject, signal } from '@angular/core';
import { leerError } from '../http/api-error';
import { mensajeErrorAgenda } from './errores-agenda';
import { ConfiguracionAgenda } from './agenda.models';
import { AgendaService } from './agenda.service';

export type EstadoConfig = 'cargando' | 'listo' | 'error';

/** `GET /agenda/configuracion` se pide una vez y se comparte entre las pestañas (spec §13.1). */
@Injectable({ providedIn: 'root' })
export class AgendaConfigStore {
  private readonly agenda = inject(AgendaService);
  readonly config = signal<ConfiguracionAgenda | null>(null);
  readonly estado = signal<EstadoConfig>('cargando');
  readonly error = signal('');
  readonly sinAcceso = signal(false);
  private peticion = 0;

  /** Primera carga o "Reintentar": muestra el estado de carga. */
  async cargar(): Promise<void> {
    this.estado.set('cargando');
    await this.pedir();
  }

  /**
   * Refresca tras guardar sin pasar por "cargando" (los formularios abiertos no se destruyen).
   * Devuelve `false` si falló y deja la configuración anterior.
   */
  async recargar(): Promise<boolean> {
    return this.pedir();
  }

  private async pedir(): Promise<boolean> {
    const n = ++this.peticion;
    try {
      const c = await this.agenda.configuracion();
      if (n !== this.peticion) return true;
      this.config.set(c);
      this.sinAcceso.set(false);
      this.error.set('');
      this.estado.set('listo');
      return true;
    } catch (e) {
      if (n !== this.peticion) return false;
      if (this.estado() !== 'listo') {
        this.sinAcceso.set(leerError(e).status === 403);
        this.error.set(this.sinAcceso() ? 'No tienes acceso a esta sección.' : mensajeErrorAgenda(e));
        this.estado.set('error');
      }
      return false;
    }
  }

  /** Al salir de la sección se olvida la configuración (no queda en memoria entre sesiones). */
  limpiar(): void {
    this.peticion++;
    this.config.set(null);
    this.estado.set('cargando');
  }
}
