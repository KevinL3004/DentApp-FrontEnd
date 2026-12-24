import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormControl, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatRadioModule } from '@angular/material/radio';
import { esConflicto, mensajeErrorExpediente } from '../../core/pacientes/errores-expediente';
import { parsearPiezas } from '../../core/pacientes/expediente.util';
import { BorradorNota, ErroresNota, MAX_ADENDA, MAX_COMENTARIO, hayErrores, validarNota } from '../../core/pacientes/notas-validacion';
import { Nota } from '../../core/pacientes/pacientes.models';
import { NotasService } from '../../core/pacientes/notas.service';
import { Aviso } from '../../shared/aviso/aviso';
import { Campo } from '../../shared/campo/campo';
import { hoyLocal } from '../../shared/util/fechas';

type VisibilidadEscribible = 'EQUIPO' | 'SOLO_DOCTORES';

export interface DatosNotaDialogo {
  pacienteId: string;
  /** Si viene, se edita esa nota (texto, piezas y visibilidad). */
  nota?: Nota;
  /** Trae la versión actual de la nota tras un 409 (el borrador no se toca). */
  recargarNota?: (id: string) => Promise<Nota | null>;
}

/** Crear/editar una nota. «Compartida» no se ofrece aquí: solo existe el comando explícito de compartir. */
@Component({
  selector: 'dentapp-nota-dialogo',
  imports: [FormsModule, ReactiveFormsModule, MatDialogModule, MatButtonModule, MatFormFieldModule, MatInputModule, MatRadioModule, Campo, Aviso],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    mat-dialog-content { display: flex; flex-direction: column; gap: var(--dentapp-space-2); min-inline-size: min(520px, 80vw); }
    .par { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: var(--dentapp-space-2); }
    @media (max-width: 479px) { .par { grid-template-columns: 1fr; } }
    fieldset { border: 0; padding: 0; margin: 0; }
    legend { font-weight: 500; margin-block-end: var(--dentapp-space-1); }
    .solo-lectura { display: grid; grid-template-columns: auto 1fr; gap: var(--dentapp-space-1) var(--dentapp-space-3); margin: 0; }
    .solo-lectura dd { margin: 0; }
    .err { color: var(--dentapp-ink); font-size: 0.875rem; margin: 0; }
  `,
  template: `
    <h2 mat-dialog-title>{{ datos.nota ? 'Editar nota' : 'Nueva nota' }}</h2>
    <form (ngSubmit)="guardar()" novalidate>
      <mat-dialog-content>
        @if (datos.nota; as n) {
          <dl class="solo-lectura">
            <dt>Fecha de atención</dt><dd>{{ n.fechaAtencion }}</dd>
            @if (n.presion) { <dt>Presión</dt><dd>{{ n.presion.sistolica }}/{{ n.presion.diastolica }}</dd> }
            @if (n.pulso) { <dt>Pulso</dt><dd>{{ n.pulso }}</dd> }
          </dl>
          <p class="texto-suave">La fecha, la presión y el pulso no se pueden cambiar. Si hay un error, agrega una adenda.</p>
        } @else {
        <dentapp-campo etiqueta="Fecha de atención" tipo="date" [control]="fecha" />
        @if (errores().fechaAtencion) { <p class="err" role="alert">{{ errores().fechaAtencion }}</p> }
        <div class="par">
          <dentapp-campo etiqueta="Sistólica" [control]="sistolica" inputmode="numeric" [maxlength]="3" />
          <dentapp-campo etiqueta="Diastólica" [control]="diastolica" inputmode="numeric" [maxlength]="3" />
          <dentapp-campo etiqueta="Pulso" [control]="pulso" inputmode="numeric" [maxlength]="3" />
        </div>
        @if (errores().presion) { <p class="err" role="alert">{{ errores().presion }}</p> }
        @if (errores().pulso) { <p class="err" role="alert">{{ errores().pulso }}</p> }
        }
        <dentapp-campo etiqueta="Piezas (FDI)" [control]="piezas" ayuda="Ej.: 16, 26" inputmode="numeric" />
        @if (errores().piezas) { <p class="err" role="alert">{{ errores().piezas }}</p> }
        <mat-form-field appearance="outline">
          <mat-label>Comentario</mat-label>
          <textarea matInput rows="5" [formControl]="comentario" [maxlength]="maxComentario" required></textarea>
          <mat-hint align="end">{{ comentario.value.length }}/{{ maxComentario }}</mat-hint>
        </mat-form-field>
        @if (errores().comentario) { <p class="err" role="alert">{{ errores().comentario }}</p> }
        <fieldset>
          <legend id="vis">Visibilidad</legend>
          <mat-radio-group aria-labelledby="vis" [formControl]="visibilidad">
            <mat-radio-button value="EQUIPO">Equipo</mat-radio-button>
            <mat-radio-button value="SOLO_DOCTORES">Solo doctores</mat-radio-button>
          </mat-radio-group>
        </fieldset>
        @if (info()) { <dentapp-aviso kind="info" rol="status">{{ info() }}</dentapp-aviso> }
        @if (error()) {
          <dentapp-aviso kind="error" rol="alert">
            {{ error() }}
            @if (conflicto()) { <div><button mat-stroked-button type="button" (click)="recargar()">Recargar</button></div> }
          </dentapp-aviso>
        }
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button mat-button type="button" mat-dialog-close [disabled]="enCurso()">Cancelar</button>
        <button mat-flat-button type="submit" [attr.aria-disabled]="enCurso()">{{ enCurso() ? 'Guardando…' : 'Guardar nota' }}</button>
      </mat-dialog-actions>
    </form>
  `,
})
export class NotaDialogo {
  protected readonly datos = inject<DatosNotaDialogo>(MAT_DIALOG_DATA);
  private readonly ref = inject<MatDialogRef<NotaDialogo, Nota | true>>(MatDialogRef);
  private readonly servicio = inject(NotasService);
  protected readonly maxComentario = MAX_COMENTARIO;

  private version = this.datos.nota?.version ?? 0;
  private readonly idNuevo = crypto.randomUUID();
  protected readonly fecha = new FormControl(this.datos.nota?.fechaAtencion ?? hoyLocal(), { nonNullable: true });
  protected readonly piezas = new FormControl((this.datos.nota?.piezas ?? []).join(', '), { nonNullable: true });
  protected readonly sistolica = new FormControl(String(this.datos.nota?.presion?.sistolica ?? ''), { nonNullable: true });
  protected readonly diastolica = new FormControl(String(this.datos.nota?.presion?.diastolica ?? ''), { nonNullable: true });
  protected readonly pulso = new FormControl(String(this.datos.nota?.pulso ?? ''), { nonNullable: true });
  protected readonly comentario = new FormControl(this.datos.nota?.comentario ?? '', { nonNullable: true });
  protected readonly visibilidad = new FormControl<VisibilidadEscribible>(this.datos.nota?.visibilidad === 'SOLO_DOCTORES' ? 'SOLO_DOCTORES' : 'EQUIPO', { nonNullable: true });
  protected readonly errores = signal<ErroresNota>({});
  protected readonly error = signal('');
  protected readonly conflicto = signal(false);
  protected readonly info = signal('');
  protected readonly enCurso = signal(false);

  /** En edición solo se validan comentario y piezas (el API no admite cambiar fecha, presión ni pulso). */
  private borrador(): BorradorNota {
    if (this.datos.nota) return { fechaAtencion: '', piezas: this.piezas.value, sistolica: '', diastolica: '', pulso: '', comentario: this.comentario.value };
    return {
      fechaAtencion: this.fecha.value,
      piezas: this.piezas.value,
      sistolica: this.sistolica.value,
      diastolica: this.diastolica.value,
      pulso: this.pulso.value,
      comentario: this.comentario.value,
    };
  }

  protected async guardar(): Promise<void> {
    if (this.enCurso()) return;
    const e = validarNota(this.borrador(), hoyLocal());
    this.errores.set(e);
    if (hayErrores(e)) return;
    const piezas = parsearPiezas(this.piezas.value) ?? [];
    this.enCurso.set(true);
    this.error.set('');
    this.info.set('');
    this.conflicto.set(false);
    try {
      const nota = this.datos.nota;
      if (nota) {
        const cambios: { comentario?: string; piezas?: number[]; visibilidad?: VisibilidadEscribible } = {};
        if (this.comentario.value.trim() !== nota.comentario) cambios.comentario = this.comentario.value.trim();
        if (piezas.join(',') !== nota.piezas.join(',')) cambios.piezas = piezas;
        if (this.visibilidad.value !== nota.visibilidad) cambios.visibilidad = this.visibilidad.value;
        if (Object.keys(cambios).length === 0) return this.ref.close(true);
        this.ref.close(await this.servicio.editar(nota.id, this.version, cambios));
      } else {
        const presion = this.sistolica.value.trim() ? { sistolica: Number(this.sistolica.value), diastolica: Number(this.diastolica.value) } : undefined;
        this.ref.close(
          await this.servicio.crear(this.datos.pacienteId, this.idNuevo, {
            fechaAtencion: this.fecha.value,
            ...(piezas.length ? { piezas } : {}),
            ...(presion ? { presion } : {}),
            ...(this.pulso.value.trim() ? { pulso: Number(this.pulso.value) } : {}),
            comentario: this.comentario.value.trim(),
            visibilidad: this.visibilidad.value,
          }),
        );
      }
    } catch (err) {
      this.conflicto.set(esConflicto(err) && !!this.datos.nota);
      this.error.set(mensajeErrorExpediente(err));
    } finally {
      this.enCurso.set(false);
    }
  }

  /** Toma la versión actual de la nota y conserva lo escrito para guardar de nuevo. */
  protected async recargar(): Promise<void> {
    const nota = this.datos.nota;
    const nueva = nota && (await this.datos.recargarNota?.(nota.id));
    if (!nueva) {
      this.error.set('No se pudo cargar. Intenta de nuevo.');
      return;
    }
    this.version = nueva.version;
    this.conflicto.set(false);
    this.error.set('');
    this.info.set('Recargamos la nota. Tu texto se conserva: revísalo y guarda de nuevo.');
  }
}

export interface DatosAdendaDialogo {
  notaId: string;
}

/** Adenda: texto obligatorio (hasta 2 000 caracteres, límite del API) y visibilidad Equipo / Solo doctores. */
@Component({
  selector: 'dentapp-adenda-dialogo',
  imports: [FormsModule, ReactiveFormsModule, MatDialogModule, MatButtonModule, MatFormFieldModule, MatInputModule, MatRadioModule, Aviso],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `mat-dialog-content { display: flex; flex-direction: column; gap: var(--dentapp-space-2); min-inline-size: min(480px, 80vw); } fieldset { border: 0; padding: 0; margin: 0; } legend { font-weight: 500; }`,
  template: `
    <h2 mat-dialog-title>Agregar adenda</h2>
    <form (ngSubmit)="guardar()" novalidate>
      <mat-dialog-content>
        <mat-form-field appearance="outline">
          <mat-label>Texto de la adenda</mat-label>
          <textarea matInput rows="4" [formControl]="texto" [maxlength]="max" required></textarea>
          <mat-hint align="end">{{ texto.value.length }}/{{ max }}</mat-hint>
        </mat-form-field>
        @if (sinTexto()) { <p role="alert">Escribe el texto de la adenda.</p> }
        <fieldset>
          <legend id="vis-a">Visibilidad</legend>
          <mat-radio-group aria-labelledby="vis-a" [formControl]="visibilidad">
            <mat-radio-button value="EQUIPO">Equipo</mat-radio-button>
            <mat-radio-button value="SOLO_DOCTORES">Solo doctores</mat-radio-button>
          </mat-radio-group>
        </fieldset>
        <p class="texto-suave">En el portal solo se ve si la nota también está compartida.</p>
        @if (error()) { <dentapp-aviso kind="error" rol="alert">{{ error() }}</dentapp-aviso> }
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button mat-button type="button" mat-dialog-close [disabled]="enCurso()">Cancelar</button>
        <button mat-flat-button type="submit" [attr.aria-disabled]="enCurso()">{{ enCurso() ? 'Guardando…' : 'Guardar adenda' }}</button>
      </mat-dialog-actions>
    </form>
  `,
})
export class AdendaDialogo {
  private readonly datos = inject<DatosAdendaDialogo>(MAT_DIALOG_DATA);
  private readonly ref = inject<MatDialogRef<AdendaDialogo, true>>(MatDialogRef);
  private readonly servicio = inject(NotasService);
  protected readonly max = MAX_ADENDA;
  private readonly id = crypto.randomUUID();
  protected readonly texto = new FormControl('', { nonNullable: true });
  protected readonly visibilidad = new FormControl<VisibilidadEscribible>('EQUIPO', { nonNullable: true });
  protected readonly sinTexto = signal(false);
  protected readonly error = signal('');
  protected readonly enCurso = signal(false);

  protected async guardar(): Promise<void> {
    if (this.enCurso()) return;
    const t = this.texto.value.trim();
    this.sinTexto.set(!t);
    if (!t) return;
    this.enCurso.set(true);
    this.error.set('');
    try {
      await this.servicio.crearAdenda(this.datos.notaId, this.id, t, this.visibilidad.value);
      this.ref.close(true);
    } catch (e) {
      this.error.set(mensajeErrorExpediente(e));
    } finally {
      this.enCurso.set(false);
    }
  }
}
