import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { Intencion } from '../../core/agenda/intencion';
import { leerError } from '../../core/http/api-error';
import { CuentaService } from '../../core/pacientes/cuenta.service';
import { ACCESO_CUENTA, BorradorAbono, ErroresAbono, MAX_REFERENCIA, MEDIOS_PAGO, hoyGuatemala, instantePago, validarAbono, validarComprobante } from '../../core/pacientes/cuenta.util';
import { mensajeErrorCuenta } from '../../core/pacientes/errores-plan';
import { MedioPago } from '../../core/pacientes/plan.models';
import { Aviso } from '../../shared/aviso/aviso';
import { Campo } from '../../shared/campo/campo';
import { MontoCampo } from '../../shared/monto-campo/monto-campo';
import { ponerErrores } from '../../shared/util/errores-campos';
import { normalizarMonto } from '../../shared/util/moneda';

export interface DatosAbonoDialogo {
  pacienteId: string;
}

/** Resultado al cerrar: `true` si se registró el abono (la pantalla recarga la cuenta); `undefined` si se canceló. */
export type ResultadoAbonoDialogo = true | undefined;

/**
 * Registrar un abono a cuenta (cualquier monto hasta el tope por pago de Q 20,000) y, después, adjuntar el comprobante.
 * El comprobante se ofrece justo tras registrar (un pago recién creado no tiene comprobante, así que no es un
 * «reemplazo»); después se adjunta o reemplaza desde la fila del pago en la cuenta.
 */
@Component({
  selector: 'dentapp-abono-dialogo',
  imports: [FormsModule, ReactiveFormsModule, MatDialogModule, MatButtonModule, MatFormFieldModule, MatSelectModule, Campo, MontoCampo, Aviso],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    mat-dialog-content { display: flex; flex-direction: column; gap: var(--dentapp-space-2); min-inline-size: min(520px, 80vw); }
    @media (min-width: 640px) { mat-dialog-content { min-inline-size: 480px; } }
    .campo { inline-size: 100%; }
  `,
  template: `
    <h2 mat-dialog-title>Registrar abono</h2>
    @if (!pagoId()) {
      <form (ngSubmit)="registrar()" novalidate>
        <mat-dialog-content>
          <dentapp-monto-campo etiqueta="Monto" [control]="monto" [requerido]="true" ayuda="Hasta Q 20,000.00 por pago." />
          <dentapp-campo etiqueta="Fecha de pago" tipo="date" [control]="fecha" />
          <mat-form-field appearance="outline" class="campo">
            <mat-label>Medio de pago</mat-label>
            <mat-select [formControl]="medio" aria-required="true">
              @for (m of medios; track m.valor) { <mat-option [value]="m.valor">{{ m.texto }}</mat-option> }
            </mat-select>
          </mat-form-field>
          <dentapp-campo [etiqueta]="etiquetaReferencia()" [control]="referencia" [maxlength]="maxReferencia" [contador]="true" />
          @if (error()) { <dentapp-aviso kind="error" rol="alert">{{ error() }}</dentapp-aviso> }
        </mat-dialog-content>
        <mat-dialog-actions align="end">
          <button mat-button type="button" mat-dialog-close [disabled]="enCurso()">Cancelar</button>
          <button mat-flat-button type="submit" [attr.aria-disabled]="enCurso()">{{ enCurso() ? 'Registrando…' : 'Registrar abono' }}</button>
        </mat-dialog-actions>
      </form>
    } @else {
      <mat-dialog-content>
        <dentapp-aviso kind="success" rol="status">Abono registrado.</dentapp-aviso>
        @if (adjuntado()) {
          <dentapp-aviso kind="success" rol="status">Comprobante adjuntado.</dentapp-aviso>
        } @else {
          <p class="texto-suave">Si tienes la boleta o captura del pago, adjúntala ahora (JPG o PNG, hasta 5 MB). Es opcional.</p>
          <input #archivo type="file" accept="image/jpeg,image/png" hidden (change)="elegir(archivo)" />
          <div>
            <button mat-stroked-button type="button" [attr.aria-disabled]="subiendo()" (click)="archivo.click()">{{ subiendo() ? 'Subiendo…' : 'Adjuntar comprobante' }}</button>
          </div>
        }
        @if (errorComprobante()) { <dentapp-aviso kind="error" rol="alert">{{ errorComprobante() }}</dentapp-aviso> }
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button mat-flat-button type="button" [attr.aria-disabled]="subiendo()" (click)="terminar()">Listo</button>
      </mat-dialog-actions>
    }
  `,
})
export class AbonoDialogo {
  protected readonly datos = inject<DatosAbonoDialogo>(MAT_DIALOG_DATA);
  private readonly ref = inject<MatDialogRef<AbonoDialogo, ResultadoAbonoDialogo>>(MatDialogRef);
  private readonly servicio = inject(CuentaService);
  private readonly intencion = new Intencion();

  protected readonly medios = MEDIOS_PAGO;
  protected readonly maxReferencia = MAX_REFERENCIA;
  protected readonly monto = new FormControl('', { nonNullable: true });
  protected readonly fecha = new FormControl(hoyGuatemala(), { nonNullable: true });
  protected readonly medio = new FormControl<MedioPago>('EFECTIVO', { nonNullable: true });
  protected readonly referencia = new FormControl('', { nonNullable: true });
  protected readonly enCurso = signal(false);
  protected readonly error = signal('');

  protected readonly pagoId = signal<string | null>(null);
  protected readonly subiendo = signal(false);
  protected readonly adjuntado = signal(false);
  protected readonly errorComprobante = signal('');
  private readonly medioActual = signal<MedioPago>('EFECTIVO');
  protected readonly etiquetaReferencia = computed(() => (this.medioActual() === 'EFECTIVO' ? 'Referencia (opcional)' : 'Referencia o boleta'));

  constructor() {
    this.medio.valueChanges.pipe(takeUntilDestroyed()).subscribe((m) => this.medioActual.set(m));
  }

  private borrador(): BorradorAbono {
    return { monto: this.monto.value, fecha: this.fecha.value, medio: this.medio.value, referencia: this.referencia.value };
  }

  protected async registrar(): Promise<void> {
    if (this.enCurso()) return;
    this.error.set('');
    const b = this.borrador();
    const hoy = hoyGuatemala();
    const errores: ErroresAbono = validarAbono(b, hoy);
    ponerErrores({ monto: this.monto, fecha: this.fecha, referencia: this.referencia }, errores);
    if (Object.keys(errores).length > 0) return;
    const referencia = b.referencia.trim();
    // El `opId` y el `id` se reutilizan al reintentar el mismo abono (p. ej. tras un corte de red): no se duplica.
    const { opId, id } = this.intencion.para(JSON.stringify(b));
    this.enCurso.set(true);
    try {
      const r = await this.servicio.abonar(this.datos.pacienteId, opId, id, {
        monto: normalizarMonto(b.monto),
        pagadoEn: instantePago(b.fecha, hoy),
        medio: b.medio,
        referencia: referencia || undefined,
      });
      this.intencion.concluir();
      this.ref.disableClose = true;
      this.pagoId.set(r.entidades?.pagos?.[0]?.id ?? id);
    } catch (e) {
      const r = leerError(e);
      if (r.status === 409 && r.codigo === 'OP_ID_EN_USO') this.intencion.concluir();
      if (r.status === 409 && r.codigo === 'REFERENCIA_DUPLICADA') ponerErrores({ referencia: this.referencia }, { referencia: 'Ya existe un pago con esa referencia.' });
      else if (r.status === 422 && r.codigo === 'REFERENCIA_REQUERIDA') ponerErrores({ referencia: this.referencia }, { referencia: 'Escribe la referencia o número de boleta.' });
      else if (r.status === 422 && r.codigo === 'FECHA_PAGO_INVALIDA') ponerErrores({ fecha: this.fecha }, { fecha: 'La fecha del pago no puede ser futura ni de hace más de 60 días.' });
      else if (r.status === 422 && r.codigo === 'MONTO_INVALIDO') ponerErrores({ monto: this.monto }, { monto: 'Ingresa un monto mayor que cero y hasta Q 20,000.00.' });
      else this.error.set(mensajeErrorCuenta(e));
      this.enCurso.set(false);
    }
  }

  protected async elegir(entrada: HTMLInputElement): Promise<void> {
    const archivo = entrada.files?.[0];
    entrada.value = '';
    const id = this.pagoId();
    if (!archivo || !id || this.subiendo()) return;
    this.errorComprobante.set('');
    const problema = validarComprobante(archivo);
    if (problema) {
      this.errorComprobante.set(problema);
      return;
    }
    this.subiendo.set(true);
    try {
      await this.servicio.adjuntarComprobante(id, archivo);
      this.adjuntado.set(true);
    } catch (e) {
      this.errorComprobante.set(mensajeErrorCuenta(e, { acceso: ACCESO_CUENTA.adjuntar }));
    } finally {
      this.subiendo.set(false);
    }
  }

  protected terminar(): void {
    if (this.subiendo()) return;
    this.ref.close(true);
  }
}
