import { ChangeDetectionStrategy, Component, OnDestroy, computed, effect, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatTabsModule } from '@angular/material/tabs';
import { ActivatedRoute, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { celularLegible, textoSaldo } from '../../core/pacientes/expediente.util';
import { ExpedienteStore } from '../../core/pacientes/expediente.store';
import { etiquetaAlerta } from '../../core/pacientes/historia-esquema';
import { Icon } from '../../shared/state/icon';
import { State } from '../../shared/state/state';
import { FotoPaciente } from './foto-paciente';

const PESTANAS = [
  { ruta: 'datos', texto: 'Datos' },
  { ruta: 'historia', texto: 'Historia' },
  { ruta: 'notas', texto: 'Notas' },
  { ruta: 'plan', texto: 'Plan' },
  { ruta: 'cuenta', texto: 'Cuenta' },
  { ruta: 'citas', texto: 'Citas' },
] as const;

/** Marco del expediente: cabecera (foto, nombre, edad, celular, saldo), alertas médicas y pestañas como URLs. */
@Component({
  selector: 'dentapp-expediente-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, MatTabsModule, MatButtonModule, State, Icon, FotoPaciente],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host { display: block; max-inline-size: 960px; }
    .migaja { margin-block-end: var(--dentapp-space-2); }
    .migaja a { color: var(--dentapp-primary); }
    .cab { display: flex; flex-wrap: wrap; align-items: center; gap: var(--dentapp-space-3); margin-block-end: var(--dentapp-space-3); }
    .cab__datos { flex: 1 1 220px; min-inline-size: 0; }
    .cab h1 { margin: 0; font-size: 1.375rem; overflow-wrap: anywhere; }
    .cab p { margin: 0; color: var(--dentapp-ink-muted); }
    .saldo { font-variant-numeric: tabular-nums; font-weight: 500; color: var(--dentapp-ink); }
    .alertas { display: flex; gap: var(--dentapp-space-3); align-items: flex-start; padding: var(--dentapp-space-3) var(--dentapp-space-4); border: 1px solid;
      border-radius: var(--dentapp-radius-md); margin-block-end: var(--dentapp-space-3); color: var(--dentapp-ink); }
    .alertas--si { background: var(--dentapp-warning-bg); border-color: var(--dentapp-warning); }
    .alertas--si dentapp-icon { color: var(--dentapp-warning); }
    .alertas--no { background: var(--dentapp-surface-alt); border-color: var(--dentapp-divider); }
    .alertas h2 { margin: 0; font-size: 1rem; }
    .alertas ul { margin: var(--dentapp-space-1) 0 0; padding: 0; list-style: none; display: flex; flex-wrap: wrap; gap: var(--dentapp-space-1) var(--dentapp-space-4); }
    nav[mat-tab-nav-bar] { margin-block-end: var(--dentapp-space-4); }
  `,
  template: `
    <nav class="migaja" aria-label="Ruta"><a routerLink="/pacientes">‹ Pacientes</a></nav>
    @switch (store.estado()) {
      @case ('cargando') {
        <h1 class="titulo" tabindex="-1">Paciente</h1>
        <dentapp-state kind="loading" message="Cargando…" />
      }
      @case ('no-encontrado') {
        <h1 class="titulo" tabindex="-1">Paciente</h1>
        <dentapp-state kind="error" [message]="store.error()">
          <a mat-stroked-button routerLink="/pacientes">Volver al buscador</a>
        </dentapp-state>
      }
      @case ('error') {
        <h1 class="titulo" tabindex="-1">Paciente</h1>
        <dentapp-state kind="error" [message]="store.error()">
          <button mat-stroked-button type="button" (click)="store.reintentar()">Reintentar</button>
        </dentapp-state>
      }
      @default {
        @if (perfil(); as p) {
          <header class="cab">
            <dentapp-foto-paciente [archivoId]="p.paciente.fotoArchivoId" [nombres]="p.paciente.nombres" [apellidos]="p.paciente.apellidos" [tam]="48" />
            <div class="cab__datos">
              <h1 tabindex="-1">{{ store.nombre() }}</h1>
              <p>{{ edad() }}{{ edad() ? ' · ' : '' }}{{ celular() }}</p>
            </div>
            <p class="saldo">Saldo: {{ saldo() }}</p>
          </header>
          @if (p.alertas.length > 0) {
            <section class="alertas alertas--si" aria-label="Alertas médicas">
              <dentapp-icon name="warning" />
              <div>
                <h2>Alertas médicas</h2>
                <ul>@for (a of alertas(); track a) { <li>{{ a }}</li> }</ul>
              </div>
            </section>
          } @else {
            <section class="alertas alertas--no" aria-label="Alertas médicas">
              <dentapp-icon name="info" />
              <p>Sin alertas médicas registradas.</p>
            </section>
          }
        }
        <nav mat-tab-nav-bar [tabPanel]="panel" aria-label="Secciones del expediente">
          @for (t of pestanas; track t.ruta) {
            <a mat-tab-link [routerLink]="t.ruta" routerLinkActive #rla="routerLinkActive" [active]="rla.isActive" [attr.aria-current]="rla.isActive ? 'page' : null">{{ t.texto }}</a>
          }
        </nav>
        <mat-tab-nav-panel #panel><router-outlet /></mat-tab-nav-panel>
      }
    }
  `,
})
export class ExpedienteShell implements OnDestroy {
  protected readonly store = inject(ExpedienteStore);
  protected readonly pestanas = PESTANAS;
  private readonly params = toSignal(inject(ActivatedRoute).paramMap);

  protected readonly perfil = this.store.perfil;
  protected readonly edad = computed(() => {
    const e = this.perfil()?.paciente.edad;
    return e === null || e === undefined ? '' : `${e} ${e === 1 ? 'año' : 'años'}`;
  });
  protected readonly celular = computed(() => celularLegible(this.perfil()?.paciente.telefono ?? ''));
  protected readonly saldo = computed(() => textoSaldo(this.perfil()?.resumen.saldo ?? ''));
  protected readonly alertas = computed(() => (this.perfil()?.alertas ?? []).map(etiquetaAlerta));

  constructor() {
    effect(() => {
      const id = this.params()?.get('id');
      if (id) void this.store.abrir(id);
    });
  }

  ngOnDestroy(): void {
    this.store.limpiar();
  }
}
