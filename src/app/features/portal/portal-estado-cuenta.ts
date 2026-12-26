import { ChangeDetectionStrategy, Component, computed, effect, inject, untracked } from '@angular/core';
import { crearCarga } from '../../core/portal/carga';
import { conceptoMovimiento, restaAlSaldo, textoEstadoMovimiento } from '../../core/pacientes/cuenta.util';
import { textoSaldo } from '../../core/pacientes/expediente.util';
import { Movimiento } from '../../core/pacientes/plan.models';
import { centavosConSigno, dineroApi, dineroHablado } from '../../core/pacientes/plan.util';
import { PortalSesionService } from '../../core/portal/portal-sesion.service';
import { PortalService } from '../../core/portal/portal.service';
import { Icon } from '../../shared/state/icon';
import { State } from '../../shared/state/state';
import { fechaCorta } from '../../shared/util/fechas';
import { PortalEstado } from './portal-estado';
import { PortalInfoNav } from './portal-info-nav';

/** Filas que el paciente no ve: lo anulado y lo exonerado no se muestra ni se infiere (decisión de producto, PP-35). */
export const visibleParaPaciente = (m: Pick<Movimiento, 'estado'>): boolean => m.estado !== 'ANULADO' && m.estado !== 'EXONERADO';

/** P9. Estado de cuenta en solo lectura: sin acciones ni motivos; los totales los da el API (el cliente no calcula). */
@Component({
  selector: 'dentapp-portal-estado-cuenta',
  imports: [Icon, State, PortalEstado, PortalInfoNav],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .saldo { font-size: 1.25rem; font-weight: 500; margin: 0 0 var(--dentapp-space-4); font-variant-numeric: tabular-nums; }
    .num { text-align: end; font-variant-numeric: tabular-nums; }
    table.tabla th.num { text-align: end; }
    .nota { display: block; color: var(--dentapp-ink-muted); font-size: 0.875rem; }
    @media (max-width: 767px) { .num, table.tabla th.num { text-align: start; } }
  `,
  template: `
    <h1 class="titulo" tabindex="-1">Estado de cuenta</h1>
    <dentapp-portal-info-nav />
    <dentapp-portal-estado [estado]="carga.estado()" [mensaje]="carga.mensaje()" [espera]="carga.espera.restante()" [noEncontrado]="carga.noEncontrado()" (reintentar)="carga.cargar()" />
    @if (carga.estado() === 'listo' && carga.datos(); as c) {
      <p class="saldo" aria-live="polite"><dentapp-icon [name]="icono()" /> {{ saldo() }}</p>
      @if (filas().length === 0) {
        <dentapp-state kind="empty" message="Todavía no hay movimientos." />
      } @else {
        <table class="tabla">
          <caption class="sr-only">Movimientos de cuenta</caption>
          <thead>
            <tr><th scope="col">Fecha</th><th scope="col">Concepto</th><th scope="col">Estado</th><th scope="col" class="num">Monto</th><th scope="col" class="num">Saldo acumulado</th></tr>
          </thead>
          <tbody>
            @for (m of filas(); track $index) {
              <tr>
                <td data-etiqueta="Fecha">{{ fecha(m.fecha) }}</td>
                <td>
                  {{ concepto(m) }}
                  @if (m.cubiertoPorAbono) { <span class="nota">Cubierto con abono ({{ dinero(m.cubiertoPorAbono) }})</span> }
                  @if (m.estado === 'RETENIDO') { <span class="nota">La reserva no se devuelve si cancelas o no asistes.</span> }
                </td>
                <td data-etiqueta="Estado">{{ estadoTexto(m.estado) }}</td>
                <td class="num" data-etiqueta="Monto" [attr.aria-label]="'Monto: ' + hablado(monto(m))">{{ dinero(monto(m)) }}</td>
                <td class="num" data-etiqueta="Saldo acumulado" [attr.aria-label]="'Saldo acumulado: ' + hablado(m.saldoAcumulado)">{{ dinero(m.saldoAcumulado) }}</td>
              </tr>
            }
          </tbody>
        </table>
      }
    }
  `,
})
export class PortalEstadoCuenta {
  private readonly sesion = inject(PortalSesionService);
  private readonly servicio = inject(PortalService);

  protected readonly carga = crearCarga(() => this.servicio.estadoCuenta(this.sesion.enlaceId()!));
  protected readonly filas = computed(() => (this.carga.datos()?.movimientos ?? []).filter(visibleParaPaciente));
  protected readonly saldo = computed(() => textoSaldo(this.carga.datos()?.saldo ?? ''));
  protected readonly icono = computed(() => ((centavosConSigno(this.carga.datos()?.saldo ?? '') ?? 1) <= 0 ? 'check_circle' : 'info') as 'check_circle' | 'info');

  protected readonly fecha = fechaCorta;
  protected readonly dinero = dineroApi;
  protected readonly hablado = dineroHablado;
  protected readonly concepto = conceptoMovimiento;
  protected readonly estadoTexto = textoEstadoMovimiento;
  /** Los pagos y abonos restan: el API los entrega positivos y se muestran con «−». */
  protected readonly monto = (m: Movimiento): string => (restaAlSaldo(m) ? '-' + m.monto : m.monto);

  constructor() {
    effect(() => {
      if (this.sesion.enlaceId()) untracked(() => void this.carga.cargar());
    });
  }
}
