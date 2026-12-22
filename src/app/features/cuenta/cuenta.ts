import { ChangeDetectionStrategy, Component } from '@angular/core';
import { MatTabsModule } from '@angular/material/tabs';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';

/** Mi cuenta: una sola ruta con cuatro secciones (Mis datos, Contraseña, Mis sesiones, Apariencia). */
@Component({
  selector: 'dentapp-cuenta',
  imports: [MatTabsModule, RouterLink, RouterLinkActive, RouterOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `nav { margin-block-end: var(--dentapp-space-4); }`,
  template: `
    <nav mat-tab-nav-bar [tabPanel]="panel" aria-label="Mi cuenta">
      @for (s of secciones; track s.ruta) {
        <a mat-tab-link [routerLink]="s.ruta" routerLinkActive #rla="routerLinkActive" [active]="rla.isActive" [attr.aria-current]="rla.isActive ? 'page' : null">{{ s.texto }}</a>
      }
    </nav>
    <mat-tab-nav-panel #panel><router-outlet /></mat-tab-nav-panel>
  `,
})
export class Cuenta {
  protected readonly secciones = [
    { ruta: 'datos', texto: 'Mis datos' },
    { ruta: 'password', texto: 'Contraseña' },
    { ruta: 'sesiones', texto: 'Mis sesiones' },
    { ruta: 'apariencia', texto: 'Apariencia' },
  ];
}
