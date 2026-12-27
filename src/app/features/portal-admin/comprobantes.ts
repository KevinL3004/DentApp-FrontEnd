import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { crearCargaAdmin } from '../../core/portal-admin/carga-admin';
import { ComprobantePendiente } from '../../core/portal-admin/portal-admin.models';
import { PortalAdminService } from '../../core/portal-admin/portal-admin.service';
import { fechaHora12, hace, nombreCompleto, textoMedio } from '../../core/portal-admin/portal-admin.util';
import { Aviso } from '../../shared/aviso/aviso';
import { State } from '../../shared/state/state';
import { fechaCorta } from '../../shared/util/fechas';
import { centavosDeApi, formatoQuetzales } from '../../shared/util/moneda';
import { ComprobanteDialogo, DatosComprobanteDialogo, ResultadoComprobanteDialogo } from './comprobante-dialogo';

/** A4. Bandeja «Pagos por validar» (todo el personal): comprobantes que subieron los pacientes, los más antiguos primero. */
@Component({
  selector: 'dentapp-portal-comprobantes',
  imports: [MatButtonModule, Aviso, State],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host { display: block; }
    dentapp-aviso { margin-block-end: var(--dentapp-space-3); }
    .cifras { font-variant-numeric: tabular-nums; }
    .accion-celda { text-align: end; }
    @media (max-width: 767px) { .accion-celda { text-align: start; } }
  `,
  template: `
    <h1 class="titulo" tabindex="-1">Pagos por validar</h1>
    <p class="texto-suave">Comprobantes que subieron los pacientes para confirmar su cita. Al validar se registra el pago y la cita queda confirmada.</p>
    @if (aviso()) { <dentapp-aviso kind="warning" rol="alert">{{ aviso() }}</dentapp-aviso> }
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
          <dentapp-state kind="empty" message="No hay comprobantes por validar." />
        } @else {
          <table class="tabla">
            <caption class="sr-only">Comprobantes por validar</caption>
            <thead><tr><th scope="col">Paciente</th><th scope="col">Cita</th><th scope="col">Monto</th><th scope="col">Fecha de pago</th><th scope="col">Medio</th><th scope="col">Referencia</th><th scope="col">Subido</th><th scope="col"><span class="sr-only">Acción</span></th></tr></thead>
            <tbody>
              @for (c of filas(); track c.id) {
                <tr>
                  <td data-etiqueta="Paciente">{{ nombre(c) }}</td>
                  <td data-etiqueta="Cita">{{ fechaHora(c.cita.inicio) }}</td>
                  <td data-etiqueta="Monto" class="cifras">{{ monto(c) }}</td>
                  <td data-etiqueta="Fecha de pago">{{ fecha(c.pagadoEn) }}</td>
                  <td data-etiqueta="Medio">{{ medio(c.medio) }}</td>
                  <td data-etiqueta="Referencia">{{ c.referencia }}</td>
                  <td data-etiqueta="Subido">{{ hace(c.creadoEn) }}</td>
                  <td class="accion-celda"><button mat-stroked-button type="button" class="btn-neutro" [attr.aria-label]="'Revisar el comprobante de ' + nombre(c)" (click)="revisar(c)">Revisar</button></td>
                </tr>
              }
            </tbody>
          </table>
        }
      }
    }
  `,
})
export class PortalComprobantes {
  private readonly servicio = inject(PortalAdminService);
  private readonly dialogo = inject(MatDialog);
  private readonly snack = inject(MatSnackBar);
  protected readonly carga = crearCargaAdmin(() => this.servicio.comprobantes('PENDIENTE'));
  /** Más antiguo primero. */
  protected readonly filas = computed<ComprobantePendiente[]>(() => [...(this.carga.datos() ?? [])].sort((a, b) => a.creadoEn.localeCompare(b.creadoEn)));
  protected readonly resumen = computed(() => (this.carga.estado() === 'listo' ? (this.filas().length === 1 ? '1 comprobante' : `${this.filas().length} comprobantes`) : ''));
  protected readonly aviso = signal('');
  protected readonly nombre = (c: ComprobantePendiente) => nombreCompleto(c.paciente);
  protected readonly fechaHora = fechaHora12;
  protected readonly fecha = fechaCorta;
  protected readonly medio = textoMedio;
  protected readonly hace = (iso: string) => hace(iso);
  protected readonly monto = (c: ComprobantePendiente) => {
    const cent = centavosDeApi(c.monto);
    return cent === null ? c.monto : formatoQuetzales(cent);
  };

  constructor() {
    void this.carga.cargar();
  }

  protected revisar(c: ComprobantePendiente): void {
    this.aviso.set('');
    this.dialogo
      .open<ComprobanteDialogo, DatosComprobanteDialogo, ResultadoComprobanteDialogo>(ComprobanteDialogo, { maxWidth: '640px', data: { comprobante: c } })
      .afterClosed()
      .subscribe((r) => {
        if (r === 'validado' || r === 'rechazado') {
          this.snack.open(r === 'validado' ? 'Pago registrado y cita confirmada.' : 'Comprobante rechazado. Se avisó al paciente.', undefined, { duration: 5000 });
          void this.carga.cargar(true);
        } else if (r) {
          this.aviso.set(r.recargar);
          void this.carga.cargar(true);
        }
      });
  }
}
