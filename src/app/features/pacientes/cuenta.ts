import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { AuthService } from '../../core/auth/auth.service';
import { CuentaService } from '../../core/pacientes/cuenta.service';
import { conceptoMovimiento, movimientoAnulado, restaAlSaldo, textoEstadoMovimiento } from '../../core/pacientes/cuenta.util';
import { mensajeErrorCuenta } from '../../core/pacientes/errores-plan';
import { ExpedienteStore } from '../../core/pacientes/expediente.store';
import { EstadoCuenta, Movimiento } from '../../core/pacientes/plan.models';
import { centavosConSigno, dineroApi, dineroHablado, permisosPlan } from '../../core/pacientes/plan.util';
import { Icon } from '../../shared/state/icon';
import { State } from '../../shared/state/state';
import { fechaCorta } from '../../shared/util/fechas';
import { AbonoDialogo, DatosAbonoDialogo, ResultadoAbonoDialogo } from './abono-dialogo';

/** «Debe Q 450.00» / «A favor Q 20.00» / «Sin saldo pendiente». */
export function textoSaldoCuenta(saldo: string): string {
  const c = centavosConSigno(saldo);
  if (c === null) return 'Saldo no disponible';
  if (c === 0) return 'Sin saldo pendiente';
  return c > 0 ? `Debe ${dineroApi(saldo)}` : `A favor ${dineroApi(String(saldo).replace('-', ''))}`;
}

/** Pestaña «Cuenta»: movimientos con saldo acumulado y registro de abonos (los tres roles). Los totales los da el API. */
@Component({
  selector: 'dentapp-cuenta-paciente',
  imports: [MatButtonModule, Icon, State],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host { display: block; }
    .barra { display: flex; flex-wrap: wrap; gap: var(--dentapp-space-3); align-items: center; justify-content: space-between; margin-block-end: var(--dentapp-space-3); }
    .saldo { font-size: 1.25rem; font-weight: 500; margin: 0; font-variant-numeric: tabular-nums; }
    .saldo--favor { color: var(--dentapp-ink); }
    .retenido { color: var(--dentapp-ink-muted); margin: 0 0 var(--dentapp-space-3); font-variant-numeric: tabular-nums; }
    .num { text-align: end; font-variant-numeric: tabular-nums; }
    table.tabla th.num { text-align: end; }
    .anulado .monto { text-decoration: line-through; }
    .nota { display: block; color: var(--dentapp-ink-muted); font-size: 0.875rem; overflow-wrap: anywhere; }
    @media (max-width: 767px) { .num, table.tabla th.num { text-align: start; } }
  `,
  template: `
    <h2 class="subtitulo" tabindex="-1">Estado de cuenta</h2>
    @switch (estado()) {
      @case ('cargando') { <dentapp-state kind="loading" message="Cargando…" /> }
      @case ('error') {
        <dentapp-state kind="error" [message]="mensaje()"><button mat-stroked-button type="button" (click)="cargar()">Reintentar</button></dentapp-state>
      }
      @default {
        @if (cuenta(); as c) {
          <div class="barra">
            <p class="saldo" aria-live="polite"><dentapp-icon [name]="icono()" /> {{ saldoTexto() }}</p>
            <button mat-flat-button type="button" (click)="abonar()">Registrar abono</button>
          </div>
          @if (permisos().verRetenido && c.retenido) {
            <p class="retenido">Retenido por reservas y anticipos: {{ dinero(c.retenido) }}</p>
          }
          @if (c.movimientos.length === 0) {
            <dentapp-state kind="empty" message="Todavía no hay movimientos." />
          } @else {
            <table class="tabla">
              <caption class="sr-only">Movimientos de cuenta</caption>
              <thead>
                <tr>
                  <th scope="col">Fecha</th><th scope="col">Concepto</th><th scope="col">Estado</th>
                  <th scope="col" class="num">Monto</th><th scope="col" class="num">Saldo acumulado</th>
                </tr>
              </thead>
              <tbody>
                @for (m of c.movimientos; track $index) {
                  <tr [class.anulado]="anulado(m)">
                    <td data-etiqueta="Fecha">{{ fecha(m.fecha) }}</td>
                    <td>
                      {{ concepto(m) }}
                      @if (m.cubiertoPorAbono) { <span class="nota">Cubierto con abono ({{ dinero(m.cubiertoPorAbono) }})</span> }
                      @if (permisos().verMotivos && m.motivos; as mo) {
                        @if (mo.ajuste) { <span class="nota">Motivo del ajuste: {{ mo.ajuste }}</span> }
                        @if (mo.exoneracion) { <span class="nota">Motivo de la exoneración: {{ mo.exoneracion }}</span> }
                        @if (mo.anulacion) { <span class="nota">Motivo de la anulación: {{ mo.anulacion }}</span> }
                      }
                    </td>
                    <td data-etiqueta="Estado">{{ estadoTexto(m.estado) }}</td>
                    <td class="num monto" data-etiqueta="Monto" [attr.aria-label]="'Monto: ' + hablado(m)">{{ monto(m) }}</td>
                    <td class="num" data-etiqueta="Saldo acumulado" [attr.aria-label]="'Saldo acumulado: ' + habladoSaldo(m)">{{ dinero(m.saldoAcumulado) }}</td>
                  </tr>
                }
              </tbody>
            </table>
          }
        }
      }
    }
  `,
})
export class CuentaPaciente {
  private readonly store = inject(ExpedienteStore);
  private readonly servicio = inject(CuentaService);
  private readonly auth = inject(AuthService);
  private readonly dialogo = inject(MatDialog);
  private readonly snack = inject(MatSnackBar);

  protected readonly permisos = computed(() => permisosPlan(this.auth.usuario()?.rol));
  protected readonly estado = signal<'cargando' | 'listo' | 'error'>('cargando');
  protected readonly mensaje = signal('');
  protected readonly cuenta = signal<EstadoCuenta | null>(null);
  protected readonly saldoTexto = computed(() => textoSaldoCuenta(this.cuenta()?.saldo ?? ''));
  protected readonly icono = computed(() => ((centavosConSigno(this.cuenta()?.saldo ?? '') ?? 0) < 0 ? 'check_circle' : 'info') as 'check_circle' | 'info');
  protected readonly fecha = fechaCorta;
  protected readonly dinero = dineroApi;
  protected readonly concepto = conceptoMovimiento;
  protected readonly estadoTexto = textoEstadoMovimiento;
  protected readonly anulado = movimientoAnulado;
  private pedido = 0;

  constructor() {
    effect(() => {
      if (this.store.id()) untracked(() => void this.cargar());
    });
  }

  /** Los pagos y abonos restan: el API los entrega positivos y se muestran con «−». */
  protected monto(m: Movimiento): string {
    return restaAlSaldo(m) ? dineroApi('-' + m.monto) : dineroApi(m.monto);
  }
  protected hablado(m: Movimiento): string {
    return restaAlSaldo(m) ? dineroHablado('-' + m.monto) : dineroHablado(m.monto);
  }
  protected habladoSaldo(m: Movimiento): string {
    return dineroHablado(m.saldoAcumulado);
  }

  /** `silencioso`: refresca sin volver a «cargando» (tras registrar un abono). */
  protected async cargar(silencioso = false): Promise<boolean> {
    const n = ++this.pedido;
    if (!silencioso) this.estado.set('cargando');
    try {
      const c = await this.servicio.estadoCuenta(this.store.id());
      if (n !== this.pedido) return true;
      this.cuenta.set(c);
      this.estado.set('listo');
      return true;
    } catch (e) {
      if (n !== this.pedido) return false;
      if (!silencioso) {
        this.mensaje.set(mensajeErrorCuenta(e, { noEncontrado: 'No encontramos este paciente. Puede que ya no esté disponible.' }));
        this.estado.set('error');
      }
      return false;
    }
  }

  protected abonar(): void {
    this.dialogo
      .open<AbonoDialogo, DatosAbonoDialogo, ResultadoAbonoDialogo>(AbonoDialogo, { maxWidth: '560px', data: { pacienteId: this.store.id() } })
      .afterClosed()
      .subscribe((r) => {
        if (r) void this.despuesDeAbonar();
      });
  }

  private async despuesDeAbonar(): Promise<void> {
    const ok = await this.cargar(true);
    void this.store.recargar();
    this.snack.open(ok ? `Abono registrado. Nuevo saldo: ${this.saldoTexto()}.` : 'Abono registrado. Actualiza la pantalla para ver el saldo.', undefined, { duration: 5000 });
  }
}
