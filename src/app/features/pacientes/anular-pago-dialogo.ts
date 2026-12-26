import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormControl, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { Intencion } from '../../core/agenda/intencion';
import { leerError } from '../../core/http/api-error';
import { CuentaService } from '../../core/pacientes/cuenta.service';
import { ACCESO_CUENTA } from '../../core/pacientes/cuenta.util';
import { mensajeErrorCuenta, pagoDesactualizado } from '../../core/pacientes/errores-plan';
import { MAX_MOTIVO, validarMotivo } from '../../core/pacientes/plan.util';
import { Aviso } from '../../shared/aviso/aviso';
import { Campo } from '../../shared/campo/campo';
import { ponerErrores } from '../../shared/util/errores-campos';

export interface DatosAnularPago {
  pagoId: string;
  /** `pagoVersion` de la fila: se envía como `versionEsperada`. */
  version: number;
  /** Texto para identificar el pago en el diálogo, p. ej. «Abono a cuenta · Q 150.00». */
  descripcion: string;
}

/** `true` si se anuló; `{ desactualizado }` si el pago cambió o ya estaba anulado (la pantalla recarga y avisa); `undefined` si se canceló. */
export type ResultadoAnularPago = true | { desactualizado: string } | undefined;

/** Anular un pago (solo DOCTOR y ENCARGADA): motivo obligatorio (3–200). El relleno de error es lo destructivo, solo dentro del diálogo. */
@Component({
  selector: 'dentapp-anular-pago-dialogo',
  imports: [FormsModule, ReactiveFormsModule, MatDialogModule, MatButtonModule, Campo, Aviso],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    mat-dialog-content { display: flex; flex-direction: column; gap: var(--dentapp-space-2); min-inline-size: min(480px, 80vw); }
    .destructiva { --mat-button-filled-container-color: var(--dentapp-error); --mat-button-filled-label-text-color: var(--dentapp-on-error); }
    p { margin: 0; }
  `,
  template: `
    <h2 mat-dialog-title>Anular pago</h2>
    <form (ngSubmit)="anular()" novalidate>
      <mat-dialog-content>
        <p>{{ datos.descripcion }}</p>
        <dentapp-aviso kind="warning" rol="note">El pago dejará de contar en el saldo. Queda registrado el motivo y no se puede deshacer.</dentapp-aviso>
        <dentapp-campo etiqueta="Motivo" [control]="motivo" [maxlength]="maxMotivo" [contador]="true" />
        @if (error()) { <dentapp-aviso kind="error" rol="alert">{{ error() }}</dentapp-aviso> }
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button mat-button type="button" mat-dialog-close [disabled]="enCurso()">Cancelar</button>
        <button mat-flat-button type="submit" class="destructiva" [attr.aria-disabled]="enCurso()">{{ enCurso() ? 'Anulando…' : 'Anular pago' }}</button>
      </mat-dialog-actions>
    </form>
  `,
})
export class AnularPagoDialogo {
  protected readonly datos = inject<DatosAnularPago>(MAT_DIALOG_DATA);
  private readonly ref = inject<MatDialogRef<AnularPagoDialogo, ResultadoAnularPago>>(MatDialogRef);
  private readonly servicio = inject(CuentaService);
  private readonly intencion = new Intencion();

  protected readonly maxMotivo = MAX_MOTIVO;
  protected readonly motivo = new FormControl('', { nonNullable: true });
  protected readonly enCurso = signal(false);
  protected readonly error = signal('');

  protected async anular(): Promise<void> {
    if (this.enCurso()) return;
    this.error.set('');
    const problema = validarMotivo(this.motivo.value);
    ponerErrores({ motivo: this.motivo }, { motivo: problema || undefined });
    if (problema) return;
    const motivo = this.motivo.value.trim();
    // Sin la versión en la huella: reintentar tras un corte de red reutiliza el `opId` (el servidor no anula dos veces).
    const { opId } = this.intencion.para(JSON.stringify({ pago: this.datos.pagoId, motivo }));
    this.enCurso.set(true);
    this.ref.disableClose = true;
    try {
      await this.servicio.anularPago(this.datos.pagoId, opId, this.datos.version, motivo);
      this.intencion.concluir();
      this.ref.close(true);
    } catch (e) {
      if (leerError(e).codigo === 'OP_ID_EN_USO') this.intencion.concluir();
      if (pagoDesactualizado(e)) {
        this.ref.close({ desactualizado: mensajeErrorCuenta(e, { acceso: ACCESO_CUENTA.anular }) });
        return;
      }
      this.error.set(mensajeErrorCuenta(e, { acceso: ACCESO_CUENTA.anular }));
      this.enCurso.set(false);
      this.ref.disableClose = false;
    }
  }
}
