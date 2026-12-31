import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { AbstractControl, NonNullableFormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { ActivatedRoute, NavigationEnd, Router, RouterLink } from '@angular/router';
import { filter, map } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { RecuperacionService } from '../../core/auth/recuperacion.service';
import { leerError, mensajeError } from '../../core/http/api-error';
import { Aviso } from '../../shared/aviso/aviso';
import { Campo } from '../../shared/campo/campo';
import { State } from '../../shared/state/state';
import { enfocarPrimerInvalido } from '../../shared/util/formularios';

const MINIMO = 12;
/** 32 bytes en base64url (así lo genera el servidor). Solo descarta enlaces rotos sin llamar a la API; la validez real la decide el servidor. */
const FORMATO_TOKEN = /^[A-Za-z0-9_-]{43}$/;

export const AVISO_RESTABLECIDA = 'Contraseña actualizada. Cerramos tus sesiones abiertas por seguridad. Ya puedes iniciar sesión con tu contraseña nueva.';

/**
 * Lee el token del fragmento `#t=` (el navegador no lo envía al servidor ni en el Referer) y lo borra de la URL de inmediato.
 * El token vive solo en este campo privado: nunca en storage, consola ni en la ruta.
 */
export function tomarTokenDeLaUrl(doc: Document, fragmentoDeLaRuta: string | null = null): string | null {
  // El fragmento de la ruta activa es la fuente fiable (también en una navegación interna); el de `location` es el respaldo.
  const hash = fragmentoDeLaRuta || doc.location.hash;
  if (!hash) return null;
  const token = new URLSearchParams(hash.replace(/^#/, '')).get('t');
  const win = doc.defaultView;
  win?.history.replaceState(win.history.state, '', doc.location.pathname + doc.location.search);
  return token;
}

@Component({
  selector: 'dentapp-restablecer-password',
  imports: [ReactiveFormsModule, RouterLink, MatCardModule, MatButtonModule, MatProgressBarModule, Campo, Aviso, State],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="acceso">
      <p class="acceso__marca" aria-hidden="true">Dent<span>App</span></p>
      <mat-card appearance="outlined" class="acceso__tarjeta">
        @if (enlaceInvalido()) {
          <h1 class="titulo" tabindex="-1">Crear contraseña nueva</h1>
          <dentapp-state kind="error" title="El enlace ya no es válido" message="Puede haber vencido o ya se usó. Pide uno nuevo.">
            <a mat-flat-button routerLink="/recuperar-password">Pedir un enlace nuevo</a>
          </dentapp-state>
        } @else {
          <h1 class="titulo" tabindex="-1">Crear contraseña nueva</h1>
          <p class="texto-suave">Elige una contraseña que no uses en otro sitio.</p>
          <form class="pila" [formGroup]="form" (ngSubmit)="guardar()" novalidate #formulario>
            @if (error()) { <dentapp-aviso kind="error" rol="alert">{{ error() }}</dentapp-aviso> }
            <dentapp-campo
              etiqueta="Contraseña nueva"
              tipo="password"
              autocomplete="new-password"
              [maxlength]="128"
              [autofoco]="true"
              [soloLectura]="enCurso()"
              [control]="form.controls.nueva"
              [errores]="{ required: 'Usa al menos 12 caracteres.', minlength: 'Usa al menos 12 caracteres.', maxlength: 'Máximo 128 caracteres.' }"
            />
            <p class="texto-suave">
              Mínimo 12 caracteres. Una frase larga es mejor: por ejemplo, cuatro palabras que solo tú conozcas. No uses tu nombre ni tu correo.
              Longitud: {{ longitud() }} de {{ minimo }} como mínimo.
            </p>
            <p class="sr-only" aria-live="polite">{{ cumple() ? 'La longitud es suficiente.' : '' }}</p>
            <dentapp-campo
              etiqueta="Confirmar contraseña nueva"
              tipo="password"
              autocomplete="new-password"
              [maxlength]="128"
              [soloLectura]="enCurso()"
              [control]="form.controls.repetir"
              [errores]="{ required: 'Repite la contraseña nueva.', coincide: 'Las contraseñas no coinciden.' }"
            />
            @if (enCurso()) { <mat-progress-bar mode="indeterminate" aria-label="Guardando" /> }
            <button mat-flat-button type="submit" class="btn-ancho" [attr.aria-disabled]="enCurso()">{{ enCurso() ? 'Guardando…' : 'Guardar contraseña nueva' }}</button>
          </form>
        }
      </mat-card>
    </div>
  `,
})
export class RestablecerPassword {
  private readonly recuperacion = inject(RecuperacionService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly raiz = viewChild<ElementRef<HTMLElement>>('formulario');

  /** Solo en memoria; se descarta al guardar o si el servidor dice que ya no vale. */
  private token: string | null = tomarTokenDeLaUrl(inject(DOCUMENT), inject(ActivatedRoute).snapshot.fragment);

  protected readonly minimo = MINIMO;
  protected readonly enCurso = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly enlaceInvalido = signal(this.token === null || !FORMATO_TOKEN.test(this.token));

  protected readonly form = inject(NonNullableFormBuilder).group({
    nueva: ['', [Validators.required, Validators.minLength(MINIMO), Validators.maxLength(128)]],
    repetir: ['', [Validators.required, (c: AbstractControl<string>) => this.coincide(c)]],
  });
  protected readonly longitud = toSignal(this.form.controls.nueva.valueChanges.pipe(map((v) => v.length)), { initialValue: 0 });
  protected readonly cumple = computed(() => this.longitud() >= MINIMO);

  constructor() {
    if (this.enlaceInvalido()) this.token = null;
    this.form.controls.nueva.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.form.controls.repetir.updateValueAndValidity());
    // El Router guarda en memoria la URL con `#t=`; se reemplaza (sin añadir entrada al historial) por la misma sin fragmento.
    this.router.events.pipe(filter((e) => e instanceof NavigationEnd), takeUntilDestroyed()).subscribe(() => this.limpiarFragmentoDelRouter());
    this.limpiarFragmentoDelRouter();
  }

  private limpiarFragmentoDelRouter(): void {
    const url = this.router.parseUrl(this.router.url);
    if (!url.fragment?.startsWith('t=')) return;
    url.fragment = null;
    void this.router.navigateByUrl(url, { replaceUrl: true });
  }

  private coincide(c: AbstractControl<string>): ValidationErrors | null {
    const nueva = c.parent?.get('nueva')?.value as string | undefined;
    return c.value && c.value !== nueva ? { coincide: true } : null;
  }

  protected async guardar(): Promise<void> {
    if (this.enCurso() || !this.token) return;
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      const r = this.raiz();
      if (r) enfocarPrimerInvalido(r.nativeElement);
      return;
    }
    this.enCurso.set(true);
    this.error.set(null);
    try {
      await this.recuperacion.restablecer(this.token, this.form.controls.nueva.value);
      this.token = null;
      this.form.reset();
      // El servidor ya revocó todas las sesiones: solo se limpia lo local (sin /auth/logout).
      this.auth.sesionRevocadaPorServidor(AVISO_RESTABLECIDA);
    } catch (e) {
      this.mostrarError(e);
    } finally {
      this.enCurso.set(false);
    }
  }

  private mostrarError(e: unknown): void {
    const { codigo, status } = leerError(e);
    if (status === 400 && codigo === 'ENLACE_INVALIDO') {
      this.token = null;
      this.form.reset();
      this.enlaceInvalido.set(true);
    } else if (codigo === 'PASSWORD_DEBIL' || codigo === 'PASSWORD_COMUN' || codigo === 'PASSWORD_IGUAL') {
      // Se conserva lo escrito y el mismo token: la persona corrige la contraseña y vuelve a guardar.
      const c = this.form.controls.nueva;
      c.setErrors({ api: mensajeError(e) });
      c.markAsTouched();
      const r = this.raiz();
      if (r) enfocarPrimerInvalido(r.nativeElement);
    } else {
      this.error.set(mensajeError(e));
    }
  }
}
