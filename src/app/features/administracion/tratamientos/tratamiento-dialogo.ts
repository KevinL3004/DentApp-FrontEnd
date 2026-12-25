import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormControl, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { leerError } from '../../../core/http/api-error';
import { mensajeErrorPlan } from '../../../core/pacientes/errores-plan';
import { Tratamiento } from '../../../core/pacientes/plan.models';
import { MAX_CARGO_CENTAVOS, MAX_NOMBRE_TRATAMIENTO } from '../../../core/pacientes/plan.util';
import { TratamientosService } from '../../../core/pacientes/tratamientos.service';
import { Aviso } from '../../../shared/aviso/aviso';
import { Campo } from '../../../shared/campo/campo';
import { MontoCampo } from '../../../shared/monto-campo/monto-campo';
import { ponerErrores } from '../../../shared/util/errores-campos';
import { normalizarMonto, parsearMonto, TEXTO_ERROR_MONTO } from '../../../shared/util/moneda';

export interface DatosTratamientoDialogo {
  /** Si viene, se edita; si no, es un alta. */
  tratamiento?: Tratamiento;
}

/** Resultado: el tratamiento guardado, o `'conflicto'` si otra persona lo modificó (la pantalla recarga y avisa). */
export type ResultadoTratamientoDialogo = Tratamiento | 'conflicto';

/** Alta y edición de un tratamiento del catálogo (nombre, precio sugerido, activo). */
@Component({
  selector: 'dentapp-tratamiento-dialogo',
  imports: [FormsModule, ReactiveFormsModule, MatDialogModule, MatButtonModule, MatSlideToggleModule, Campo, MontoCampo, Aviso],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    mat-dialog-content { display: flex; flex-direction: column; gap: var(--dentapp-space-2); min-inline-size: min(520px, 80vw); }
    @media (min-width: 640px) { mat-dialog-content { min-inline-size: 480px; } }
  `,
  template: `
    <h2 mat-dialog-title>{{ datos.tratamiento ? 'Editar tratamiento' : 'Nuevo tratamiento' }}</h2>
    <form (ngSubmit)="guardar()" novalidate>
      <mat-dialog-content>
        <dentapp-campo etiqueta="Nombre" [control]="nombre" [maxlength]="maxNombre" [contador]="true" [autofoco]="true" />
        <dentapp-monto-campo etiqueta="Precio sugerido" [control]="precio" [requerido]="true" />
        <mat-slide-toggle [checked]="activo()" (change)="activo.set($event.checked)" aria-label="Activo">Activo</mat-slide-toggle>
        @if (error()) { <dentapp-aviso kind="error" rol="alert">{{ error() }}</dentapp-aviso> }
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button mat-button type="button" mat-dialog-close [disabled]="enCurso()">Cancelar</button>
        <button mat-flat-button type="submit" [attr.aria-disabled]="enCurso()">{{ enCurso() ? 'Guardando…' : 'Guardar' }}</button>
      </mat-dialog-actions>
    </form>
  `,
})
export class TratamientoDialogo {
  protected readonly datos = inject<DatosTratamientoDialogo>(MAT_DIALOG_DATA);
  private readonly ref = inject<MatDialogRef<TratamientoDialogo, ResultadoTratamientoDialogo>>(MatDialogRef);
  private readonly servicio = inject(TratamientosService);

  protected readonly maxNombre = MAX_NOMBRE_TRATAMIENTO;
  protected readonly nombre = new FormControl(this.datos.tratamiento?.nombre ?? '', { nonNullable: true });
  protected readonly precio = new FormControl(this.datos.tratamiento?.precioSugerido ?? '', { nonNullable: true });
  protected readonly activo = signal(this.datos.tratamiento?.activo ?? true);
  protected readonly enCurso = signal(false);
  protected readonly error = signal('');

  /** Validación de pantalla (el API la repite): nombre 2–80, precio ≥ 0 con 2 decimales y dentro del tope de un cargo. */
  private validar(): { nombre: string; precio: string } | null {
    const nombre = this.nombre.value.trim();
    const p = parsearMonto(this.precio.value);
    const errores: Record<string, string | undefined> = {};
    if (nombre.length < 2) errores['nombre'] = 'Escribe el nombre del tratamiento (mínimo 2 caracteres).';
    if (!p.ok) errores['precio'] = TEXTO_ERROR_MONTO[p.error];
    else if (p.centavos > MAX_CARGO_CENTAVOS) errores['precio'] = 'El monto supera el máximo permitido (Q 150,000.00).';
    ponerErrores({ nombre: this.nombre, precio: this.precio }, errores);
    if (errores['nombre'] || errores['precio'] || !p.ok) return null;
    return { nombre, precio: normalizarMonto(this.precio.value) };
  }

  protected async guardar(): Promise<void> {
    if (this.enCurso()) return;
    this.error.set('');
    const v = this.validar();
    if (!v) return;
    this.enCurso.set(true);
    try {
      const t = this.datos.tratamiento;
      if (!t) {
        this.ref.close(await this.servicio.crear({ nombre: v.nombre, precioSugerido: v.precio, activo: this.activo() }));
        return;
      }
      const cambios: { nombre?: string; precioSugerido?: string; activo?: boolean } = {};
      if (v.nombre !== t.nombre) cambios.nombre = v.nombre;
      if (v.precio !== t.precioSugerido) cambios.precioSugerido = v.precio;
      if (this.activo() !== t.activo) cambios.activo = this.activo();
      if (Object.keys(cambios).length === 0) {
        this.ref.close(t);
        return;
      }
      this.ref.close(await this.servicio.editar(t.id, t.version, cambios));
    } catch (e) {
      const r = leerError(e);
      if (r.status === 409 && r.codigo === 'VERSION_DESACTUALIZADA') {
        this.ref.close('conflicto');
        return;
      }
      if (r.status === 409 && r.codigo === 'NOMBRE_DUPLICADO') {
        ponerErrores({ nombre: this.nombre }, { nombre: 'Ya existe un tratamiento con ese nombre.' });
      } else {
        this.error.set(mensajeErrorPlan(e, { acceso: 'Solo el doctor o la encargada administran el catálogo.', noEncontrado: 'Ese tratamiento ya no está disponible.' }));
      }
      this.enCurso.set(false);
    }
  }
}
