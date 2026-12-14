import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { Aviso } from '../../../shared/aviso/aviso';
import { Campo } from '../../../shared/campo/campo';
import { CONFLICTO_VERSION, mensajeErrorAgenda } from '../../../core/agenda/errores-agenda';

export interface DatosNombre {
  titulo: string;
  etiqueta: string;
  maximo: number;
  valor: string;
  accion: string;
  textoDuplicado: string;
  /** Compara sin distinguir mayúsculas ni tildes (lo decide la pantalla). */
  esDuplicado: (nombre: string) => boolean;
  /** Debe devolver `CONFLICTO_VERSION` si otra persona cambió el recurso (ver `ejecutarOConflicto`). */
  guardar: (nombre: string) => Promise<unknown>;
}

/** Normaliza para comparar nombres: sin mayúsculas, tildes ni espacios sobrantes. */
export function claveNombre(n: string): string {
  return n.normalize('NFD').replace(/\p{M}/gu, '').trim().replace(/\s+/g, ' ').toLowerCase();
}

/** `true` = guardado; `CONFLICTO_VERSION` = otra persona lo cambió (la pantalla recarga y avisa). */
export type ResultadoNombre = true | typeof CONFLICTO_VERSION;

/** Diálogo «Renombrar»: un campo de nombre con validación y errores del API. Cierra con `true` al guardar. */
@Component({
  selector: 'dentapp-nombre-dialogo',
  imports: [ReactiveFormsModule, MatDialogModule, MatButtonModule, Campo, Aviso],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 mat-dialog-title>{{ datos.titulo }}</h2>
    <mat-dialog-content>
      <dentapp-campo [etiqueta]="datos.etiqueta" [maxlength]="datos.maximo" [contador]="true" [control]="nombre" [autofoco]="true"
        [errores]="{ required: 'Escribe un nombre.', maxlength: 'Máximo ' + datos.maximo + ' caracteres.', duplicado: datos.textoDuplicado }" />
      @if (error()) { <dentapp-aviso kind="error" rol="alert">{{ error() }}</dentapp-aviso> }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button type="button" mat-dialog-close [disabled]="enCurso()">Cancelar</button>
      <button mat-flat-button type="button" [attr.aria-disabled]="enCurso()" (click)="guardar()">{{ enCurso() ? 'Guardando…' : datos.accion }}</button>
    </mat-dialog-actions>
  `,
})
export class NombreDialogo {
  protected readonly datos = inject<DatosNombre>(MAT_DIALOG_DATA);
  private readonly ref = inject<MatDialogRef<NombreDialogo, ResultadoNombre>>(MatDialogRef);
  protected readonly nombre = new FormControl(this.datos.valor, { nonNullable: true, validators: [Validators.required, Validators.maxLength(this.datos.maximo)] });
  protected readonly enCurso = signal(false);
  protected readonly error = signal('');

  protected async guardar(): Promise<void> {
    if (this.enCurso()) return;
    const valor = this.nombre.value.trim();
    this.nombre.setValue(valor);
    this.nombre.markAsTouched();
    if (!valor || this.nombre.hasError('maxlength')) return;
    if (claveNombre(valor) !== claveNombre(this.datos.valor) && this.datos.esDuplicado(valor)) {
      this.nombre.setErrors({ duplicado: true });
      return;
    }
    this.enCurso.set(true);
    this.error.set('');
    try {
      const r = await this.datos.guardar(valor);
      this.ref.close(r === CONFLICTO_VERSION ? CONFLICTO_VERSION : true);
    } catch (e) {
      this.error.set(mensajeErrorAgenda(e, { duplicado: this.datos.textoDuplicado }));
      this.enCurso.set(false);
    }
  }
}
