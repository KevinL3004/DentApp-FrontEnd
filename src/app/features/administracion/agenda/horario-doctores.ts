import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule, MatSelectChange } from '@angular/material/select';
import { MatSnackBar } from '@angular/material/snack-bar';
import { RouterLink } from '@angular/router';
import { AgendaConfigStore } from '../../../core/agenda/agenda-config.store';
import { AgendaService } from '../../../core/agenda/agenda.service';
import { Intencion } from '../../../core/agenda/intencion';
import { CitaAfectada } from '../../../core/agenda/agenda.models';
import { CONFLICTO_VERSION, ejecutarOConflicto, esConflictoVersion, mensajeErrorAgenda } from '../../../core/agenda/errores-agenda';
import { DiaEditable, aApi, aEditable, validarHorario } from '../../../core/agenda/horario';
import { Aviso } from '../../../shared/aviso/aviso';
import { Confirmar } from '../../../shared/dialogos/confirmar';
import { AvisoVersion } from './aviso-version';
import { CitasAfectadas } from './citas-afectadas';
import { EditorHorario } from './editor-horario';
import { ConCambios, confirmarSalirSinGuardar, protegerSalida } from './sin-guardar.guard';
import { NOTA_SINCRONIZACION, TEXTO_CONFLICTO_VERSION, TEXTO_GUARDADO_SIN_ACTUALIZAR } from './textos-agenda';

const NO_ENCONTRADO = { noEncontrado: 'No encontramos a este doctor.' };

/** Horario por doctor, opcional (AG-77). Sin horario propio el doctor usa el de la clínica. */
@Component({
  selector: 'dentapp-horario-doctores',
  imports: [MatButtonModule, MatFormFieldModule, MatSelectModule, RouterLink, Aviso, AvisoVersion, CitasAfectadas, EditorHorario],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host { display: block; }
    .pila > * { margin: 0; }
    mat-form-field { inline-size: 100%; max-inline-size: 360px; }
    .nota { font-size: 0.875rem; color: var(--dentapp-ink-muted); margin: 0; }
    .tarjeta { border: 1px solid var(--dentapp-divider); border-radius: var(--dentapp-radius-md); background: var(--dentapp-surface); padding: var(--dentapp-space-4); }
    .tarjeta p { margin: 0 0 var(--dentapp-space-3); }
  `,
  template: `
    <div class="pila" #raiz>
      <div>
        <h1 class="titulo" tabindex="-1">Horario por doctor</h1>
        <p class="texto-suave">Si un doctor atiende en otro horario, defínelo aquí. Si no, usa el de la clínica.</p>
      </div>

      @if (activos().length === 0) {
        <dentapp-aviso kind="info" rol="status">No hay doctores activos. Crea uno en <a routerLink="/administracion/usuarios">Administración › Usuarios</a>.</dentapp-aviso>
      } @else {
        <mat-form-field appearance="outline">
          <mat-label>Doctor</mat-label>
          <mat-select [value]="doctorId()" (selectionChange)="alElegir($event)">
            @for (d of activos(); track d.id) { <mat-option [value]="d.id">{{ d.nombre }}</mat-option> }
          </mat-select>
        </mat-form-field>

        @if (!doctorId()) {
          <p class="texto-suave" role="status">Elige un doctor para ver su horario.</p>
        } @else {
          @if (conflicto()) { <dentapp-aviso-version (recargar)="cargarNuevos()" /> }
          @if (error()) { <dentapp-aviso kind="error" rol="alert">{{ error() }}</dentapp-aviso> }
          @if (sinActualizar()) { <dentapp-aviso kind="warning" rol="status">{{ textoSinActualizar }}</dentapp-aviso> }

          @if (!editando()) {
            <div class="tarjeta">
              <p><strong>{{ nombre() }}</strong> usa el horario de la clínica.</p>
              <button mat-stroked-button type="button" (click)="definir()">Definir horario propio</button>
            </div>
          } @else {
            @if (intentado() && validacion().diasConError > 0) {
              <dentapp-aviso kind="error" rol="alert">Revisa {{ validacion().diasConError }} {{ validacion().diasConError === 1 ? 'día' : 'días' }}.</dentapp-aviso>
            }
            <dentapp-editor-horario [(dias)]="dias" [errores]="errores()" [titulo]="'Horario semanal de ' + nombre()" />
            @if (validacion().todosCerrados) {
              <dentapp-aviso kind="warning" rol="status">Todos los días están cerrados. La agenda no ofrecerá espacios libres a este doctor.</dentapp-aviso>
            }
            <div class="fila-acciones">
              <button mat-flat-button type="button" [attr.aria-disabled]="enCurso()" (click)="guardar()">{{ enCurso() ? 'Guardando…' : 'Guardar horario de ' + nombre() }}</button>
              @if (propio()) { <button mat-stroked-button type="button" (click)="usarClinica()">Usar el horario de la clínica</button> }
            </div>
            <p class="nota">{{ nota }}</p>
          }

          <div aria-live="polite">
            @if (afectadas().length > 0) {
              <dentapp-aviso kind="warning" rol="status">
                Hay {{ afectadas().length }} {{ afectadas().length === 1 ? 'cita que quedó' : 'citas que quedaron' }} fuera del horario. No se movieron ni se cancelaron: aparecen en las alertas del móvil para reprogramarlas.
              </dentapp-aviso>
              <dentapp-citas-afectadas [citas]="afectadas()" titulo="Citas fuera del horario" />
            }
          </div>
        }
      }
    </div>
  `,
})
export class HorarioDoctores implements ConCambios {
  private readonly store = inject(AgendaConfigStore);
  private readonly agenda = inject(AgendaService);
  private readonly dialogo = inject(MatDialog);
  private readonly snack = inject(MatSnackBar);
  private readonly raiz = viewChild<ElementRef<HTMLElement>>('raiz');

  protected readonly nota = NOTA_SINCRONIZACION;
  protected readonly doctorId = signal<string | null>(null);
  protected readonly dias = signal<DiaEditable[]>([]);
  /** El doctor sin horario propio al que se le pulsó «Definir horario propio». */
  private readonly definiendo = signal(false);
  protected readonly intentado = signal(false);
  protected readonly enCurso = signal(false);
  protected readonly error = signal('');
  protected readonly conflicto = signal(false);
  protected readonly afectadas = signal<CitaAfectada[]>([]);
  protected readonly sinActualizar = signal(false);
  protected readonly textoSinActualizar = TEXTO_GUARDADO_SIN_ACTUALIZAR;
  private readonly intencion = new Intencion();
  private original = '';

  protected readonly activos = computed(() => (this.store.config()?.doctores ?? []).filter((d) => d.activo));
  protected readonly nombre = computed(() => this.activos().find((d) => d.id === this.doctorId())?.nombre ?? '');
  protected readonly propio = computed(() => this.store.config()?.horariosDoctor.find((h) => h.doctorId === this.doctorId()) ?? null);
  protected readonly editando = computed(() => !!this.propio() || this.definiendo());
  protected readonly validacion = computed(() => validarHorario(this.dias()));
  protected readonly errores = computed(() => (this.intentado() ? this.validacion().errores : {}));

  constructor() {
    protegerSalida(() => this.hayCambios());
  }

  hayCambios(): boolean {
    return this.editando() && JSON.stringify(this.dias()) !== this.original;
  }

  /** Carga el editor con el horario propio del doctor o, si no lo tiene, con una copia del de la clínica. */
  private cargarEditor(): void {
    const dias = this.propio()?.dias ?? this.store.config()?.horarioClinica.dias ?? [];
    this.dias.set(aEditable(dias));
    this.original = JSON.stringify(this.dias());
    this.intentado.set(false);
    this.conflicto.set(false);
    this.error.set('');
    this.sinActualizar.set(false);
  }

  protected async alElegir(ev: MatSelectChange): Promise<void> {
    if (this.hayCambios() && !(await confirmarSalirSinGuardar(this.dialogo))) {
      ev.source.value = this.doctorId();
      return;
    }
    this.doctorId.set(ev.value);
    this.definiendo.set(false);
    this.afectadas.set([]);
    this.cargarEditor();
  }

  protected definir(): void {
    this.definiendo.set(true);
    this.cargarEditor();
    setTimeout(() => this.raiz()?.nativeElement.querySelector<HTMLElement>('mat-slide-toggle button')?.focus());
  }

  protected async cargarNuevos(): Promise<void> {
    if (!(await this.store.recargar())) return;
    this.definiendo.set(false);
    this.cargarEditor();
  }

  protected async guardar(): Promise<void> {
    if (this.enCurso()) return;
    const id = this.doctorId();
    if (!id) return;
    this.intentado.set(true);
    this.error.set('');
    if (this.validacion().diasConError > 0) {
      setTimeout(() => this.raiz()?.nativeElement.querySelector<HTMLElement>('.invalido mat-select')?.focus());
      return;
    }
    this.enCurso.set(true);
    try {
      const cuerpo = aApi(this.dias());
      const version = this.propio()?.version;
      const { opId } = this.intencion.para(JSON.stringify({ id, cuerpo, version }));
      const r = await this.agenda.guardarHorarioDoctor(id, cuerpo, version, opId);
      this.intencion.concluir();
      this.afectadas.set(r.citasFueraDeHorario ?? []);
      this.snack.open(`Horario de ${this.nombre()} guardado.`, undefined, { duration: 5000 });
      if (await this.store.recargar()) {
        this.definiendo.set(false);
        this.cargarEditor();
      } else {
        this.original = JSON.stringify(this.dias());
        this.intentado.set(false);
        this.sinActualizar.set(true);
      }
    } catch (e) {
      if (esConflictoVersion(e)) this.conflicto.set(true);
      else this.error.set(mensajeErrorAgenda(e, NO_ENCONTRADO));
    } finally {
      this.enCurso.set(false);
    }
  }

  protected usarClinica(): void {
    const id = this.doctorId();
    const version = this.propio()?.version;
    if (!id || version === undefined) return;
    const nombre = this.nombre();
    this.dialogo
      .open(Confirmar, {
        maxWidth: '480px',
        data: {
          titulo: '¿Usar el horario de la clínica?',
          cuerpo: `${nombre} dejará de tener un horario propio. Las citas que ya tiene no se mueven.`,
          accion: 'Usar el de la clínica',
          ejecutar: () =>
            ejecutarOConflicto(
              () => this.agenda.quitarHorarioDoctor(id, version, this.intencion.para(JSON.stringify({ quitar: id, version })).opId),
              () => this.store.recargar(),
            ),
          mensajeError: (e: unknown) => mensajeErrorAgenda(e, NO_ENCONTRADO),
        },
      })
      .afterClosed()
      .subscribe(async (r?: { citasFueraDeHorario?: CitaAfectada[] } | typeof CONFLICTO_VERSION) => {
        if (r === undefined) return;
        if (r === CONFLICTO_VERSION) {
          this.snack.open(TEXTO_CONFLICTO_VERSION, 'Cerrar');
          this.definiendo.set(false);
          this.cargarEditor();
          return;
        }
        this.intencion.concluir();
        this.afectadas.set(r.citasFueraDeHorario ?? []);
        this.snack.open(`Ahora ${nombre} usa el horario de la clínica.`, undefined, { duration: 5000 });
        if (await this.store.recargar()) {
          this.definiendo.set(false);
          this.cargarEditor();
        } else this.sinActualizar.set(true);
      });
  }
}
