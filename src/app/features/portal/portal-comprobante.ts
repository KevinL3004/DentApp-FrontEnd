import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { FormControl, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar } from '@angular/material/snack-bar';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { leerError } from '../../core/http/api-error';
import { MAX_REFERENCIA, hoyGuatemala, instantePago, validarAbono } from '../../core/pacientes/cuenta.util';
import { dineroApi } from '../../core/pacientes/plan.util';
import { crearCarga } from '../../core/portal/carga';
import { esperaTras429, mensajePortal } from '../../core/portal/portal-errores';
import { PortalSesionService } from '../../core/portal/portal-sesion.service';
import { CitaPortal, ConfiguracionPortal, MedioComprobante } from '../../core/portal/portal.models';
import { PortalService } from '../../core/portal/portal.service';
import { crearEspera, fechaHoraPortal, puedeSubirComprobante, validarArchivoComprobante, vistaPrevia } from '../../core/portal/portal.util';
import { Aviso } from '../../shared/aviso/aviso';
import { Campo } from '../../shared/campo/campo';
import { MontoCampo } from '../../shared/monto-campo/monto-campo';
import { ponerErrores } from '../../shared/util/errores-campos';
import { normalizarMonto } from '../../shared/util/moneda';
import { PortalEstado } from './portal-estado';

const MEDIOS: { valor: MedioComprobante; texto: string }[] = [
  { valor: 'TRANSFERENCIA', texto: 'Transferencia' },
  { valor: 'DEPOSITO', texto: 'Depósito' },
  { valor: 'TARJETA', texto: 'Tarjeta' },
  { valor: 'OTRO', texto: 'Otro' },
];

interface Contexto {
  cita: CitaPortal | null;
  config: ConfiguracionPortal;
}

/**
 * P8. Subir el comprobante de la reserva (JPG/PNG ≤ 5 MB; el servidor valida por firma y tamaño). La foto vive solo en
 * memoria de la pantalla: no se guarda en disco ni en almacenamiento y la vista previa se descarta al salir.
 */
@Component({
  selector: 'dentapp-portal-comprobante',
  imports: [FormsModule, ReactiveFormsModule, MatButtonModule, MatFormFieldModule, MatSelectModule, MatProgressBarModule, RouterLink, Aviso, Campo, MontoCampo, PortalEstado],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host { display: block; max-inline-size: 560px; }
    .zona { border: 2px dashed var(--dentapp-border); border-radius: var(--dentapp-radius-md); padding: var(--dentapp-space-4); text-align: center; background: var(--dentapp-surface); }
    .zona--sobre { border-color: var(--dentapp-primary); background: var(--dentapp-primary-container); }
    .vista { max-inline-size: 100%; max-block-size: 260px; border-radius: var(--dentapp-radius-sm); margin-block-end: var(--dentapp-space-3); }
    .medios { white-space: pre-line; overflow-wrap: anywhere; margin: 0; }
    .campo { inline-size: 100%; }
    .error-archivo { color: var(--dentapp-error); margin: var(--dentapp-space-2) 0 0; }
  `,
  template: `
    <h1 class="titulo" tabindex="-1">Subir comprobante</h1>
    <dentapp-portal-estado [estado]="carga.estado()" [mensaje]="carga.mensaje()" [espera]="carga.espera.restante()" [noEncontrado]="carga.noEncontrado()" (reintentar)="carga.cargar()" />
    @if (carga.estado() === 'listo' && contexto(); as c) {
      @if (!c.cita) {
        <dentapp-aviso kind="warning" rol="status">No encontramos esta cita. Puede que ya no esté disponible.</dentapp-aviso>
        <p><a mat-stroked-button routerLink="/portal/citas">Ver mis citas</a></p>
      } @else if (!puede()) {
        <dentapp-aviso kind="info" rol="status">{{ c.cita.estadoPortal === 'APARTADA_EN_REVISION' ? 'Ya enviaste un comprobante; la clínica lo está revisando.' : 'Esta cita ya no necesita comprobante.' }}</dentapp-aviso>
        <p><a mat-stroked-button routerLink="/portal/citas">Ver mis citas</a></p>
      } @else {
        <p>{{ fecha(c.cita) }} · Con {{ c.cita.doctor.nombre ?? 'tu doctor' }}</p>
        <p>Reserva: <strong>{{ reserva() }}</strong></p>
        @if (c.config.mediosPago) {
          <h2 class="subtitulo">Cómo pagar</h2>
          <p class="medios">{{ c.config.mediosPago }}</p>
        }
        @if (telefono()) { <p><a mat-stroked-button class="btn-neutro" [href]="'tel:' + telefono()">Llamar a la clínica</a></p> }
        <form class="pila" (ngSubmit)="enviar()" novalidate #formulario>
          @if (error()) { <dentapp-aviso kind="error" rol="alert">{{ error() }}</dentapp-aviso> }
          <div class="zona" [class.zona--sobre]="sobre()" (dragover)="arrastrar($event, true)" (dragleave)="arrastrar($event, false)" (drop)="soltar($event)">
            @if (previa()) { <img class="vista" [src]="previa()" alt="Vista previa de tu comprobante" /> }
            <input #archivo type="file" accept="image/jpeg,image/png" hidden (change)="elegir(archivo)" />
            <button mat-stroked-button type="button" [attr.aria-describedby]="errorArchivo() ? 'error-archivo' : 'ayuda-archivo'" [disabled]="enCurso()" (click)="archivo.click()">
              {{ previa() ? 'Cambiar foto' : 'Elegir foto' }}
            </button>
            <p id="ayuda-archivo" class="texto-suave">Foto del comprobante, JPG o PNG, hasta 5 MB. También puedes arrastrarla aquí.</p>
            @if (errorArchivo()) { <p id="error-archivo" class="error-archivo" role="alert">{{ errorArchivo() }}</p> }
          </div>
          <dentapp-monto-campo etiqueta="Monto" [control]="monto" [requerido]="true" [soloLectura]="enCurso()" ayuda="Hasta Q 20,000.00 por pago." />
          <dentapp-campo etiqueta="Fecha del pago" tipo="date" [soloLectura]="enCurso()" [control]="fechaPago" />
          <mat-form-field appearance="outline" class="campo">
            <mat-label>Medio de pago</mat-label>
            <mat-select [formControl]="medio" aria-required="true">
              @for (m of medios; track m.valor) { <mat-option [value]="m.valor">{{ m.texto }}</mat-option> }
            </mat-select>
          </mat-form-field>
          <dentapp-campo etiqueta="Número de referencia o boleta" [maxlength]="maxReferencia" [contador]="true" [soloLectura]="enCurso()" [control]="referencia" />
          @if (enCurso()) {
            <mat-progress-bar mode="determinate" [value]="progreso()" aria-label="Progreso de la subida" />
            <p class="texto-suave" aria-live="polite">Enviando… {{ progreso() }} %</p>
          }
          <div class="fila-acciones">
            <button mat-flat-button type="submit" [attr.aria-disabled]="enCurso()" [disabled]="espera.restante() > 0">
              {{ enCurso() ? 'Enviando…' : espera.restante() > 0 ? 'Espera ' + espera.restante() + ' s' : 'Enviar comprobante' }}
            </button>
            @if (enCurso()) { <button mat-button type="button" (click)="cancelarSubida()">Cancelar envío</button> }
            @else { <a mat-button routerLink="/portal/citas">Cancelar</a> }
          </div>
        </form>
      }
    }
  `,
})
export class PortalComprobante {
  private readonly sesion = inject(PortalSesionService);
  private readonly servicio = inject(PortalService);
  private readonly router = inject(Router);
  private readonly snack = inject(MatSnackBar);
  private readonly raiz = viewChild<ElementRef<HTMLElement>>('formulario');
  private readonly citaId = inject(ActivatedRoute).snapshot.paramMap.get('id') ?? '';

  protected readonly medios = MEDIOS;
  protected readonly maxReferencia = MAX_REFERENCIA;
  protected readonly espera = crearEspera();

  protected readonly carga = crearCarga<Contexto>(async () => {
    const e = this.sesion.enlaceId()!;
    const [citas, config] = await Promise.all([this.servicio.citas(e), this.servicio.configuracion(e)]);
    return { cita: citas.find((x) => x.id === this.citaId) ?? null, config };
  });
  protected readonly contexto = this.carga.datos;
  protected readonly puede = computed(() => {
    const c = this.contexto()?.cita;
    return !!c && puedeSubirComprobante(c);
  });
  protected readonly reserva = computed(() => {
    const c = this.contexto();
    return dineroApi(c?.cita?.cobroPendiente?.monto ?? c?.config.montoReserva);
  });
  protected readonly telefono = computed(() => (this.contexto()?.config.telefono ?? this.sesion.enlaceActivo()?.clinica.telefono ?? '').replace(/[^\d+]/g, '') || null);
  protected readonly fecha = (c: CitaPortal) => fechaHoraPortal(c.inicio);

  protected readonly monto = new FormControl('', { nonNullable: true });
  protected readonly fechaPago = new FormControl(hoyGuatemala(), { nonNullable: true });
  protected readonly medio = new FormControl<MedioComprobante>('TRANSFERENCIA', { nonNullable: true });
  protected readonly referencia = new FormControl('', { nonNullable: true });

  private archivoElegido: File | null = null;
  private turnoArchivo = 0;
  protected readonly validando = signal(false);
  protected readonly previa = signal<string | null>(null);
  protected readonly errorArchivo = signal('');
  protected readonly sobre = signal(false);
  protected readonly enCurso = signal(false);
  protected readonly progreso = signal(0);
  protected readonly error = signal<string | null>(null);
  private subida: Subscription | null = null;

  constructor() {
    effect(() => {
      if (this.sesion.enlaceId()) untracked(() => void this.cargar());
    });
    // La foto y la vista previa viven solo mientras la pantalla está abierta; al salir se cancela cualquier envío en curso.
    inject(DestroyRef).onDestroy(() => {
      this.subida?.unsubscribe();
      this.archivoElegido = null;
    });
  }

  private async cargar(): Promise<void> {
    if (await this.carga.cargar()) {
      const c = this.contexto();
      const m = c?.cita?.cobroPendiente?.monto ?? c?.config.montoReserva ?? '';
      if (!this.monto.value && m) this.monto.setValue(normalizarMonto(m));
    }
  }

  protected arrastrar(ev: DragEvent, sobre: boolean): void {
    ev.preventDefault();
    this.sobre.set(sobre);
  }
  protected soltar(ev: DragEvent): void {
    ev.preventDefault();
    this.sobre.set(false);
    const f = ev.dataTransfer?.files?.[0];
    if (f && !this.enCurso()) void this.aceptar(f);
  }
  protected elegir(entrada: HTMLInputElement): void {
    const f = entrada.files?.[0];
    entrada.value = '';
    if (f && !this.enCurso()) void this.aceptar(f);
  }

  /**
   * La validación de cliente (tipo, tamaño y firma) es ayuda: el servidor decide. Con un contador de turno, si el paciente elige
   * dos fotos seguidas solo cuenta la última: el archivo que se envía es siempre el de la vista previa.
   */
  private async aceptar(f: File): Promise<void> {
    const turno = ++this.turnoArchivo;
    this.validando.set(true);
    try {
      const problema = await validarArchivoComprobante(f);
      if (turno !== this.turnoArchivo) return;
      this.errorArchivo.set(problema);
      if (problema) return;
      this.archivoElegido = f;
      this.previa.set(null);
      let url: string | null = null;
      try {
        url = await vistaPrevia(f);
      } catch {
        url = null;
      }
      if (turno !== this.turnoArchivo) return;
      this.previa.set(url);
    } finally {
      if (turno === this.turnoArchivo) this.validando.set(false);
    }
  }

  protected cancelarSubida(): void {
    this.subida?.unsubscribe();
    this.subida = null;
    this.enCurso.set(false);
    this.progreso.set(0);
  }

  protected enviar(): void {
    if (this.enCurso() || this.validando() || this.espera.restante() > 0 || !this.puede()) return;
    const hoy = hoyGuatemala();
    const errores = validarAbono({ monto: this.monto.value, fecha: this.fechaPago.value, medio: this.medio.value, referencia: this.referencia.value }, hoy);
    // Sin efectivo, la referencia siempre es obligatoria (la valida `validarAbono` para todo medio ≠ EFECTIVO).
    ponerErrores({ monto: this.monto, fecha: this.fechaPago, referencia: this.referencia }, errores);
    if (!this.archivoElegido) this.errorArchivo.set('Elige la foto de tu comprobante.');
    if (!this.archivoElegido || Object.keys(errores).length > 0) {
      this.raiz()?.nativeElement.querySelector<HTMLElement>('.ng-invalid input, [aria-describedby="error-archivo"]')?.focus();
      return;
    }
    const e = this.sesion.enlaceId();
    if (!e) return;
    this.enCurso.set(true);
    this.progreso.set(0);
    this.error.set(null);
    this.subida = this.servicio
      .subirComprobante(e, this.citaId, this.archivoElegido, {
        monto: normalizarMonto(this.monto.value),
        pagadoEn: instantePago(this.fechaPago.value, hoy),
        medio: this.medio.value,
        referencia: this.referencia.value.trim(),
      })
      .subscribe({
        next: (ev) => {
          if (ev.tipo === 'progreso') this.progreso.set(ev.porcentaje);
          else this.terminar();
        },
        error: (err: unknown) => this.fallar(err),
      });
  }

  private terminar(): void {
    this.subida = null;
    this.archivoElegido = null;
    this.previa.set(null);
    this.snack.open('Recibimos tu comprobante. La clínica lo revisará y te avisaremos.', undefined, { duration: 5000 });
    void this.router.navigate(['/portal/citas']);
  }

  private fallar(err: unknown): void {
    this.subida = null;
    this.enCurso.set(false); // el botón solo vuelve a activarse tras un fallo; la foto se conserva en memoria
    const { codigo } = leerError(err);
    const s = esperaTras429(err);
    if (s) this.espera.iniciar(s);
    if (codigo === 'ARCHIVO_TIPO_NO_PERMITIDO' || codigo === 'ARCHIVO_MUY_GRANDE') this.errorArchivo.set(mensajePortal(err));
    else if (codigo === 'REFERENCIA_REQUERIDA') ponerErrores({ referencia: this.referencia }, { referencia: 'Escribe la referencia o número de boleta.' });
    else if (codigo === 'FECHA_PAGO_INVALIDA') ponerErrores({ fecha: this.fechaPago }, { fecha: 'La fecha del pago no puede ser futura ni de hace más de 60 días.' });
    else if (codigo === 'MONTO_INVALIDO') ponerErrores({ monto: this.monto }, { monto: 'Ingresa un monto mayor que cero y hasta Q 20,000.00.' });
    else {
      this.error.set(mensajePortal(err));
      if (codigo === 'COMPROBANTE_EN_REVISION' || codigo === 'CITA_NO_ADMITE_COMPROBANTE') void this.carga.cargar(true);
    }
  }
}
