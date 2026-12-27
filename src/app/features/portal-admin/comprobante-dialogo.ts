import { AuthService } from '../../core/auth/auth.service';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { FormControl, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatRadioModule } from '@angular/material/radio';
import { MatSelectModule } from '@angular/material/select';
import { Intencion } from '../../core/agenda/intencion';
import { CuentaService } from '../../core/pacientes/cuenta.service';
import { BorradorAbono, hoyGuatemala, instantePago, MAX_REFERENCIA, validarAbono } from '../../core/pacientes/cuenta.util';
import { MedioPago } from '../../core/pacientes/plan.models';
import { UrlArchivoNoSegura, abrirUrlArchivo } from '../../core/portal-admin/abrir-archivo';
import { ComprobantePendiente, MotivoRechazoComprobante } from '../../core/portal-admin/portal-admin.models';
import { esResueltoPorOtro, esperaAdmin429, mensajeAdmin } from '../../core/portal-admin/portal-admin-errores';
import { PortalAdminService } from '../../core/portal-admin/portal-admin.service';
import { MEDIOS_COMPROBANTE, MOTIVOS_RECHAZO, fechaHora12, nombreCompleto } from '../../core/portal-admin/portal-admin.util';
import { crearEspera } from '../../core/portal/portal.util';
import { leerError } from '../../core/http/api-error';
import { Aviso } from '../../shared/aviso/aviso';
import { Campo } from '../../shared/campo/campo';
import { MontoCampo } from '../../shared/monto-campo/monto-campo';
import { ponerErrores } from '../../shared/util/errores-campos';
import { partesLocales } from '../../shared/util/fechas';
import { centavosDeApi, formatoQuetzales, normalizarMonto } from '../../shared/util/moneda';

const TEXTO_IMAGEN = 'La imagen no está disponible por ahora.';

export interface DatosComprobanteDialogo {
  comprobante: ComprobantePendiente;
}

/** `validado` / `rechazado`: se aplicó. `recargar`: la bandeja cambió (409/404) y la pantalla recarga con este texto. */
export type ResultadoComprobanteDialogo = 'validado' | 'rechazado' | { recargar: string } | undefined;

/**
 * A4. Revisar un comprobante: ver la imagen (URL temporal, solo https), corregir los datos subidos y **Validar y confirmar cita** o
 * **Rechazar** con una categoría. Validar lleva un `opId` estable (se reutiliza al reintentar con el mismo contenido, también tras un 429)
 * y `versionEsperada`. La imagen no se guarda ni se descarga: se abre en otra pestaña.
 */
@Component({
  selector: 'dentapp-comprobante-dialogo',
  imports: [FormsModule, ReactiveFormsModule, MatDialogModule, MatButtonModule, MatFormFieldModule, MatRadioModule, MatSelectModule, Aviso, Campo, MontoCampo],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    mat-dialog-content { display: flex; flex-direction: column; gap: var(--dentapp-space-2); min-inline-size: min(560px, 80vw); }
    mat-dialog-content p { margin: 0; }
    dl { display: grid; grid-template-columns: minmax(100px, 160px) 1fr; gap: var(--dentapp-space-1) var(--dentapp-space-4); margin: 0 0 var(--dentapp-space-2); }
    dt { color: var(--dentapp-ink-muted); }
    dd { margin: 0; overflow-wrap: anywhere; }
    .destructiva { --mat-button-filled-container-color: var(--dentapp-error); --mat-button-filled-label-text-color: var(--dentapp-on-error); }
    .campo { inline-size: 100%; }
    mat-radio-group { display: flex; flex-direction: column; }
    fieldset { border: 0; margin: 0; padding: 0; }
    legend { font-weight: 500; padding: 0; margin-block-end: var(--dentapp-space-1); }
    a.enlace { color: var(--dentapp-primary); }
  `,
  template: `
    <h2 mat-dialog-title>{{ rechazando() ? 'Rechazar comprobante' : 'Revisar comprobante' }}</h2>
    <mat-dialog-content>
      <dl>
        <dt>Paciente</dt><dd>{{ paciente }}</dd>
        <dt>Cita</dt><dd>{{ fechaCita }}</dd>
        <dt>Subido</dt><dd>{{ subido }}</dd>
        <dt>Reserva</dt><dd>{{ montoSubido }} · {{ medioSubido }}</dd>
      </dl>
      <div class="fila-acciones">
        <button mat-stroked-button type="button" [disabled]="abriendo()" (click)="ver()">{{ errorImagen() ? 'Reintentar' : abriendo() ? 'Abriendo…' : 'Ver comprobante' }}</button>
      </div>
      @if (errorImagen()) { <dentapp-aviso kind="error" rol="alert">{{ errorImagen() }}</dentapp-aviso> }
      @if (enlace()) {
        <dentapp-aviso kind="info" rol="note">El navegador bloqueó la ventana. <a class="enlace" [href]="enlace()" target="_blank" rel="noopener noreferrer">Abrir comprobante</a> (el enlace caduca en unos minutos).</dentapp-aviso>
      }

      @if (!rechazando()) {
        <form id="form-validar" (ngSubmit)="validar()" novalidate>
          <dentapp-monto-campo etiqueta="Monto" [control]="monto" [requerido]="true" ayuda="Hasta Q 20,000.00. Corrígelo si no coincide con la imagen." />
          <dentapp-campo etiqueta="Fecha del pago" tipo="date" [control]="fecha" />
          <mat-form-field appearance="outline" class="campo">
            <mat-label>Medio de pago</mat-label>
            <mat-select [formControl]="medio" aria-required="true">
              @for (m of medios; track m.valor) { <mat-option [value]="m.valor">{{ m.texto }}</mat-option> }
            </mat-select>
          </mat-form-field>
          <dentapp-campo etiqueta="Referencia o boleta" [control]="referencia" [maxlength]="maxReferencia" [contador]="true" />
        </form>
      } @else {
        <fieldset>
          <legend>Motivo del rechazo</legend>
          <mat-radio-group aria-label="Motivo del rechazo" (change)="motivo.set($event.value)">
            @for (m of motivos; track m.valor) { <mat-radio-button [value]="m.valor">{{ m.texto }}</mat-radio-button> }
          </mat-radio-group>
        </fieldset>
        <p class="texto-suave">La cita sigue apartada y se avisa al paciente. Solo ve la categoría, no tus notas.</p>
      }
      @if (error()) { <dentapp-aviso kind="error" rol="alert">{{ error() }}</dentapp-aviso> }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      @if (!rechazando()) {
        <button mat-button type="button" mat-dialog-close [disabled]="enCurso()">Cerrar</button>
        <button mat-stroked-button type="button" class="btn-peligro" [disabled]="enCurso()" (click)="empezarRechazo()">Rechazar</button>
        <button mat-flat-button type="submit" form="form-validar" [disabled]="enCurso() || espera.restante() > 0">
          {{ enCurso() ? 'Validando…' : 'Validar y confirmar cita' }}
          @if (espera.restante() > 0) { <span aria-live="polite">({{ espera.restante() }} s)</span> }
        </button>
      } @else {
        <button mat-button type="button" [disabled]="enCurso()" (click)="volver()">Volver</button>
        <button mat-flat-button type="button" class="destructiva" [disabled]="enCurso() || espera.restante() > 0" (click)="rechazar()">
          {{ enCurso() ? 'Rechazando…' : 'Rechazar comprobante' }}
          @if (espera.restante() > 0) { <span aria-live="polite">({{ espera.restante() }} s)</span> }
        </button>
      }
    </mat-dialog-actions>
  `,
})
export class ComprobanteDialogo {
  private readonly c = inject<DatosComprobanteDialogo>(MAT_DIALOG_DATA).comprobante;
  private readonly ref = inject<MatDialogRef<ComprobanteDialogo, ResultadoComprobanteDialogo>>(MatDialogRef);
  private readonly servicio = inject(PortalAdminService);
  private readonly cuenta = inject(CuentaService);
  private readonly intencion = new Intencion();
  private readonly auth = inject(AuthService);
  private destruido = false;
  private temporizadorEnlace: ReturnType<typeof setTimeout> | undefined;

  protected readonly medios = MEDIOS_COMPROBANTE;
  protected readonly motivos = MOTIVOS_RECHAZO;
  protected readonly maxReferencia = MAX_REFERENCIA;
  protected readonly paciente = nombreCompleto(this.c.paciente);
  protected readonly fechaCita = fechaHora12(this.c.cita.inicio);
  protected readonly subido = fechaHora12(this.c.creadoEn);
  protected readonly montoSubido = (() => {
    const cent = centavosDeApi(this.c.monto);
    return cent === null ? this.c.monto : formatoQuetzales(cent);
  })();
  protected readonly medioSubido = MEDIOS_COMPROBANTE.find((m) => m.valor === this.c.medio)?.texto ?? this.c.medio;

  protected readonly monto = new FormControl(normalizarMonto(this.c.monto), { nonNullable: true });
  private readonly fechaOriginal = partesLocales(this.c.pagadoEn).fecha;
  protected readonly fecha = new FormControl(this.fechaOriginal, { nonNullable: true });
  protected readonly medio = new FormControl<MedioPago>(this.c.medio === 'EFECTIVO' ? 'TRANSFERENCIA' : this.c.medio, { nonNullable: true });
  protected readonly referencia = new FormControl(this.c.referencia, { nonNullable: true });
  protected readonly motivo = signal<MotivoRechazoComprobante | ''>('');
  protected readonly rechazando = signal(false);
  protected readonly enCurso = signal(false);
  protected readonly error = signal('');
  protected readonly abriendo = signal(false);
  protected readonly errorImagen = signal('');
  protected readonly enlace = signal<string | null>(null);
  protected readonly espera = crearEspera();

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.destruido = true;
      clearTimeout(this.temporizadorEnlace);
    });
  }

  protected empezarRechazo(): void {
    this.error.set('');
    this.rechazando.set(true);
  }

  protected volver(): void {
    this.error.set('');
    this.rechazando.set(false);
  }

  protected async ver(): Promise<void> {
    if (this.abriendo()) return;
    this.errorImagen.set('');
    this.enlace.set(null);
    this.abriendo.set(true);
    try {
      const respaldo = await abrirUrlArchivo(() => this.cuenta.urlArchivo(this.c.archivoId), undefined, () => !this.destruido && !!this.auth.usuario());
      if (respaldo) {
        this.enlace.set(respaldo);
        clearTimeout(this.temporizadorEnlace);
        this.temporizadorEnlace = setTimeout(() => this.enlace.set(null), 5 * 60_000);
      }
    } catch (e) {
      const r = leerError(e);
      this.errorImagen.set(e instanceof UrlArchivoNoSegura || r.status === 404 || r.status === 503 ? TEXTO_IMAGEN : mensajeAdmin(e, { accion: true }));
    } finally {
      this.abriendo.set(false);
    }
  }

  private borrador(): BorradorAbono {
    return { monto: this.monto.value, fecha: this.fecha.value, medio: this.medio.value, referencia: this.referencia.value };
  }

  protected async validar(): Promise<void> {
    if (this.enCurso() || this.espera.restante() > 0) return;
    this.error.set('');
    const b = this.borrador();
    const hoy = hoyGuatemala();
    const errores = validarAbono(b, hoy);
    ponerErrores({ monto: this.monto, fecha: this.fecha, referencia: this.referencia }, errores);
    if (Object.keys(errores).length > 0) return;
    // Sin cambio de fecha se conserva el instante original; si se cambia, mediodía de Guatemala (o ahora si es hoy).
    const pagadoEn = b.fecha === this.fechaOriginal ? this.c.pagadoEn : instantePago(b.fecha, hoy);
    const cuerpo = { versionEsperada: this.c.version, monto: normalizarMonto(b.monto), pagadoEn, medio: b.medio, referencia: b.referencia.trim() };
    const { opId } = this.intencion.para(JSON.stringify({ id: this.c.id, ...cuerpo }));
    this.enCurso.set(true);
    this.ref.disableClose = true;
    try {
      await this.servicio.validar(this.c.id, { opId, ...cuerpo });
      this.intencion.concluir();
      this.ref.close('validado');
    } catch (e) {
      this.enCurso.set(false);
      this.ref.disableClose = false;
      this.fallar(e, true);
    }
  }

  protected async rechazar(): Promise<void> {
    if (this.enCurso() || this.espera.restante() > 0) return;
    this.error.set('');
    const motivo = this.motivo();
    if (!motivo) return this.error.set('Elige el motivo del rechazo.');
    this.enCurso.set(true);
    this.ref.disableClose = true;
    try {
      await this.servicio.rechazar(this.c.id, this.c.version, motivo);
      this.ref.close('rechazado');
    } catch (e) {
      this.enCurso.set(false);
      this.ref.disableClose = false;
      this.fallar(e, false);
    }
  }

  /** Errores por código: los de campo van al campo; los de la bandeja cerrada (409 de versión/estado, 404) recargan la lista. */
  private fallar(e: unknown, enFormulario: boolean): void {
    const r = leerError(e);
    const texto = mensajeAdmin(e, { accion: true });
    if (esResueltoPorOtro(e) || r.status === 404) {
      this.ref.close({ recargar: texto });
      return;
    }
    const s = esperaAdmin429(e);
    if (s) this.espera.iniciar(s);
    if (enFormulario && r.status === 409 && r.codigo === 'REFERENCIA_DUPLICADA') ponerErrores({ referencia: this.referencia }, { referencia: texto });
    else if (enFormulario && r.status === 422 && r.codigo === 'MONTO_EXCEDE_SALDO') ponerErrores({ monto: this.monto }, { monto: texto });
    else this.error.set(texto);
  }
}
