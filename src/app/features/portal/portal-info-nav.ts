import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

/** Pestañas de «Mi información». Cada pantalla pide su propia lectura (una petición por pestaña, nada se guarda). */
@Component({
  selector: 'dentapp-portal-info-nav',
  imports: [RouterLink, RouterLinkActive],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    nav { display: flex; flex-wrap: wrap; gap: var(--dentapp-space-2); margin-block-end: var(--dentapp-space-4); }
    a { display: inline-flex; align-items: center; min-block-size: 44px; padding-inline: var(--dentapp-space-3); border: 1px solid var(--dentapp-border); border-radius: var(--dentapp-radius-sm); color: var(--dentapp-ink); text-decoration: none; }
    a.activo { background: var(--dentapp-primary-container); border: 2px solid var(--dentapp-primary); font-weight: 500; }
  `,
  template: `
    <nav aria-label="Mi información">
      @for (e of enlaces; track e.ruta) {
        <a [routerLink]="e.ruta" routerLinkActive="activo" ariaCurrentWhenActive="page">{{ e.texto }}</a>
      }
    </nav>
  `,
})
export class PortalInfoNav {
  protected readonly enlaces = [
    { ruta: '/portal/mis-datos', texto: 'Mis datos' },
    { ruta: '/portal/historia', texto: 'Mi historia' },
    { ruta: '/portal/evolucion', texto: 'Mi evolución' },
    { ruta: '/portal/plan', texto: 'Mi plan' },
    { ruta: '/portal/estado-de-cuenta', texto: 'Estado de cuenta' },
  ];
}
