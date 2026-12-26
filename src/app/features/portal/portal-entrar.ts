import { ChangeDetectionStrategy, Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { FormGroupDirective, NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { Router } from '@angular/router';
import { leerError } from '../../core/http/api-error';
import { TEXTO_CREDENCIALES, esperaTras429, mensajePortal } from '../../core/portal/portal-errores';
import { PortalSesionService } from '../../core/portal/portal-sesion.service';
import { crearEspera } from '../../core/portal/portal.util';
import { Aviso } from '../../shared/aviso/aviso';
import { Campo } from '../../shared/campo/campo';
import { enfocarPrimerInvalido } from '../../shared/util/formularios';

/** P2. Inicio de sesión del paciente. Un solo texto para cualquier fallo de credenciales: nunca «cuenta bloqueada». */
@Component({
  selector: 'dentapp-portal-entrar',
  imports: [ReactiveFormsModule, MatCardModule, MatButtonModule, MatProgressBarModule, Campo, Aviso],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `.tarjeta { padding: var(--dentapp-space-6) var(--dentapp-space-4); box-sizing: border-box; } :host { display: block; max-inline-size: 560px; }`,
  template: `
    <mat-card appearance="outlined" class="tarjeta">
      <h1 class="titulo" tabindex="-1">Entrar a mi portal</h1>
      <form class="pila" [formGroup]="form" (ngSubmit)="enviar()" novalidate #formulario>
        @if (info()) {
          <dentapp-aviso [kind]="salidaPendiente() ? 'warning' : 'info'" rol="status">{{ info() }}</dentapp-aviso>
          @if (salidaPendiente()) { <button mat-stroked-button type="button" (click)="reintentarCierre()">Reintentar cierre de sesión</button> }
        }
        @if (error()) { <dentapp-aviso kind="error" rol="alert">{{ error() }}</dentapp-aviso> }
        <dentapp-campo
          etiqueta="Celular o correo"
          autocomplete="username"
          inputmode="email"
          [maxlength]="254"
          [autofoco]="!info()"
          [soloLectura]="enCurso()"
          [control]="form.controls.identificador"
          [errores]="{ required: 'Escribe tu celular o tu correo.' }"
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
        @if (enCurso()) { <mat-progress-bar mode="indeterminate" aria-label="Entrando" /> }
        <button mat-flat-button type="submit" class="btn-ancho" [attr.aria-disabled]="enCurso() || espera.restante() > 0" [disabled]="espera.restante() > 0">
          {{ enCurso() ? 'Entrando…' : espera.restante() > 0 ? 'Espera ' + espera.restante() + ' s' : 'Entrar' }}
        </button>
        <button mat-button type="button" [attr.aria-expanded]="olvido()" aria-controls="panel-olvido" (click)="olvido.set(!olvido())">¿Olvidaste tu contraseña?</button>
        @if (olvido()) {
          <dentapp-aviso id="panel-olvido" kind="info" rol="note">
            Llama o visita a tu clínica. El personal verificará tu identidad y te dará una contraseña temporal.
          </dentapp-aviso>
        }
        <p class="texto-suave">¿No tienes cuenta? Pide a tu clínica su enlace o su código QR para crearla.</p>
      </form>
    </mat-card>
  `,
})
export class PortalEntrar {
  private readonly sesion = inject(PortalSesionService);
  private readonly router = inject(Router);
  private readonly raiz = viewChild.required<ElementRef<HTMLElement>>('formulario');
  private readonly directiva = viewChild.required(FormGroupDirective);
  private readonly banner = viewChild(Aviso);

  protected readonly info = this.sesion.aviso;
  protected readonly salidaPendiente = this.sesion.salidaPendiente;
  protected readonly error = signal<string | null>(null);
  protected readonly enCurso = signal(false);
  protected readonly olvido = signal(false);
  protected readonly espera = crearEspera();

  protected readonly form = inject(NonNullableFormBuilder).group({
    identificador: ['', [Validators.required, Validators.maxLength(254)]],
    password: ['', [Validators.required, Validators.maxLength(128)]],
  });

  protected reintentarCierre(): void {
    void this.sesion.reintentarCierre();
  }

  protected async enviar(): Promise<void> {
    if (this.enCurso() || this.espera.restante() > 0) return;
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      enfocarPrimerInvalido(this.raiz().nativeElement);
      return;
    }
    this.enCurso.set(true);
    this.error.set(null);
    this.sesion.consumirAviso();
    const { identificador, password } = this.form.getRawValue();
    try {
      await this.sesion.login(identificador.trim(), password);
      await this.router.navigate([this.sesion.debeCambiarPassword() ? '/portal/cambiar-password' : '/portal']);
    } catch (e) {
      const s = esperaTras429(e);
      if (s) this.espera.iniciar(s);
      // Cualquier 401 (cuenta inexistente, bloqueada, temporal vencida…) da el mismo texto.
      this.error.set(leerError(e).status === 401 ? TEXTO_CREDENCIALES : mensajePortal(e));
      this.directiva().resetForm({ identificador, password: '' }); // limpia la contraseña sin dejar «Escribe tu contraseña»
      setTimeout(() => this.banner()?.focus());
    } finally {
      this.enCurso.set(false);
    }
  }
}
