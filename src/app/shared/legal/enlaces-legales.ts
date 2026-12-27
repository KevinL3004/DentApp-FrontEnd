import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';

/** Enlaces a los textos legales públicos. Se abren en una pestaña nueva para no perder lo que la persona está haciendo. */
@Component({
  selector: 'dentapp-enlaces-legales',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host { display: block; }
    ul { display: flex; flex-wrap: wrap; gap: var(--dentapp-space-2) var(--dentapp-space-4); margin: 0; padding: 0; list-style: none; }
    a { display: inline-flex; align-items: center; min-block-size: 44px; color: var(--dentapp-primary); }
    a:focus-visible { outline: 3px solid var(--dentapp-primary); outline-offset: 2px; }
  `,
  template: `
    <ul aria-label="Información legal">
      <li><a routerLink="/legal/privacidad" target="_blank" rel="noopener noreferrer">Aviso de privacidad<span class="sr-only"> (se abre en una pestaña nueva)</span></a></li>
      <li><a routerLink="/legal/terminos" target="_blank" rel="noopener noreferrer">Términos de uso<span class="sr-only"> (se abre en una pestaña nueva)</span></a></li>
      <li><a routerLink="/legal/eliminar-cuenta" target="_blank" rel="noopener noreferrer">Eliminar mi cuenta<span class="sr-only"> (se abre en una pestaña nueva)</span></a></li>
    </ul>
  `,
})
export class EnlacesLegales {}
