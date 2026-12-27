import { DOCUMENT } from '@angular/common';
import { Injectable, computed, inject, signal } from '@angular/core';
import { AuthService } from '../auth/auth.service';
import { leerError } from '../http/api-error';
import { SeccionAviso, idsAnunciables, seccionesAvisos, textoAnuncio, totalAvisos } from './avisos.util';
import { Avisos } from './portal-admin.models';
import { PortalAdminService } from './portal-admin.service';
import { permisosPortalAdmin } from './portal-admin.util';

/** Sondeo de `GET /avisos` cada 2 minutos (30/min por usuario en el API). Ante un 429 se alarga hasta 10 minutos. */
export const INTERVALO_AVISOS_MS = 120_000;
export const INTERVALO_MAX_AVISOS_MS = 600_000;

/**
 * Estado de la campana del personal. Un contador de generación descarta toda respuesta que llegue después de `detener()` (cierre de
 * sesión) o de otro refresco más nuevo: nada de la sesión anterior repuebla el estado. Nada se guarda fuera de la memoria.
 * El sondeo falla en silencio: solo se enciende `fallo` y el panel avisa al abrirse.
 */
@Injectable({ providedIn: 'root' })
export class AvisosService {
  private readonly api = inject(PortalAdminService);
  private readonly auth = inject(AuthService);
  private readonly doc = inject(DOCUMENT);

  private readonly _datos = signal<Avisos | null>(null);
  readonly datos = this._datos.asReadonly();
  /** El último sondeo falló (sin red, 429, 5xx…): el panel lo dice al abrirse. */
  readonly fallo = signal(false);
  /** Texto para la región `aria-live`: solo altas nuevas, nunca el recuento completo. */
  readonly anuncio = signal('');

  readonly secciones = computed<SeccionAviso[]>(() => {
    const d = this._datos();
    return d ? seccionesAvisos(d, permisosPortalAdmin(this.auth.usuario()?.rol)) : [];
  });
  readonly total = computed(() => totalAvisos(this.secciones()));

  private generacion = 0;
  private activo = false;
  private temporizador: ReturnType<typeof setTimeout> | null = null;
  private intervalo = INTERVALO_AVISOS_MS;
  private conocidos: { solicitudes: Set<string>; comprobantes: Set<string> } | null = null;
  private readonly alVolver = () => {
    if (this.activo && !this.doc.hidden) void this.refrescar();
  };

  /** Empieza a sondear (idempotente). La campana lo llama al crearse. */
  iniciar(): void {
    if (this.activo) return;
    this.activo = true;
    this.doc.addEventListener('visibilitychange', this.alVolver);
    void this.refrescar();
  }

  /** Cierre de sesión o salida de la barra: corta el sondeo, descarta respuestas en vuelo y olvida los avisos. */
  detener(): void {
    this.activo = false;
    this.generacion++;
    if (this.temporizador) clearTimeout(this.temporizador);
    this.temporizador = null;
    this.doc.removeEventListener('visibilitychange', this.alVolver);
    this.intervalo = INTERVALO_AVISOS_MS;
    this.conocidos = null;
    this._datos.set(null);
    this.fallo.set(false);
    this.anuncio.set('');
  }

  /** Pide los avisos ahora y programa el siguiente sondeo. Con la pestaña oculta no pregunta (el sondeo se reanuda al volver). */
  async refrescar(): Promise<void> {
    if (!this.activo) return;
    const mia = ++this.generacion;
    if (this.temporizador) clearTimeout(this.temporizador);
    this.temporizador = null;
    try {
      const d = await this.api.avisos();
      if (mia !== this.generacion) return;
      this.aplicar(d);
      this.fallo.set(false);
      this.intervalo = INTERVALO_AVISOS_MS;
    } catch (e) {
      if (mia !== this.generacion) return;
      this.fallo.set(true);
      this.intervalo = leerError(e).status === 429 ? Math.min(this.intervalo * 2, INTERVALO_MAX_AVISOS_MS) : INTERVALO_AVISOS_MS;
    }
    this.programar(mia);
  }

  private programar(generacion: number): void {
    this.temporizador = setTimeout(() => {
      if (generacion !== this.generacion || !this.activo) return;
      // Pestaña oculta: no se pregunta; `visibilitychange` refresca al volver.
      if (this.doc.hidden) this.programar(generacion);
      else void this.refrescar();
    }, this.intervalo);
  }

  private aplicar(d: Avisos): void {
    const ahora = idsAnunciables(d);
    if (this.conocidos) {
      const s = ahora.solicitudes.filter((id) => !this.conocidos!.solicitudes.has(id)).length;
      const c = ahora.comprobantes.filter((id) => !this.conocidos!.comprobantes.has(id)).length;
      this.anuncio.set(textoAnuncio(s, c));
    }
    this.conocidos = { solicitudes: new Set(ahora.solicitudes), comprobantes: new Set(ahora.comprobantes) };
    this._datos.set(d);
  }
}
