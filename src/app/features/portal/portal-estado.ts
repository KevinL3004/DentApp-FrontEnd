import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { RouterLink } from '@angular/router';
import { State } from '../../shared/state/state';
import type { EstadoCarga } from '../../core/portal/carga';

/**
 * Cargando / error con «Reintentar». Con un 429 el botón queda deshabilitado con cuenta regresiva (anunciada de forma
 * discreta); el 404 uniforme se muestra como «no encontrado» y ofrece «Volver».
 */
@Component({
  selector: 'dentapp-portal-estado',
  imports: [State, MatButtonModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @switch (estado()) {
      @case ('cargando') { <dentapp-state kind="loading" message="Cargando…" /> }
      @case ('error') {
        <dentapp-state kind="error" [message]="mensaje()">
          @if (noEncontrado()) {
            <a mat-stroked-button routerLink="/portal">Volver al inicio</a>
          } @else {
            <button mat-stroked-button type="button" [disabled]="espera() > 0" (click)="reintentar.emit()">
              {{ espera() > 0 ? 'Reintentar en ' + espera() + ' s' : 'Reintentar' }}
            </button>
          }
        </dentapp-state>
        @if (espera() > 0 && espera() % 10 === 0) { <p class="sr-only" aria-live="polite">Puedes reintentar en {{ espera() }} segundos.</p> }
      }
    }
  `,
})
export class PortalEstado {
  readonly estado = input.required<EstadoCarga>();
  readonly mensaje = input('');
  readonly espera = input(0);
  readonly noEncontrado = input(false);
  readonly reintentar = output<void>();
}
