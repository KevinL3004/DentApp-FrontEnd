import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { AuthService } from '../../core/auth/auth.service';
import { CuentaService } from '../../core/pacientes/cuenta.service';
import {
  ACCESO_CUENTA, AccionesPago, accionesPago, clavesMovimientos, conceptoMovimiento, hayAccionesPago, movimientoAnulado, restaAlSaldo, textoEstadoMovimiento, urlComprobanteSegura, validarComprobante,
} from '../../core/pacientes/cuenta.util';
import { mensajeErrorCuenta } from '../../core/pacientes/errores-plan';
import { ExpedienteStore } from '../../core/pacientes/expediente.store';
import { EstadoCuenta, Movimiento } from '../../core/pacientes/plan.models';
import { centavosConSigno, dineroApi, dineroHablado, permisosPlan } from '../../core/pacientes/plan.util';
import { Aviso } from '../../shared/aviso/aviso';
import { Icon } from '../../shared/state/icon';
import { State } from '../../shared/state/state';
import { fechaCorta } from '../../shared/util/fechas';
import { AbonoDialogo, DatosAbonoDialogo, ResultadoAbonoDialogo } from './abono-dialogo';
import { AnularPagoDialogo, DatosAnularPago, ResultadoAnularPago } from './anular-pago-dialogo';

/** Vida del enlace mostrado cuando el navegador bloquea la ventana (la URL firmada dura ≈ 5 min). */
export const ENLACE_MS = 5 * 60 * 1000;

/** Una fila del estado de cuenta con su clave estable y las acciones que le tocan al rol. */
interface FilaCuenta {
  clave: string;
  m: Movimiento;
  acc: AccionesPago;
}

/** «Debe Q 450.00» / «A favor Q 20.00» / «Sin saldo pendiente». */
export function textoSaldoCuenta(saldo: string): string {
  const c = centavosConSigno(saldo);
  if (c === null) return 'Saldo no disponible';
  if (c === 0) return 'Sin saldo pendiente';
  return c > 0 ? `Debe ${dineroApi(saldo)}` : `A favor ${dineroApi(String(saldo).replace('-', ''))}`;
}

/**
 * Pestaña «Cuenta»: movimientos con saldo acumulado, registro de abonos y acciones por pago (los tres roles; el API revalida):
 * ver / adjuntar comprobante (reemplazar y anular solo DOCTOR y ENCARGADA). Los totales los da el API.
 */
@Component({
  selector: 'dentapp-cuenta-paciente',
  imports: [MatButtonModule, Aviso, Icon, State],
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
    .fila-acc { display: flex; flex-wrap: wrap; gap: var(--dentapp-space-1); justify-content: flex-end; }
    .enlace { margin-block-start: var(--dentapp-space-1); }
    .nota { display: block; color: var(--dentapp-ink-muted); font-size: 0.875rem; overflow-wrap: anywhere; }
    @media (max-width: 767px) { .num, table.tabla th.num { text-align: start; } .fila-acc { justify-content: flex-start; } }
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
          @if (errorAccion()) { <dentapp-aviso kind="error" rol="alert">{{ errorAccion() }}</dentapp-aviso> }
          @if (enlace(); as e) {
            <dentapp-aviso kind="info" rol="status">
              El navegador bloqueó la ventana. <a class="enlace" [href]="e" target="_blank" rel="noopener noreferrer">Abrir comprobante</a> (el enlace caduca en unos minutos).
            </dentapp-aviso>
          }
          <input #archivo type="file" accept="image/jpeg,image/png" hidden (change)="elegir(archivo)" />
          @if (c.movimientos.length === 0) {
            <dentapp-state kind="empty" message="Todavía no hay movimientos." />
          } @else {
            <table class="tabla">
              <caption class="sr-only">Movimientos de cuenta</caption>
              <thead>
                <tr>
                  <th scope="col">Fecha</th><th scope="col">Concepto</th><th scope="col">Estado</th>
                  <th scope="col" class="num">Monto</th><th scope="col" class="num">Saldo acumulado</th>
                  @if (hayAcciones()) { <th scope="col">Acciones</th> }
                </tr>
              </thead>
              <tbody>
                @for (f of filas(); track f.clave) {
                  @let m = f.m;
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
                    @if (hayAcciones()) {
                      <td>
                        @if (hay(f.acc)) {
                          <div class="fila-acc">
                            @if (f.acc.ver) {
                              <button mat-stroked-button type="button" class="btn-neutro" [attr.aria-disabled]="ocupado() === f.acc.pagoId" [attr.aria-label]="'Ver comprobante: ' + etiquetaFila(m)" (click)="ver(f)">Ver comprobante</button>
                            }
                            @if (f.acc.adjuntar || f.acc.reemplazar) {
                              <button mat-stroked-button type="button" class="btn-neutro" [attr.aria-disabled]="ocupado() === f.acc.pagoId" [attr.aria-label]="(f.acc.reemplazar ? 'Reemplazar comprobante: ' : 'Adjuntar comprobante: ') + etiquetaFila(m)" (click)="elegirArchivo(f.acc.pagoId!, f.acc.reemplazar, archivo)">{{ f.acc.reemplazar ? 'Reemplazar comprobante' : 'Adjuntar comprobante' }}</button>
                            }
                            @if (f.acc.anular) {
                              <button mat-stroked-button type="button" class="btn-peligro" [attr.aria-label]="'Anular pago: ' + etiquetaFila(m)" (click)="anularPago(m)">Anular pago</button>
                            }
                          </div>
                        }
                      </td>
                    }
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
  protected readonly errorAccion = signal('');
  /** Enlace temporal del comprobante cuando el navegador bloquea la ventana nueva. */
  protected readonly enlace = signal<string | null>(null);
  /** Id del pago con una acción en curso (evita doble envío). */
  protected readonly ocupado = signal<string | null>(null);
  protected readonly filas = computed<FilaCuenta[]>(() => {
    const movs = this.cuenta()?.movimientos ?? [];
    const claves = clavesMovimientos(movs);
    const permisos = this.permisos();
    return movs.map((m, i) => ({ clave: claves[i], m, acc: accionesPago(m, permisos) }));
  });
  protected readonly hayAcciones = computed(() => this.filas().some((f) => hayAccionesPago(f.acc)));
  protected readonly hay = hayAccionesPago;
  protected readonly saldoTexto = computed(() => textoSaldoCuenta(this.cuenta()?.saldo ?? ''));
  protected readonly icono = computed(() => ((centavosConSigno(this.cuenta()?.saldo ?? '') ?? 0) < 0 ? 'check_circle' : 'info') as 'check_circle' | 'info');
  protected readonly fecha = fechaCorta;
  protected readonly dinero = dineroApi;
  protected readonly concepto = conceptoMovimiento;
  protected readonly estadoTexto = textoEstadoMovimiento;
  protected readonly anulado = movimientoAnulado;
  private pedido = 0;

  /** Pago al que se le va a adjuntar el archivo que elija la persona. */
  private pagoParaAdjuntar: string | null = null;
  private reemplaza = false;
  private temporizadorEnlace: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    effect(() => {
      if (this.store.id()) untracked(() => void this.cargar());
    });
    inject(DestroyRef).onDestroy(() => clearTimeout(this.temporizadorEnlace));
  }

  /** «Abono a cuenta · Q 150.00 (05/01/2027)»: identifica la fila para lectores de pantalla. */
  protected etiquetaFila(m: Movimiento): string {
    return `${conceptoMovimiento(m)} ${dineroApi(m.monto)}, ${fechaCorta(m.fecha)}`;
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

  // ----- acciones por fila -----

  /** Pide la URL temporal del comprobante y la abre en otra pestaña. 404 → «Comprobante no disponible». */
  protected async ver(f: FilaCuenta): Promise<void> {
    const archivoId = f.m.comprobanteArchivoId;
    const pagoId = f.acc.pagoId;
    if (!archivoId || !pagoId || this.ocupado()) return;
    this.errorAccion.set('');
    this.enlace.set(null);
    this.ocupado.set(pagoId);
    // La ventana se abre dentro del clic (si no, el navegador la bloquea tras el `await`) y se navega después.
    const ventana = window.open('about:blank', '_blank');
    if (ventana) ventana.opener = null;
    try {
      const r = await this.servicio.urlArchivo(archivoId);
      const url = urlComprobanteSegura(r?.url);
      if (!url) {
        ventana?.close();
        this.errorAccion.set('Comprobante no disponible.');
      } else if (ventana) ventana.location.replace(url);
      else this.mostrarEnlace(url);
    } catch (e) {
      ventana?.close();
      this.errorAccion.set(mensajeErrorCuenta(e, { noEncontrado: 'Comprobante no disponible.', acceso: ACCESO_CUENTA.ver }));
    } finally {
      this.ocupado.set(null);
    }
  }

  /** El enlace firmado caduca en unos minutos: se retira a los 5 min (o al salir de la pantalla). */
  private mostrarEnlace(url: string): void {
    this.enlace.set(url);
    clearTimeout(this.temporizadorEnlace);
    this.temporizadorEnlace = setTimeout(() => this.enlace.set(null), ENLACE_MS);
  }

  protected elegirArchivo(pagoId: string, reemplaza: boolean, entrada: HTMLInputElement): void {
    if (this.ocupado()) return;
    this.pagoParaAdjuntar = pagoId;
    this.reemplaza = reemplaza;
    entrada.click();
  }

  /** Adjunta (o reemplaza) el comprobante del pago elegido; el API decide si la persona puede reemplazar. */
  protected async elegir(entrada: HTMLInputElement): Promise<void> {
    const archivo = entrada.files?.[0];
    entrada.value = '';
    const pagoId = this.pagoParaAdjuntar;
    const reemplaza = this.reemplaza;
    this.pagoParaAdjuntar = null;
    if (!archivo || !pagoId || this.ocupado()) return;
    this.errorAccion.set('');
    this.enlace.set(null);
    const problema = validarComprobante(archivo);
    if (problema) {
      this.errorAccion.set(problema);
      return;
    }
    this.ocupado.set(pagoId);
    try {
      await this.servicio.adjuntarComprobante(pagoId, archivo);
      this.snack.open('Comprobante adjuntado.', undefined, { duration: 5000 });
    } catch (e) {
      this.errorAccion.set(mensajeErrorCuenta(e, { acceso: reemplaza ? ACCESO_CUENTA.reemplazar : ACCESO_CUENTA.adjuntar }));
    } finally {
      this.ocupado.set(null);
    }
    await this.cargar(true);
  }

  protected anularPago(m: Movimiento): void {
    if (!m.pagoId || m.pagoVersion === undefined) return;
    const datos: DatosAnularPago = { pagoId: m.pagoId, version: m.pagoVersion, descripcion: this.etiquetaFila(m) };
    this.errorAccion.set('');
    this.dialogo
      .open<AnularPagoDialogo, DatosAnularPago, ResultadoAnularPago>(AnularPagoDialogo, { maxWidth: '560px', data: datos })
      .afterClosed()
      .subscribe((r) => {
        if (r === true) void this.despuesDeAnular();
        else if (r) void this.cargar(true).then(() => this.errorAccion.set(r.desactualizado));
      });
  }

  private async despuesDeAnular(): Promise<void> {
    const ok = await this.cargar(true);
    void this.store.recargar();
    this.snack.open(ok ? `Pago anulado. Nuevo saldo: ${this.saldoTexto()}.` : 'Pago anulado. Actualiza la pantalla para ver el saldo.', undefined, { duration: 5000 });
  }
}
