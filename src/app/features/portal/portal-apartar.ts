import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatRadioModule } from '@angular/material/radio';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar } from '@angular/material/snack-bar';
import { RouterLink } from '@angular/router';
import { Intencion } from '../../core/agenda/intencion';
import { leerError } from '../../core/http/api-error';
import { esperaTras429, mensajePortal } from '../../core/portal/portal-errores';
import { PortalSesionService } from '../../core/portal/portal-sesion.service';
import { ConfiguracionPortal, DiaEspacios, DoctorOpcionPortal, ResultadoApartar, TramoPortal } from '../../core/portal/portal.models';
import { PortalService } from '../../core/portal/portal.service';
import { crearEspera, fechaHoraPortal, horaPortal, rangoApartar } from '../../core/portal/portal.util';
import { dineroApi, centavosConSigno } from '../../core/pacientes/plan.util';
import { Aviso } from '../../shared/aviso/aviso';
import { Campo } from '../../shared/campo/campo';
import { State } from '../../shared/state/state';
import { fechaConDia } from '../../shared/util/fechas';
import { PortalEstado } from './portal-estado';

const MAX_MOTIVO = 120;
type Fase = 'cargando' | 'error' | 'pasos' | 'listo';

/**
 * P6. Apartar una cita en 3 pasos (doctor, fecha y hora, confirmar). La cita nace SOLICITADA: queda apartada, no confirmada,
 * hasta que la clínica valide el pago de la reserva. El `opId` y el `id` se fijan al abrir el paso 3 y se reutilizan al reintentar.
 */
@Component({
  selector: 'dentapp-portal-apartar',
  imports: [ReactiveFormsModule, MatButtonModule, MatFormFieldModule, MatSelectModule, MatRadioModule, MatProgressBarModule, RouterLink, Aviso, Campo, State, PortalEstado],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host { display: block; max-inline-size: 560px; }
    .paso { margin: 0 0 var(--dentapp-space-2); color: var(--dentapp-ink-muted); }
    mat-radio-group { display: flex; flex-direction: column; }
    .tramos { display: flex; flex-wrap: wrap; gap: var(--dentapp-space-2); margin-block: var(--dentapp-space-3); }
    .tramo { min-block-size: 44px; min-inline-size: 104px; padding: 0 var(--dentapp-space-3); border: 1px solid var(--dentapp-border); border-radius: var(--dentapp-radius-sm); background: var(--dentapp-surface); color: var(--dentapp-ink); font: inherit; cursor: pointer; }
    .tramo[aria-checked='true'] { background: var(--dentapp-primary-container); border: 2px solid var(--dentapp-primary); font-weight: 500; }
    .tramo:focus-visible { outline: 3px solid var(--dentapp-focus); outline-offset: 2px; }
    dl.resumen { margin: 0 0 var(--dentapp-space-4); } dl.resumen dt { color: var(--dentapp-ink-muted); font-size: 0.875rem; } dl.resumen dd { margin: 0 0 var(--dentapp-space-2); }
    .medios { white-space: pre-line; overflow-wrap: anywhere; margin: 0; }
    .select { inline-size: 100%; }
  `,
  template: `
    @switch (fase()) {
      @case ('cargando') { <dentapp-state kind="loading" message="Cargando…" /> }
      @case ('error') {
        <dentapp-portal-estado estado="error" [mensaje]="mensajeCarga()" [espera]="espera.restante()" (reintentar)="iniciar()" />
      }
      @case ('listo') {
        <h1 class="titulo" tabindex="-1">Tu cita quedó apartada</h1>
        <dentapp-aviso kind="success" rol="status">Tu cita quedó apartada. Falta pagar la reserva para confirmarla.</dentapp-aviso>
        <div class="fila-acciones" style="margin-block-start: 16px">
          @if (resultado()?.cargo) { <a mat-flat-button [routerLink]="['/portal/citas', resultado()!.cita.id, 'comprobante']">Subir comprobante ahora</a> }
          <a mat-stroked-button routerLink="/portal/citas">{{ resultado()?.cargo ? 'Hacerlo después' : 'Ver mis citas' }}</a>
        </div>
      }
      @default {
        <p class="paso">Paso {{ paso() }} de 3</p>
        @switch (paso()) {
          @case (1) {
            <h1 class="titulo" tabindex="-1">Elige un doctor</h1>
            <mat-radio-group aria-label="Doctor" [formControl]="doctor">
              <mat-radio-button value="">Cualquiera</mat-radio-button>
              @for (d of doctores(); track d.id) { <mat-radio-button [value]="d.id">{{ d.nombre }}</mat-radio-button> }
            </mat-radio-group>
            <div class="fila-acciones" style="margin-block-start: 16px">
              <button mat-flat-button type="button" (click)="irAFecha()">Siguiente</button>
              <a mat-button routerLink="/portal/citas">Cancelar</a>
            </div>
          }
          @case (2) {
            <h1 class="titulo" tabindex="-1">Elige fecha y hora</h1>
            @if (cargandoEspacios()) { <dentapp-state kind="loading" message="Buscando horarios…" /> }
            @else if (errorEspacios()) {
              <dentapp-state kind="error" [message]="errorEspacios()"><button mat-stroked-button type="button" [disabled]="espera.restante() > 0" (click)="cargarEspacios()">{{ espera.restante() > 0 ? 'Reintentar en ' + espera.restante() + ' s' : 'Reintentar' }}</button></dentapp-state>
            } @else if (dias().length === 0) {
              <dentapp-state kind="empty" message="No hay horarios libres en los próximos 30 días. Llama a la clínica.">
                @if (telefono()) { <a mat-stroked-button class="btn-neutro" [href]="'tel:' + telefono()">Llamar</a> }
              </dentapp-state>
            } @else {
              <mat-form-field appearance="outline" class="select">
                <mat-label>Día</mat-label>
                <mat-select [value]="diaElegido()" (selectionChange)="elegirDia($event.value)">
                  @for (d of dias(); track d.fecha) { <mat-option [value]="d.fecha">{{ textoDia(d.fecha) }}</mat-option> }
                </mat-select>
              </mat-form-field>
              <div role="radiogroup" aria-label="Hora" class="tramos">
                @for (t of tramosDelDia(); track t.inicio) {
                  <button type="button" role="radio" class="tramo" [attr.aria-checked]="tramoElegido()?.inicio === t.inicio" (click)="elegirTramo(t)">{{ hora(t.inicio) }}</button>
                }
              </div>
            }
            <div class="fila-acciones">
              <button mat-flat-button type="button" [attr.aria-disabled]="!tramoElegido()" (click)="irAConfirmar()">Siguiente</button>
              <button mat-button type="button" (click)="paso.set(1)">Atrás</button>
            </div>
            @if (sinTramo()) { <p class="texto-suave" role="alert">Elige una hora para continuar.</p> }
          }
          @case (3) {
            <h1 class="titulo" tabindex="-1">Confirma tu cita</h1>
            @if (error()) { <dentapp-aviso kind="error" rol="alert">{{ error() }}</dentapp-aviso> }
            <dl class="resumen">
              <dt>Fecha y hora</dt><dd>{{ resumenFecha() }}</dd>
              <dt>Doctor</dt><dd>{{ nombreDoctor() }}</dd>
            </dl>
            <dentapp-campo etiqueta="Motivo (opcional)" ayuda="No escribas datos de salud." [maxlength]="maxMotivo" [contador]="true" [soloLectura]="enCurso()" [control]="motivo" />
            <dentapp-aviso kind="warning" rol="note">
              @if (montoCero()) {
                Tu cita queda <strong>apartada, no confirmada</strong>. La clínica la revisará y te avisará.
              } @else {
                Tu cita queda <strong>apartada, no confirmada</strong>. Para confirmarla paga {{ config()!.esNuevo ? 'el anticipo' : 'la reserva' }} de <strong>{{ monto() }}</strong> y sube tu comprobante.
                La reserva no se devuelve si cancelas o no te presentas; si asistes, se abona a tu cuenta.
                @if (config()!.esNuevo) { No se cobra dos veces. }
              }
            </dentapp-aviso>
            @if (config()?.mediosPago) {
              <h2 class="subtitulo" style="margin-block-start: 16px">Cómo pagar</h2>
              <p class="medios">{{ config()!.mediosPago }}</p>
            }
            @if (telefono()) { <p><a mat-stroked-button class="btn-neutro" [href]="'tel:' + telefono()">Llamar a la clínica</a></p> }
            @if (enCurso()) { <mat-progress-bar mode="indeterminate" aria-label="Apartando" /> }
            <div class="fila-acciones" style="margin-block-start: 16px">
              <button mat-flat-button type="button" [attr.aria-disabled]="enCurso()" [disabled]="espera.restante() > 0" (click)="apartar()">
                {{ enCurso() ? 'Apartando…' : espera.restante() > 0 ? 'Espera ' + espera.restante() + ' s' : 'Apartar cita' }}
              </button>
              <button mat-button type="button" [disabled]="enCurso()" (click)="paso.set(2)">Atrás</button>
            </div>
          }
        }
      }
    }
  `,
})
export class PortalApartar {
  private readonly sesion = inject(PortalSesionService);
  private readonly servicio = inject(PortalService);
  private readonly snack = inject(MatSnackBar);
  private readonly intencion = new Intencion();
  // Turnos: si el paciente cambia de clínica o reintenta, solo vale la última petición (las respuestas viejas se descartan).
  private turnoInicio = 0;
  private turnoEspacios = 0;

  protected readonly maxMotivo = MAX_MOTIVO;
  protected readonly fase = signal<Fase>('cargando');
  protected readonly paso = signal(1);
  protected readonly mensajeCarga = signal('');
  protected readonly espera = crearEspera();

  protected readonly doctores = signal<DoctorOpcionPortal[]>([]);
  protected readonly config = signal<ConfiguracionPortal | null>(null);
  protected readonly doctor = new FormControl('', { nonNullable: true });
  protected readonly motivo = new FormControl('', { nonNullable: true, validators: [Validators.maxLength(MAX_MOTIVO)] });

  protected readonly dias = signal<DiaEspacios[]>([]);
  protected readonly cargandoEspacios = signal(false);
  protected readonly errorEspacios = signal('');
  protected readonly diaElegido = signal<string | null>(null);
  protected readonly tramoElegido = signal<TramoPortal | null>(null);
  protected readonly sinTramo = signal(false);

  protected readonly enCurso = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly resultado = signal<ResultadoApartar | null>(null);

  protected readonly tramosDelDia = computed(() => this.dias().find((d) => d.fecha === this.diaElegido())?.tramos ?? []);
  protected readonly telefono = computed(() => (this.config()?.telefono ?? this.sesion.enlaceActivo()?.clinica.telefono ?? '').replace(/[^\d+]/g, '') || null);
  protected readonly montoCero = computed(() => {
    const c = this.config();
    const m = c ? centavosConSigno(c.esNuevo ? c.montoAnticipo : c.montoReserva) : null;
    return m === 0;
  });
  protected readonly monto = computed(() => {
    const c = this.config();
    return c ? dineroApi(c.esNuevo ? c.montoAnticipo : c.montoReserva) : '';
  });
  protected readonly nombreDoctor = computed(() => this.doctores().find((d) => d.id === this.doctor.value)?.nombre ?? 'Cualquiera');
  protected readonly resumenFecha = computed(() => (this.tramoElegido() ? fechaHoraPortal(this.tramoElegido()!.inicio) : ''));
  protected readonly hora = horaPortal;
  protected readonly textoDia = fechaConDia;

  constructor() {
    effect(() => {
      if (this.sesion.enlaceId()) untracked(() => void this.iniciar());
    });
  }

  protected async iniciar(): Promise<void> {
    const e = this.sesion.enlaceId();
    if (!e) return;
    const turno = ++this.turnoInicio;
    this.fase.set('cargando');
    this.paso.set(1);
    this.tramoElegido.set(null);
    this.diaElegido.set(null);
    try {
      const [config, doctores] = await Promise.all([this.servicio.configuracion(e), this.servicio.doctores(e)]);
      if (turno !== this.turnoInicio) return;
      this.config.set(config);
      this.doctores.set(doctores);
      this.fase.set('pasos');
    } catch (err) {
      if (turno !== this.turnoInicio) return;
      const s = esperaTras429(err);
      if (s) this.espera.iniciar(s);
      this.mensajeCarga.set(mensajePortal(err));
      this.fase.set('error');
    }
  }

  protected irAFecha(): void {
    this.paso.set(2);
    this.tramoElegido.set(null);
    void this.cargarEspacios();
  }

  protected async cargarEspacios(): Promise<void> {
    const e = this.sesion.enlaceId();
    if (!e) return;
    const turno = ++this.turnoEspacios;
    this.cargandoEspacios.set(true);
    this.errorEspacios.set('');
    try {
      const { desde, hasta } = rangoApartar();
      const dias = (await this.servicio.espacios(e, desde, hasta, this.doctor.value || undefined)).filter((d) => d.tramos.length > 0);
      if (turno !== this.turnoEspacios) return;
      this.dias.set(dias);
      const actual = this.diaElegido();
      this.diaElegido.set(dias.find((d) => d.fecha === actual)?.fecha ?? dias[0]?.fecha ?? null);
      const t = this.tramoElegido();
      if (t && !this.tramosDelDia().some((x) => x.inicio === t.inicio)) this.tramoElegido.set(null);
    } catch (err) {
      if (turno !== this.turnoEspacios) return;
      const s = esperaTras429(err);
      if (s) this.espera.iniciar(s);
      this.errorEspacios.set(mensajePortal(err));
    } finally {
      if (turno === this.turnoEspacios) this.cargandoEspacios.set(false);
    }
  }

  protected elegirDia(fecha: string): void {
    this.diaElegido.set(fecha);
    this.tramoElegido.set(null);
    this.sinTramo.set(false);
  }
  protected elegirTramo(t: TramoPortal): void {
    this.tramoElegido.set(t);
    this.sinTramo.set(false);
  }

  protected irAConfirmar(): void {
    if (!this.tramoElegido()) {
      this.sinTramo.set(true);
      return;
    }
    this.error.set(null);
    this.paso.set(3);
  }

  protected async apartar(): Promise<void> {
    const t = this.tramoElegido();
    const e = this.sesion.enlaceId();
    if (this.enCurso() || this.espera.restante() > 0 || !t || !e) return;
    if (this.motivo.invalid) return;
    const motivo = this.motivo.value.trim();
    const doctorId = this.doctor.value || undefined;
    // Mismo contenido = misma intención: un doble toque o un reintento tras un corte no duplica la cita.
    const { opId, id } = this.intencion.para(JSON.stringify({ e, i: t.inicio, d: doctorId ?? null, m: motivo }));
    this.enCurso.set(true);
    this.error.set(null);
    try {
      this.resultado.set(await this.servicio.apartar(e, { opId, id, inicio: t.inicio, ...(doctorId ? { doctorId } : {}), ...(motivo ? { motivo } : {}) }));
      this.intencion.concluir();
      this.fase.set('listo');
    } catch (err) {
      const { status, codigo } = leerError(err);
      const s = esperaTras429(err);
      if (s) this.espera.iniciar(s); // un 429 no cambia el opId: el servidor no procesó la petición
      if (codigo === 'HORARIO_NO_DISPONIBLE') {
        this.intencion.concluir();
        this.paso.set(2);
        this.tramoElegido.set(null);
        void this.cargarEspacios();
        this.snack.open('Ese horario ya no está disponible. Elige otro.', undefined, { duration: 5000 });
      } else {
        if (status === 409 || status === 422) this.intencion.concluir();
        this.error.set(mensajePortal(err));
      }
    } finally {
      this.enCurso.set(false);
    }
  }
}
