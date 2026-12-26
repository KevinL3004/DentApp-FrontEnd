import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, untracked } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatTabsModule } from '@angular/material/tabs';
import { RouterLink } from '@angular/router';
import { crearCarga } from '../../core/portal/carga';
import { PortalNotificacionesService } from '../../core/portal/portal-notificaciones.service';
import { PortalSesionService } from '../../core/portal/portal-sesion.service';
import { CitaPortal } from '../../core/portal/portal.models';
import { PortalService } from '../../core/portal/portal.service';
import { anteriores, citaPasadaSinResolver, fechaHoraPortal, proximas, puedeSubirComprobante, textoMotivoRechazo, vistaEstadoCita } from '../../core/portal/portal.util';
import { dineroApi } from '../../core/pacientes/plan.util';
import { Aviso } from '../../shared/aviso/aviso';
import { Icon } from '../../shared/state/icon';
import { State } from '../../shared/state/state';
import { PortalEstado } from './portal-estado';

/** P7. Mis citas: próximas y anteriores, con el estado siempre en texto, el cobro pendiente y el comprobante rechazado. */
@Component({
  selector: 'dentapp-portal-citas',
  imports: [NgTemplateOutlet, MatButtonModule, MatTabsModule, RouterLink, Aviso, Icon, State, PortalEstado],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    ul.lista { list-style: none; margin: var(--dentapp-space-4) 0 0; padding: 0; display: flex; flex-direction: column; gap: var(--dentapp-space-3); }
    li.cita { padding: var(--dentapp-space-4); border: 1px solid var(--dentapp-divider); border-radius: var(--dentapp-radius-md); background: var(--dentapp-surface); display: flex; flex-direction: column; gap: var(--dentapp-space-2); }
    .fecha { font-weight: 500; margin: 0; }
    .estado { display: inline-flex; align-items: center; gap: var(--dentapp-space-2); margin: 0; }
    .estado--warning dentapp-icon { color: var(--dentapp-warning); }
    .estado--success dentapp-icon { color: var(--dentapp-success); }
    .estado--error dentapp-icon { color: var(--dentapp-error); }
    .suave { color: var(--dentapp-ink-muted); margin: 0; }
    .cobro { font-variant-numeric: tabular-nums; }
    .pie { margin-block-start: var(--dentapp-space-4); }
  `,
  template: `
    <h1 class="titulo" tabindex="-1">Mis citas</h1>
    @if (avisos.noLeidas() > 0) {
      <dentapp-aviso kind="info" rol="status">Tienes avisos nuevos. <a routerLink="/portal/avisos">Ver avisos</a></dentapp-aviso>
    }
    <dentapp-portal-estado [estado]="carga.estado()" [mensaje]="carga.mensaje()" [espera]="carga.espera.restante()" [noEncontrado]="carga.noEncontrado()" (reintentar)="carga.cargar()" />
    @if (carga.estado() === 'listo') {
      @if (todas().length === 0) {
        <dentapp-state kind="empty" message="Todavía no tienes citas.">
          <a mat-stroked-button routerLink="/portal/apartar">Apartar una cita</a>
        </dentapp-state>
      } @else {
        <mat-tab-group animationDuration="0ms" mat-stretch-tabs="false" [dynamicHeight]="true">
          <mat-tab label="Próximas">
            @if (proximas().length === 0) { <p class="texto-suave">No tienes citas próximas.</p> } @else { <ng-container [ngTemplateOutlet]="listaTpl" [ngTemplateOutletContext]="{ $implicit: proximas() }" /> }
          </mat-tab>
          <mat-tab label="Anteriores">
            @if (anteriores().length === 0) { <p class="texto-suave">No tienes citas anteriores.</p> } @else { <ng-container [ngTemplateOutlet]="listaTpl" [ngTemplateOutletContext]="{ $implicit: anteriores() }" /> }
          </mat-tab>
        </mat-tab-group>
        <div class="pie">
          <a mat-stroked-button routerLink="/portal/apartar">Apartar una cita</a>
          <p class="texto-suave">Para cambiar o cancelar, llama a la clínica.@if (telefono()) { <a [href]="'tel:' + telefono()"> Llamar</a> }</p>
        </div>
      }
    }

    <ng-template #listaTpl let-citas>
      <ul class="lista">
        @for (c of citas; track c.id) {
          <li class="cita">
            <p class="fecha">{{ fecha(c) }}</p>
            <p class="suave">Con {{ c.doctor.nombre ?? 'tu doctor' }}</p>
            <p class="estado estado--{{ vista(c).tono }}"><dentapp-icon [name]="vista(c).icono" /> <span>{{ vista(c).texto }}</span></p>
            @if (c.cobroPendiente) { <p class="cobro">Falta pagar: {{ dinero(c.cobroPendiente.monto) }} ({{ c.cobroPendiente.tipo === 'ANTICIPO' ? 'anticipo' : 'reserva' }})</p> }
            @if (c.comprobante?.estado === 'RECHAZADO' && puedeSubir(c)) {
              <dentapp-aviso kind="error" rol="note">Tu comprobante no fue aceptado: {{ motivo(c) }}. Sube otro.</dentapp-aviso>
            }
            @if (c.estadoPortal === 'APARTADA_EN_REVISION' && !pasada(c)) { <p class="suave">La clínica está revisando tu comprobante.</p> }
            @if (pasada(c)) { <p class="suave">Tu cita sigue apartada. La clínica te contactará.</p> }
            @if (puedeSubir(c)) {
              <div><a mat-stroked-button [routerLink]="['/portal/citas', c.id, 'comprobante']">{{ c.comprobante?.estado === 'RECHAZADO' ? 'Subir otro comprobante' : 'Subir comprobante' }}</a></div>
            }
          </li>
        }
      </ul>
    </ng-template>
  `,
})
export class PortalCitas {
  private readonly sesion = inject(PortalSesionService);
  private readonly servicio = inject(PortalService);
  protected readonly avisos = inject(PortalNotificacionesService);

  protected readonly carga = crearCarga(() => this.servicio.citas(this.sesion.enlaceId()!));
  protected readonly todas = computed(() => this.carga.datos() ?? []);
  protected readonly proximas = computed(() => proximas(this.todas()));
  protected readonly anteriores = computed(() => anteriores(this.todas()));
  protected readonly telefono = computed(() => (this.sesion.enlaceActivo()?.clinica.telefono ?? '').replace(/[^\d+]/g, '') || null);

  protected readonly fecha = (c: CitaPortal) => fechaHoraPortal(c.inicio);
  protected readonly vista = (c: CitaPortal) => vistaEstadoCita(c);
  protected readonly dinero = dineroApi;
  protected readonly puedeSubir = (c: CitaPortal) => puedeSubirComprobante(c);
  protected readonly pasada = (c: CitaPortal) => citaPasadaSinResolver(c);
  protected readonly motivo = (c: CitaPortal) => textoMotivoRechazo(c.comprobante?.motivoRechazo);

  constructor() {
    effect(() => {
      if (this.sesion.enlaceId()) untracked(() => void this.carga.cargar());
    });
  }
}
