import { BreakpointObserver } from '@angular/cdk/layout';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatMenuModule } from '@angular/material/menu';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar } from '@angular/material/snack-bar';
import { map } from 'rxjs';
import { AgendaConfigStore } from '../../../core/agenda/agenda-config.store';
import { AgendaService } from '../../../core/agenda/agenda.service';
import { Intencion } from '../../../core/agenda/intencion';
import { Bloqueo, CitaEnChoque } from '../../../core/agenda/agenda.models';
import { TIPOS_BLOQUEO, esTodoElDia, rangoConsulta } from '../../../core/agenda/bloqueo';
import { CONFLICTO_VERSION, ejecutarOConflicto, esConflictoVersion, mensajeErrorAgenda } from '../../../core/agenda/errores-agenda';
import { leerError } from '../../../core/http/api-error';
import { Aviso } from '../../../shared/aviso/aviso';
import { Campo } from '../../../shared/campo/campo';
import { Confirmar } from '../../../shared/dialogos/confirmar';
import { Icon } from '../../../shared/state/icon';
import { State } from '../../../shared/state/state';
import { fechaConDia, fechaDeIsoLocal, hoyLocal, partesLocales, sumarDias } from '../../../shared/util/fechas';
import { formatoHora } from '../../../shared/util/horas';
import { BloqueoDialogo, DatosBloqueoDialogo, ResultadoBloqueoDialogo } from './bloqueo-dialogo';
import { CitasAfectadas } from './citas-afectadas';
import { TEXTO_CONFLICTO_VERSION } from './textos-agenda';

const NO_EXISTE = 'Ese bloqueo ya no existe.';

/** Bloqueos (AG-78, AG-44c): feriados, vacaciones, cursos. */
@Component({
  selector: 'dentapp-bloqueos',
  imports: [FormsModule, ReactiveFormsModule, MatButtonModule, MatFormFieldModule, MatSelectModule, MatMenuModule, Campo, Aviso, Icon, State, CitasAfectadas],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host { display: block; }
    .cabecera { display: flex; flex-wrap: wrap; gap: var(--dentapp-space-3); justify-content: space-between; align-items: center; }
    .cabecera h1 { margin: 0; }
    .filtros { display: grid; gap: var(--dentapp-space-3); grid-template-columns: 1fr; margin-block: var(--dentapp-space-4) var(--dentapp-space-2); }
    @media (min-width: 768px) { .filtros { grid-template-columns: 1fr 1fr 1fr; } .filtros .acciones { grid-column: 1 / -1; } }
    mat-form-field { inline-size: 100%; }
    .apagado { color: var(--dentapp-ink-muted); }
    .accion-celda { text-align: end; }
    @media (max-width: 767px) { .accion-celda { text-align: start; } }
    dentapp-aviso { margin-block-end: var(--dentapp-space-3); }
    .skeleton { block-size: 56px; border-radius: var(--dentapp-radius-md); background: var(--dentapp-divider); margin-block-end: var(--dentapp-space-2); }
  `,
  template: `
    <div class="cabecera">
      <h1 class="titulo" tabindex="-1">Bloqueos</h1>
      <button mat-stroked-button type="button" (click)="abrir(null)"><dentapp-icon name="add" /> Nuevo bloqueo</button>
    </div>
    <p class="texto-suave">Un bloqueo cierra un rango de horas para toda la clínica o para un doctor: feriados, vacaciones, cursos.</p>

    <form class="filtros" role="search" (ngSubmit)="aplicar()" novalidate>
      <dentapp-campo etiqueta="Desde" tipo="date" [control]="desde" />
      <dentapp-campo etiqueta="Hasta" tipo="date" [control]="hasta" />
      <mat-form-field appearance="outline">
        <mat-label>Doctor</mat-label>
        <mat-select [formControl]="doctor">
          <mat-option value="">Toda la clínica y todos los doctores</mat-option>
          @for (d of activos(); track d.id) { <mat-option [value]="d.id">{{ d.nombre }}</mat-option> }
        </mat-select>
      </mat-form-field>
      <div class="fila-acciones acciones">
        <button mat-stroked-button type="submit">Aplicar filtros</button>
        <button mat-button type="button" (click)="limpiar()">Limpiar</button>
      </div>
    </form>

    @if (choque()) {
      <dentapp-aviso kind="error" rol="alert">
        No se puede guardar el bloqueo: hay {{ choque()!.length }} {{ choque()!.length === 1 ? 'cita' : 'citas' }} en ese horario. Reprograma o cancela esas citas desde la app móvil y vuelve a intentarlo.
        <dentapp-citas-afectadas [citas]="choque()!" [conPaciente]="true" titulo="Citas que chocan con el bloqueo" />
        <button mat-stroked-button type="button" (click)="choque.set(null)">Entendido</button>
      </dentapp-aviso>
    }

    @switch (estado()) {
      @case ('cargando') {
        <div role="status" aria-busy="true"><span class="sr-only">Cargando bloqueos…</span>
          @for (n of [1, 2, 3, 4, 5]; track n) { <div class="skeleton" aria-hidden="true"></div> }
        </div>
      }
      @case ('error') {
        <dentapp-state kind="error" [message]="error()"><button mat-stroked-button type="button" (click)="cargar()">Reintentar</button></dentapp-state>
      }
      @default {
        <p class="texto-suave" role="status">{{ lista().length === 1 ? '1 bloqueo' : lista().length + ' bloqueos' }}</p>
        @if (lista().length === 0) {
          <dentapp-state kind="empty" message="No hay bloqueos en estas fechas."><button mat-stroked-button type="button" (click)="abrir(null)">Nuevo bloqueo</button></dentapp-state>
        } @else {
          <table class="tabla">
            <caption class="sr-only">Lista de bloqueos</caption>
            <thead><tr><th scope="col">Desde</th><th scope="col">Hasta</th><th scope="col">Alcance</th><th scope="col">Motivo</th><th scope="col">Origen</th><th scope="col">Estado</th><th scope="col">Acciones</th></tr></thead>
            <tbody>
              @for (f of filas(); track f.b.id) {
                <tr [class.apagado]="f.pasado">
                  <td data-etiqueta="Desde"><time [attr.datetime]="f.b.inicio">{{ f.desde }}</time></td>
                  <td data-etiqueta="Hasta"><time [attr.datetime]="f.b.fin">{{ f.hasta }}</time></td>
                  <td data-etiqueta="Alcance">{{ f.alcance }}</td>
                  <td data-etiqueta="Motivo">{{ f.motivo }}</td>
                  <td data-etiqueta="Origen"><span class="chip">{{ f.origen }}</span></td>
                  <td data-etiqueta="Estado">
                    @if (f.b.conflicto) { <span class="chip chip--alerta"><dentapp-icon name="warning" /> Conflicto</span> }
                    @else { <span class="apagado">Sin conflictos</span> }
                  </td>
                  <td class="accion-celda">
                    @if (f.pasado) { <span class="apagado">Ya pasó</span> }
                    @else if (f.b.tipo !== 'GOOGLE') {
                      <button mat-icon-button type="button" [id]="'acciones-' + f.b.id" [attr.aria-label]="'Acciones del bloqueo del ' + f.fechaCorta" [matMenuTriggerFor]="menu" [matMenuTriggerData]="{ b: f.b }"><dentapp-icon name="more_vert" /></button>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </table>
        }
      }
    }

    <mat-menu #menu="matMenu">
      <ng-template matMenuContent let-b="b">
        @if (b.conflicto) { <button mat-menu-item type="button" (click)="revalidar(b)">Revalidar</button> }
        <button mat-menu-item type="button" (click)="abrir(b)">Editar</button>
        <button mat-menu-item type="button" (click)="eliminar(b)">Eliminar</button>
      </ng-template>
    </mat-menu>
  `,
})
export class Bloqueos {
  private readonly store = inject(AgendaConfigStore);
  private readonly agenda = inject(AgendaService);
  private readonly dialogo = inject(MatDialog);
  private readonly snack = inject(MatSnackBar);
  private readonly ancho = toSignal(inject(BreakpointObserver).observe('(min-width: 768px)').pipe(map((r) => r.matches)), { initialValue: true });

  private static readonly hoy = () => hoyLocal();
  protected readonly desde = new FormControl(Bloqueos.hoy(), { nonNullable: true });
  protected readonly hasta = new FormControl(sumarDias(Bloqueos.hoy(), 90), { nonNullable: true });
  protected readonly doctor = new FormControl('', { nonNullable: true });
  protected readonly estado = signal<'cargando' | 'listo' | 'error'>('cargando');
  protected readonly error = signal('');
  protected readonly lista = signal<Bloqueo[]>([]);
  protected readonly choque = signal<CitaEnChoque[] | null>(null);
  private peticion = 0;
  private readonly intencion = new Intencion();

  protected readonly activos = computed(() => (this.store.config()?.doctores ?? []).filter((d) => d.activo));
  protected readonly filas = computed(() => {
    const doctores = new Map((this.store.config()?.doctores ?? []).map((d) => [d.id, d.nombre]));
    const tipos = new Map<string, string>(TIPOS_BLOQUEO.map((t) => [t.valor, t.texto]));
    const ahora = Date.now();
    return this.lista().map((b) => {
      const todo = esTodoElDia(b);
      const i = partesLocales(b.inicio);
      const f = partesLocales(b.fin);
      const ultimo = todo ? sumarDias(f.fecha, -1) : f.fecha;
      const texto = (fecha: string, min: number) => (todo ? `Todo el día, ${fechaDeIsoLocal(fecha)}` : `${fechaConDia(fecha)} a las ${formatoHora(min)}`);
      const base = b.tipo === 'GOOGLE' ? 'Ocupado — Google' : (tipos.get(b.tipo) ?? b.tipo);
      return {
        b,
        pasado: new Date(b.fin).getTime() <= ahora,
        desde: texto(i.fecha, i.minutos),
        hasta: texto(ultimo, f.minutos),
        fechaCorta: fechaDeIsoLocal(i.fecha),
        alcance: b.doctorId ? (doctores.get(b.doctorId) ?? 'Doctor') : 'Toda la clínica',
        motivo: b.tipo === 'OTRO' && b.motivoTexto ? `Otro: ${b.motivoTexto}` : base,
        origen: b.origen === 'WEB' ? 'Web' : b.origen === 'MOVIL' ? 'Móvil' : 'Google',
      };
    });
  });

  constructor() {
    void this.cargar();
  }

  protected aplicar(): void {
    void this.cargar();
  }

  protected limpiar(): void {
    this.desde.setValue(Bloqueos.hoy());
    this.hasta.setValue(sumarDias(Bloqueos.hoy(), 90));
    this.doctor.setValue('');
    this.desde.setErrors(null);
    this.hasta.setErrors(null);
    void this.cargar();
  }

  protected async cargar(): Promise<void> {
    const rango = rangoConsulta(this.desde.value, this.hasta.value);
    if ('error' in rango) {
      this.hasta.setErrors({ api: rango.error });
      this.hasta.markAsTouched();
      return;
    }
    this.hasta.setErrors(null);
    const n = ++this.peticion;
    this.estado.set('cargando');
    try {
      const r = await this.agenda.listarBloqueos(rango.desde, rango.hasta, this.doctor.value || undefined);
      if (n !== this.peticion) return;
      this.lista.set([...r].sort((a, b) => a.inicio.localeCompare(b.inicio)));
      this.estado.set('listo');
    } catch (e) {
      if (n !== this.peticion) return;
      this.error.set(mensajeErrorAgenda(e));
      this.estado.set('error');
    }
  }

  private foco(id?: string): void {
    setTimeout(() => (id ? document.getElementById(id) : null)?.focus() ?? document.querySelector<HTMLElement>('h1')?.focus());
  }

  protected abrir(b: Bloqueo | null): void {
    const config = this.ancho() ? { width: '560px', maxWidth: '95vw' } : { width: '100vw', maxWidth: '100vw', height: '100vh', maxHeight: '100vh' };
    this.dialogo
      .open<BloqueoDialogo, DatosBloqueoDialogo, ResultadoBloqueoDialogo>(BloqueoDialogo, {
        ...config,
        autoFocus: 'first-tabbable',
        disableClose: true,
        restoreFocus: false,
        data: { bloqueo: b, doctores: this.store.config()?.doctores ?? [] },
      })
      .afterClosed()
      .subscribe(async (r) => {
        if (r === 'guardado') this.snack.open(b ? 'Bloqueo guardado.' : 'Bloqueo creado.', undefined, { duration: 5000 });
        if (r) await this.cargar();
        this.foco(b ? 'acciones-' + b.id : undefined);
      });
  }

  protected async revalidar(b: Bloqueo): Promise<void> {
    try {
      await this.agenda.revalidarBloqueo(b.id, b.version, this.intencion.para(JSON.stringify({ revalidar: b.id, v: b.version })).opId);
      this.intencion.concluir();
      this.snack.open('Listo, el bloqueo ya no choca con citas.', undefined, { duration: 5000 });
      await this.cargar();
    } catch (e) {
      const err = leerError(e);
      if (esConflictoVersion(e)) {
        await this.cargar();
        this.snack.open(TEXTO_CONFLICTO_VERSION, 'Cerrar');
      } else if (err.status === 409 && err.codigo === 'BLOQUEO_CON_CITAS') {
        const citas = (err.detalle as { citas?: CitaEnChoque[] } | undefined)?.citas;
        this.choque.set(Array.isArray(citas) ? citas : []);
      } else this.snack.open(mensajeErrorAgenda(e, { noEncontrado: NO_EXISTE }), 'Cerrar');
    }
    this.foco('acciones-' + b.id);
  }

  protected eliminar(b: Bloqueo): void {
    this.dialogo
      .open(Confirmar, {
        maxWidth: '480px',
        autoFocus: false,
        restoreFocus: false,
        data: {
          titulo: '¿Eliminar este bloqueo?',
          cuerpo: 'Los espacios de ese horario volverán a estar libres.',
          accion: 'Eliminar',
          destructiva: true,
          ejecutar: () =>
            ejecutarOConflicto(
              async () => (await this.agenda.eliminarBloqueo(b.id, b.version, this.intencion.para(JSON.stringify({ eliminar: b.id, v: b.version })).opId), true as const),
              () => this.cargar(),
            ),
          mensajeError: (e: unknown) => mensajeErrorAgenda(e, { noEncontrado: NO_EXISTE }),
        },
      })
      .afterClosed()
      .subscribe(async (ok?: boolean | typeof CONFLICTO_VERSION) => {
        if (ok === CONFLICTO_VERSION) {
          this.snack.open(TEXTO_CONFLICTO_VERSION, 'Cerrar');
          this.foco();
        } else if (ok) {
          this.intencion.concluir();
          this.snack.open('Bloqueo eliminado.', undefined, { duration: 5000 });
          await this.cargar();
          this.foco();
        } else this.foco('acciones-' + b.id);
      });
  }
}
