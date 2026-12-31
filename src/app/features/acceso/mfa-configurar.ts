import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { Router } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { ConfiguracionMfa } from '../../core/auth/auth.models';
import { mensajeError } from '../../core/http/api-error';
import { Aviso } from '../../shared/aviso/aviso';
import { Campo } from '../../shared/campo/campo';
import { RecordarDispositivo } from '../../shared/recordar-dispositivo/recordar-dispositivo';
import { Icon } from '../../shared/state/icon';
import { enfocarPrimerInvalido, limpiarCodigo } from '../../shared/util/formularios';
import { copiar } from '../../shared/util/portapapeles';
import { manejarErrorMfa } from './errores-mfa';

@Component({
  selector: 'dentapp-mfa-configurar',
  imports: [ReactiveFormsModule, MatCardModule, MatButtonModule, MatProgressBarModule, Campo, Aviso, Icon, RecordarDispositivo],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    ol { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: var(--dentapp-space-4); }
    li mat-card { padding: var(--dentapp-space-4); }
    .paso { margin: 0 0 var(--dentapp-space-2); font-size: 1.125rem; font-weight: 500; }
    .clave { font-size: 1.125rem; letter-spacing: 0.08em; overflow-wrap: anywhere; margin: 0; }
    .qr { display: block; inline-size: 176px; block-size: 176px; background: var(--dentapp-surface); padding: 8px; border: 1px solid var(--dentapp-divider); border-radius: var(--dentapp-radius-md); box-sizing: border-box; }
    .opciones { display: grid; gap: var(--dentapp-space-4); }
    @media (min-width: 768px) { .opciones { grid-template-columns: 192px 1fr; } .qr { inline-size: 192px; block-size: 192px; } }
  `,
  template: `
    <div class="acceso">
      <p class="acceso__marca" aria-hidden="true">Dent<span>App</span></p>
      <mat-card appearance="outlined" class="acceso__tarjeta acceso__tarjeta--ancha">
        <h1 class="titulo" tabindex="-1">Activa la verificación en dos pasos</h1>
        <p class="texto-suave">
          Es un segundo candado para proteger los datos de tus pacientes. Cada vez que entres, además de tu contraseña,
          escribirás un código de 6 dígitos que cambia cada 30 segundos.
          Antes de seguir, ten a la mano tu teléfono con una app autenticadora instalada.
        </p>

        @if (estado() === 'cargando') {
          <div role="status"><mat-progress-bar mode="indeterminate" aria-label="Preparando" /><p>Preparando tu clave…</p></div>
        } @else if (estado() === 'error') {
          <dentapp-aviso kind="error" rol="alert">{{ error() }}</dentapp-aviso>
          <p><button mat-stroked-button type="button" (click)="preparar()">Reintentar</button></p>
        } @else {
          <ol>
            <li>
              <mat-card appearance="outlined">
                <h2 class="paso">1. Instala una app autenticadora</h2>
                <p>Google Authenticator o Microsoft Authenticator (gratis en Play Store y App Store). Si ya tienes una, pasa al paso 2.</p>
              </mat-card>
            </li>
            <li>
              <mat-card appearance="outlined">
                <h2 class="paso">2. Agrega DentApp a la app</h2>
                <div class="opciones">
                  <div>
                    <p><strong>Opción A: escanear</strong></p>
                    @if (qr()) {
                      <img class="qr" [src]="qr()" alt="Código QR para tu app autenticadora" width="192" height="192" />
                    }
                  </div>
                  <div>
                    <p><strong>Opción B: a mano</strong></p>
                    <p class="clave mono" aria-label="Clave de configuración">{{ clave() }}</p>
                    <p><button mat-stroked-button type="button" (click)="copiarClave()"><dentapp-icon name="content_copy" /> Copiar clave</button></p>
                    <p class="sr-only" role="status">{{ anuncio() }}</p>
                    @if (copiaFallida()) { <p>No se pudo copiar. Escríbela a mano.</p> }
                    <p>En la app elige «Agregar cuenta» y luego «Ingresar clave de configuración». Como nombre pon tu correo, pega la clave y deja el tipo «Basado en tiempo».</p>
                  </div>
                </div>
              </mat-card>
            </li>
            <li>
              <mat-card appearance="outlined">
                <h2 class="paso">3. Escribe el código de 6 dígitos que muestra la app</h2>
                <form class="pila" [formGroup]="form" (ngSubmit)="activar()" novalidate #formulario>
                  @if (errorEnvio()) { <dentapp-aviso kind="error" rol="alert">{{ errorEnvio() }}</dentapp-aviso> }
                  <dentapp-campo
                    etiqueta="Código de 6 dígitos"
                    autocomplete="one-time-code"
                    inputmode="numeric"
                    patron="[0-9]*"
                    [maxlength]="6"
                    [mono]="true"
                    ayuda="Si sigue fallando, revisa que la fecha y hora de tu teléfono estén en automático."
                    [control]="form.controls.codigo"
                    [errores]="{ required: mensajeCodigo, pattern: mensajeCodigo }"
                  />
                  <dentapp-recordar-dispositivo [(marcada)]="recordar" />
                  <button mat-flat-button type="submit" [attr.aria-disabled]="enCurso()">{{ enCurso() ? 'Activando…' : 'Activar' }}</button>
                </form>
              </mat-card>
            </li>
          </ol>
        }
      </mat-card>
    </div>
  `,
})
export class MfaConfigurar {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly raiz = viewChild<ElementRef<HTMLElement>>('formulario');

  protected readonly mensajeCodigo = 'Escribe los 6 dígitos que muestra tu app.';
  protected readonly estado = signal<'cargando' | 'listo' | 'error'>('cargando');
  protected readonly error = signal('');
  protected readonly errorEnvio = signal<string | null>(null);
  protected readonly enCurso = signal(false);
  protected readonly recordar = signal(true);
  protected readonly anuncio = signal('');
  protected readonly copiaFallida = signal(false);
  // La clave solo vive en este signal: nunca en storage, consola ni URL; se descarta al salir.
  private readonly config = signal<ConfiguracionMfa | null>(null);
  protected readonly clave = computed(() => (this.config()?.secretoBase32.match(/.{1,4}/g) ?? []).join(' '));
  protected readonly qr = computed(() => {
    const q = this.config()?.qrDataUrl;
    return q?.startsWith('data:image/png;base64,') ? q : null;
  });

  protected readonly form = inject(NonNullableFormBuilder).group({
    codigo: ['', [Validators.required, Validators.pattern(/^\d{6}$/)]],
  });

  constructor() {
    limpiarCodigo(this.form.controls.codigo);
    void this.preparar();
  }

  protected async preparar(): Promise<void> {
    this.estado.set('cargando');
    try {
      this.config.set(await this.auth.configurarMfa());
      this.estado.set('listo');
    } catch (e) {
      const r = manejarErrorMfa(e, this.auth);
      if (r.tipo === 'reiniciado') return;
      this.error.set(r.tipo === 'mensaje' ? r.texto : mensajeError(e));
      this.estado.set('error');
    }
  }

  protected async copiarClave(): Promise<void> {
    const ok = await copiar(this.config()?.secretoBase32 ?? '');
    this.copiaFallida.set(!ok);
    this.anuncio.set(ok ? 'Clave copiada' : '');
  }

  protected async activar(): Promise<void> {
    if (this.enCurso()) return;
    const c = this.form.controls.codigo;
    this.form.markAllAsTouched();
    if (c.invalid) {
      const r = this.raiz();
      if (r) enfocarPrimerInvalido(r.nativeElement);
      return;
    }
    this.enCurso.set(true);
    this.errorEnvio.set(null);
    try {
      await this.auth.activarMfa(c.value, this.recordar());
      this.config.set(null);
      await this.router.navigate(['/mfa/codigos-recuperacion']);
    } catch (e) {
      const r = manejarErrorMfa(e, this.auth);
      if (r.tipo === 'codigo') {
        c.setErrors({ api: 'El código no es correcto. Escribe el que muestra tu app ahora mismo.' });
        c.markAsTouched();
        this.raiz()?.nativeElement.querySelector<HTMLElement>('input')?.focus();
      } else if (r.tipo === 'mensaje') {
        this.errorEnvio.set(r.texto);
      }
    } finally {
      this.enCurso.set(false);
    }
  }
}
