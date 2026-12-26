import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { leerError } from '../../core/http/api-error';
import { PortalNotificacionesService, textoNotificacion } from '../../core/portal/portal-notificaciones.service';
import { mensajePortal } from '../../core/portal/portal-errores';
import { PortalSesionService } from '../../core/portal/portal-sesion.service';
import { fechaHoraCorta } from '../../core/portal/portal.util';
import { Icon } from '../../shared/state/icon';
import { State } from '../../shared/state/state';
import { PortalEstado } from './portal-estado';

/**
 * P12. Avisos del paciente (bloque B5). Al abrir se refresca la lista y se marcan como leídas las que se mostraron.
 * Si el endpoint aún no existe (404) la pantalla dice que no hay avisos: nunca rompe el portal.
 */
@Component({
  selector: 'dentapp-portal-avisos',
  imports: [MatButtonModule, Icon, State, PortalEstado],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: var(--dentapp-space-3); }
    li { padding: var(--dentapp-space-4); border: 1px solid var(--dentapp-divider); border-radius: var(--dentapp-radius-md); background: var(--dentapp-surface); }
    li p { margin: 0 0 var(--dentapp-space-1); }
    .nuevo { font-weight: 500; }
    .meta { color: var(--dentapp-ink-muted); font-size: 0.875rem; }
    .chip-nuevo { display: inline-flex; align-items: center; gap: var(--dentapp-space-1); font-size: 0.875rem; }
    button { margin-block-start: var(--dentapp-space-2); }
  `,
  template: `
    <h1 class="titulo" tabindex="-1">Avisos</h1>
    <dentapp-portal-estado [estado]="estado()" [mensaje]="mensaje()" [espera]="0" [noEncontrado]="false" (reintentar)="cargar()" />
    @if (estado() === 'listo') {
      @if (lista().length === 0) {
        <dentapp-state kind="empty" message="No tienes avisos." />
      } @else {
        <ul>
          @for (n of lista(); track n.id) {
            <li>
              <p [class.nuevo]="!n.leidaEn">
                @if (!n.leidaEn) { <span class="chip-nuevo"><dentapp-icon name="info" /> Nuevo.</span> }
                {{ texto(n.tipo) }}
              </p>
              <p class="meta"><time [attr.datetime]="n.creadoEn">{{ fecha(n.creadoEn) }}</time></p>
              @if (n.tipo === 'NUEVO_INICIO_SESION') {
                <button mat-stroked-button type="button" class="btn-peligro" (click)="noFuiYo()">¿No fuiste tú? Cerrar todas las sesiones y cambiar contraseña</button>
              }
            </li>
          }
        </ul>
      }
    }
  `,
})
export class PortalAvisos {
  private readonly avisos = inject(PortalNotificacionesService);
  private readonly sesion = inject(PortalSesionService);

  protected readonly estado = signal<'cargando' | 'listo' | 'error'>('cargando');
  protected readonly mensaje = signal('');
  /** Orden fijo: nuevos primero, después por fecha descendente. */
  protected readonly lista = computed(() =>
    [...this.avisos.lista()].sort((a, b) => Number(!!a.leidaEn) - Number(!!b.leidaEn) || b.creadoEn.localeCompare(a.creadoEn)),
  );
  protected readonly texto = textoNotificacion;
  protected readonly fecha = fechaHoraCorta;
  private nuevosAlAbrir: string[] = [];

  constructor() {
    void this.cargar();
  }

  protected async cargar(): Promise<void> {
    this.estado.set('cargando');
    try {
      await this.avisos.refrescar();
    } catch (e) {
      // Sin endpoint (404) la lista queda vacía; otro fallo permite reintentar.
      if (leerError(e).status !== 404) {
        this.mensaje.set(mensajePortal(e));
        this.estado.set('error');
        return;
      }
    }
    this.estado.set('listo');
    this.nuevosAlAbrir = this.avisos.lista().filter((n) => !n.leidaEn).map((n) => n.id);
    void this.marcarLeidas();
  }

  /** Se marcan al abrir; los textos «Nuevo» se quedan hasta salir porque la lista local solo cambia al terminar. */
  private async marcarLeidas(): Promise<void> {
    const ids = this.nuevosAlAbrir;
    if (ids.length === 0) return;
    try {
      await this.avisos.marcarLeidas(ids);
      this.avisos.marcarLeidasLocal(ids);
    } catch {
      // se reintenta la próxima vez que se abra la pantalla
    }
  }

  protected noFuiYo(): void {
    void this.sesion.cerrarSesion(true);
  }
}
