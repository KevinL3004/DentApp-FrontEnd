import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatSnackBar } from '@angular/material/snack-bar';
import { crearCargaAdmin } from '../../core/portal-admin/carga-admin';
import { ConfiguracionPortal } from '../../core/portal-admin/portal-admin.models';
import { esConflictoVersionAdmin, esperaAdmin429, mensajeAdmin } from '../../core/portal-admin/portal-admin-errores';
import { PortalAdminService } from '../../core/portal-admin/portal-admin.service';
import { celularOcho } from '../../core/portal-admin/portal-admin.util';
import { leerError } from '../../core/http/api-error';
import { MAX_PAGO_CENTAVOS } from '../../core/pacientes/plan.util';
import { crearEspera } from '../../core/portal/portal.util';
import { Aviso } from '../../shared/aviso/aviso';
import { Campo } from '../../shared/campo/campo';
import { Confirmar } from '../../shared/dialogos/confirmar';
import { MontoCampo } from '../../shared/monto-campo/monto-campo';
import { State } from '../../shared/state/state';
import { ponerErrores } from '../../shared/util/errores-campos';
import { TEXTO_ERROR_MONTO, normalizarMonto, parsearMonto } from '../../shared/util/moneda';
import { AvisoVersion } from '../administracion/agenda/aviso-version';
import { ConCambios, protegerSalida } from '../administracion/agenda/sin-guardar.guard';

export const MAX_MEDIOS_PAGO = 500;
export const MAX_HORAS_ANTICIPACION = 168;
/** Igual que el API: 3–40, minúsculas, dígitos y guiones, sin guion al inicio ni al final. */
const REGEX_SLUG = /^[a-z0-9](?:[a-z0-9-]{1,38})[a-z0-9]$/;
/** Texto plano: sin `<` `>`, sin caracteres de control (salvo saltos de línea y tabulador), de formato invisibles ni U+2028/2029. */
const REGEX_TEXTO_PLANO = /^(?:[^<>\p{Cc}\p{Cf}\u2028\u2029]|[\n\r\t])*$/u;

/** Cuerpo del formulario en el orden del API; también sirve para detectar cambios. */
interface Borrador {
  portalActivo: boolean;
  slug: string;
  medios: string;
  telefono: string;
  monto: string;
  horas: string;
}

const aBorrador = (c: ConfiguracionPortal): Borrador => ({
  portalActivo: c.portalActivo,
  slug: c.portalSlug ?? '',
  medios: c.portalMediosPago ?? '',
  telefono: c.portalTelefono ? c.portalTelefono.replace(/^\+502/, '') : '',
  monto: normalizarMonto(c.montoReserva),
  horas: String(c.portalAnticipacionMinHoras),
});

/**
 * A5. Configuración del portal (solo DOCTOR y ENCARGADA, `rolGuard` en la ruta). `PUT` de reemplazo completo con `versionEsperada`.
 * Los medios de pago son texto plano: se muestran por interpolación, nunca con `innerHTML`. El monto de la reserva admite hasta Q 20,000.
 * Se omite el código QR descargable del diseño (requeriría una librería nueva): queda el enlace copiable.
 */
@Component({
  selector: 'dentapp-portal-configuracion',
  imports: [FormsModule, ReactiveFormsModule, MatButtonModule, MatFormFieldModule, MatInputModule, MatSlideToggleModule, Aviso, AvisoVersion, Campo, MontoCampo, State],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host { display: block; max-inline-size: 560px; }
    form { display: flex; flex-direction: column; gap: var(--dentapp-space-3); }
    mat-form-field { inline-size: 100%; }
    .enlace { margin: 0; overflow-wrap: anywhere; }
    .vista { margin: 0; padding: var(--dentapp-space-3); background: var(--dentapp-surface-alt); border-radius: var(--dentapp-radius-md); white-space: pre-line; overflow-wrap: anywhere; }
    .nota { font-size: 0.875rem; color: var(--dentapp-ink-muted); margin: 0; }
  `,
  template: `
    <h1 class="titulo" tabindex="-1">Configuración del portal</h1>
    @switch (carga.estado()) {
      @case ('cargando') { <dentapp-state kind="loading" message="Cargando…" /> }
      @case ('error') {
        <dentapp-state kind="error" [message]="carga.mensaje()">
          <button mat-stroked-button type="button" [disabled]="carga.espera.restante() > 0" (click)="cargar()">
            Reintentar @if (carga.espera.restante() > 0) { <span aria-live="polite">({{ carga.espera.restante() }} s)</span> }
          </button>
        </dentapp-state>
      }
      @default {
        <form (ngSubmit)="guardar()" novalidate #formulario>
          @if (conflicto()) { <dentapp-aviso-version (recargar)="cargar(true)" /> }
          @if (error()) { <dentapp-aviso kind="error" rol="alert">{{ error() }}</dentapp-aviso> }

          <mat-slide-toggle [checked]="activo()" (change)="activo.set($event.checked)">Portal activo</mat-slide-toggle>

          <dentapp-campo etiqueta="Enlace del portal (identificador)" [control]="slug" [maxlength]="40" ayuda="3 a 40 letras minúsculas, números o guiones." [errores]="{ slug: 'Usa 3 a 40 letras minúsculas, números o guiones, sin guion al inicio ni al final.', requerido: 'Escribe el identificador del enlace para activar el portal.' }" />
          @if (slug.value.trim()) {
            <p class="enlace">Enlace del portal: <span class="mono">{{ origen }}/p/{{ slug.value.trim() }}</span>
              <button mat-button type="button" (click)="copiarEnlace()">Copiar enlace</button><span role="status" class="sr-only">{{ copiado() }}</span></p>
          }
          @if (cambiaSlug()) { <dentapp-aviso kind="warning" rol="note">Los enlaces y QR impresos dejarán de funcionar.</dentapp-aviso> }

          <mat-form-field appearance="outline">
            <mat-label>Medios de pago</mat-label>
            <textarea matInput rows="4" [formControl]="medios" [attr.maxlength]="maxMedios" spellcheck="false" aria-describedby="ayuda-medios"></textarea>
            <mat-hint id="ayuda-medios">Texto plano: cuentas y formas de pago, sin enlaces ni HTML. {{ medios.value.length }}/{{ maxMedios }}</mat-hint>
            <mat-error>{{ medios.errors?.['api'] ?? 'Revisa este campo.' }}</mat-error>
          </mat-form-field>
          @if (medios.value.trim()) {
            <div>
              <p class="nota">Así lo verá el paciente:</p>
              <p class="vista">{{ medios.value }}</p>
            </div>
          }

          <dentapp-campo etiqueta="Teléfono para llamar (opcional)" [control]="telefono" inputmode="numeric" [maxlength]="13" ayuda="8 dígitos; se guarda con +502." [errores]="{ celular: 'El teléfono debe tener 8 dígitos.' }" />
          <dentapp-monto-campo etiqueta="Monto de la reserva" [control]="monto" [requerido]="true" ayuda="Hasta Q 20,000.00. Cambiarlo no afecta reservas ya generadas." />
          <dentapp-campo etiqueta="Horas mínimas de anticipación para apartar" [control]="horas" inputmode="numeric" [maxlength]="3" ayuda="De 0 a 168 horas." [errores]="{ horas: 'Escribe un número entero de 0 a 168.' }" />

          <div class="fila-acciones">
            <button mat-flat-button type="submit" [disabled]="enCurso() || espera.restante() > 0">
              {{ enCurso() ? 'Guardando…' : 'Guardar cambios' }}
              @if (espera.restante() > 0) { <span aria-live="polite">({{ espera.restante() }} s)</span> }
            </button>
            <button mat-button type="button" [disabled]="enCurso() || !hayCambios()" (click)="descartar()">Descartar</button>
          </div>
        </form>
      }
    }
  `,
})
export class PortalConfiguracion implements ConCambios {
  private readonly servicio = inject(PortalAdminService);
  private readonly dialogo = inject(MatDialog);
  private readonly snack = inject(MatSnackBar);
  private readonly raiz = viewChild<ElementRef<HTMLElement>>('formulario');
  protected readonly origen = typeof location === 'undefined' ? '' : location.origin;
  protected readonly maxMedios = MAX_MEDIOS_PAGO;

  protected readonly carga = crearCargaAdmin(() => this.servicio.configuracion());
  protected readonly activo = signal(false);
  protected readonly slug = new FormControl('', { nonNullable: true });
  protected readonly medios = new FormControl('', { nonNullable: true });
  protected readonly telefono = new FormControl('', { nonNullable: true });
  protected readonly monto = new FormControl('', { nonNullable: true });
  protected readonly horas = new FormControl('', { nonNullable: true });
  protected readonly enCurso = signal(false);
  protected readonly error = signal('');
  protected readonly conflicto = signal(false);
  protected readonly copiado = signal('');
  protected readonly espera = crearEspera();
  private readonly version = signal<number | null>(null);
  private readonly original = signal<Borrador | null>(null);
  private readonly actual = signal(0);
  /** Pestaña con el slug original guardado: si lo cambian se advierte que los enlaces impresos dejan de funcionar. */
  protected readonly cambiaSlug = computed(() => {
    this.actual();
    const o = this.original()?.slug;
    return !!o && this.slug.value.trim().toLowerCase() !== o;
  });

  constructor() {
    void this.cargar();
    protegerSalida(() => this.hayCambios());
    // Los controles no son señales: se repinta lo derivado al escribir.
    for (const c of [this.slug, this.medios, this.telefono, this.monto, this.horas]) {
      c.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.actual.update((n) => n + 1));
    }
  }

  private borrador(): Borrador {
    return { portalActivo: this.activo(), slug: this.slug.value.trim().toLowerCase(), medios: this.medios.value, telefono: this.telefono.value.trim(), monto: this.monto.value.trim(), horas: this.horas.value.trim() };
  }

  hayCambios(): boolean {
    this.actual(); // se repinta al escribir (los controles de formulario no son señales)
    const o = this.original();
    return !!o && JSON.stringify(this.borrador()) !== JSON.stringify(o);
  }

  private poner(c: ConfiguracionPortal): void {
    const b = aBorrador(c);
    this.activo.set(b.portalActivo);
    this.slug.setValue(b.slug);
    this.medios.setValue(b.medios);
    this.telefono.setValue(b.telefono);
    this.monto.setValue(b.monto);
    this.horas.setValue(b.horas);
    ponerErrores({ slug: this.slug, medios: this.medios, telefono: this.telefono, monto: this.monto, horas: this.horas }, {});
    this.version.set(c.version);
    this.original.set(this.borrador());
    this.conflicto.set(false);
    this.error.set('');
  }

  /** Primera carga o «Cargar los datos nuevos» tras un 409 (descarta lo escrito, por decisión de quien pulsa). */
  protected async cargar(descartar = false): Promise<void> {
    if (await this.carga.cargar(descartar)) {
      const c = this.carga.datos();
      if (c) this.poner(c);
    }
  }

  protected descartar(): void {
    const c = this.carga.datos();
    if (c) this.poner(c);
  }

  protected async copiarEnlace(): Promise<void> {
    try {
      await navigator.clipboard.writeText(`${this.origen}/p/${this.slug.value.trim()}`);
      this.copiado.set('Copiado');
    } catch {
      this.copiado.set('No se pudo copiar');
    }
  }

  /** Valida en el cliente (ayuda; el API decide). Devuelve los errores por campo. */
  private validar(b: Borrador): Record<string, string | undefined> {
    const e: Record<string, string | undefined> = {};
    if (b.portalActivo && !b.slug) e['slug'] = 'Escribe el identificador del enlace para activar el portal.';
    else if (b.slug && !REGEX_SLUG.test(b.slug)) e['slug'] = 'Usa 3 a 40 letras minúsculas, números o guiones, sin guion al inicio ni al final.';
    if (b.medios.length > MAX_MEDIOS_PAGO) e['medios'] = `Máximo ${MAX_MEDIOS_PAGO} caracteres.`;
    else if (!REGEX_TEXTO_PLANO.test(b.medios)) e['medios'] = 'Solo texto plano: sin < ni >, ni caracteres especiales invisibles.';
    if (b.telefono && !celularOcho(b.telefono)) e['telefono'] = 'El teléfono debe tener 8 dígitos.';
    const m = parsearMonto(b.monto);
    if (!m.ok) e['monto'] = TEXTO_ERROR_MONTO[m.error];
    else if (m.centavos > MAX_PAGO_CENTAVOS) e['monto'] = 'El monto máximo es Q 20,000.00.';
    if (!/^\d{1,3}$/.test(b.horas) || Number(b.horas) > MAX_HORAS_ANTICIPACION) e['horas'] = 'Escribe un número entero de 0 a 168.';
    return e;
  }

  protected async guardar(): Promise<void> {
    const version = this.version();
    if (this.enCurso() || this.espera.restante() > 0 || version === null) return;
    this.error.set('');
    const b = this.borrador();
    const errores = this.validar(b);
    ponerErrores({ slug: this.slug, medios: this.medios, telefono: this.telefono, monto: this.monto, horas: this.horas }, errores);
    if (Object.keys(errores).length > 0) {
      setTimeout(() => this.raiz()?.nativeElement.querySelector<HTMLElement>('.ng-invalid input, .ng-invalid textarea')?.focus());
      return;
    }
    // Desactivar el portal pide confirmación.
    if (this.original()?.portalActivo && !b.portalActivo) {
      const ok = await this.confirmarDesactivar();
      if (!ok) return;
    }
    this.enCurso.set(true);
    try {
      const guardado = await this.servicio.guardarConfiguracion({
        versionEsperada: version,
        portalActivo: b.portalActivo,
        portalSlug: b.slug || null,
        portalMediosPago: b.medios.trim() || null,
        portalTelefono: b.telefono ? `+502${celularOcho(b.telefono)}` : null,
        montoReserva: normalizarMonto(b.monto),
        portalAnticipacionMinHoras: Number(b.horas),
      });
      this.carga.datos.set(guardado);
      this.poner(guardado);
      this.snack.open('Configuración guardada.', undefined, { duration: 5000 });
    } catch (e) {
      this.fallar(e);
    } finally {
      this.enCurso.set(false);
    }
  }

  private confirmarDesactivar(): Promise<boolean> {
    return new Promise((resolver) => {
      this.dialogo
        .open(Confirmar, {
          maxWidth: '480px',
          data: {
            titulo: 'Desactivar el portal',
            cuerpo: 'Los pacientes no podrán entrar ni apartar citas. Los datos se conservan.',
            accion: 'Desactivar',
            destructiva: true,
            ejecutar: async () => true,
          },
        })
        .afterClosed()
        .subscribe((r) => resolver(r === true));
    });
  }

  private fallar(e: unknown): void {
    const r = leerError(e);
    const texto = mensajeAdmin(e, { accion: true });
    if (esConflictoVersionAdmin(e)) {
      this.conflicto.set(true);
      return;
    }
    const s = esperaAdmin429(e);
    if (s) this.espera.iniciar(s);
    if (r.status === 409 && r.codigo === 'SLUG_EN_USO') ponerErrores({ slug: this.slug }, { slug: texto });
    else if (r.status === 422 && r.codigo === 'MONTO_INVALIDO') ponerErrores({ monto: this.monto }, { monto: texto });
    else this.error.set(texto);
  }
}
