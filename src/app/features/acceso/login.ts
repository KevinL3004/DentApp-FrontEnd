import { ChangeDetectionStrategy, Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { AbstractControl, FormGroupDirective, NonNullableFormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { leerError, mensajeError } from '../../core/http/api-error';
import { Aviso } from '../../shared/aviso/aviso';
import { Campo } from '../../shared/campo/campo';
import { EnlacesLegales } from '../../shared/legal/enlaces-legales';
import { enfocarPrimerInvalido } from '../../shared/util/formularios';

export const TEXTO_CREDENCIALES =
  'Correo o contraseña incorrectos, o la cuenta no está disponible. Si sigues sin poder entrar, habla con el doctor o la encargada de tu clínica.';

export const correoValido = (c: AbstractControl<string>): ValidationErrors | null =>
  !c.value.trim() || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.value.trim()) ? null : { formato: true };

@Component({
  selector: 'dentapp-login',
  imports: [ReactiveFormsModule, MatCardModule, MatButtonModule, MatProgressBarModule, Campo, Aviso, EnlacesLegales, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .olvido { align-self: flex-end; display: inline-flex; align-items: center; min-block-size: 44px; color: var(--dentapp-primary); }
  `,
  template: `
    <div class="acceso">
      <p class="acceso__marca" aria-hidden="true">Dent<span>App</span></p>
      <mat-card appearance="outlined" class="acceso__tarjeta">
        <h1 class="titulo" tabindex="-1">Iniciar sesión</h1>
        <form class="pila" [formGroup]="form" (ngSubmit)="enviar()" novalidate #formulario>
          @if (info()) {
            <dentapp-aviso [kind]="salidaPendiente() ? 'warning' : 'info'" rol="status">{{ info() }}</dentapp-aviso>
            @if (salidaPendiente()) {
              <button mat-stroked-button type="button" (click)="reintentarCierre()">Reintentar cierre de sesión</button>
            }
          }
          @if (error()) {
            <dentapp-aviso kind="error" rol="alert">{{ error() }}</dentapp-aviso>
          }
          <dentapp-campo
            etiqueta="Correo"
            tipo="email"
            autocomplete="username"
            inputmode="email"
            [maxlength]="254"
            [autofoco]="!info()"
            [soloLectura]="enCurso()"
            [control]="form.controls.correo"
            [errores]="{ required: 'Escribe tu correo.', formato: 'Revisa el correo: parece incompleto.' }"
          />
          <dentapp-campo
            etiqueta="Contraseña"
            tipo="password"
            autocomplete="current-password"
            [maxlength]="128"
            [soloLectura]="enCurso()"
            [control]="form.controls.password"
            [errores]="{ required: 'Escribe tu contraseña.' }"
          />
          <a class="olvido" routerLink="/recuperar-password">¿Olvidaste tu contraseña?</a>
          @if (enCurso()) { <mat-progress-bar mode="indeterminate" aria-label="Entrando" /> }
          <button mat-flat-button type="submit" class="btn-ancho" [attr.aria-disabled]="enCurso()">
            {{ enCurso() ? 'Entrando…' : 'Iniciar sesión' }}
          </button>
          <p class="texto-suave">¿No puedes entrar? Habla con el doctor o la encargada de tu clínica.</p>
        </form>
      </mat-card>
      <dentapp-enlaces-legales />
    </div>
  `,
})
export class Login {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly raiz = viewChild.required<ElementRef<HTMLElement>>('formulario');
  private readonly banner = viewChild(Aviso);

  private readonly directiva = viewChild.required(FormGroupDirective);
  /** Aviso informativo del servicio (p. ej. "Cerraste sesión."); puede llegar después de abrir la pantalla. */
  protected readonly info = this.auth.aviso;
  protected readonly salidaPendiente = this.auth.salidaPendiente;
  protected readonly error = signal<string | null>(null);
  protected readonly enCurso = signal(false);

  protected readonly form = inject(NonNullableFormBuilder).group({
    correo: [this.auth.correoRecordado, [Validators.required, correoValido, Validators.maxLength(254)]],
    password: ['', [Validators.required, Validators.maxLength(128)]],
  });

  protected reintentarCierre(): void {
    void this.auth.reintentarCierre();
  }

  protected async enviar(): Promise<void> {
    if (this.enCurso()) return;
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      enfocarPrimerInvalido(this.raiz().nativeElement);
      return;
    }
    this.enCurso.set(true);
    this.error.set(null);
    this.auth.consumirAviso();
    try {
      const { correo, password } = this.form.getRawValue();
      const paso = await this.auth.login(correo.trim().toLowerCase(), password);
      // COMPLETADO = dispositivo de confianza: el servidor ya entregó la sesión, sin segundo factor.
      if (paso === 'COMPLETADO') await this.router.navigateByUrl(this.auth.destinoPostLogin());
      else await this.router.navigate([paso === 'CONFIGURAR' ? '/mfa/configurar' : '/mfa/verificar']);
    } catch (e) {
      // Un solo texto para cualquier fallo de credenciales (cuenta inexistente, bloqueada, desactivada…).
      this.error.set(leerError(e).status === 401 ? TEXTO_CREDENCIALES : mensajeError(e));
      const { correo } = this.form.getRawValue();
      this.directiva().resetForm({ correo, password: '' }); // sin "Escribe tu contraseña" tras el error
      setTimeout(() => this.banner()?.focus());
    } finally {
      this.enCurso.set(false);
    }
  }
}
