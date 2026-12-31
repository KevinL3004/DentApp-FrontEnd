import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { AbstractControl, NonNullableFormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSnackBar } from '@angular/material/snack-bar';
import { ActivatedRoute, Router } from '@angular/router';
import { map } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { leerError, mensajeError } from '../../core/http/api-error';
import { Aviso } from '../../shared/aviso/aviso';
import { Campo } from '../../shared/campo/campo';
import { enfocarPrimerInvalido } from '../../shared/util/formularios';

const MINIMO = 12;

/** Cambio obligatorio (contraseña temporal) y cambio voluntario desde Mi cuenta: misma pantalla, dos modos. */
@Component({
  selector: 'dentapp-cambio-password',
  imports: [ReactiveFormsModule, MatCardModule, MatButtonModule, MatProgressBarModule, Campo, Aviso],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div [class.acceso]="obligatorio" [class.pagina--estrecha]="!obligatorio">
      @if (obligatorio) { <p class="acceso__marca" aria-hidden="true">Dent<span>App</span></p> }
      <mat-card appearance="outlined" [class.acceso__tarjeta]="obligatorio" class="tarjeta">
        <h1 class="titulo" tabindex="-1">{{ obligatorio ? 'Crea tu contraseña' : 'Cambiar contraseña' }}</h1>
        <p class="texto-suave">
          {{ obligatorio ? 'Entraste con una contraseña temporal. Crea una propia para continuar.' : 'Al cambiarla, cerraremos tus sesiones en otros dispositivos.' }}
        </p>
        <form class="pila" [formGroup]="form" (ngSubmit)="guardar()" novalidate #formulario>
          @if (exito()) { <dentapp-aviso kind="success" rol="status">Contraseña actualizada. Cerramos tus otras sesiones por seguridad.</dentapp-aviso> }
          @if (error()) { <dentapp-aviso kind="error" rol="alert">{{ error() }}</dentapp-aviso> }
          <dentapp-campo
            [etiqueta]="obligatorio ? 'Contraseña temporal' : 'Contraseña actual'"
            tipo="password"
            autocomplete="current-password"
            [maxlength]="128"
            [soloLectura]="enCurso()"
            [control]="form.controls.actual"
            [errores]="{ required: obligatorio ? 'Escribe la contraseña temporal.' : 'Escribe tu contraseña actual.' }"
          />
          <dentapp-campo
            etiqueta="Contraseña nueva"
            tipo="password"
            autocomplete="new-password"
            [maxlength]="128"
            [soloLectura]="enCurso()"
            [control]="form.controls.nueva"
            [errores]="{
              required: 'Usa al menos 12 caracteres.',
              minlength: 'Usa al menos 12 caracteres.',
              maxlength: 'Máximo 128 caracteres.',
              igual: obligatorio ? 'La contraseña nueva debe ser distinta de la temporal.' : 'La contraseña nueva debe ser distinta de la actual.'
            }"
          />
          <p class="texto-suave">
            Mínimo 12 caracteres. Una frase larga es mejor: por ejemplo, cuatro palabras que solo tú conozcas. No uses tu nombre ni tu correo.
            Longitud: {{ longitud() }} de {{ minimo }} como mínimo.
          </p>
          <p class="sr-only" aria-live="polite">{{ cumple() ? 'La longitud es suficiente.' : '' }}</p>
          <dentapp-campo
            etiqueta="Repite la contraseña nueva"
            tipo="password"
            autocomplete="new-password"
            [maxlength]="128"
            [soloLectura]="enCurso()"
            [control]="form.controls.repetir"
            [errores]="{ required: 'Repite la contraseña nueva.', coincide: 'Las contraseñas no coinciden.' }"
          />
          @if (enCurso()) { <mat-progress-bar mode="indeterminate" aria-label="Guardando" /> }
          <div class="fila-acciones">
            <button mat-flat-button type="submit" [attr.aria-disabled]="enCurso()">{{ enCurso() ? 'Guardando…' : 'Guardar contraseña' }}</button>
            @if (obligatorio) { <button mat-button type="button" (click)="cerrarSesion()">Cerrar sesión</button> }
          </div>
        </form>
      </mat-card>
    </div>
  `,
  styles: `.tarjeta { padding: var(--dentapp-space-6) var(--dentapp-space-4); box-sizing: border-box; }`,
})
export class CambioPassword {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly snack = inject(MatSnackBar);
  private readonly raiz = viewChild.required<ElementRef<HTMLElement>>('formulario');

  protected readonly obligatorio = inject(ActivatedRoute).snapshot.data['obligatorio'] === true;
  protected readonly minimo = MINIMO;
  protected readonly enCurso = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly exito = signal(false);
  private fallosActual = 0;

  protected readonly form = inject(NonNullableFormBuilder).group({
    actual: ['', [Validators.required, Validators.maxLength(128)]],
    nueva: ['', [Validators.required, Validators.minLength(MINIMO), Validators.maxLength(128), (c: AbstractControl<string>) => this.distinta(c)]],
    repetir: ['', [Validators.required, (c: AbstractControl<string>) => this.coincide(c)]],
  });

  protected readonly longitud = toSignal(this.form.controls.nueva.valueChanges.pipe(map((v) => v.length)), { initialValue: 0 });
  protected readonly cumple = computed(() => this.longitud() >= MINIMO);

  constructor() {
    // La validación cruzada se revisa al editar cualquiera de los campos relacionados.
    this.form.controls.nueva.valueChanges.subscribe(() => this.form.controls.repetir.updateValueAndValidity());
    this.form.controls.actual.valueChanges.subscribe(() => this.form.controls.nueva.updateValueAndValidity());
  }

  private distinta(c: AbstractControl<string>): ValidationErrors | null {
    const actual = c.parent?.get('actual')?.value as string | undefined;
    return c.value && actual && c.value === actual ? { igual: true } : null;
  }
  private coincide(c: AbstractControl<string>): ValidationErrors | null {
    const nueva = c.parent?.get('nueva')?.value as string | undefined;
    return c.value && c.value !== nueva ? { coincide: true } : null;
  }

  protected cerrarSesion(): void {
    void this.auth.cerrarSesion();
  }

  protected async guardar(): Promise<void> {
    if (this.enCurso()) return;
    this.form.markAllAsTouched();
    this.exito.set(false);
    if (this.form.invalid) {
      enfocarPrimerInvalido(this.raiz().nativeElement);
      return;
    }
    this.enCurso.set(true);
    this.error.set(null);
    const { actual, nueva } = this.form.getRawValue();
    try {
      await this.auth.cambiarPassword(actual, nueva);
      this.fallosActual = 0;
      if (this.obligatorio) {
        // El éxito ya está confirmado por el servidor: no se bloquea el flujo esperando /usuarios/me.
        this.auth.marcarPasswordCambiada();
        this.auth.recargarUsuario().catch(() => undefined);
        this.snack.open('Contraseña guardada.', undefined, { duration: 5000 });
        await this.router.navigateByUrl(this.auth.destinoPostLogin());
      } else {
        this.form.reset();
        this.exito.set(true);
      }
    } catch (e) {
      this.mostrarError(e);
    } finally {
      this.enCurso.set(false);
    }
  }

  private mostrarError(e: unknown): void {
    const { codigo } = leerError(e);
    const f = this.form.controls;
    if (codigo === 'PASSWORD_ACTUAL_INCORRECTA') {
      this.fallosActual++;
      let texto = this.obligatorio
        ? 'La contraseña temporal no es correcta. Escríbela tal como te la entregaron; distingue mayúsculas.'
        : 'La contraseña actual no es correcta.';
      if (this.fallosActual >= 2) texto += ' Varios intentos fallidos bloquean la cuenta por 15 minutos.';
      f.actual.setErrors({ api: texto });
      f.actual.markAsTouched();
      enfocarPrimerInvalido(this.raiz().nativeElement);
    } else if (codigo === 'PASSWORD_DEBIL' || codigo === 'PASSWORD_COMUN' || codigo === 'PASSWORD_IGUAL') {
      f.nueva.setErrors({
        api:
          codigo === 'PASSWORD_IGUAL' && this.obligatorio
            ? 'La contraseña nueva debe ser distinta de la temporal.'
            : mensajeError(e),
      });
      f.nueva.markAsTouched();
      enfocarPrimerInvalido(this.raiz().nativeElement);
    } else {
      this.error.set(mensajeError(e));
    }
  }
}
