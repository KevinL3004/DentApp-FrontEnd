import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, ElementRef, inject, input } from '@angular/core';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { Icon } from './icon';

export type StateKind = 'loading' | 'error' | 'empty' | 'success';

/**
 * Estado reutilizable (carga / error / vacío / éxito) con roles ARIA de la spec.
 * La región en vivo (status/alert) contiene solo el texto; las acciones (p. ej. "Reintentar")
 * se proyectan con <ng-content> fuera de ella. El host es estable y focalizable (tabindex -1).
 */
@Component({
  selector: 'dentapp-state',
  imports: [MatProgressBarModule, Icon, NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class]': "'state state--' + kind()",
    tabindex: '-1',
  },
  templateUrl: './state.html',
  styleUrl: './state.scss',
})
export class State {
  readonly kind = input.required<StateKind>();
  readonly title = input<string>();
  readonly message = input<string>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** Devuelve el foco al host (p. ej. tras pulsar un botón que desaparece al cargar). */
  focus(): void {
    this.host.nativeElement.focus();
  }
}
