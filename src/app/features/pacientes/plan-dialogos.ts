import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialog, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatRadioModule } from '@angular/material/radio';
import { MatSelectModule } from '@angular/material/select';
import { Intencion } from '../../core/agenda/intencion';
import { leerError } from '../../core/http/api-error';
import { mensajeErrorPlan, planActivoExistente, planDesactualizado } from '../../core/pacientes/errores-plan';
import { DoctorOpcion, LineaPlan, MedioAceptacion, MotivoRechazoOpcion, Plan, Tratamiento } from '../../core/pacientes/plan.models';
import { PlanService } from '../../core/pacientes/plan.service';
import { MAX_CARGO_CENTAVOS, MAX_MOTIVO, PermisosPlan, dineroApi, validarMotivo } from '../../core/pacientes/plan.util';
import { Aviso } from '../../shared/aviso/aviso';
import { Campo } from '../../shared/campo/campo';
import { MontoCampo } from '../../shared/monto-campo/monto-campo';
import { ponerErrores } from '../../shared/util/errores-campos';
import { hoyLocal, partesLocales } from '../../shared/util/fechas';
import { normalizarMonto, parsearMonto, TEXTO_ERROR_MONTO } from '../../shared/util/moneda';
import { DatosLineaDialogo, LineaDialogo, LineaListaParaEnviar } from './linea-dialogo';

/** Resultado de los diálogos de comandos: el plan actualizado, o aviso de que cambió y hay que recargarlo. */
export type ResultadoPlanDialogo = Plan | { desactualizado: string } | { abrirPlanId: string };

// ======================================================================= Crear plan

export interface DatosCrearPlan {
  pacienteId: string;
  tratamientos: Tratamiento[];
  doctores: DoctorOpcion[];
  doctorPorDefecto: string | null;
  permisos: PermisosPlan;
}

/** Crear un plan: doctor tratante y al menos una línea. Un solo botón relleno: «Guardar plan». */
@Component({
  selector: 'dentapp-crear-plan-dialogo',
  imports: [FormsModule, ReactiveFormsModule, MatDialogModule, MatButtonModule, MatFormFieldModule, MatSelectModule, Aviso],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    mat-dialog-content { display: flex; flex-direction: column; gap: var(--dentapp-space-3); min-inline-size: min(560px, 80vw); }
    .campo { inline-size: 100%; }
    ul { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--dentapp-space-2); }
    li { display: flex; align-items: center; justify-content: space-between; gap: var(--dentapp-space-3); border: 1px solid var(--dentapp-divider); border-radius: var(--dentapp-radius-md); padding: var(--dentapp-space-2) var(--dentapp-space-3); }
    .monto { font-variant-numeric: tabular-nums; color: var(--dentapp-ink-muted); }
  `,
  template: `
    <h2 mat-dialog-title>Crear plan de tratamiento</h2>
    <form (ngSubmit)="guardar()" novalidate>
      <mat-dialog-content>
        <mat-form-field appearance="outline" class="campo">
          <mat-label>Doctor tratante</mat-label>
          <mat-select [formControl]="doctor" aria-required="true">
            @for (d of datos.doctores; track d.id) { <mat-option [value]="d.id">{{ d.nombre }}</mat-option> }
          </mat-select>
          <mat-error>Elige el doctor tratante.</mat-error>
        </mat-form-field>
        <div>
          <h3 class="subtitulo">Tratamientos</h3>
          @if (lineas().length === 0) {
            <p class="texto-suave">Todavía no agregaste tratamientos.</p>
          } @else {
            <ul>
              @for (l of lineas(); track $index) {
                <li>
                  <span>{{ l.nombre }} <span class="monto">{{ resumen(l) }}</span></span>
                  <button mat-button type="button" [attr.aria-label]="'Quitar ' + l.nombre" (click)="quitar($index)">Quitar</button>
                </li>
              }
            </ul>
          }
          <button mat-stroked-button type="button" (click)="agregar()">Agregar tratamiento</button>
        </div>
        @if (errorLineas()) { <dentapp-aviso kind="error" rol="alert">{{ errorLineas() }}</dentapp-aviso> }
        @if (error()) {
          <dentapp-aviso kind="error" rol="alert">
            {{ error() }}
            @if (existente()) { <div><button mat-stroked-button type="button" (click)="abrirExistente()">Abrir ese plan</button></div> }
          </dentapp-aviso>
        }
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button mat-button type="button" mat-dialog-close [disabled]="enCurso()">Cancelar</button>
        <button mat-flat-button type="submit" [attr.aria-disabled]="enCurso()">{{ enCurso() ? 'Guardando…' : 'Guardar plan' }}</button>
      </mat-dialog-actions>
    </form>
  `,
})
export class CrearPlanDialogo {
  protected readonly datos = inject<DatosCrearPlan>(MAT_DIALOG_DATA);
  private readonly ref = inject<MatDialogRef<CrearPlanDialogo, ResultadoPlanDialogo>>(MatDialogRef);
  private readonly dialogo = inject(MatDialog);
  private readonly servicio = inject(PlanService);
  private readonly intencion = new Intencion();

  protected readonly doctor = new FormControl(this.datos.doctorPorDefecto ?? '', { nonNullable: true });
  protected readonly lineas = signal<LineaListaParaEnviar[]>([]);
  protected readonly enCurso = signal(false);
  protected readonly error = signal('');
  protected readonly errorLineas = signal('');
  protected readonly existente = signal<string | null>(null);

  protected resumen(l: LineaListaParaEnviar): string {
    const partes: string[] = [];
    if (l.entrada.piezas?.length) partes.push(`pieza ${l.entrada.piezas.join(', ')}`);
    if (l.entrada.montoCobrar) partes.push(dineroApi(l.entrada.montoCobrar));
    return partes.length ? `· ${partes.join(' · ')}` : '';
  }

  protected agregar(): void {
    const data: DatosLineaDialogo = { tratamientos: this.datos.tratamientos, permisos: this.datos.permisos };
    this.dialogo
      .open<LineaDialogo, DatosLineaDialogo, LineaListaParaEnviar>(LineaDialogo, { maxWidth: '560px', data })
      .afterClosed()
      .subscribe((l) => {
        if (!l) return;
        this.lineas.update((a) => [...a, l]);
        this.errorLineas.set('');
      });
  }

  protected quitar(i: number): void {
    this.lineas.update((a) => a.filter((_, j) => j !== i));
  }

  protected abrirExistente(): void {
    const id = this.existente();
    if (id) this.ref.close({ abrirPlanId: id });
  }

  protected async guardar(): Promise<void> {
    if (this.enCurso()) return;
    this.error.set('');
    this.existente.set(null);
    this.doctor.markAsTouched();
    if (!this.doctor.value) {
      this.doctor.setErrors({ api: 'Elige el doctor tratante.' });
      return;
    }
    if (this.lineas().length === 0) {
      this.errorLineas.set('Agrega al menos un tratamiento.');
      return;
    }
    const lineas = this.lineas().map((l) => l.entrada);
    const { opId, id } = this.intencion.para(JSON.stringify({ d: this.doctor.value, lineas }));
    this.enCurso.set(true);
    try {
      const plan = await this.servicio.crear(this.datos.pacienteId, { opId, id, doctorTratanteId: this.doctor.value, lineas });
      this.intencion.concluir();
      this.ref.close(plan);
    } catch (e) {
      if (leerError(e).codigo === 'OP_ID_EN_USO') this.intencion.concluir();
      this.existente.set(planActivoExistente(e));
      this.error.set(mensajeErrorPlan(e));
      this.enCurso.set(false);
    }
  }
}

// ======================================================================= Acciones (aceptar, rechazar, realizar, corregir, quitar, reactivar)

export type TipoAccionPlan = 'aceptar' | 'rechazar' | 'realizar' | 'corregir' | 'quitar';

export interface DatosAccionPlan {
  tipo: TipoAccionPlan;
  plan: Plan;
  linea?: LineaPlan;
  doctores?: DoctorOpcion[];
  /** Solo para «rechazar». */
  motivos?: MotivoRechazoOpcion[];
}

const TITULO: Record<TipoAccionPlan, string> = {
  aceptar: 'Aceptar plan', rechazar: 'Rechazar plan', realizar: 'Marcar como realizada', corregir: 'Corregir cargo', quitar: 'Quitar tratamiento',
};
const BOTON: Record<TipoAccionPlan, string> = {
  aceptar: 'Aceptar plan', rechazar: 'Rechazar plan', realizar: 'Marcar como realizada', corregir: 'Corregir', quitar: 'Quitar',
};

/**
 * Diálogo de cada transición del plan. Acción rellena primaria; «Rechazar» y «Quitar» son destructivas (relleno `error`,
 * permitido solo dentro del diálogo). `opId` se reutiliza al reintentar lo mismo y se renueva si cambia el contenido.
 */
@Component({
  selector: 'dentapp-accion-plan-dialogo',
  imports: [FormsModule, ReactiveFormsModule, MatDialogModule, MatButtonModule, MatFormFieldModule, MatSelectModule, MatRadioModule, Campo, MontoCampo, Aviso],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    mat-dialog-content { display: flex; flex-direction: column; gap: var(--dentapp-space-2); min-inline-size: min(480px, 80vw); }
    .campo { inline-size: 100%; }
    .destructiva { --mat-button-filled-container-color: var(--dentapp-error); --mat-button-filled-label-text-color: var(--dentapp-on-error); }
    fieldset { border: 0; padding: 0; margin: 0; }
    legend { font-weight: 500; margin-block-end: var(--dentapp-space-1); }
    p { margin: 0; }
  `,
  template: `
    <h2 mat-dialog-title>{{ titulo }}</h2>
    <form (ngSubmit)="enviar()" novalidate>
      <mat-dialog-content>
        @switch (datos.tipo) {
          @case ('aceptar') {
            <fieldset>
              <legend id="medio-leyenda">¿Cómo aceptó el paciente?</legend>
              <mat-radio-group aria-labelledby="medio-leyenda" [formControl]="medio">
                <mat-radio-button value="EN_PERSONA">En persona</mat-radio-button>
                <mat-radio-button value="LLAMADA">Por llamada</mat-radio-button>
              </mat-radio-group>
            </fieldset>
          }
          @case ('rechazar') {
            @if (datos.motivos && datos.motivos.length > 0) {
              <mat-form-field appearance="outline" class="campo">
                <mat-label>Motivo</mat-label>
                <mat-select [formControl]="motivoId" aria-required="true">
                  @for (m of datos.motivos; track m.id) { <mat-option [value]="m.id">{{ m.nombre }}</mat-option> }
                </mat-select>
                <mat-error>Elige un motivo.</mat-error>
              </mat-form-field>
              @if (pideDetalle()) {
                <dentapp-campo etiqueta="Detalle" [control]="texto" [maxlength]="maxMotivo" [contador]="true" />
              }
            } @else {
              <dentapp-aviso kind="warning" rol="note">No hay motivos de rechazo disponibles. Pide a la encargada que los agregue en Administración → Agenda → Catálogos.</dentapp-aviso>
            }
          }
          @case ('realizar') {
            <dentapp-campo etiqueta="Fecha de realización" tipo="date" [control]="fecha" />
            @if (datos.doctores && datos.doctores.length > 0) {
              <mat-form-field appearance="outline" class="campo">
                <mat-label>Realizada por</mat-label>
                <mat-select [formControl]="realizadaPor">
                  @for (d of datos.doctores; track d.id) { <mat-option [value]="d.id">{{ d.nombre }}</mat-option> }
                </mat-select>
              </mat-form-field>
            }
            <p>Se generará un cargo de {{ cargo }}.</p>
          }
          @case ('corregir') {
            <dentapp-aviso kind="warning" rol="note">Se anulará el cargo anterior y se creará otro.</dentapp-aviso>
            <dentapp-campo etiqueta="Motivo" [control]="texto" [maxlength]="maxMotivo" [contador]="true" />
            <dentapp-campo etiqueta="Nueva fecha de realización (opcional)" tipo="date" [control]="fecha" />
            <dentapp-monto-campo etiqueta="Nuevo monto a cobrar (opcional)" [control]="monto" />
          }
          @case ('quitar') {
            <p>«{{ datos.linea?.nombre }}» dejará de contar en el plan. Queda registrado el motivo.</p>
            <dentapp-campo etiqueta="Motivo" [control]="texto" [maxlength]="maxMotivo" [contador]="true" />
          }
        }
        @if (error()) { <dentapp-aviso kind="error" rol="alert">{{ error() }}</dentapp-aviso> }
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button mat-button type="button" mat-dialog-close [disabled]="enCurso()">Cancelar</button>
        <button mat-flat-button type="submit" [class.destructiva]="destructiva" [attr.aria-disabled]="enCurso() || sinMotivos()">{{ enCurso() ? 'Procesando…' : boton }}</button>
      </mat-dialog-actions>
    </form>
  `,
})
export class AccionPlanDialogo {
  protected readonly datos = inject<DatosAccionPlan>(MAT_DIALOG_DATA);
  private readonly ref = inject<MatDialogRef<AccionPlanDialogo, ResultadoPlanDialogo>>(MatDialogRef);
  private readonly servicio = inject(PlanService);
  private readonly intencion = new Intencion();

  protected readonly titulo = TITULO[this.datos.tipo];
  protected readonly boton = BOTON[this.datos.tipo];
  protected readonly destructiva = this.datos.tipo === 'rechazar' || this.datos.tipo === 'quitar';
  protected readonly maxMotivo = MAX_MOTIVO;
  protected readonly cargo = dineroApi(this.datos.linea?.montoCobrar);

  protected readonly medio = new FormControl<MedioAceptacion>('EN_PERSONA', { nonNullable: true });
  protected readonly motivoId = new FormControl('', { nonNullable: true });
  protected readonly texto = new FormControl('', { nonNullable: true });
  protected readonly fecha = new FormControl(this.datos.tipo === 'realizar' ? hoyLocal() : '', { nonNullable: true });
  protected readonly realizadaPor = new FormControl(this.datos.plan.doctorTratante.id, { nonNullable: true });
  protected readonly monto = new FormControl('', { nonNullable: true });
  private readonly motivoElegido = signal('');
  protected readonly enCurso = signal(false);
  protected readonly error = signal('');

  protected readonly pideDetalle = computed(() => !!this.datos.motivos?.find((m) => m.id === this.motivoElegido())?.pideTexto);
  protected readonly sinMotivos = () => this.datos.tipo === 'rechazar' && !(this.datos.motivos && this.datos.motivos.length > 0);

  constructor() {
    this.motivoId.valueChanges.pipe(takeUntilDestroyed()).subscribe((v) => this.motivoElegido.set(v));
  }

  /** Valida y devuelve el cuerpo; `null` si hay errores (ya mostrados en los campos). */
  private validar(): Record<string, string> | null {
    const t = this.datos.tipo;
    if (t === 'rechazar') {
      if (!this.motivoId.value) {
        this.motivoId.markAsTouched();
        this.motivoId.setErrors({ api: 'Elige un motivo.' });
        return null;
      }
      if (this.pideDetalle()) {
        const m = validarMotivo(this.texto.value, 'el detalle');
        ponerErrores({ texto: this.texto }, { texto: m || undefined });
        if (m) return null;
      }
      return { motivoId: this.motivoId.value, ...(this.pideDetalle() ? { motivoTexto: this.texto.value.trim() } : {}) };
    }
    if (t === 'quitar') {
      const m = validarMotivo(this.texto.value);
      ponerErrores({ texto: this.texto }, { texto: m || undefined });
      return m ? null : { motivo: this.texto.value.trim() };
    }
    if (t === 'realizar') {
      const hoy = hoyLocal();
      const desde = this.datos.plan.creadoEn ? partesLocales(this.datos.plan.creadoEn).fecha : '';
      let e = '';
      if (!/^\d{4}-\d{2}-\d{2}$/.test(this.fecha.value)) e = 'Elige la fecha de realización.';
      else if (this.fecha.value > hoy) e = 'La fecha de realización no puede ser futura.';
      else if (desde && this.fecha.value < desde) e = 'La fecha no puede ser anterior a la creación del plan.';
      ponerErrores({ fecha: this.fecha }, { fecha: e || undefined });
      if (e) return null;
      return { realizadaEn: this.fecha.value, ...(this.realizadaPor.value && this.realizadaPor.value !== this.datos.plan.doctorTratante.id ? { realizadaPorId: this.realizadaPor.value } : {}) };
    }
    if (t === 'corregir') {
      const errores: Record<string, string | undefined> = {};
      const m = validarMotivo(this.texto.value);
      if (m) errores['texto'] = m;
      if (this.fecha.value && !/^\d{4}-\d{2}-\d{2}$/.test(this.fecha.value)) errores['fecha'] = 'La fecha no es válida.';
      else if (this.fecha.value > hoyLocal()) errores['fecha'] = 'La fecha de realización no puede ser futura.';
      if (this.monto.value.trim() !== '') {
        const p = parsearMonto(this.monto.value);
        if (!p.ok) errores['monto'] = TEXTO_ERROR_MONTO[p.error];
        else if (p.centavos > MAX_CARGO_CENTAVOS) errores['monto'] = 'El monto supera el máximo permitido (Q 150,000.00).';
      }
      ponerErrores({ texto: this.texto, fecha: this.fecha, monto: this.monto }, errores);
      if (Object.keys(errores).length > 0) return null;
      return { motivo: this.texto.value.trim(), ...(this.fecha.value ? { realizadaEn: this.fecha.value } : {}), ...(this.monto.value.trim() ? { montoCobrar: normalizarMonto(this.monto.value) } : {}) };
    }
    return { medio: this.medio.value };
  }

  protected async enviar(): Promise<void> {
    if (this.enCurso() || this.sinMotivos()) return;
    this.error.set('');
    const cuerpo = this.validar();
    if (!cuerpo) return;
    const { opId } = this.intencion.para(JSON.stringify({ t: this.datos.tipo, cuerpo }));
    const p = this.datos.plan;
    const l = this.datos.linea;
    this.enCurso.set(true);
    try {
      const r = await this.ejecutar(p, l, opId, cuerpo);
      this.intencion.concluir();
      this.ref.close(r);
    } catch (e) {
      if (leerError(e).codigo === 'OP_ID_EN_USO') this.intencion.concluir();
      if (planDesactualizado(e)) {
        this.ref.close({ desactualizado: mensajeErrorPlan(e) });
        return;
      }
      this.error.set(mensajeErrorPlan(e));
      this.enCurso.set(false);
    }
  }

  private ejecutar(p: Plan, l: LineaPlan | undefined, opId: string, c: Record<string, string>): Promise<Plan> {
    switch (this.datos.tipo) {
      case 'aceptar': return this.servicio.aceptar(p.id, opId, p.version, c['medio'] as MedioAceptacion);
      case 'rechazar': return this.servicio.rechazar(p.id, opId, p.version, c['motivoId'], c['motivoTexto']);
      case 'quitar': return this.servicio.quitarLinea(p.id, l!.id, opId, p.version, c['motivo']);
      case 'realizar': return this.servicio.realizar(p.id, l!.id, opId, p.version, c['realizadaEn'], c['realizadaPorId']);
      case 'corregir': return this.servicio.corregir(p.id, l!.id, opId, p.version, { motivo: c['motivo'], realizadaEn: c['realizadaEn'], montoCobrar: c['montoCobrar'] });
    }
  }
}
