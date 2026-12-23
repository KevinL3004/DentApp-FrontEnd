import { ChangeDetectionStrategy, Component, OnDestroy, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatTabsModule } from '@angular/material/tabs';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AgendaConfigStore } from '../../../core/agenda/agenda-config.store';
import { State } from '../../../shared/state/state';

const PESTANAS = [
  { ruta: 'horario', texto: 'Horario' },
  { ruta: 'doctores', texto: 'Doctores' },
  { ruta: 'bloqueos', texto: 'Bloqueos' },
  { ruta: 'sillones', texto: 'Sillones' },
  { ruta: 'montos', texto: 'Montos' },
  { ruta: 'catalogos', texto: 'Catálogos' },
  { ruta: 'google', texto: 'Google' },
] as const;

/** Marco común de la configuración de la agenda: migaja, pestañas y carga única de `GET /agenda/configuracion`. */
@Component({
  selector: 'dentapp-agenda-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, MatTabsModule, MatButtonModule, State],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .migaja { margin-block-end: var(--dentapp-space-2); }
    .migaja ol { display: flex; flex-wrap: wrap; gap: var(--dentapp-space-2); list-style: none; margin: 0; padding: 0; color: var(--dentapp-ink-muted); }
    .migaja li + li::before { content: '›'; margin-inline-end: var(--dentapp-space-2); }
    .migaja a { color: var(--dentapp-primary); }
    nav[mat-tab-nav-bar] { margin-block-end: var(--dentapp-space-4); }
    .contenido { max-inline-size: 1120px; }
  `,
  template: `
    <nav class="migaja" aria-label="Ruta">
      <ol>
        <li><a routerLink="/administracion/usuarios">Administración</a></li>
        <li aria-current="page">Agenda</li>
      </ol>
    </nav>
    <nav mat-tab-nav-bar [tabPanel]="panel" aria-label="Secciones de la agenda">
      @for (p of pestanas; track p.ruta) {
        <a mat-tab-link [routerLink]="p.ruta" routerLinkActive #rla="routerLinkActive" [active]="rla.isActive" [attr.aria-current]="rla.isActive ? 'page' : null">{{ p.texto }}</a>
      }
    </nav>
    <mat-tab-nav-panel #panel class="contenido">
      @switch (store.estado()) {
        @case ('cargando') {
          <h1 class="titulo" tabindex="-1">Agenda</h1>
          <dentapp-state kind="loading" message="Cargando…" />
        }
        @case ('error') {
          <h1 class="titulo" tabindex="-1">Agenda</h1>
          <dentapp-state kind="error" [message]="store.error()">
            @if (!store.sinAcceso()) { <button mat-stroked-button type="button" (click)="store.cargar()">Reintentar</button> }
          </dentapp-state>
        }
        @default { <router-outlet /> }
      }
    </mat-tab-nav-panel>
  `,
})
export class AgendaShell implements OnDestroy {
  protected readonly store = inject(AgendaConfigStore);
  protected readonly pestanas = PESTANAS;

  constructor() {
    void this.store.cargar();
  }

  ngOnDestroy(): void {
    this.store.limpiar();
  }
}
