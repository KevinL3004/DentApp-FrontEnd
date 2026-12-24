import { Injectable, computed, inject, signal } from '@angular/core';
import { TEXTO_NO_ENCONTRADO, esNoEncontrado, mensajeErrorExpediente } from './errores-expediente';
import { Perfil } from './pacientes.models';
import { PacientesService } from './pacientes.service';

export type EstadoExpediente = 'cargando' | 'listo' | 'error' | 'no-encontrado';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Perfil del paciente abierto, compartido entre las pestañas (una sola petición, en memoria).
 * Nada se persiste: `limpiar()` lo descarta al salir del expediente.
 */
@Injectable({ providedIn: 'root' })
export class ExpedienteStore {
  private readonly servicio = inject(PacientesService);
  readonly id = signal('');
  readonly perfil = signal<Perfil | null>(null);
  readonly estado = signal<EstadoExpediente>('cargando');
  readonly error = signal('');
  private peticion = 0;

  readonly nombre = computed(() => {
    const p = this.perfil()?.paciente;
    return p ? `${p.nombres} ${p.apellidos}`.trim() : '';
  });

  /** Abre un paciente (si ya está abierto no vuelve a pedirlo). */
  async abrir(id: string): Promise<void> {
    if (id === this.id() && this.perfil()) return;
    this.id.set(id);
    this.perfil.set(null);
    this.estado.set('cargando');
    await this.pedir();
  }

  /** Reintentar tras un error (muestra «cargando»). */
  async reintentar(): Promise<void> {
    this.estado.set('cargando');
    await this.pedir();
  }

  /** Refresca tras guardar o ante un 409, sin destruir los formularios abiertos. Devuelve `false` si falló. */
  recargar(): Promise<boolean> {
    return this.pedir();
  }

  limpiar(): void {
    this.peticion++;
    this.id.set('');
    this.perfil.set(null);
    this.estado.set('cargando');
    this.error.set('');
  }

  private async pedir(): Promise<boolean> {
    const n = ++this.peticion;
    const id = this.id();
    if (!UUID.test(id)) {
      this.estado.set('no-encontrado');
      this.error.set(TEXTO_NO_ENCONTRADO);
      return false;
    }
    try {
      const p = await this.servicio.perfil(id);
      if (n !== this.peticion) return true;
      this.perfil.set(p);
      this.error.set('');
      this.estado.set('listo');
      return true;
    } catch (e) {
      if (n !== this.peticion) return false;
      if (this.estado() !== 'listo') {
        this.estado.set(esNoEncontrado(e) ? 'no-encontrado' : 'error');
        this.error.set(mensajeErrorExpediente(e));
      }
      return false;
    }
  }
}
