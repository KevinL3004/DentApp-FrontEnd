import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { SLUG_VALIDO } from '../../core/portal/portal.constantes';
import { PortalService } from '../../core/portal/portal.service';
import { esNoEncontrado, esperaTras429, mensajePortal } from '../../core/portal/portal-errores';
import { crearEspera } from '../../core/portal/portal.util';
import { State } from '../../shared/state/state';

const TEXTO_ENLACE_NO_DISPONIBLE = 'Este enlace no está disponible. Revisa el enlace o llama a la clínica.';

/** P1. Entrada pública `/p/:slug`: nombre de la clínica y las dos salidas (crear cuenta / entrar). El 404 es uniforme. */
@Component({
  selector: 'dentapp-portal-clinica',
  imports: [MatButtonModule, MatCardModule, RouterLink, State],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `:host { display: block; max-inline-size: 560px; } .tarjeta { padding: var(--dentapp-space-6) var(--dentapp-space-4); box-sizing: border-box; }`,
  template: `
    @switch (estado()) {
      @case ('cargando') { <dentapp-state kind="loading" message="Cargando…" /> }
      @case ('error') {
        <dentapp-state kind="error" [message]="mensaje()">
          @if (!noDisponible()) {
            <button mat-stroked-button type="button" [disabled]="espera.restante() > 0" (click)="cargar()">{{ espera.restante() > 0 ? 'Reintentar en ' + espera.restante() + ' s' : 'Reintentar' }}</button>
          }
        </dentapp-state>
      }
      @default {
        <mat-card appearance="outlined" class="tarjeta">
          <h1 class="titulo" tabindex="-1">{{ nombre() }}</h1>
          <p class="texto-suave">Aquí puedes apartar citas y ver tu información. Tu cuenta la activa la clínica después de revisar tu solicitud.</p>
          <div class="pila">
            <a mat-flat-button [routerLink]="['/p', slug, 'registro']">Crear cuenta</a>
            <a mat-stroked-button routerLink="/portal/entrar">Entrar</a>
          </div>
        </mat-card>
      }
    }
  `,
})
export class PortalClinica {
  private readonly servicio = inject(PortalService);
  protected readonly slug = inject(ActivatedRoute).snapshot.paramMap.get('slug') ?? '';
  protected readonly estado = signal<'cargando' | 'listo' | 'error'>('cargando');
  protected readonly nombre = signal('');
  protected readonly mensaje = signal('');
  protected readonly noDisponible = signal(false);
  protected readonly espera = crearEspera();

  constructor() {
    void this.cargar();
  }

  protected async cargar(): Promise<void> {
    if (!SLUG_VALIDO.test(this.slug)) return this.fallar(TEXTO_ENLACE_NO_DISPONIBLE, true);
    this.estado.set('cargando');
    try {
      this.nombre.set((await this.servicio.clinica(this.slug)).nombre);
      this.estado.set('listo');
    } catch (e) {
      const s = esperaTras429(e);
      if (s) this.espera.iniciar(s);
      if (esNoEncontrado(e)) this.fallar(TEXTO_ENLACE_NO_DISPONIBLE, true);
      else this.fallar(mensajePortal(e), false);
    }
  }

  private fallar(mensaje: string, noDisponible: boolean): void {
    this.mensaje.set(mensaje);
    this.noDisponible.set(noDisponible);
    this.estado.set('error');
  }
}
