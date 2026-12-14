import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { mensajeError } from '../../core/http/api-error';
import { Aviso } from '../aviso/aviso';

export interface DatosConfirmar<T = unknown> {
  titulo: string;
  cuerpo: string;
  accion: string;
  /** Texto del botón de cancelar (por defecto «Cancelar»). */
  cancelar?: string;
  /** Casilla que habilita la acción (p. ej. "Confirmé que es la persona"). */
  casilla?: string;
  destructiva?: boolean;
  /** Se ejecuta al confirmar; si falla el diálogo sigue abierto mostrando el error. */
  ejecutar: () => Promise<T>;
  /** Traduce errores propios de la acción (si no, se usa el catálogo general). */
  mensajeError?: (e: unknown) => string | null;
}

/** Diálogo de confirmación genérico. Cierra con el resultado de `ejecutar` o con `undefined` si se cancela. */
@Component({
  selector: 'dentapp-confirmar',
  imports: [MatDialogModule, MatButtonModule, MatCheckboxModule, Aviso],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 mat-dialog-title>{{ datos.titulo }}</h2>
    <mat-dialog-content>
      <p>{{ datos.cuerpo }}</p>
      @if (datos.casilla) {
        <mat-checkbox [checked]="marcada()" (change)="marcada.set($event.checked)">{{ datos.casilla }}</mat-checkbox>
      }
      @if (error()) {
        <dentapp-aviso kind="error" rol="alert">{{ error() }}</dentapp-aviso>
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button type="button" mat-dialog-close [disabled]="enCurso()" cdkFocusInitial>{{ datos.cancelar ?? 'Cancelar' }}</button>
      <button
        mat-flat-button
        type="button"
        [class.destructiva]="datos.destructiva"
        [disabled]="enCurso() || (datos.casilla && !marcada())"
        (click)="confirmar()"
      >
        {{ enCurso() ? 'Procesando…' : datos.accion }}
      </button>
    </mat-dialog-actions>
  `,
  styles: `
    .destructiva { --mat-button-filled-container-color: var(--dentapp-error); --mat-button-filled-label-text-color: var(--dentapp-on-primary); }
    dentapp-aviso { margin-block-start: var(--dentapp-space-3); }
    mat-dialog-content p { margin-block-start: 0; }
  `,
})
export class Confirmar {
  protected readonly datos = inject<DatosConfirmar>(MAT_DIALOG_DATA);
  private readonly ref = inject<MatDialogRef<Confirmar, unknown>>(MatDialogRef);
  protected readonly marcada = signal(false);
  protected readonly enCurso = signal(false);
  protected readonly error = signal<string | null>(null);

  constructor() {
    this.ref.disableClose = false;
  }

  protected async confirmar(): Promise<void> {
    if (this.enCurso()) return;
    this.enCurso.set(true);
    this.error.set(null);
    this.ref.disableClose = true;
    try {
      this.ref.close(await this.datos.ejecutar());
    } catch (e) {
      this.error.set(this.datos.mensajeError?.(e) ?? mensajeError(e));
      this.enCurso.set(false);
      this.ref.disableClose = false;
    }
  }
}
