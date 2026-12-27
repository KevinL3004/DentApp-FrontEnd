import { ChangeDetectionStrategy, Component, ElementRef, inject, input, signal, viewChild } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { RouterLink } from '@angular/router';
import { SLUG_VALIDO } from '../../core/portal/portal.constantes';
import { PortalService } from '../../core/portal/portal.service';
import { esperaTras429, mensajePortal } from '../../core/portal/portal-errores';
import { crearEspera } from '../../core/portal/portal.util';
import { Aviso } from '../../shared/aviso/aviso';
import { Campo } from '../../shared/campo/campo';
import { enfocarPrimerInvalido } from '../../shared/util/formularios';

/** Públicas de borrado (Play Store): instrucciones y solicitud. El servidor responde siempre 202: nunca se confirma si los datos existen. */
@Component({
  selector: 'dentapp-portal-eliminar-cuenta',
  imports: [MatCardModule, MatButtonModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `:host { display: block; max-inline-size: 560px; } .tarjeta { padding: var(--dentapp-space-6) var(--dentapp-space-4); box-sizing: border-box; }`,
  template: `
    <mat-card appearance="outlined" class="tarjeta">
      <h1 class="titulo" tabindex="-1">Eliminar mi cuenta</h1>
      <p>Puedes eliminar tu cuenta de tres maneras:</p>
      <ul>
        <li>Desde tu portal: entra a <strong>Cuenta</strong> y elige <strong>Eliminar mi cuenta</strong>.</li>
        <li>Desde la aplicación móvil, en la misma sección <strong>Cuenta</strong>.</li>
        <li>Si no puedes entrar, pídelo a tu clínica con el formulario de abajo o llamándola.</li>
      </ul>
      <p class="texto-suave">Se borra tu acceso al portal y tus avisos. El expediente clínico se conserva en la clínica.</p>
      <a mat-flat-button routerLink="/portal/solicitar-borrado">Pedir que eliminen mi cuenta</a>
    </mat-card>
  `,
})
export class PortalEliminarCuenta {}

@Component({
  selector: 'dentapp-portal-solicitar-borrado',
  imports: [ReactiveFormsModule, MatCardModule, MatButtonModule, MatProgressBarModule, RouterLink, Campo, Aviso],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `:host { display: block; max-inline-size: 560px; } .tarjeta { padding: var(--dentapp-space-6) var(--dentapp-space-4); box-sizing: border-box; }`,
  template: `
    <mat-card appearance="outlined" class="tarjeta">
      @if (incrustado()) { <h2 class="subtitulo">Pedir que eliminen mi cuenta</h2> } @else { <h1 class="titulo" tabindex="-1">Pedir que eliminen mi cuenta</h1> }
      @if (enviada()) {
        <dentapp-aviso kind="success" rol="status">Si los datos coinciden, la clínica verificará tu identidad y se comunicará contigo.</dentapp-aviso>
        @if (!incrustado()) { <p><a mat-stroked-button routerLink="/portal/entrar">Volver</a></p> }
      } @else {
        <form class="pila" [formGroup]="form" (ngSubmit)="enviar()" novalidate #formulario>
          @if (error()) { <dentapp-aviso kind="error" rol="alert">{{ error() }}</dentapp-aviso> }
          <dentapp-campo etiqueta="Código de la clínica" ayuda="Está en el enlace o cartel de tu clínica (letras minúsculas, números y guiones)." autocapitalize="none" [maxlength]="40" [autofoco]="true"
            [control]="form.controls.slug" [errores]="{ required: 'Escribe el código de la clínica.', formato: 'Usa solo letras minúsculas, números y guiones.' }" />
          <dentapp-campo etiqueta="Tu celular o correo" autocomplete="username" [maxlength]="254" [control]="form.controls.identificador" [errores]="{ required: 'Escribe tu celular o tu correo.' }" />
          @if (enCurso()) { <mat-progress-bar mode="indeterminate" aria-label="Enviando" /> }
          <div class="fila-acciones">
            <button mat-flat-button type="submit" [attr.aria-disabled]="enCurso()" [disabled]="espera.restante() > 0">
              {{ enCurso() ? 'Enviando…' : espera.restante() > 0 ? 'Espera ' + espera.restante() + ' s' : 'Enviar solicitud' }}
            </button>
          </div>
        </form>
      }
    </mat-card>
  `,
})
export class PortalSolicitarBorrado {
  /** Dentro de `/legal/eliminar-cuenta` (que ya trae su h1): el título baja a h2 y no hay enlace de «Volver» al portal. */
  readonly incrustado = input(false);
  private readonly servicio = inject(PortalService);
  private readonly raiz = viewChild<ElementRef<HTMLElement>>('formulario');
  protected readonly enCurso = signal(false);
  protected readonly enviada = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly espera = crearEspera();

  protected readonly form = inject(NonNullableFormBuilder).group({
    slug: ['', [Validators.required, (c: { value: string }) => (!c.value || SLUG_VALIDO.test(c.value.trim().toLowerCase()) ? null : { formato: true })]],
    identificador: ['', [Validators.required, Validators.maxLength(254)]],
  });

  protected async enviar(): Promise<void> {
    if (this.enCurso() || this.espera.restante() > 0) return;
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      const r = this.raiz()?.nativeElement;
      if (r) enfocarPrimerInvalido(r);
      return;
    }
    this.enCurso.set(true);
    this.error.set(null);
    const { slug, identificador } = this.form.getRawValue();
    try {
      await this.servicio.solicitarBorrado(slug.trim().toLowerCase(), identificador.trim());
      this.form.reset();
      this.enviada.set(true);
    } catch (e) {
      const s = esperaTras429(e);
      if (s) this.espera.iniciar(s);
      this.error.set(mensajePortal(e));
    } finally {
      this.enCurso.set(false);
    }
  }
}

/** Pantalla neutra tras eliminar la cuenta: sin datos ni sesión. */
@Component({
  selector: 'dentapp-portal-cuenta-eliminada',
  imports: [MatCardModule, MatButtonModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `:host { display: block; max-inline-size: 560px; } .tarjeta { padding: var(--dentapp-space-6) var(--dentapp-space-4); box-sizing: border-box; }`,
  template: `
    <mat-card appearance="outlined" class="tarjeta">
      <h1 class="titulo" tabindex="-1">Tu cuenta fue eliminada.</h1>
      <p class="texto-suave">Ya no tienes acceso al portal. Si fue un error, llama a tu clínica.</p>
      <a mat-stroked-button routerLink="/portal/entrar">Ir a entrar</a>
    </mat-card>
  `,
})
export class PortalCuentaEliminada {}
