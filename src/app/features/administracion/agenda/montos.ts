import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { AbstractControl, NonNullableFormBuilder, ReactiveFormsModule, ValidationErrors } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSnackBar } from '@angular/material/snack-bar';
import { AgendaConfigStore } from '../../../core/agenda/agenda-config.store';
import { AgendaService } from '../../../core/agenda/agenda.service';
import { Intencion } from '../../../core/agenda/intencion';
import { esConflictoVersion, mensajeErrorAgenda } from '../../../core/agenda/errores-agenda';
import { Aviso } from '../../../shared/aviso/aviso';
import { centavosATexto, centavosDeApi, normalizarMonto, parsearMonto, TEXTO_ERROR_MONTO } from '../../../shared/util/moneda';
import { AvisoVersion } from './aviso-version';
import { ConCambios, protegerSalida } from './sin-guardar.guard';
import { NOTA_SINCRONIZACION, TEXTO_GUARDADO_SIN_ACTUALIZAR } from './textos-agenda';

const monto = (c: AbstractControl<string>): ValidationErrors | null => {
  const r = parsearMonto(c.value);
  return r.ok ? null : { monto: TEXTO_ERROR_MONTO[r.error] };
};
const textoApi = (v: string | undefined): string => {
  const c = v === undefined ? null : centavosDeApi(v);
  return c === null ? '' : centavosATexto(c);
};

/** Montos sugeridos de anticipo y cancelación (AG-81). Centavos enteros, nunca flotantes. */
@Component({
  selector: 'dentapp-montos',
  imports: [ReactiveFormsModule, MatButtonModule, MatFormFieldModule, MatInputModule, Aviso, AvisoVersion],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host { display: block; max-inline-size: 560px; }
    form > * { margin: 0; }
    mat-form-field { inline-size: 100%; }
    .nota { font-size: 0.875rem; color: var(--dentapp-ink-muted); margin: 0; }
  `,
  template: `
    <h1 class="titulo" tabindex="-1">Montos sugeridos</h1>
    <p class="texto-suave">Son los montos que la app propone al agendar o cancelar. En cada cita el doctor o la encargada pueden cambiarlos.</p>
    <form class="pila" [formGroup]="form" (ngSubmit)="guardar()" novalidate #formulario>
      @if (conflicto()) { <dentapp-aviso-version (recargar)="cargarNuevos()" /> }
      @if (error()) { <dentapp-aviso kind="error" rol="alert">{{ error() }}</dentapp-aviso> }
      @if (sinActualizar()) { <dentapp-aviso kind="warning" rol="status">{{ textoSinActualizar }}</dentapp-aviso> }

      <mat-form-field appearance="outline">
        <mat-label>Anticipo de paciente nuevo</mat-label>
        <span matTextPrefix>Q&nbsp;</span>
        <input matInput type="text" inputmode="decimal" autocomplete="off" formControlName="anticipo" (blur)="formatear('anticipo')" />
        <mat-hint>Se pide una sola vez, antes de la primera cita. No se devuelve si el paciente cancela o no asiste.</mat-hint>
        <mat-error>{{ form.controls.anticipo.errors?.['monto'] }}</mat-error>
      </mat-form-field>

      <mat-form-field appearance="outline">
        <mat-label>Cobro por cancelación</mat-label>
        <span matTextPrefix>Q&nbsp;</span>
        <input matInput type="text" inputmode="decimal" autocomplete="off" formControlName="cancelacion" (blur)="formatear('cancelacion')" />
        <mat-hint>Se genera cuando el paciente cancela o no asiste. El doctor o la encargada pueden quitarlo en casos de fuerza mayor.</mat-hint>
        <mat-error>{{ form.controls.cancelacion.errors?.['monto'] }}</mat-error>
      </mat-form-field>

      <dentapp-aviso kind="info" rol="note">Los cambios aplican solo a los cobros que se generen desde ahora. Los que ya existen no cambian.</dentapp-aviso>

      <div class="fila-acciones">
        <button mat-flat-button type="submit" [attr.aria-disabled]="enCurso()">{{ enCurso() ? 'Guardando…' : 'Guardar montos' }}</button>
      </div>
      <p class="nota">{{ nota }}</p>
    </form>
  `,
})
export class Montos implements ConCambios {
  private readonly store = inject(AgendaConfigStore);
  private readonly agenda = inject(AgendaService);
  private readonly snack = inject(MatSnackBar);
  private readonly raiz = viewChild<ElementRef<HTMLElement>>('formulario');

  protected readonly nota = NOTA_SINCRONIZACION;
  protected readonly form = inject(NonNullableFormBuilder).group({ anticipo: ['', monto], cancelacion: ['', monto] });
  protected readonly enCurso = signal(false);
  protected readonly error = signal('');
  protected readonly conflicto = signal(false);
  protected readonly sinActualizar = signal(false);
  protected readonly textoSinActualizar = TEXTO_GUARDADO_SIN_ACTUALIZAR;
  private readonly intencion = new Intencion();
  private original = '';
  protected readonly version = computed(() => this.store.config()?.clinica.version);

  constructor() {
    this.reiniciar();
    protegerSalida(() => this.hayCambios());
  }

  hayCambios(): boolean {
    return JSON.stringify(this.form.getRawValue()) !== this.original;
  }

  private reiniciar(): void {
    const c = this.store.config()?.clinica;
    this.form.reset({ anticipo: textoApi(c?.montoAnticipo), cancelacion: textoApi(c?.montoCancelacion) });
    this.original = JSON.stringify(this.form.getRawValue());
    this.conflicto.set(false);
    this.sinActualizar.set(false);
  }

  /** Al salir del campo: "200" → "200.00". */
  protected formatear(campo: 'anticipo' | 'cancelacion'): void {
    const c = this.form.controls[campo];
    c.setValue(normalizarMonto(c.value));
  }

  protected async cargarNuevos(): Promise<void> {
    if (await this.store.recargar()) this.reiniciar();
  }

  protected async guardar(): Promise<void> {
    if (this.enCurso()) return;
    this.error.set('');
    this.formatear('anticipo');
    this.formatear('cancelacion');
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      this.raiz()?.nativeElement.querySelector<HTMLElement>('input.ng-invalid')?.focus();
      return;
    }
    const version = this.version();
    if (version === undefined) return;
    this.enCurso.set(true);
    try {
      const v = this.form.getRawValue();
      const { opId } = this.intencion.para(JSON.stringify({ v, version }));
      await this.agenda.guardarMontos(v.anticipo, v.cancelacion, version, opId);
      this.intencion.concluir();
      this.snack.open('Montos guardados.', undefined, { duration: 5000 });
      if (await this.store.recargar()) this.reiniciar();
      else {
        this.original = JSON.stringify(this.form.getRawValue());
        this.sinActualizar.set(true);
      }
    } catch (e) {
      if (esConflictoVersion(e)) this.conflicto.set(true);
      else this.error.set(mensajeErrorAgenda(e));
    } finally {
      this.enCurso.set(false);
    }
  }
}
