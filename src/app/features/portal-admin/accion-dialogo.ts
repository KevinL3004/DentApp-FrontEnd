import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatRadioModule } from '@angular/material/radio';
import { MetodoVerificacion } from '../../core/portal-admin/portal-admin.models';
import { esNoEncontradoAdmin, esResueltoPorOtro, esperaAdmin429, mensajeAdmin } from '../../core/portal-admin/portal-admin-errores';
import { METODOS_VERIFICACION } from '../../core/portal-admin/portal-admin.util';
import { crearEspera } from '../../core/portal/portal.util';
import { Aviso } from '../../shared/aviso/aviso';
import { Campo } from '../../shared/campo/campo';

export interface ValoresAccion {
  motivo?: string;
  opcion?: string;
  metodo?: MetodoVerificacion;
}

export interface DatosAccionPortal {
  titulo: string;
  cuerpo?: string;
  /** Aviso previo (`warning`) con las consecuencias de la acción. */
  aviso?: string;
  /** Motivo interno en texto libre (obligatorio). */
  motivo?: { etiqueta: string; max: number; ayuda?: string };
  /** Grupo de opciones obligatorio (p. ej. motivo de revocación). */
  opciones?: { leyenda: string; items: { valor: string; texto: string }[] };
  /** Pide cómo se verificó la identidad (enum cerrado de 2 valores). */
  metodo?: boolean;
  accion: string;
  destructiva?: boolean;
  /** 429 de las acciones de acceso: «Llegaste al límite de acciones de acceso por hora…». */
  limiteAcceso?: boolean;
  ejecutar: (v: ValoresAccion) => Promise<void>;
}

/** Cierra con `true` si la acción se aplicó, `{ recargar }` si otra persona ya la resolvió (la pantalla recarga) o `undefined` si se canceló. */
export type ResultadoAccionPortal = true | { recargar: string } | undefined;

/**
 * Diálogo único de las acciones de acceso del portal (denegar, revocar, reactivar, ejecutar borrado): una sola acción rellena,
 * botón deshabilitado mientras envía, errores por código y espera visible tras un 429.
 */
@Component({
  selector: 'dentapp-accion-portal-dialogo',
  imports: [ReactiveFormsModule, MatDialogModule, MatButtonModule, MatRadioModule, Aviso, Campo],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .destructiva { --mat-button-filled-container-color: var(--dentapp-error); --mat-button-filled-label-text-color: var(--dentapp-on-error); }
    mat-dialog-content { display: flex; flex-direction: column; gap: var(--dentapp-space-3); }
    mat-dialog-content p { margin: 0; }
    fieldset { border: 0; margin: 0; padding: 0; display: flex; flex-direction: column; }
    legend { font-weight: 500; padding: 0; margin-block-end: var(--dentapp-space-1); }
  `,
  template: `
    <h2 mat-dialog-title>{{ datos.titulo }}</h2>
    <mat-dialog-content>
      @if (datos.cuerpo) { <p>{{ datos.cuerpo }}</p> }
      @if (datos.aviso) { <dentapp-aviso kind="warning" rol="note">{{ datos.aviso }}</dentapp-aviso> }
      @if (datos.opciones; as o) {
        <fieldset>
          <legend>{{ o.leyenda }}</legend>
          <mat-radio-group [attr.aria-label]="o.leyenda" (change)="opcion.set($event.value)">
            @for (i of o.items; track i.valor) { <mat-radio-button [value]="i.valor">{{ i.texto }}</mat-radio-button> }
          </mat-radio-group>
        </fieldset>
      }
      @if (datos.metodo) {
        <fieldset>
          <legend>¿Cómo verificaste la identidad?</legend>
          <mat-radio-group aria-label="Método de verificación" (change)="metodo.set($event.value)">
            @for (m of metodos; track m.valor) { <mat-radio-button [value]="m.valor">{{ m.texto }}</mat-radio-button> }
          </mat-radio-group>
        </fieldset>
      }
      @if (datos.motivo; as m) {
        <dentapp-campo [etiqueta]="m.etiqueta" [control]="motivo" [maxlength]="m.max" [contador]="true" [ayuda]="m.ayuda ?? null" [errores]="{ required: 'Escribe el motivo.' }" />
      }
      @if (error()) { <dentapp-aviso kind="error" rol="alert">{{ error() }}</dentapp-aviso> }
      @if (falta()) { <dentapp-aviso kind="error" rol="alert">{{ falta() }}</dentapp-aviso> }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button type="button" mat-dialog-close [disabled]="enCurso()" cdkFocusInitial>Cancelar</button>
      <button mat-flat-button type="button" [class.destructiva]="datos.destructiva" [disabled]="enCurso() || espera.restante() > 0" (click)="confirmar()">
        {{ enCurso() ? 'Procesando…' : datos.accion }}
        @if (espera.restante() > 0) { <span aria-live="polite">({{ espera.restante() }} s)</span> }
      </button>
    </mat-dialog-actions>
  `,
})
export class AccionPortalDialogo {
  protected readonly datos = inject<DatosAccionPortal>(MAT_DIALOG_DATA);
  private readonly ref = inject<MatDialogRef<AccionPortalDialogo, ResultadoAccionPortal>>(MatDialogRef);
  protected readonly metodos = METODOS_VERIFICACION;
  protected readonly motivo = new FormControl('', { nonNullable: true });
  protected readonly opcion = signal('');
  protected readonly metodo = signal<MetodoVerificacion | ''>('');
  protected readonly enCurso = signal(false);
  protected readonly error = signal('');
  protected readonly falta = signal('');
  protected readonly espera = crearEspera();

  protected async confirmar(): Promise<void> {
    if (this.enCurso()) return;
    this.error.set('');
    this.falta.set('');
    const d = this.datos;
    const motivo = this.motivo.value.trim();
    if (d.motivo && motivo === '') {
      this.motivo.markAsTouched();
      this.motivo.setErrors({ required: true });
      return;
    }
    if (d.opciones && !this.opcion()) return this.falta.set(`Elige una opción: ${d.opciones.leyenda.toLowerCase()}`);
    if (d.metodo && !this.metodo()) return this.falta.set('Indica cómo verificaste la identidad.');
    this.enCurso.set(true);
    this.ref.disableClose = true;
    try {
      await d.ejecutar({
        ...(d.motivo ? { motivo } : {}),
        ...(d.opciones ? { opcion: this.opcion() } : {}),
        ...(d.metodo ? { metodo: this.metodo() as MetodoVerificacion } : {}),
      });
      this.ref.close(true);
    } catch (e) {
      this.ref.disableClose = false;
      this.enCurso.set(false);
      const texto = mensajeAdmin(e, { accion: true, limiteAcceso: d.limiteAcceso });
      if (esResueltoPorOtro(e) || esNoEncontradoAdmin(e)) {
        this.ref.close({ recargar: texto });
        return;
      }
      const s = esperaAdmin429(e);
      if (s) this.espera.iniciar(s);
      this.error.set(texto);
    }
  }
}
