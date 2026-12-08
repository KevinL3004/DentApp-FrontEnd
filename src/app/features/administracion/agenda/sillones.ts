import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { FormControl, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { AgendaConfigStore } from '../../../core/agenda/agenda-config.store';
import { AgendaService } from '../../../core/agenda/agenda.service';
import { Intencion } from '../../../core/agenda/intencion';
import { CitaAfectada, Sillon } from '../../../core/agenda/agenda.models';
import { CONFLICTO_VERSION, ejecutarOConflicto, esConflictoVersion, mensajeErrorAgenda } from '../../../core/agenda/errores-agenda';
import { Aviso } from '../../../shared/aviso/aviso';
import { Campo } from '../../../shared/campo/campo';
import { Confirmar } from '../../../shared/dialogos/confirmar';
import { Icon } from '../../../shared/state/icon';
import { CitasAfectadas } from './citas-afectadas';
import { NombreDialogo, ResultadoNombre, claveNombre } from './nombre-dialogo';
import { ConCambios, protegerSalida } from './sin-guardar.guard';
import { TEXTO_CONFLICTO_VERSION, TEXTO_GUARDADO_SIN_ACTUALIZAR } from './textos-agenda';

const DUPLICADO = 'Ya existe un sillón con ese nombre. Usa otro nombre.';
const CTX = { duplicado: DUPLICADO, noEncontrado: 'No encontramos este sillón.' };

/** Sillones y consultorios (AG-80, AG-83): se desactivan, nunca se borran. */
@Component({
  selector: 'dentapp-sillones',
  imports: [FormsModule, ReactiveFormsModule, MatButtonModule, Campo, Aviso, Icon, CitasAfectadas],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host { display: block; }
    .alta { display: flex; flex-wrap: wrap; gap: var(--dentapp-space-3); align-items: flex-start; max-inline-size: 560px; }
    .alta dentapp-campo { flex: 1 1 240px; }
    .alta button { min-block-size: 48px; }
    .apagado { color: var(--dentapp-ink-muted); }
    .acciones { display: flex; flex-wrap: wrap; gap: var(--dentapp-space-2); }
    .accion-celda { text-align: end; }
    @media (max-width: 767px) { .accion-celda { text-align: start; } }
  `,
  template: `
    <h1 class="titulo" tabindex="-1">Sillones y consultorios</h1>
    <p class="texto-suave">Si tu clínica tiene varios sillones o consultorios, créalos aquí para que no se agenden dos citas en el mismo a la vez. Si no los necesitas, déjalo vacío: la agenda funciona solo por doctor.</p>

    <form class="alta" (ngSubmit)="agregar()" novalidate>
      <dentapp-campo #campo etiqueta="Nombre del sillón" [maxlength]="40" [control]="nuevo"
        [errores]="{ required: 'Escribe un nombre.', maxlength: 'Máximo 40 caracteres.', duplicado: duplicado }" />
      <button mat-flat-button type="submit" [attr.aria-disabled]="enCurso()">Agregar sillón</button>
    </form>
    @if (error()) { <dentapp-aviso kind="error" rol="alert">{{ error() }}</dentapp-aviso> }

    <div aria-live="polite">
      @if (afectadas().length > 0) {
        <dentapp-aviso kind="warning" rol="status">Hay {{ afectadas().length }} {{ afectadas().length === 1 ? 'cita futura' : 'citas futuras' }} con este sillón. Aparecen en las alertas del móvil para reasignarlas.</dentapp-aviso>
        <dentapp-citas-afectadas [citas]="afectadas()" titulo="Citas futuras con el sillón desactivado" />
      }
    </div>

    @if (sillones().length === 0) {
      <p class="texto-suave" role="status">Todavía no hay sillones. La agenda funciona solo por doctor.</p>
    } @else {
      <table class="tabla">
        <caption class="sr-only">Sillones y consultorios</caption>
        <thead><tr><th scope="col">Nombre</th><th scope="col">Estado</th><th scope="col">Acciones</th></tr></thead>
        <tbody>
          @for (s of sillones(); track s.id) {
            <tr [class.apagado]="!s.activo">
              <td>{{ s.nombre }}</td>
              <td>
                @if (s.activo) { <span class="chip chip--ok"><dentapp-icon name="check_circle" /> Activo</span> }
                @else { <span class="chip"><dentapp-icon name="block" /> Desactivado</span> }
              </td>
              <td class="accion-celda">
                <div class="acciones">
                  <button mat-stroked-button type="button" [id]="'renombrar-' + s.id" [attr.aria-label]="'Renombrar ' + s.nombre" (click)="renombrar(s)">Renombrar</button>
                  @if (s.activo) {
                    <button mat-stroked-button type="button" [id]="'estado-' + s.id" [attr.aria-label]="'Desactivar ' + s.nombre" (click)="desactivar(s)">Desactivar</button>
                  } @else {
                    <button mat-stroked-button type="button" [id]="'estado-' + s.id" [attr.aria-label]="'Reactivar ' + s.nombre" (click)="reactivar(s)">Reactivar</button>
                  }
                </div>
              </td>
            </tr>
          }
        </tbody>
      </table>
    }
  `,
})
export class Sillones implements ConCambios {
  private readonly store = inject(AgendaConfigStore);
  private readonly agenda = inject(AgendaService);
  private readonly dialogo = inject(MatDialog);
  private readonly snack = inject(MatSnackBar);
  private readonly campo = viewChild('campo', { read: ElementRef });

  protected readonly duplicado = DUPLICADO;
  protected readonly nuevo = new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(40)] });
  protected readonly enCurso = signal(false);
  protected readonly error = signal('');
  protected readonly afectadas = signal<CitaAfectada[]>([]);
  protected readonly sillones = computed(() => this.store.config()?.sillones ?? []);
  private readonly intencion = new Intencion();

  constructor() {
    protegerSalida(() => this.hayCambios());
  }

  hayCambios(): boolean {
    return this.nuevo.value.trim() !== '';
  }

  private existe(nombre: string): boolean {
    const k = claveNombre(nombre);
    return this.sillones().some((s) => claveNombre(s.nombre) === k);
  }

  protected async agregar(): Promise<void> {
    if (this.enCurso()) return;
    const nombre = this.nuevo.value.trim();
    this.nuevo.setValue(nombre);
    this.nuevo.markAsTouched();
    this.error.set('');
    if (!nombre || this.nuevo.hasError('maxlength')) return this.enfocarCampo();
    if (this.existe(nombre)) {
      this.nuevo.setErrors({ duplicado: true });
      return this.enfocarCampo();
    }
    this.enCurso.set(true);
    try {
      await this.agenda.crearSillon(nombre, this.intencion.para(JSON.stringify({ crear: nombre })).opId);
      this.intencion.concluir();
      this.nuevo.reset('');
      this.snack.open('Sillón agregado.', undefined, { duration: 5000 });
      await this.refrescar();
      this.enfocarCampo();
    } catch (e) {
      this.error.set(mensajeErrorAgenda(e, CTX));
    } finally {
      this.enCurso.set(false);
    }
  }

  /** Refresca la lista; si falla avisa que lo guardado no se ve todavía. */
  private async refrescar(): Promise<void> {
    if (!(await this.store.recargar())) this.snack.open(TEXTO_GUARDADO_SIN_ACTUALIZAR, 'Cerrar');
  }

  private avisarConflicto(): void {
    this.snack.open(TEXTO_CONFLICTO_VERSION, 'Cerrar');
  }

  private enfocarCampo(): void {
    setTimeout(() => this.campo()?.nativeElement.querySelector('input')?.focus());
  }

  private volverAFila(id: string, prefijo: 'renombrar' | 'estado'): void {
    setTimeout(() => document.getElementById(`${prefijo}-${id}`)?.focus());
  }

  protected renombrar(s: Sillon): void {
    this.dialogo
      .open(NombreDialogo, {
        maxWidth: '480px',
        data: {
          titulo: 'Renombrar sillón',
          etiqueta: 'Nombre del sillón',
          maximo: 40,
          valor: s.nombre,
          accion: 'Guardar nombre',
          textoDuplicado: DUPLICADO,
          esDuplicado: (n: string) => this.existe(n),
          guardar: (n: string) =>
            ejecutarOConflicto(
              () => this.agenda.renombrarSillon(s.id, n, s.version, this.intencion.para(JSON.stringify({ renombrar: s.id, n, v: s.version })).opId),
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
        this.volverAFila(s.id, 'renombrar');
      });
  }

  protected desactivar(s: Sillon): void {
    this.dialogo
      .open(Confirmar, {
        maxWidth: '480px',
        autoFocus: false,
        restoreFocus: false,
        data: {
          titulo: `¿Desactivar «${s.nombre}»?`,
          cuerpo: 'Ya no se podrá elegir en citas nuevas. Las citas que ya lo tienen lo conservan.',
          accion: 'Desactivar',
          destructiva: true,
          ejecutar: () =>
            ejecutarOConflicto(
              () => this.agenda.cambiarEstadoSillon(s.id, false, s.version, this.intencion.para(JSON.stringify({ desactivar: s.id, v: s.version })).opId),
              () => this.store.recargar(),
            ),
          mensajeError: (e: unknown) => mensajeErrorAgenda(e, CTX),
        },
      })
      .afterClosed()
      .subscribe(async (citas?: CitaAfectada[] | typeof CONFLICTO_VERSION) => {
        if (citas === CONFLICTO_VERSION) this.avisarConflicto();
        else if (citas !== undefined) {
          this.intencion.concluir();
          this.afectadas.set(citas);
          if (citas.length === 0) this.snack.open('Sillón desactivado.', undefined, { duration: 5000 });
          await this.refrescar();
        }
        this.volverAFila(s.id, 'estado');
      });
  }

  protected async reactivar(s: Sillon): Promise<void> {
    this.error.set('');
    try {
      await this.agenda.cambiarEstadoSillon(s.id, true, s.version, this.intencion.para(JSON.stringify({ reactivar: s.id, v: s.version })).opId);
      this.intencion.concluir();
      this.afectadas.set([]);
      this.snack.open('Sillón reactivado.', undefined, { duration: 5000 });
      await this.refrescar();
    } catch (e) {
      if (esConflictoVersion(e)) {
        await this.store.recargar();
        this.avisarConflicto();
      } else this.error.set(mensajeErrorAgenda(e, CTX));
    }
    this.volverAFila(s.id, 'estado');
  }
}
