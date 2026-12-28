import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { crearCargaAdmin } from '../../core/portal-admin/carga-admin';
import { EstadoSolicitud, SolicitudCuenta } from '../../core/portal-admin/portal-admin.models';
import { PortalAdminService } from '../../core/portal-admin/portal-admin.service';
import { TEXTO_ESTADO_SOLICITUD, TEXTO_TIPO, fechaHora12, nombreCompleto, permisosPortalAdmin, sinAtender72h } from '../../core/portal-admin/portal-admin.util';
import { Aviso } from '../../shared/aviso/aviso';
import { Icon } from '../../shared/state/icon';
import { State } from '../../shared/state/state';

const ESTADOS: EstadoSolicitud[] = ['PENDIENTE', 'APROBADA', 'DENEGADA', 'VENCIDA'];
const VACIO: Record<EstadoSolicitud, string> = {
  PENDIENTE: 'No hay solicitudes pendientes.',
  APROBADA: 'No hay solicitudes aprobadas.',
  DENEGADA: 'No hay solicitudes denegadas.',
  VENCIDA: 'No hay solicitudes vencidas.',
};

/** A1. Bandeja de solicitudes de cuenta del portal: lee todo el personal; aprobar y denegar, solo DOCTOR y ENCARGADA (en la revisión). */
@Component({
  selector: 'dentapp-portal-solicitudes',
  imports: [RouterLink, MatButtonModule, MatButtonToggleModule, Aviso, Icon, State],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host { display: block; }
    /* Una sola fila: si no cabe (360 px) se desplaza dentro del contenedor, sin partirse en dos líneas ni ensanchar la página.
       El relleno de 6 px (> anillo de foco: 3 px + 2 px de separación) evita que el overflow recorte el foco; el margen negativo lo compensa. */
    .filtro { overflow-x: auto; scroll-padding-inline: 6px; padding: 6px; margin: -6px -6px calc(var(--dentapp-space-4) - 6px); }
    mat-button-toggle-group { flex-wrap: nowrap; inline-size: max-content; }
    mat-button-toggle { flex: none; }
    dentapp-aviso { margin-block-end: var(--dentapp-space-3); }
    .marcas { display: flex; flex-wrap: wrap; gap: var(--dentapp-space-1); }
    .accion-celda { text-align: end; }
    @media (max-width: 767px) { .accion-celda { text-align: start; } }
  `,
  template: `
    <h1 class="titulo" tabindex="-1">Solicitudes de cuenta</h1>
    @if (!permisos().resolverAccesos) {
      <dentapp-aviso kind="info" rol="note">Solo el doctor o la encargada pueden aprobar o denegar. Puedes llamar al paciente.</dentapp-aviso>
    }
    <div class="filtro" (focusin)="mostrarFoco($event)">
      <mat-button-toggle-group aria-label="Filtrar por estado" [value]="filtro()" (change)="elegir($event.value)">
        @for (e of estados; track e) { <mat-button-toggle [value]="e">{{ textoEstado[e] }}</mat-button-toggle> }
      </mat-button-toggle-group>
    </div>
    <p class="sr-only" role="status" aria-live="polite">{{ resumen() }}</p>

    @switch (carga.estado()) {
      @case ('cargando') { <dentapp-state kind="loading" message="Cargando…" /> }
      @case ('error') {
        <dentapp-state kind="error" [message]="carga.mensaje()">
          <button mat-stroked-button type="button" [disabled]="carga.espera.restante() > 0" (click)="carga.cargar()">
            Reintentar @if (carga.espera.restante() > 0) { <span aria-live="polite">({{ carga.espera.restante() }} s)</span> }
          </button>
        </dentapp-state>
      }
      @default {
        @if (filas().length === 0) {
          <dentapp-state kind="empty" [message]="textoVacio()" />
        } @else {
          <table class="tabla">
            <caption class="sr-only">Solicitudes de cuenta del portal</caption>
            <thead><tr><th scope="col">Paciente declarado</th><th scope="col">Tipo</th><th scope="col">Fecha</th><th scope="col">Estado</th><th scope="col">Avisos</th><th scope="col"><span class="sr-only">Acción</span></th></tr></thead>
            <tbody>
              @for (s of filas(); track s.id) {
                <tr>
                  <td data-etiqueta="Paciente">{{ nombre(s) }}</td>
                  <td data-etiqueta="Tipo">{{ textoTipo[s.tipo] }}</td>
                  <td data-etiqueta="Fecha"><time [attr.datetime]="s.creadoEn">{{ fecha(s.creadoEn) }}</time></td>
                  <td data-etiqueta="Estado">{{ textoEstado[s.estado] }}</td>
                  <td>
                    <span class="marcas">
                      @if (s.identificadorEnUso) { <span class="chip chip--alerta"><dentapp-icon name="info" /> Ya tiene cuenta</span> }
                      @if (atrasada(s)) { <span class="chip chip--alerta"><dentapp-icon name="warning" /> Sin atender más de 72 h</span> }
                    </span>
                  </td>
                  <td class="accion-celda"><a mat-stroked-button class="btn-neutro" [routerLink]="['/portal-admin/solicitudes', s.id]" [attr.aria-label]="'Revisar la solicitud de ' + nombre(s)">Revisar</a></td>
                </tr>
              }
            </tbody>
          </table>
        }
      }
    }
  `,
})
export class PortalSolicitudes {
  private readonly servicio = inject(PortalAdminService);
  private readonly auth = inject(AuthService);
  protected readonly permisos = computed(() => permisosPortalAdmin(this.auth.usuario()?.rol));
  protected readonly estados = ESTADOS;
  protected readonly textoEstado = TEXTO_ESTADO_SOLICITUD;
  protected readonly textoTipo = TEXTO_TIPO;
  protected readonly filtro = signal<EstadoSolicitud>('PENDIENTE');
  protected readonly carga = crearCargaAdmin(() => this.servicio.solicitudes(this.filtro()));
  /** Más antigua primero. */
  protected readonly filas = computed<SolicitudCuenta[]>(() => [...(this.carga.datos() ?? [])].sort((a, b) => a.creadoEn.localeCompare(b.creadoEn)));
  protected readonly textoVacio = computed(() => VACIO[this.filtro()]);
  protected readonly resumen = computed(() => (this.carga.estado() === 'listo' ? (this.filas().length === 1 ? '1 solicitud' : `${this.filas().length} solicitudes`) : ''));
  protected readonly nombre = (s: SolicitudCuenta) => nombreCompleto(s.declarado);
  protected readonly fecha = fechaHora12;
  protected readonly atrasada = (s: SolicitudCuenta) => sinAtender72h(s);

  constructor() {
    void this.carga.cargar();
  }

  /** El navegador no desplaza el contenedor si el botón enfocado está parcialmente visible: se trae a la vista para que el foco no quede tapado. */
  protected mostrarFoco(e: FocusEvent): void {
    (e.target as HTMLElement | null)?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }

  protected elegir(estado: EstadoSolicitud): void {
    if (estado === this.filtro()) return;
    this.filtro.set(estado);
    void this.carga.cargar();
  }
}
