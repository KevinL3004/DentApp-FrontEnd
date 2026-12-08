import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { FormControl, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleGroup, MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { AgendaConfigStore } from '../../../core/agenda/agenda-config.store';
import { AgendaService } from '../../../core/agenda/agenda.service';
import { Intencion } from '../../../core/agenda/intencion';
import { EntradaCatalogo, TipoCatalogo } from '../../../core/agenda/agenda.models';
import { CONFLICTO_VERSION, ejecutarOConflicto, esConflictoVersion, mensajeErrorAgenda } from '../../../core/agenda/errores-agenda';
import { Aviso } from '../../../shared/aviso/aviso';
import { Campo } from '../../../shared/campo/campo';
import { Confirmar } from '../../../shared/dialogos/confirmar';
import { Icon } from '../../../shared/state/icon';
import { NombreDialogo, ResultadoNombre, claveNombre } from './nombre-dialogo';
import { ConCambios, confirmarSalirSinGuardar, protegerSalida } from './sin-guardar.guard';
import { TEXTO_CONFLICTO_VERSION, TEXTO_GUARDADO_SIN_ACTUALIZAR } from './textos-agenda';

const DUPLICADO = 'Ya existe una opción con ese nombre.';
const CTX = { duplicado: DUPLICADO, noEncontrado: 'No encontramos esa opción.' };
const DESACTIVAR: Record<TipoCatalogo, string> = {
  ORIGEN_PACIENTE: 'Ya no aparecerá al registrar pacientes. Los pacientes que ya la tienen la conservan.',
  MOTIVO_CANCELACION: 'Ya no aparecerá al cancelar citas. Las citas que ya la usan la conservan.',
};

/** Catálogos «Cómo nos conoció» y «Motivos de cancelación» (AG-82). «Otro» es fijo y va al final. */
@Component({
  selector: 'dentapp-catalogos',
  imports: [FormsModule, ReactiveFormsModule, MatButtonModule, MatButtonToggleModule, Campo, Aviso, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host { display: block; }
    .selector { margin-block-end: var(--dentapp-space-4); }
    .alta { display: flex; flex-wrap: wrap; gap: var(--dentapp-space-3); align-items: flex-start; max-inline-size: 560px; margin-block-end: var(--dentapp-space-4); }
    .alta dentapp-campo { flex: 1 1 240px; }
    .alta button { min-block-size: 48px; }
    .apagado { color: var(--dentapp-ink-muted); }
    .acciones { display: flex; flex-wrap: wrap; gap: var(--dentapp-space-2); align-items: center; }
    .acciones button[aria-label^='Subir'], .acciones button[aria-label^='Bajar'] { min-inline-size: 48px; min-block-size: 48px; }
    .ayuda { color: var(--dentapp-ink-muted); font-size: 0.875rem; }
    .accion-celda { text-align: end; }
    @media (max-width: 767px) { .accion-celda { text-align: start; } }
  `,
  template: `
    <h1 class="titulo" tabindex="-1">Catálogos</h1>
    <p class="texto-suave">Son las listas de opciones que se eligen al registrar un paciente o cancelar una cita.</p>

    <mat-button-toggle-group class="selector" aria-label="Lista que quieres administrar" [value]="tipo()" (change)="elegir($event.value)">
      <mat-button-toggle value="ORIGEN_PACIENTE">Cómo nos conoció</mat-button-toggle>
      <mat-button-toggle value="MOTIVO_CANCELACION">Motivos de cancelación</mat-button-toggle>
    </mat-button-toggle-group>

    <form class="alta" (ngSubmit)="agregar()" novalidate>
      <dentapp-campo #campo etiqueta="Nueva opción" [maxlength]="60" [control]="nuevo"
        [errores]="{ required: 'Escribe un nombre.', maxlength: 'Máximo 60 caracteres.', duplicado: duplicado }" />
      <button mat-flat-button type="submit" [attr.aria-disabled]="enCurso()">Agregar opción</button>
    </form>
    @if (error()) { <dentapp-aviso kind="error" rol="alert">{{ error() }}</dentapp-aviso> }
    <p class="sr-only" aria-live="polite">{{ anuncio() }}</p>

    <table class="tabla">
      <caption class="sr-only">{{ tipo() === 'ORIGEN_PACIENTE' ? 'Opciones de «Cómo nos conoció»' : 'Motivos de cancelación' }}</caption>
      <thead><tr><th scope="col">Nombre</th><th scope="col">Estado</th><th scope="col">Acciones</th></tr></thead>
      <tbody>
        @for (e of movibles(); track e.id; let i = $index; let ultimo = $last) {
          <tr [class.apagado]="!e.activo">
            <td>{{ e.nombre }}</td>
            <td>
              @if (e.activo) { <span class="chip chip--ok"><dentapp-icon name="check_circle" /> Activa</span> }
              @else { <span class="chip"><dentapp-icon name="block" /> Desactivada</span> }
            </td>
            <td class="accion-celda">
              <div class="acciones">
                <button mat-stroked-button type="button" [id]="'subir-' + e.id" [attr.aria-label]="'Subir «' + e.nombre + '»'" [disabled]="i === 0 || enCurso()" (click)="mover(e, -1)"><dentapp-icon name="arrow_upward" /></button>
                <button mat-stroked-button type="button" [id]="'bajar-' + e.id" [attr.aria-label]="'Bajar «' + e.nombre + '»'" [disabled]="ultimo || enCurso()" (click)="mover(e, 1)"><dentapp-icon name="arrow_downward" /></button>
                <button mat-stroked-button type="button" [id]="'renombrar-' + e.id" [attr.aria-label]="'Renombrar «' + e.nombre + '»'" (click)="renombrar(e)">Renombrar</button>
                @if (e.activo) {
                  <button mat-stroked-button type="button" [id]="'estado-' + e.id" [attr.aria-label]="'Desactivar «' + e.nombre + '»'" (click)="desactivar(e)">Desactivar</button>
                } @else {
                  <button mat-stroked-button type="button" [id]="'estado-' + e.id" [attr.aria-label]="'Activar «' + e.nombre + '»'" (click)="activar(e)">Activar</button>
                }
              </div>
            </td>
          </tr>
        }
        @if (otro(); as o) {
          <tr>
            <td>{{ o.nombre }}</td>
            <td><span class="chip"><dentapp-icon name="info" /> Fijo</span></td>
            <td class="accion-celda"><span class="ayuda">«Otro» siempre existe y pide que se escriba el detalle.</span></td>
          </tr>
        }
      </tbody>
    </table>
  `,
})
export class Catalogos implements ConCambios {
  private readonly store = inject(AgendaConfigStore);
  private readonly agenda = inject(AgendaService);
  private readonly dialogo = inject(MatDialog);
  private readonly snack = inject(MatSnackBar);
  private readonly campo = viewChild('campo', { read: ElementRef });
  private readonly grupo = viewChild(MatButtonToggleGroup);
  private readonly intencion = new Intencion();

  protected readonly duplicado = DUPLICADO;
  protected readonly tipo = signal<TipoCatalogo>('ORIGEN_PACIENTE');
  protected readonly nuevo = new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(60)] });
  protected readonly enCurso = signal(false);
  protected readonly error = signal('');
  protected readonly anuncio = signal('');

  private readonly todas = computed<EntradaCatalogo[]>(() =>
    [...(this.store.config()?.catalogos[this.tipo()] ?? [])].sort((a, b) => a.orden - b.orden),
  );
  /** «Otro» (pideTexto) siempre va aparte, al final. */
  protected readonly otro = computed(() => this.todas().find((e) => e.pideTexto) ?? null);
  protected readonly movibles = computed(() => this.todas().filter((e) => !e.pideTexto));

  constructor() {
    protegerSalida(() => this.hayCambios());
  }

  hayCambios(): boolean {
    return this.nuevo.value.trim() !== '';
  }

  protected async elegir(t: TipoCatalogo): Promise<void> {
    if (this.hayCambios() && !(await confirmarSalirSinGuardar(this.dialogo))) {
      const g = this.grupo();
      if (g) g.value = this.tipo();
      return;
    }
    this.tipo.set(t);
    this.nuevo.reset('');
    this.error.set('');
  }

  private existe(nombre: string): boolean {
    const k = claveNombre(nombre);
    return this.todas().some((e) => claveNombre(e.nombre) === k);
  }

  /** Refresca la lista; si falla avisa que lo guardado no se ve todavía. */
  private async refrescar(): Promise<void> {
    if (!(await this.store.recargar())) this.snack.open(TEXTO_GUARDADO_SIN_ACTUALIZAR, 'Cerrar');
  }

  private avisarConflicto(): void {
    this.snack.open(TEXTO_CONFLICTO_VERSION, 'Cerrar');
  }

  private foco(id: string): void {
    setTimeout(() => document.getElementById(id)?.focus());
  }

  protected async agregar(): Promise<void> {
    if (this.enCurso()) return;
    const nombre = this.nuevo.value.trim();
    this.nuevo.setValue(nombre);
    this.nuevo.markAsTouched();
    this.error.set('');
    const enfocar = () => setTimeout(() => this.campo()?.nativeElement.querySelector('input')?.focus());
    if (!nombre || this.nuevo.hasError('maxlength')) return void enfocar();
    if (this.existe(nombre)) {
      this.nuevo.setErrors({ duplicado: true });
      return void enfocar();
    }
    this.enCurso.set(true);
    try {
      await this.agenda.crearEntrada(this.tipo(), nombre, this.intencion.para(JSON.stringify({ crear: nombre, t: this.tipo() })).opId);
      this.intencion.concluir();
      this.nuevo.reset('');
      this.snack.open('Opción agregada.', undefined, { duration: 5000 });
      await this.refrescar();
      enfocar();
    } catch (e) {
      this.error.set(mensajeErrorAgenda(e, CTX));
    } finally {
      this.enCurso.set(false);
    }
  }

  /** Intercambia con la vecina y manda a guardar el orden de TODAS las entradas (activas, inactivas y «Otro» al final). */
  protected async mover(e: EntradaCatalogo, delta: -1 | 1): Promise<void> {
    if (this.enCurso()) return;
    const lista = [...this.movibles()];
    const i = lista.findIndex((x) => x.id === e.id);
    const j = i + delta;
    if (i < 0 || j < 0 || j >= lista.length) return;
    [lista[i], lista[j]] = [lista[j], lista[i]];
    const orden = [...lista, ...(this.otro() ? [this.otro()!] : [])].map((x) => ({ id: x.id, versionEsperada: x.version }));
    this.enCurso.set(true);
    this.error.set('');
    try {
      await this.agenda.ordenarCatalogo(this.tipo(), orden, this.intencion.para(JSON.stringify({ orden, t: this.tipo() })).opId);
      this.intencion.concluir();
      await this.refrescar();
      this.anuncio.set(`«${e.nombre}» ahora está en la posición ${j + 1} de ${lista.length}.`);
      this.snack.open('Orden guardado.', undefined, { duration: 5000 });
    } catch (err) {
      await this.store.recargar();
      if (esConflictoVersion(err)) this.avisarConflicto();
      else this.error.set(mensajeErrorAgenda(err, CTX));
    } finally {
      this.enCurso.set(false);
    }
    // El foco se queda en el mismo botón; si ya no se puede mover en ese sentido, pasa al contrario.
    const arriba = j === 0;
    const abajo = j === lista.length - 1;
    const destino = delta === -1 ? (arriba ? 'bajar' : 'subir') : abajo ? 'subir' : 'bajar';
    this.foco(`${destino}-${e.id}`);
  }

  protected renombrar(e: EntradaCatalogo): void {
    this.dialogo
      .open(NombreDialogo, {
        maxWidth: '480px',
        data: {
          titulo: 'Renombrar opción',
          etiqueta: 'Nombre de la opción',
          maximo: 60,
          valor: e.nombre,
          accion: 'Guardar nombre',
          textoDuplicado: DUPLICADO,
          esDuplicado: (n: string) => this.existe(n),
          guardar: (n: string) =>
            ejecutarOConflicto(
              () => this.agenda.editarEntrada(e.id, { nombre: n }, e.version, this.intencion.para(JSON.stringify({ renombrar: e.id, n, v: e.version })).opId),
              () => this.store.recargar(),
            ),
        },
      })
      .afterClosed()
      .subscribe(async (r?: ResultadoNombre) => {
        if (r === CONFLICTO_VERSION) this.avisarConflicto();
        else if (r) {
          this.intencion.concluir();
          this.snack.open('Nombre guardado.', undefined, { duration: 5000 });
          await this.refrescar();
        }
        this.foco(`renombrar-${e.id}`);
      });
  }

  protected desactivar(e: EntradaCatalogo): void {
    this.dialogo
      .open(Confirmar, {
        maxWidth: '480px',
        autoFocus: false,
        restoreFocus: false,
        data: {
          titulo: `¿Desactivar «${e.nombre}»?`,
          cuerpo: DESACTIVAR[this.tipo()],
          accion: 'Desactivar',
          destructiva: true,
          ejecutar: () =>
            ejecutarOConflicto(
              async () => (await this.agenda.editarEntrada(e.id, { activo: false }, e.version, this.intencion.para(JSON.stringify({ desactivar: e.id, v: e.version })).opId), true as const),
              () => this.store.recargar(),
            ),
          mensajeError: (x: unknown) => mensajeErrorAgenda(x, CTX),
        },
      })
      .afterClosed()
      .subscribe(async (r?: boolean | typeof CONFLICTO_VERSION) => {
        if (r === CONFLICTO_VERSION) this.avisarConflicto();
        else if (r) {
          this.intencion.concluir();
          this.snack.open('Opción desactivada.', undefined, { duration: 5000 });
          await this.refrescar();
        }
        this.foco(`estado-${e.id}`);
      });
  }

  protected async activar(e: EntradaCatalogo): Promise<void> {
    this.error.set('');
    try {
      await this.agenda.editarEntrada(e.id, { activo: true }, e.version, this.intencion.para(JSON.stringify({ activar: e.id, v: e.version })).opId);
      this.intencion.concluir();
      this.snack.open('Opción activada.', undefined, { duration: 5000 });
      await this.refrescar();
    } catch (err) {
      if (esConflictoVersion(err)) {
        await this.store.recargar();
        this.avisarConflicto();
      } else this.error.set(mensajeErrorAgenda(err, CTX));
    }
    this.foco(`estado-${e.id}`);
  }
}
