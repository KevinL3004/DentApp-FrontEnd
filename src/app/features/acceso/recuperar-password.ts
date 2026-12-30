import { ChangeDetectionStrategy, Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { RouterLink } from '@angular/router';
import { RecuperacionService } from '../../core/auth/recuperacion.service';
import { leerError } from '../../core/http/api-error';
import { Aviso } from '../../shared/aviso/aviso';
import { Campo } from '../../shared/campo/campo';
import { State } from '../../shared/state/state';
import { enfocarPrimerInvalido } from '../../shared/util/formularios';
import { correoValido } from './login';

export const TEXTO_ENVIADO =
  'Si el correo corresponde a una cuenta del personal, te enviamos un enlace para restablecer tu contraseña. El enlace vence en 30 minutos. Revisa también la carpeta de spam.';
export const TEXTO_ERROR_ENVIO = 'No se pudo enviar. Inténtalo de nuevo.';
export const TEXTO_ERROR_429 = 'Hiciste muchas solicitudes. Espera unos minutos e inténtalo de nuevo.';

/**
 * «¿Olvidaste tu contraseña?» del personal. La confirmación es siempre la misma (exista o no la cuenta): nunca se revela si un
 * correo está registrado.
 */
@Component({
  selector: 'dentapp-recuperar-password',
  imports: [ReactiveFormsModule, RouterLink, MatCardModule, MatButtonModule, MatProgressBarModule, Campo, Aviso, State],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `.volver { display: inline-flex; align-items: center; min-block-size: 44px; color: var(--dentapp-primary); align-self: flex-start; }`,
  template: `
    <div class="acceso">
      <p class="acceso__marca" aria-hidden="true">Dent<span>App</span></p>
      <mat-card appearance="outlined" class="acceso__tarjeta">
        @if (enviado()) {
          <h1 class="titulo" tabindex="-1">Revisa tu correo</h1>
          <dentapp-state kind="success" [message]="textoEnviado">
            <a mat-flat-button routerLink="/iniciar-sesion">Volver a iniciar sesión</a>
          </dentapp-state>
        } @else {
          <h1 class="titulo" tabindex="-1">Recuperar contraseña</h1>
          <p class="texto-suave">Escribe el correo de tu cuenta y te enviaremos un enlace para crear una contraseña nueva.</p>
          <form class="pila" [formGroup]="form" (ngSubmit)="enviar()" novalidate #formulario>
            @if (error()) { <dentapp-aviso kind="error" rol="alert">{{ error() }}</dentapp-aviso> }
            <dentapp-campo
              etiqueta="Correo electrónico"
              tipo="email"
              autocomplete="email"
              inputmode="email"
              [maxlength]="254"
              [autofoco]="true"
              [soloLectura]="enCurso()"
              [control]="form.controls.correo"
              [errores]="{ required: 'Escribe un correo válido.', formato: 'Escribe un correo válido.' }"
            />
            @if (enCurso()) { <mat-progress-bar mode="indeterminate" aria-label="Enviando" /> }
            <button mat-flat-button type="submit" class="btn-ancho" [attr.aria-disabled]="enCurso()">{{ enCurso() ? 'Enviando…' : 'Enviar enlace' }}</button>
            <a class="volver" routerLink="/iniciar-sesion">Volver a iniciar sesión</a>
          </form>
        }
      </mat-card>
    </div>
  `,
})
export class RecuperarPassword {
  private readonly recuperacion = inject(RecuperacionService);
  private readonly raiz = viewChild<ElementRef<HTMLElement>>('formulario');
  private readonly estado = viewChild(State);

  protected readonly textoEnviado = TEXTO_ENVIADO;
  protected readonly enCurso = signal(false);
  protected readonly enviado = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly form = inject(NonNullableFormBuilder).group({
    correo: ['', [Validators.required, correoValido, Validators.maxLength(254)]],
  });

  protected async enviar(): Promise<void> {
    if (this.enCurso()) return;
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      const r = this.raiz();
      if (r) enfocarPrimerInvalido(r.nativeElement);
      return;
    }
    this.enCurso.set(true);
    this.error.set(null);
    try {
      await this.recuperacion.solicitar(this.form.controls.correo.value.trim().toLowerCase());
      this.enviado.set(true);
      setTimeout(() => this.estado()?.focus());
    } catch (e) {
      // Nada que revele si el correo existe: o se envió (202 uniforme) o hubo un problema general.
      this.error.set(leerError(e).status === 429 ? TEXTO_ERROR_429 : TEXTO_ERROR_ENVIO);
    } finally {
      this.enCurso.set(false);
    }
  }
}
