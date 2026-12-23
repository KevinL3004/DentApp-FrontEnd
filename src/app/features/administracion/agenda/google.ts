import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal, viewChild } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatRadioModule } from '@angular/material/radio';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar } from '@angular/material/snack-bar';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AgendaConfigStore } from '../../../core/agenda/agenda-config.store';
import { CONFLICTO_VERSION, ejecutarOConflicto, mensajeErrorAgenda } from '../../../core/agenda/errores-agenda';
import { AvisoResultado, leerResultado } from '../../../core/agenda/google-resultado';
import { CalendarioGoogle, EstadoGoogle, GuardarCalendarios, ModoGoogle } from '../../../core/agenda/google.models';
import { GoogleService } from '../../../core/agenda/google.service';
import { Navegador } from '../../../core/navegador';
import { Aviso } from '../../../shared/aviso/aviso';
import { Confirmar } from '../../../shared/dialogos/confirmar';
import { Icon } from '../../../shared/state/icon';
import { State } from '../../../shared/state/state';
import { fechaDeIsoLocal, partesLocales } from '../../../shared/util/fechas';
import { formatoHora } from '../../../shared/util/horas';
import { TEXTO_CONFLICTO_VERSION, TEXTO_SIN_ACCESO } from './textos-agenda';

const SONDEO_MS = 5000;
const esNoEncontrado = (e: unknown): boolean => (e as { status?: number })?.status === 404;
/** Fases de la pantalla; salen del estado que entrega el API. */
type Fase = 'terminada' | 'no-habilitado' | 'caducado' | 'en-curso' | 'fallida' | 'elegir' | 'sin-conectar';

/**
 * Pestaña «Google»: importación ÚNICA de los eventos de Google como bloqueos (no hay envío de DentApp a Google).
 * Conectar → volver → elegir calendarios → importar (progreso) → al terminar el servidor revoca el permiso
 * y la pantalla queda en «Importación completada el …», sin volver a importar.
 */
@Component({
  selector: 'dentapp-google',
  imports: [NgTemplateOutlet, MatButtonModule, MatFormFieldModule, MatProgressBarModule, MatRadioModule, MatSelectModule, RouterLink, Aviso, Icon, State],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(window:pageshow)': 'alMostrarPagina($event)' },
  styles: `
    :host { display: block; max-inline-size: 960px; }
    .pila > * { margin: 0; }
    .tarjeta { border: 1px solid var(--dentapp-divider); border-radius: var(--dentapp-radius-md); background: var(--dentapp-surface); padding: var(--dentapp-space-4); }
    .tarjeta h2 { margin-block-start: 0; }
    .tarjeta > * + * { margin-block-start: var(--dentapp-space-3); }
    mat-form-field { inline-size: 100%; max-inline-size: 420px; }
    .cifras { display: flex; flex-wrap: wrap; gap: var(--dentapp-space-2) var(--dentapp-space-6); margin: 0; padding: 0; list-style: none; }
    .cifras strong { font-size: 1.25rem; font-weight: 500; }
    .nota { font-size: 0.875rem; color: var(--dentapp-ink-muted); margin: 0; }
    .lista-comparte { margin: 0; padding-inline-start: var(--dentapp-space-4); }
    .estado-fila { display: flex; flex-wrap: wrap; gap: var(--dentapp-space-2); align-items: center; }
    @media (max-width: 767px) { .fila-acciones button { inline-size: 100%; } }
  `,
  template: `
    <div class="pila">
      <div>
        <h1 class="titulo" tabindex="-1">Google Calendar</h1>
        <p class="texto-suave">Recupera una sola vez los eventos que ya tenías en Google como bloqueos «Ocupado — Google», para que no se agenden citas encima. DentApp no envía nada a Google.</p>
      </div>

      @if (resultado(); as r) {
        <dentapp-aviso #avisoResultado [kind]="r.kind" [rol]="r.rol">
          {{ r.texto }}
          <div><button mat-button type="button" (click)="resultado.set(null)">Cerrar aviso</button></div>
        </dentapp-aviso>
      }
      <p class="sr-only" aria-live="polite">{{ anuncio() }}</p>

      @switch (carga()) {
        @case ('cargando') { <dentapp-state kind="loading" message="Cargando…" /> }
        @case ('error') {
          <dentapp-state kind="error" [message]="errorCarga()">
            @if (!sinAcceso()) { <button mat-stroked-button type="button" (click)="cargar()">Reintentar</button> }
          </dentapp-state>
        }
        @default {
          @if (avisoActualizar()) { <dentapp-aviso kind="warning" rol="status">No pudimos actualizar el estado. Mostramos el último que teníamos.</dentapp-aviso> }

          @switch (fase()) {
            @case ('terminada') {
              <section class="tarjeta" aria-labelledby="t-fin">
                <h2 class="subtitulo" id="t-fin"><span class="chip chip--ok"><dentapp-icon name="check_circle" /> Completada</span></h2>
                <p><strong>Importación completada el {{ fechaFin() }}.</strong></p>
                <p class="texto-suave">Google ya no tiene permiso para entrar a tu cuenta desde DentApp.</p>
                @if (importacion().importados === 0 && importacion().enConflicto === 0) {
                  <p>No había eventos futuros para importar.</p>
                } @else {
                  <ul class="cifras" aria-label="Resultado de la importación">
                    <li><strong>{{ importacion().importados }}</strong> {{ importacion().importados === 1 ? 'evento importado' : 'eventos importados' }}</li>
                    <li><strong>{{ importacion().enConflicto }}</strong> {{ importacion().enConflicto === 1 ? 'en conflicto con una cita' : 'en conflicto con citas' }}</li>
                    @if ((importacion().omitidos ?? 0) > 0) { <li><strong>{{ importacion().omitidos }}</strong> {{ importacion().omitidos === 1 ? 'omitido' : 'omitidos' }}</li> }
                  </ul>
                }
                @if (importacion().enConflicto > 0) {
                  <dentapp-aviso kind="warning" rol="status">
                    {{ importacion().enConflicto === 1 ? '1 evento choca' : importacion().enConflicto + ' eventos chocan' }} con citas de DentApp y {{ importacion().enConflicto === 1 ? 'quedó como bloqueo' : 'quedaron como bloqueos' }} en conflicto. Reprograma esas citas o ajusta el bloqueo; también aparecen en la campana de la app móvil.
                  </dentapp-aviso>
                }
                @if (importacion().truncada) {
                  <dentapp-aviso kind="warning" rol="status">Había demasiados eventos y solo se importó una parte. Revisa tu calendario en Google.</dentapp-aviso>
                }
                <p class="nota">Se omitieron los eventos creados por DentApp, los marcados como «Disponible», los cancelados y los que rechazaste.</p>
                <div class="fila-acciones"><a mat-stroked-button routerLink="/administracion/agenda/bloqueos">Ver bloqueos</a></div>
              </section>
            }

            @case ('no-habilitado') {
              <dentapp-aviso kind="info" rol="status">Google todavía no está configurado en este servidor. Avisa a quien administra DentApp.</dentapp-aviso>
            }

            @case ('sin-conectar') {
              <section class="tarjeta" aria-labelledby="t-con">
                <h2 class="subtitulo" id="t-con">Conectar con Google</h2>
                @if (aMedias()) {
                  <dentapp-aviso kind="warning" rol="status">La importación quedó a medias porque se desconectó Google. Conéctalo de nuevo y elige otra vez los calendarios: lo que ya se importó no se duplica.</dentapp-aviso>
                }
                <p>Te llevaremos a Google para que des permiso de solo lectura y volverás aquí. Después eliges de qué calendarios traer los eventos.</p>
                <div class="fila-acciones">
                  <button mat-flat-button type="button" [attr.aria-disabled]="conectando()" (click)="conectar()">{{ conectando() ? 'Abriendo Google…' : 'Conectar con Google' }}</button>
                </div>
                @if (error()) { <dentapp-aviso kind="error" rol="alert">{{ error() }}</dentapp-aviso> }
              </section>
              <ng-container *ngTemplateOutlet="comparte" />
            }

            @case ('caducado') {
              <dentapp-aviso kind="error" rol="alert">
                Google dejó de dar permiso a DentApp antes de terminar la importación. Conéctalo de nuevo para continuar; no se vuelve a pedir nada de lo ya elegido.
                <div><button mat-stroked-button type="button" [attr.aria-disabled]="conectando()" (click)="conectar()">{{ conectando() ? 'Abriendo Google…' : 'Conectar con Google' }}</button></div>
              </dentapp-aviso>
              @if (error()) { <dentapp-aviso kind="error" rol="alert">{{ error() }}</dentapp-aviso> }
              <div class="fila-acciones"><button mat-button type="button" (click)="desconectar()">Desconectar</button></div>
            }

            @case ('elegir') {
              <section class="tarjeta" aria-labelledby="t-cal">
                <div class="estado-fila">
                  <span class="chip chip--ok"><dentapp-icon name="check_circle" /> Conectado</span>
                  @if (estado()?.conexion?.cuentaCorreo; as correo) { <span>Cuenta: {{ correo }}</span> }
                </div>
                <h2 class="subtitulo" id="t-cal">Calendarios</h2>
                <p>Elige de qué calendarios traer los eventos futuros (hasta 12 meses). Se hace una sola vez.</p>
                @if (aMedias()) {
                  <dentapp-aviso kind="warning" rol="status">La importación quedó a medias. Al importar de nuevo continúa donde se quedó y lo que ya se importó no se duplica.</dentapp-aviso>
                }

                @if (errorCalendarios()) { <dentapp-aviso kind="error" rol="alert">{{ errorCalendarios() }}</dentapp-aviso> }
                @if (cargandoCalendarios()) { <p role="status">Cargando calendarios de Google…</p> }
                @else if (calendarios().length === 0 && !errorCalendarios()) {
                  <dentapp-aviso kind="info" rol="status">Tu cuenta de Google no tiene calendarios disponibles. Crea uno en Google y pulsa «Actualizar lista».</dentapp-aviso>
                }

                <mat-radio-group aria-label="De dónde traer los eventos" [value]="modo()" (change)="modo.set($event.value)">
                  <mat-radio-button value="POR_DOCTOR">Un calendario por doctor</mat-radio-button>
                  <mat-radio-button value="CLINICA">Un solo calendario para toda la clínica</mat-radio-button>
                </mat-radio-group>

                @if (modo() === 'CLINICA') {
                  <mat-form-field appearance="outline">
                    <mat-label>Calendario de la clínica</mat-label>
                    <mat-select [value]="calendarioClinica()" (selectionChange)="calendarioClinica.set($event.value)">
                      <mat-option [value]="null">Sin calendario</mat-option>
                      @for (c of calendarios(); track c.id) { <mat-option [value]="c.id">{{ c.nombre }}</mat-option> }
                    </mat-select>
                    <mat-hint>Los eventos se importan como bloqueos de toda la clínica.</mat-hint>
                  </mat-form-field>
                } @else if (doctores().length === 0) {
                  <p>Todavía no hay doctores activos. Agrégalos en la pestaña <a routerLink="../doctores">Doctores</a>.</p>
                } @else {
                  <table class="tabla">
                    <caption class="sr-only">Calendario de cada doctor</caption>
                    <thead><tr><th scope="col">Doctor</th><th scope="col">Calendario</th></tr></thead>
                    <tbody>
                      @for (d of doctores(); track d.id) {
                        <tr>
                          <td data-etiqueta="Doctor">{{ d.nombre }}</td>
                          <td data-etiqueta="Calendario">
                            <mat-form-field appearance="outline" subscriptSizing="dynamic">
                              <mat-label>Calendario de {{ d.nombre }}</mat-label>
                              <mat-select [value]="asignacion()[d.id] ?? null" (selectionChange)="asignar(d.id, $event.value)">
                                <mat-option [value]="null">Sin calendario</mat-option>
                                @for (c of calendarios(); track c.id) { <mat-option [value]="c.id">{{ c.nombre }}</mat-option> }
                              </mat-select>
                            </mat-form-field>
                          </td>
                        </tr>
                      }
                    </tbody>
                  </table>
                }

                @if (errorGuardar()) { <dentapp-aviso kind="error" rol="alert">{{ errorGuardar() }}</dentapp-aviso> }
                <div class="fila-acciones">
                  <button mat-flat-button type="button" [attr.aria-disabled]="guardando()" (click)="importar()">{{ guardando() ? 'Iniciando…' : 'Importar eventos' }}</button>
                  <button mat-stroked-button type="button" (click)="actualizarLista()">Actualizar lista</button>
                  <button mat-button type="button" (click)="desconectar()">Desconectar</button>
                </div>
                <p class="nota">Al terminar, DentApp quita el permiso de tu cuenta de Google y no se puede importar de nuevo.</p>
              </section>
              <ng-container *ngTemplateOutlet="comparte" />
            }

            @case ('en-curso') {
              <section class="tarjeta" aria-labelledby="t-prog" role="status" [attr.aria-busy]="true">
                <h2 class="subtitulo" id="t-prog">Importando…</h2>
                <mat-progress-bar mode="indeterminate" aria-label="Importando eventos de Google" />
                <p>Importando tus eventos de Google. Puedes seguir usando DentApp: esta pantalla se actualiza sola.</p>
                @if (importacion().importados > 0) { <p class="nota">Hasta ahora: {{ importacion().importados }} {{ importacion().importados === 1 ? 'evento importado' : 'eventos importados' }}.</p> }
                <div class="fila-acciones"><button mat-stroked-button class="btn-peligro" type="button" (click)="desconectar()">Cancelar importación</button></div>
              </section>
            }

            @case ('fallida') {
              <dentapp-aviso kind="error" rol="alert">
                {{ textoFallida() }}
              </dentapp-aviso>
              @if (error()) { <dentapp-aviso kind="error" rol="alert">{{ error() }}</dentapp-aviso> }
              <div class="fila-acciones">
                <button mat-flat-button type="button" [attr.aria-disabled]="reintentando()" (click)="reintentar()">{{ reintentando() ? 'Reintentando…' : 'Reintentar importación' }}</button>
                <button mat-button type="button" (click)="desconectar()">Desconectar</button>
              </div>
            }
          }
        }
      }

      <ng-template #comparte>
        <details class="tarjeta" [open]="fase() === 'sin-conectar'">
          <summary><strong>Qué hace DentApp con tu cuenta de Google</strong></summary>
          <ul class="lista-comparte">
            <li>Lee la lista de tus calendarios y, una sola vez, los eventos futuros de los que elijas. No se descargan títulos, descripciones ni invitados.</li>
            <li>Cada evento se guarda como un bloqueo «Ocupado — Google» con su horario; los de todo el día cubren el día completo.</li>
            <li>No escribe ni cambia nada en Google, y lo que cambies en Google después no llega a DentApp.</li>
            <li>El permiso se guarda cifrado en el servidor de DentApp, nunca en tu navegador, y se quita solo al terminar la importación.</li>
          </ul>
        </details>
      </ng-template>
    </div>
  `,
})
export class Google {
  private readonly google = inject(GoogleService);
  private readonly navegador = inject(Navegador);
  private readonly store = inject(AgendaConfigStore);
  private readonly dialogo = inject(MatDialog);
  private readonly snack = inject(MatSnackBar);
  private readonly router = inject(Router);
  private readonly ruta = inject(ActivatedRoute);
  private readonly avisoResultado = viewChild<Aviso>('avisoResultado');
  private temporizador: ReturnType<typeof setTimeout> | null = null;
  private destruido = false;

  protected readonly carga = signal<'cargando' | 'listo' | 'error'>('cargando');
  protected readonly errorCarga = signal('');
  protected readonly sinAcceso = signal(false);
  protected readonly avisoActualizar = signal(false);
  protected readonly estado = signal<EstadoGoogle | null>(null);
  protected readonly resultado = signal<AvisoResultado | null>(null);
  protected readonly anuncio = signal('');
  protected readonly error = signal('');
  protected readonly conectando = signal(false);
  protected readonly reintentando = signal(false);

  // Elección de calendarios
  protected readonly calendarios = signal<CalendarioGoogle[]>([]);
  protected readonly cargandoCalendarios = signal(false);
  protected readonly errorCalendarios = signal('');
  protected readonly errorGuardar = signal('');
  protected readonly guardando = signal(false);
  protected readonly modo = signal<ModoGoogle>('POR_DOCTOR');
  protected readonly calendarioClinica = signal<string | null>(null);
  protected readonly asignacion = signal<Record<string, string | null>>({});
  private calendariosPedidos = false;

  protected readonly doctores = computed(() => (this.store.config()?.doctores ?? []).filter((d) => d.activo));
  protected readonly importacion = computed(() => this.estado()?.importacion ?? { estado: 'NUNCA' as const, importados: 0, enConflicto: 0 });
  /** Importación que quedó a medias porque se desconectó Google (la desconexión borra los calendarios elegidos). */
  protected readonly aMedias = computed(() => {
    const e = this.estado();
    return !!e && e.importacion.estado === 'FALLIDA' && (e.importacion.error === 'DESCONECTADA' || !e.conectado);
  });
  protected readonly fase = computed<Fase>(() => {
    const e = this.estado();
    if (!e) return 'sin-conectar';
    const imp = e.importacion.estado;
    if (imp === 'TERMINADA') return 'terminada';
    if (e.habilitado === false) return 'no-habilitado';
    if (e.conexion?.estado === 'REVOCADA') return 'caducado';
    if (!e.conectado) return 'sin-conectar';
    // Un PUT /calendarios reanuda la importación a medias; reintentar solo vale para una fallida con calendarios.
    if (this.aMedias()) return 'elegir';
    if (imp === 'PENDIENTE' || imp === 'EN_CURSO') return 'en-curso';
    if (imp === 'FALLIDA') return 'fallida';
    return 'elegir';
  });
  protected readonly textoFallida = computed(() => {
    const causa = this.importacion().error;
    const base = 'No pudimos importar tus eventos de Google.';
    if (causa === 'NO_AUTORIZADO') return base + ' Google no dio permiso para leer ese calendario. Desconecta y vuelve a conectar dejando todas las casillas marcadas.';
    if (causa === 'LIMITE') return base + ' Google pidió esperar por demasiadas consultas. Puedes reintentar en unos minutos.';
    return base + ' Puedes reintentar; lo ya importado se conserva y no se duplica.';
  });
  protected readonly fechaFin = computed(() => {
    const iso = this.importacion().terminadaEn;
    if (!iso) return 'fecha desconocida';
    const p = partesLocales(iso);
    return `${fechaDeIsoLocal(p.fecha)} a las ${formatoHora(p.minutos)}`;
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.destruido = true;
      if (this.temporizador) clearTimeout(this.temporizador);
    });
    this.leerRegreso();
    void this.cargar();
  }

  /** Al volver con el botón «atrás» desde Google la página puede salir de la caché (bfcache) con «Abriendo Google…» pegado. */
  protected alMostrarPagina(ev: PageTransitionEvent): void {
    if (ev.persisted) this.conectando.set(false);
  }

  /** Regreso de Google: `?resultado=` (lista cerrada) se muestra y se quita de la URL. */
  private leerRegreso(): void {
    const q = this.ruta.snapshot.queryParamMap;
    const r = leerResultado(q.get('resultado'), q.get('motivo'), q.get('aviso'));
    if (!q.has('resultado') && !q.has('motivo') && !q.has('aviso')) return;
    this.resultado.set(r);
    void this.router.navigate([], { relativeTo: this.ruta, queryParams: {}, replaceUrl: true });
    if (r?.rol === 'alert') setTimeout(() => this.avisoResultado()?.focus());
  }

  protected async cargar(): Promise<void> {
    if (this.carga() !== 'listo') this.carga.set('cargando');
    await this.refrescar(true);
  }

  /** Consulta el estado; con importación en curso vuelve a consultar cada 5 s. */
  private async refrescar(primera = false): Promise<void> {
    if (this.temporizador) clearTimeout(this.temporizador);
    try {
      const e = await this.google.estado();
      if (this.destruido) return;
      this.aplicar(e);
      this.avisoActualizar.set(false);
      this.carga.set('listo');
    } catch (err) {
      if (this.destruido) return;
      if (primera && this.carga() !== 'listo') {
        const sin = (err as { status?: number })?.status === 403;
        this.sinAcceso.set(sin);
        this.errorCarga.set(sin ? TEXTO_SIN_ACCESO : mensajeErrorAgenda(err, { noEncontrado: 'No encontramos el estado de Google.' }));
        this.carga.set('error');
      } else this.avisoActualizar.set(true);
    }
    if (!this.destruido && this.fase() === 'en-curso') this.temporizador = setTimeout(() => void this.refrescar(), SONDEO_MS);
  }

  private aplicar(nuevo: EstadoGoogle): void {
    const antes = this.fase();
    this.estado.set(nuevo);
    const ahora = this.fase();
    if (antes !== ahora) {
      if (ahora === 'terminada') this.anuncio.set('La importación terminó.');
      if (ahora === 'fallida') this.anuncio.set('La importación falló.');
    }
    if (ahora === 'elegir') this.prepararEleccion(nuevo);
  }

  private prepararEleccion(e: EstadoGoogle): void {
    const c = e.conexion;
    if (!this.calendariosPedidos) {
      this.calendariosPedidos = true;
      if (c?.modo) this.modo.set(c.modo);
      this.calendarioClinica.set(c?.calendarioClinica?.id ?? null);
      this.asignacion.set(Object.fromEntries((c?.doctores ?? []).map((d) => [d.doctorId, d.calendario?.id ?? null])));
      void this.cargarCalendarios();
    }
  }

  private async cargarCalendarios(): Promise<void> {
    this.cargandoCalendarios.set(true);
    this.errorCalendarios.set('');
    try {
      this.calendarios.set(await this.google.calendarios());
    } catch (e) {
      this.errorCalendarios.set(mensajeErrorAgenda(e));
    } finally {
      this.cargandoCalendarios.set(false);
    }
  }

  protected async actualizarLista(): Promise<void> {
    await this.cargarCalendarios();
    if (!this.errorCalendarios()) this.anuncio.set('Lista actualizada.');
  }

  protected asignar(doctorId: string, calendarioId: string | null): void {
    this.asignacion.update((a) => ({ ...a, [doctorId]: calendarioId }));
  }

  // ---------- Conectar ----------

  protected async conectar(): Promise<void> {
    if (this.conectando()) return;
    this.conectando.set(true);
    this.error.set('');
    try {
      const url = await this.google.iniciarConexion();
      this.navegador.ir(url); // navegación completa a Google; allí se da el permiso y se vuelve aquí
    } catch (e) {
      this.error.set(mensajeErrorAgenda(e));
      this.conectando.set(false);
    }
  }

  // ---------- Importar ----------

  private cuerpo(): GuardarCalendarios | null {
    const c = this.estado()?.conexion;
    if (!c) return null;
    const clinica = this.modo() === 'CLINICA';
    return {
      versionEsperada: c.version,
      modo: this.modo(),
      calendarioClinicaId: clinica ? this.calendarioClinica() : null,
      doctores: clinica ? [] : this.doctores().map((d) => ({ doctorId: d.id, calendarioId: this.asignacion()[d.id] ?? null })),
    };
  }

  protected importar(): void {
    if (this.guardando()) return;
    const cuerpo = this.cuerpo();
    if (!cuerpo) return;
    this.errorGuardar.set('');
    const hay = cuerpo.modo === 'CLINICA' ? cuerpo.calendarioClinicaId !== null : cuerpo.doctores.some((d) => d.calendarioId !== null);
    if (!hay) {
      this.errorGuardar.set('Elige al menos un calendario para importar.');
      return;
    }
    this.dialogo
      .open(Confirmar, {
        maxWidth: '480px',
        data: {
          titulo: '¿Importar los eventos de Google?',
          cuerpo: 'Solo se importa una vez. Al terminar, DentApp quita su permiso de tu cuenta de Google y no podrás importar de nuevo.',
          accion: 'Importar eventos',
          cancelar: 'Revisar calendarios',
          ejecutar: () =>
            ejecutarOConflicto(
              () => this.google.guardarCalendarios(cuerpo),
              () => this.refrescar(),
            ),
          mensajeError: (e: unknown) => mensajeErrorAgenda(e),
        },
      })
      .afterClosed()
      .subscribe((r?: EstadoGoogle | typeof CONFLICTO_VERSION) => {
        if (r === undefined) return;
        if (r === CONFLICTO_VERSION) {
          this.snack.open(TEXTO_CONFLICTO_VERSION, 'Cerrar');
          return;
        }
        this.calendariosPedidos = false;
        this.aplicar(r);
        this.anuncio.set('Importación iniciada.');
        void this.refrescar();
      });
  }

  protected async reintentar(): Promise<void> {
    if (this.reintentando()) return;
    this.reintentando.set(true);
    this.error.set('');
    try {
      this.aplicar(await this.google.reintentarImportacion());
      this.anuncio.set('Importación reintentada.');
      void this.refrescar();
    } catch (e) {
      this.error.set(mensajeErrorAgenda(e));
      await this.refrescar();
    } finally {
      this.reintentando.set(false);
    }
  }

  // ---------- Desconectar ----------

  protected desconectar(): void {
    this.dialogo
      .open(Confirmar, {
        maxWidth: '480px',
        autoFocus: false,
        data: {
          titulo: '¿Desconectar Google?',
          cuerpo: 'Quitaremos el permiso de DentApp en tu cuenta de Google. No se borra ningún bloqueo ya importado. Para importar de nuevo tendrás que conectar otra vez.',
          accion: 'Desconectar',
          destructiva: true,
          ejecutar: () => this.google.desconectar().catch((e: unknown) => (esNoEncontrado(e) ? { revocadoEnGoogle: true } : Promise.reject(e))),
          mensajeError: (e: unknown) => mensajeErrorAgenda(e, { noEncontrado: 'Google ya estaba desconectado.' }),
        },
      })
      .afterClosed()
      .subscribe(async (r?: { revocadoEnGoogle: boolean }) => {
        if (r === undefined) return;
        this.calendariosPedidos = false;
        this.snack.open(
          r.revocadoEnGoogle === false ? 'Google desconectado. Si quieres, quita también el permiso de DentApp desde tu cuenta de Google.' : 'Google desconectado.',
          r.revocadoEnGoogle === false ? 'Cerrar' : undefined,
          r.revocadoEnGoogle === false ? undefined : { duration: 5000 },
        );
        await this.refrescar();
        document.querySelector<HTMLElement>('h1')?.focus();
      });
  }
}
