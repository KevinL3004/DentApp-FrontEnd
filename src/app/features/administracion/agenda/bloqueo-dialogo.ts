import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialog, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatRadioModule } from '@angular/material/radio';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { AgendaService } from '../../../core/agenda/agenda.service';
import { Intencion } from '../../../core/agenda/intencion';
import { Bloqueo, CitaEnChoque, DoctorAgenda } from '../../../core/agenda/agenda.models';
import { CampoBloqueo, MAX_DETALLE, TIPOS_BLOQUEO, ValoresBloqueo, construirBloqueo, valoresDe } from '../../../core/agenda/bloqueo';
import { esConflictoVersion, mensajeErrorAgenda } from '../../../core/agenda/errores-agenda';
import { leerError } from '../../../core/http/api-error';
import { Aviso } from '../../../shared/aviso/aviso';
import { Campo } from '../../../shared/campo/campo';
import { OPCIONES_HORA } from '../../../shared/util/horas';
import { filter } from 'rxjs';
import { CitasAfectadas } from './citas-afectadas';
import { confirmarSalirSinGuardar } from './sin-guardar.guard';

export interface DatosBloqueoDialogo {
  bloqueo: Bloqueo | null;
  doctores: DoctorAgenda[];
}
/** Resultado del diálogo: guardado, o el bloqueo cambió y hay que recargar la lista. */
export type ResultadoBloqueoDialogo = 'guardado' | 'recargar';

const VACIO: ValoresBloqueo = { alcance: null, doctorId: null, tipo: null, detalle: '', todoDia: false, desde: '', horaDesde: null, hasta: '', horaHasta: null };

/** Nuevo / editar bloqueo (AG-78). Un choque con citas (409) no cierra el diálogo: muestra las citas y conserva lo escrito. */
@Component({
  selector: 'dentapp-bloqueo-dialogo',
  imports: [ReactiveFormsModule, MatDialogModule, MatButtonModule, MatFormFieldModule, MatRadioModule, MatSelectModule, MatSlideToggleModule, Campo, Aviso, CitasAfectadas],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    mat-form-field { inline-size: 100%; }
    fieldset { border: 0; padding: 0; margin: 0 0 var(--dentapp-space-4); }
    legend { font-weight: 500; padding: 0; margin-block-end: var(--dentapp-space-2); }
    .error-campo { color: var(--dentapp-error); font-size: 0.875rem; margin: var(--dentapp-space-1) 0 0; }
    .par { display: grid; gap: var(--dentapp-space-3); grid-template-columns: 1fr; }
    @media (min-width: 560px) { .par { grid-template-columns: 1fr 1fr; } }
    .bloque { margin-block-end: var(--dentapp-space-4); }
    dentapp-aviso { margin-block-end: var(--dentapp-space-3); }
    mat-dialog-content { max-block-size: none; }
  `,
  template: `
    <h2 mat-dialog-title>{{ datos.bloqueo ? 'Editar bloqueo' : 'Nuevo bloqueo' }}</h2>
    <mat-dialog-content>
      @if (choque()) {
        <dentapp-aviso kind="error" rol="alert">
          No se puede guardar el bloqueo: hay {{ choque()!.length }} {{ choque()!.length === 1 ? 'cita' : 'citas' }} en ese horario. Reprograma o cancela esas citas desde la app móvil y vuelve a intentarlo.
          <dentapp-citas-afectadas [citas]="choque()!" [conPaciente]="true" titulo="Citas que chocan con el bloqueo" />
          <button mat-stroked-button type="button" (click)="choque.set(null)">Entendido</button>
        </dentapp-aviso>
      }
      @if (version()) {
        <dentapp-aviso kind="error" rol="alert">
          Otra persona cambió este bloqueo mientras lo editabas.
          <div><button mat-stroked-button type="button" (click)="ref.close('recargar')">Cargar los datos nuevos</button></div>
        </dentapp-aviso>
      }
      @if (error()) { <dentapp-aviso kind="error" rol="alert">{{ error() }}</dentapp-aviso> }

      <form id="form-bloqueo" [formGroup]="f" (ngSubmit)="guardar()" novalidate>
        <fieldset class="bloque">
          <legend>Alcance</legend>
          <mat-radio-group formControlName="alcance" aria-label="Alcance del bloqueo">
            <mat-radio-button value="CLINICA">Toda la clínica</mat-radio-button>
            <mat-radio-button value="DOCTOR">Un doctor</mat-radio-button>
          </mat-radio-group>
          @if (msg('alcance')) { <p class="error-campo" role="alert">{{ msg('alcance') }}</p> }
        </fieldset>

        @if (f.controls.alcance.value === 'DOCTOR') {
          <mat-form-field appearance="outline">
            <mat-label>Doctor</mat-label>
            <mat-select formControlName="doctorId">
              @for (d of doctores(); track d.id) { <mat-option [value]="d.id">{{ d.nombre }}</mat-option> }
            </mat-select>
            <mat-error>{{ msg('doctorId') }}</mat-error>
          </mat-form-field>
        }

        <mat-form-field appearance="outline">
          <mat-label>Motivo</mat-label>
          <mat-select formControlName="tipo">
            @for (t of tipos; track t.valor) { <mat-option [value]="t.valor">{{ t.texto }}</mat-option> }
          </mat-select>
          <mat-error>{{ msg('tipo') }}</mat-error>
        </mat-form-field>

        <dentapp-campo [etiqueta]="f.controls.tipo.value === 'OTRO' ? 'Detalle (obligatorio)' : 'Detalle (opcional)'" [maxlength]="maxDetalle" [contador]="true" [control]="f.controls.detalle" />

        <div class="bloque"><mat-slide-toggle formControlName="todoDia">Todo el día</mat-slide-toggle></div>

        <div class="par">
          <dentapp-campo etiqueta="Desde (fecha)" tipo="date" [control]="f.controls.desde" />
          @if (!f.controls.todoDia.value) {
            <mat-form-field appearance="outline">
              <mat-label>Desde (hora)</mat-label>
              <mat-select formControlName="horaDesde">
                @for (o of horas; track o.valor) { <mat-option [value]="o.valor">{{ o.texto }}</mat-option> }
              </mat-select>
              <mat-error>{{ msg('horaDesde') }}</mat-error>
            </mat-form-field>
          }
          <dentapp-campo [etiqueta]="f.controls.todoDia.value ? 'Hasta (último día incluido)' : 'Hasta (fecha)'" tipo="date" [control]="f.controls.hasta" />
          @if (!f.controls.todoDia.value) {
            <mat-form-field appearance="outline">
              <mat-label>Hasta (hora)</mat-label>
              <mat-select formControlName="horaHasta">
                @for (o of horas; track o.valor) { <mat-option [value]="o.valor">{{ o.texto }}</mat-option> }
              </mat-select>
              <mat-error>{{ msg('horaHasta') }}</mat-error>
            </mat-form-field>
          }
        </div>
      </form>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button type="button" [disabled]="enCurso()" (click)="cerrar()">Cancelar</button>
      <button mat-flat-button type="submit" form="form-bloqueo" [attr.aria-disabled]="enCurso()">{{ enCurso() ? 'Guardando…' : 'Guardar bloqueo' }}</button>
    </mat-dialog-actions>
  `,
})
export class BloqueoDialogo {
  protected readonly datos = inject<DatosBloqueoDialogo>(MAT_DIALOG_DATA);
  protected readonly ref = inject<MatDialogRef<BloqueoDialogo, ResultadoBloqueoDialogo>>(MatDialogRef);
  private readonly agenda = inject(AgendaService);
  private readonly dialogo = inject(MatDialog);
  /** `opId` e `id` del bloqueo viven con el diálogo: se reutilizan al reintentar con el mismo contenido. */
  private readonly intencion = new Intencion();
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly tipos = TIPOS_BLOQUEO;
  protected readonly horas = OPCIONES_HORA;
  protected readonly maxDetalle = MAX_DETALLE;
  protected readonly doctores = computed(() => this.datos.doctores.filter((d) => d.activo));
  protected readonly enCurso = signal(false);
  protected readonly error = signal('');
  protected readonly version = signal(false);
  protected readonly choque = signal<CitaEnChoque[] | null>(null);

  protected readonly f = new FormGroup({
    alcance: new FormControl<ValoresBloqueo['alcance']>(null),
    doctorId: new FormControl<string | null>(null),
    tipo: new FormControl<ValoresBloqueo['tipo']>(null),
    detalle: new FormControl('', { nonNullable: true }),
    todoDia: new FormControl(false, { nonNullable: true }),
    desde: new FormControl('', { nonNullable: true }),
    horaDesde: new FormControl<number | null>(null),
    hasta: new FormControl('', { nonNullable: true }),
    horaHasta: new FormControl<number | null>(null),
  });

  constructor() {
    this.f.reset(this.datos.bloqueo ? valoresDe(this.datos.bloqueo) : VACIO);
    // Esc y clic fuera no descartan lo escrito sin preguntar.
    this.ref.disableClose = true;
    this.ref.backdropClick().subscribe(() => void this.cerrar());
    this.ref.keydownEvents().pipe(filter((e) => e.key === 'Escape')).subscribe(() => void this.cerrar());
  }

  protected async cerrar(): Promise<void> {
    if (this.enCurso()) return;
    if (!this.f.dirty || (await confirmarSalirSinGuardar(this.dialogo))) this.ref.close();
  }

  protected msg(campo: CampoBloqueo): string {
    const e = this.f.controls[campo].errors?.['api'];
    return typeof e === 'string' ? e : '';
  }

  private marcarErrores(errores: Partial<Record<CampoBloqueo, string>>): void {
    for (const campo of Object.keys(this.f.controls) as CampoBloqueo[]) {
      const c = this.f.controls[campo];
      const texto = errores[campo];
      c.setErrors(texto ? { api: texto } : null);
      if (texto) c.markAsTouched();
    }
    setTimeout(() => this.el.nativeElement.querySelector<HTMLElement>('.mat-mdc-select-invalid, input.ng-invalid, mat-radio-group .mdc-radio__native-control')?.focus());
  }

  protected async guardar(): Promise<void> {
    if (this.enCurso()) return;
    this.error.set('');
    this.version.set(false);
    const { errores, datos } = construirBloqueo(this.f.getRawValue());
    this.marcarErrores(errores);
    if (!datos) return;
    this.enCurso.set(true);
    try {
      const b = this.datos.bloqueo;
      const { opId, id } = this.intencion.para(JSON.stringify({ b: b?.id ?? null, v: b?.version ?? null, datos }));
      await (b ? this.agenda.editarBloqueo(b.id, datos, b.version, opId) : this.agenda.crearBloqueo(datos, opId, id));
      this.intencion.concluir();
      this.ref.close('guardado');
    } catch (e) {
      const err = leerError(e);
      if (err.status === 409 && err.codigo === 'BLOQUEO_CON_CITAS') {
        const citas = (err.detalle as { citas?: CitaEnChoque[] } | undefined)?.citas;
        this.choque.set(Array.isArray(citas) ? citas : []);
      } else if (esConflictoVersion(e)) this.version.set(true);
      else this.error.set(mensajeErrorAgenda(e, { noEncontrado: 'Ese bloqueo ya no existe.' }));
    } finally {
      this.enCurso.set(false);
    }
  }
}
