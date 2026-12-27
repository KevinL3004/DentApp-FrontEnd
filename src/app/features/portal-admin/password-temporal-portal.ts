import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterNextRender, effect, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationStart, Router } from '@angular/router';
import { filter } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { FormControl, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatRadioModule } from '@angular/material/radio';
import { MetodoVerificacion } from '../../core/portal-admin/portal-admin.models';
import { esperaAdmin429, mensajeAdmin } from '../../core/portal-admin/portal-admin-errores';
import { PortalAdminService } from '../../core/portal-admin/portal-admin.service';
import { METODOS_VERIFICACION, celularOcho, fechaHora12 } from '../../core/portal-admin/portal-admin.util';
import { correoPortalValido, crearEspera } from '../../core/portal/portal.util';
import { Aviso } from '../../shared/aviso/aviso';
import { Campo } from '../../shared/campo/campo';
import { Icon } from '../../shared/state/icon';
import { copiar } from '../../shared/util/portapapeles';

/** Configuración con la que se abre el diálogo: la contraseña no sobrevive a una navegación (cierre de sesión, cambio de ruta). */
export const configPasswordTemporal = (cuentaId: string) => ({ maxWidth: '560px', closeOnNavigation: true, data: { cuentaId } });

export interface DatosPasswordTemporalPortal {
  cuentaId: string;
}

/**
 * A3. Contraseña temporal de una cuenta del portal. La genera el servidor (el personal nunca la teclea) y se muestra **una sola vez**:
 * vive únicamente en una señal de este diálogo, nunca en `data`, en el resultado de cierre, en storage ni en consola, y se borra al
 * destruirse (cerrar con el botón, con Escape o al cerrar sesión). Si se cierra sin copiarla, se genera otra.
 */
@Component({
  selector: 'dentapp-password-temporal-portal',
  imports: [FormsModule, ReactiveFormsModule, MatDialogModule, MatButtonModule, MatRadioModule, Aviso, Campo, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    mat-dialog-content { display: flex; flex-direction: column; gap: var(--dentapp-space-3); min-inline-size: min(480px, 80vw); }
    mat-dialog-content p { margin: 0; }
    fieldset { border: 0; margin: 0; padding: 0; }
    legend { font-weight: 500; padding: 0; margin-block-end: var(--dentapp-space-1); }
    mat-radio-group { display: flex; flex-direction: column; }
    .clave { font-size: 1.75rem; letter-spacing: 0.08em; user-select: all; overflow-wrap: anywhere; padding: var(--dentapp-space-3) var(--dentapp-space-4);
      background: var(--dentapp-bg); border: 1px solid var(--dentapp-border); border-radius: var(--dentapp-radius-md); text-align: center; }
  `,
  template: `
    <h2 mat-dialog-title tabindex="-1" #titulo>Contraseña temporal</h2>
    @if (!clave()) {
      <form (ngSubmit)="generar()" novalidate>
        <mat-dialog-content>
          <dentapp-aviso kind="warning" rol="note">Se cerrarán todas las sesiones de esta persona y se suspenderá su acceso a otras clínicas hasta que esas clínicas lo reactiven.</dentapp-aviso>
          <fieldset>
            <legend>¿Cómo verificaste la identidad?</legend>
            <mat-radio-group aria-label="Método de verificación" (change)="metodo.set($event.value)">
              @for (m of metodos; track m.valor) { <mat-radio-button [value]="m.valor">{{ m.texto }}</mat-radio-button> }
            </mat-radio-group>
          </fieldset>
          <p class="texto-suave">Solo si la persona lo pide, puedes corregir su celular o correo de acceso:</p>
          <dentapp-campo etiqueta="Corregir celular (opcional)" [control]="celular" inputmode="numeric" [maxlength]="9" ayuda="8 dígitos" [errores]="{ celular: 'El celular debe tener 8 dígitos.' }" />
          <dentapp-campo etiqueta="Corregir correo de acceso (opcional)" tipo="email" [control]="correo" [maxlength]="254" [errores]="{ correo: 'Escribe un correo válido.' }" />
          @if (error()) { <dentapp-aviso kind="error" rol="alert">{{ error() }}</dentapp-aviso> }
        </mat-dialog-content>
        <mat-dialog-actions align="end">
          <button mat-button type="button" mat-dialog-close [disabled]="enCurso()">Cancelar</button>
          <button mat-flat-button type="submit" [disabled]="enCurso() || espera.restante() > 0">
            {{ enCurso() ? 'Generando…' : 'Generar contraseña temporal' }}
            @if (espera.restante() > 0) { <span aria-live="polite">({{ espera.restante() }} s)</span> }
          </button>
        </mat-dialog-actions>
      </form>
    } @else {
      <mat-dialog-content>
        <!-- Sin aria-live: la contraseña no se anuncia en voz alta. -->
        <p class="clave mono" role="group" aria-label="Contraseña temporal">{{ clave() }}</p>
        <div class="fila-acciones">
          <button mat-stroked-button type="button" #copiarBoton (click)="copiarClave()"><dentapp-icon name="content_copy" /> Copiar</button>
          <span role="status">{{ anuncio() }}</span>
        </div>
        <p>Dísela al paciente por teléfono o en persona. Caduca el {{ vence() }}. No se volverá a mostrar.</p>
        <p>Cuando la entregues, borra el portapapeles (copia cualquier otro texto). Si sigues en esta ventana, intentaremos borrarlo a los 60 segundos.</p>
        <dentapp-aviso kind="warning" rol="note">Si cierras esta ventana sin copiarla, tendrás que generar otra.</dentapp-aviso>
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button mat-flat-button type="button" mat-dialog-close>Cerrar</button>
      </mat-dialog-actions>
    }
  `,
})
export class PasswordTemporalPortalDialogo {
  private readonly datos = inject<DatosPasswordTemporalPortal>(MAT_DIALOG_DATA);
  private readonly servicio = inject(PortalAdminService);
  private readonly ref = inject(MatDialogRef<PasswordTemporalPortalDialogo>);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly titulo = viewChild.required<ElementRef<HTMLElement>>('titulo');
  private readonly boton = viewChild<ElementRef<HTMLElement>>('copiarBoton');

  protected readonly metodos = METODOS_VERIFICACION;
  protected readonly metodo = signal<MetodoVerificacion | ''>('');
  protected readonly celular = new FormControl('', { nonNullable: true });
  protected readonly correo = new FormControl('', { nonNullable: true });
  protected readonly enCurso = signal(false);
  protected readonly error = signal('');
  protected readonly anuncio = signal('');
  protected readonly espera = crearEspera();
  /** Solo en memoria de este diálogo: se borra al destruirse. */
  protected readonly clave = signal('');
  protected readonly vence = signal('');
  private temporizadorFoco: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    // `closeOnNavigation` de Material solo reacciona a atrás/adelante del historial, no a `Router.navigate`: el cierre de sesión
    // y cualquier cambio de ruta cierran el diálogo de forma explícita para que la contraseña no sobreviva.
    this.router.events.pipe(filter((e) => e instanceof NavigationStart), takeUntilDestroyed()).subscribe(() => this.ref.close());
    effect(() => {
      if (!this.auth.usuario()) this.ref.close();
    });
    inject(DestroyRef).onDestroy(() => {
      clearTimeout(this.temporizadorFoco);
      this.clave.set('');
      this.vence.set('');
    });
    afterNextRender(() => this.titulo().nativeElement.focus());
  }

  protected async generar(): Promise<void> {
    if (this.enCurso() || this.espera.restante() > 0) return;
    this.error.set('');
    this.celular.setErrors(null);
    this.correo.setErrors(null);
    if (!this.metodo()) return this.error.set('Indica cómo verificaste la identidad.');
    const celularTxt = this.celular.value.trim();
    const correoTxt = this.correo.value.trim();
    const ocho = celularTxt ? celularOcho(celularTxt) : null;
    if (celularTxt && !ocho) {
      this.celular.setErrors({ celular: true });
      this.celular.markAsTouched();
      return;
    }
    if (correoTxt && !correoPortalValido(correoTxt)) {
      this.correo.setErrors({ correo: true });
      this.correo.markAsTouched();
      return;
    }
    this.enCurso.set(true);
    try {
      const r = await this.servicio.passwordTemporal(this.datos.cuentaId, this.metodo() as MetodoVerificacion, {
        ...(ocho ? { celular: `+502${ocho}` } : {}),
        ...(correoTxt ? { correo: correoTxt } : {}),
      });
      this.clave.set(r.passwordTemporal);
      this.vence.set(fechaHora12(r.expiraEn));
      // El foco va al botón «Copiar» (la contraseña no se anuncia).
      this.temporizadorFoco = setTimeout(() => this.boton()?.nativeElement?.focus());
    } catch (e) {
      this.error.set(mensajeAdmin(e, { accion: true, limiteAcceso: true }));
      const s = esperaAdmin429(e);
      if (s) this.espera.iniciar(s);
    } finally {
      this.enCurso.set(false);
    }
  }

  protected async copiarClave(): Promise<void> {
    const ok = await copiar(this.clave());
    this.anuncio.set(ok ? 'Copiada' : 'No se pudo copiar. Anótala a mano.');
  }
}
