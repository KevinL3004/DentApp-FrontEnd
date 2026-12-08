import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatSnackBar } from '@angular/material/snack-bar';
import { AgendaConfigStore } from '../../../core/agenda/agenda-config.store';
import { AgendaService } from '../../../core/agenda/agenda.service';
import { Intencion } from '../../../core/agenda/intencion';
import { CitaAfectada } from '../../../core/agenda/agenda.models';
import { esConflictoVersion, mensajeErrorAgenda } from '../../../core/agenda/errores-agenda';
import { DiaEditable, aApi, aEditable, copiarLunes, validarHorario } from '../../../core/agenda/horario';
import { Aviso } from '../../../shared/aviso/aviso';
import { AvisoVersion } from './aviso-version';
import { CitasAfectadas } from './citas-afectadas';
import { EditorHorario } from './editor-horario';
import { ConCambios, protegerSalida } from './sin-guardar.guard';
import { NOTA_SINCRONIZACION, TEXTO_GUARDADO_SIN_ACTUALIZAR } from './textos-agenda';

/** Horario de la clínica (AG-76). */
@Component({
  selector: 'dentapp-horario-clinica',
  imports: [MatButtonModule, Aviso, AvisoVersion, CitasAfectadas, EditorHorario],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host { display: block; }
    .pila > * { margin: 0; }
    .nota { font-size: 0.875rem; color: var(--dentapp-ink-muted); margin: 0; }
    .copiar { align-self: flex-start; }
    .sin-lunes { margin-inline-start: var(--dentapp-space-2); }
  `,
  template: `
    <div class="pila" #raiz>
      <div>
        <h1 class="titulo" tabindex="-1">Horario de la clínica</h1>
        <p class="texto-suave">Aquí defines los días y las horas en que atiende la clínica. La agenda ofrece espacios libres solo dentro de este horario.</p>
      </div>

      @if (provisional()) {
        <dentapp-aviso kind="info" rol="status">Este horario es provisional. Revísalo y presiona «Guardar horario» para confirmarlo.</dentapp-aviso>
      }
      @if (conflicto()) { <dentapp-aviso-version (recargar)="cargarNuevos()" /> }
      @if (error()) { <dentapp-aviso kind="error" rol="alert">{{ error() }}</dentapp-aviso> }
      @if (sinActualizar()) { <dentapp-aviso kind="warning" rol="status">{{ textoSinActualizar }}</dentapp-aviso> }
      @if (intentado() && validacion().diasConError > 0) {
        <dentapp-aviso kind="error" rol="alert">Revisa {{ validacion().diasConError }} {{ validacion().diasConError === 1 ? 'día' : 'días' }}.</dentapp-aviso>
      }

      <div>
        <button mat-button type="button" class="copiar" [disabled]="!dias()[0].abierto" (click)="copiar()">Copiar el horario del lunes a los demás días abiertos</button>
        @if (!dias()[0].abierto) { <span class="nota sin-lunes">Abre el lunes para poder copiar su horario.</span> }
      </div>

      <dentapp-editor-horario [(dias)]="dias" [errores]="errores()" titulo="Horario semanal de la clínica" />

      @if (validacion().todosCerrados) {
        <dentapp-aviso kind="warning" rol="status">Todos los días están cerrados. La agenda no ofrecerá espacios libres.</dentapp-aviso>
      }

      <div class="fila-acciones">
        <button mat-flat-button type="button" [attr.aria-disabled]="enCurso()" (click)="guardar()">{{ enCurso() ? 'Guardando…' : 'Guardar horario' }}</button>
      </div>
      <p class="nota">{{ nota }}</p>

      <div aria-live="polite">
        @if (afectadas().length > 0) {
          <dentapp-aviso kind="warning" rol="status">
            Hay {{ afectadas().length }} {{ afectadas().length === 1 ? 'cita que quedó' : 'citas que quedaron' }} fuera del nuevo horario. No se movieron ni se cancelaron: aparecen en las alertas del móvil para reprogramarlas.
          </dentapp-aviso>
          <dentapp-citas-afectadas [citas]="afectadas()" titulo="Citas fuera del nuevo horario" />
        }
      </div>
    </div>
  `,
})
export class HorarioClinica implements ConCambios {
  private readonly store = inject(AgendaConfigStore);
  private readonly agenda = inject(AgendaService);
  private readonly snack = inject(MatSnackBar);
  private readonly raiz = viewChild<ElementRef<HTMLElement>>('raiz');

  protected readonly nota = NOTA_SINCRONIZACION;
  protected readonly dias = signal<DiaEditable[]>([]);
  protected readonly intentado = signal(false);
  protected readonly enCurso = signal(false);
  protected readonly error = signal('');
  protected readonly conflicto = signal(false);
  protected readonly afectadas = signal<CitaAfectada[]>([]);
  protected readonly sinActualizar = signal(false);
  protected readonly textoSinActualizar = TEXTO_GUARDADO_SIN_ACTUALIZAR;
  private readonly intencion = new Intencion();
  private original = '';

  protected readonly provisional = computed(() => this.store.config()?.clinica.horarioProvisional ?? false);
  protected readonly validacion = computed(() => validarHorario(this.dias()));
  protected readonly errores = computed(() => (this.intentado() ? this.validacion().errores : {}));

  constructor() {
    this.reiniciar();
    protegerSalida(() => this.hayCambios());
  }

  hayCambios(): boolean {
    return JSON.stringify(this.dias()) !== this.original;
  }

  private reiniciar(): void {
    const c = this.store.config();
    this.dias.set(aEditable(c?.horarioClinica.dias ?? []));
    this.original = JSON.stringify(this.dias());
    this.intentado.set(false);
    this.conflicto.set(false);
    this.sinActualizar.set(false);
  }

  protected copiar(): void {
    this.dias.update(copiarLunes);
    this.snack.open('Horario del lunes copiado a los demás días abiertos.', undefined, { duration: 5000 });
  }

  protected async cargarNuevos(): Promise<void> {
    if (await this.store.recargar()) this.reiniciar();
  }

  protected async guardar(): Promise<void> {
    if (this.enCurso()) return;
    this.intentado.set(true);
    this.error.set('');
    if (this.validacion().diasConError > 0) {
      setTimeout(() => this.raiz()?.nativeElement.querySelector<HTMLElement>('.invalido mat-select')?.focus());
      return;
    }
    const version = this.store.config()?.horarioClinica.version;
    if (version === undefined) return;
    this.enCurso.set(true);
    try {
      const cuerpo = aApi(this.dias());
      const { opId } = this.intencion.para(JSON.stringify({ cuerpo, version }));
      const r = await this.agenda.guardarHorarioClinica(cuerpo, version, opId);
      this.intencion.concluir();
      this.afectadas.set(r.citasFueraDeHorario ?? []);
      this.snack.open('Horario guardado.', undefined, { duration: 5000 });
      if (await this.store.recargar()) this.reiniciar();
      else {
        // Lo escrito sí se guardó, pero la versión local quedó vieja: no se vuelve a pintar con datos viejos.
        this.original = JSON.stringify(this.dias());
        this.intentado.set(false);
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
