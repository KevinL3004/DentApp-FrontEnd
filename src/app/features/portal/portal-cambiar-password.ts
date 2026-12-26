import { ChangeDetectionStrategy, Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { AbstractControl, NonNullableFormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSnackBar } from '@angular/material/snack-bar';
import { ActivatedRoute, Router } from '@angular/router';
import { leerError } from '../../core/http/api-error';
import { esperaTras429, mensajePortal } from '../../core/portal/portal-errores';
import { PortalSesionService } from '../../core/portal/portal-sesion.service';
import { MAX_PASSWORD, MIN_PASSWORD, crearEspera } from '../../core/portal/portal.util';
import { Aviso } from '../../shared/aviso/aviso';
import { Campo } from '../../shared/campo/campo';
import { enfocarPrimerInvalido } from '../../shared/util/formularios';
import { ponerErrores } from '../../shared/util/errores-campos';

/**
 * P3. Cambio de contraseña. Forzado con la temporal (única pantalla permitida) y voluntario desde «Cuenta».
 * Un 401 `PASSWORD_ACTUAL_INCORRECTA` solo marca el campo: nunca cierra la sesión ni renueva el token.
 */
@Component({
  selector: 'dentapp-portal-cambiar-password',
  imports: [ReactiveFormsModule, MatCardModule, MatButtonModule, MatProgressBarModule, Campo, Aviso],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `:host { display: block; max-inline-size: 560px; } .tarjeta { padding: var(--dentapp-space-6) var(--dentapp-space-4); box-sizing: border-box; }`,
  template: `
    <mat-card appearance="outlined" class="tarjeta">
      @if (obligatorio) {
        <h1 class="titulo" tabindex="-1">Crea tu contraseña</h1>
        <p class="texto-suave">Tu clínica te dio una contraseña temporal. Crea una nueva para continuar.</p>
      } @else {
        <h2 class="subtitulo" tabindex="-1">Contraseña</h2>
        <p class="texto-suave">Al cambiarla, cerraremos tus sesiones en otros dispositivos.</p>
      }
      <form class="pila" [formGroup]="form" (ngSubmit)="guardar()" novalidate #formulario>
        @if (error()) { <dentapp-aviso kind="error" rol="alert">{{ error() }}</dentapp-aviso> }
        <dentapp-campo
          [etiqueta]="obligatorio ? 'Contraseña temporal' : 'Contraseña actual'"
          tipo="password"
          [autocomplete]="obligatorio ? 'off' : 'current-password'"
          [maxlength]="128"
          [autofoco]="obligatorio"
          [soloLectura]="enCurso()"
          [control]="form.controls.actual"
          [errores]="{ required: obligatorio ? 'Escribe la contraseña temporal.' : 'Escribe tu contraseña actual.' }"
        />
        <dentapp-campo
          etiqueta="Nueva contraseña"
          tipo="password"
          autocomplete="new-password"
          [maxlength]="128"
          ayuda="Mínimo 12 caracteres. Usa una frase larga que solo tú conozcas."
          [soloLectura]="enCurso()"
          [control]="form.controls.nueva"
          [errores]="{ required: 'Usa al menos 12 caracteres.', minlength: 'Usa al menos 12 caracteres.', maxlength: 'Máximo 128 caracteres.', igual: 'La contraseña nueva debe ser distinta de la actual.' }"
        />
        <dentapp-campo
          etiqueta="Repetir nueva contraseña"
          tipo="password"
          autocomplete="new-password"
          [maxlength]="128"
          [soloLectura]="enCurso()"
          [control]="form.controls.repetir"
          [errores]="{ required: 'Repite la nueva contraseña.', coincide: 'Las contraseñas no coinciden.' }"
        />
        @if (enCurso()) { <mat-progress-bar mode="indeterminate" aria-label="Guardando" /> }
        <div class="fila-acciones">
          <button mat-flat-button type="submit" [attr.aria-disabled]="enCurso()" [disabled]="espera.restante() > 0">
            {{ enCurso() ? 'Guardando…' : espera.restante() > 0 ? 'Espera ' + espera.restante() + ' s' : 'Cambiar contraseña' }}
          </button>
          @if (obligatorio) { <button mat-button type="button" (click)="salir()">Cerrar sesión</button> }
        </div>
      </form>
    </mat-card>
  `,
})
export class PortalCambiarPassword {
  private readonly sesion = inject(PortalSesionService);
  private readonly router = inject(Router);
  private readonly snack = inject(MatSnackBar);
  private readonly raiz = viewChild.required<ElementRef<HTMLElement>>('formulario');

  protected readonly obligatorio = inject(ActivatedRoute).snapshot.data['obligatorio'] === true;
  protected readonly enCurso = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly espera = crearEspera();

  protected readonly form = inject(NonNullableFormBuilder).group({
    actual: ['', [Validators.required, Validators.maxLength(MAX_PASSWORD)]],
    nueva: ['', [Validators.required, Validators.minLength(MIN_PASSWORD), Validators.maxLength(MAX_PASSWORD), (c: AbstractControl<string>) => this.distinta(c)]],
    repetir: ['', [Validators.required, (c: AbstractControl<string>) => this.coincide(c)]],
  });

  constructor() {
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

  protected salir(): void {
    void this.sesion.cerrarSesion();
  }

  protected async guardar(): Promise<void> {
    if (this.enCurso() || this.espera.restante() > 0) return;
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      enfocarPrimerInvalido(this.raiz().nativeElement);
      return;
    }
    this.enCurso.set(true);
    this.error.set(null);
    const { actual, nueva } = this.form.getRawValue();
    try {
      await this.sesion.cambiarPassword(actual, nueva);
      this.snack.open('Contraseña cambiada. Se cerraron tus otras sesiones.', undefined, { duration: 5000 });
      if (this.obligatorio) await this.router.navigate(['/portal']);
      else this.form.reset();
    } catch (e) {
      this.mostrarError(e);
    } finally {
      this.enCurso.set(false);
    }
  }

  private mostrarError(e: unknown): void {
    const { status, codigo } = leerError(e);
    const s = esperaTras429(e);
    if (s) this.espera.iniciar(s);
    const c = this.form.controls;
    if (status === 401 && codigo === 'PASSWORD_ACTUAL_INCORRECTA') {
      ponerErrores({ actual: c.actual }, { actual: this.obligatorio ? 'La contraseña temporal no es correcta.' : 'La contraseña actual no es correcta.' });
      this.raiz().nativeElement.querySelector<HTMLElement>('input')?.focus();
    } else if (codigo === 'PASSWORD_DEBIL') {
      ponerErrores({ nueva: c.nueva }, { nueva: mensajePortal(e) });
    } else if (codigo === 'PASSWORD_IGUAL') {
      ponerErrores({ nueva: c.nueva }, { nueva: 'La contraseña nueva debe ser distinta de la actual.' });
    } else {
      this.error.set(mensajePortal(e));
    }
  }
}
