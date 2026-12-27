import { LiveAnnouncer } from '@angular/cdk/a11y';
import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, untracked } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { PortalInactividadService } from '../../core/portal/portal-inactividad.service';
import { PortalNotificacionesService } from '../../core/portal/portal-notificaciones.service';
import { PortalSesionService } from '../../core/portal/portal-sesion.service';
import { EnlacePortal } from '../../core/portal/portal.models';
import { EnlacesLegales } from '../../shared/legal/enlaces-legales';
import { Icon } from '../../shared/state/icon';
import type { PortalInactividadDialogo } from './portal-inactividad-dialogo';

const SONDEO_MS = 2 * 60_000;
const INFORMACION = ['/portal/mis-datos', '/portal/historia', '/portal/evolucion', '/portal/plan', '/portal/estado-de-cuenta'];

/** «Yo» (titular) o el nombre de pila del menor (tutor). */
export const personaDe = (e: EnlacePortal): string => (e.relacion === 'TUTOR' ? e.paciente.nombres : 'Yo');

/**
 * Armazón del portal del paciente: encabezado propio (marca y clínica), selector de paciente/clínica, «Llamar», avisos y
 * navegación de 4 destinos (barra inferior hasta 1279 px; horizontal en el encabezado desde 1280 px). Nunca muestra el menú del personal.
 */
@Component({
  selector: 'dentapp-portal-layout',
  imports: [RouterOutlet, RouterLink, MatButtonModule, MatFormFieldModule, MatSelectModule, Icon, EnlacesLegales],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host { display: flex; flex-direction: column; min-block-size: 100%; }
    .cab { background: var(--dentapp-surface); border-block-end: 1px solid var(--dentapp-divider); }
    .cab__fila { display: flex; align-items: center; gap: var(--dentapp-space-3); padding: var(--dentapp-space-2) var(--dentapp-space-4); min-block-size: 56px; flex-wrap: wrap; }
    .marca { display: inline-flex; align-items: center; min-block-size: 44px; font-size: 1.375rem; font-weight: 700; color: var(--dentapp-ink); text-decoration: none; }
    .marca span { font-weight: 400; color: var(--dentapp-primary); }
    .clinica { color: var(--dentapp-ink-muted); overflow-wrap: anywhere; }
    .espacio { flex: 1; }
    .acciones { display: flex; align-items: center; gap: var(--dentapp-space-2); flex-wrap: wrap; }
    .avisos { position: relative; }
    .insignia { display: inline-block; min-inline-size: 1.5rem; padding-inline: 6px; margin-inline-start: var(--dentapp-space-2); text-align: center; border-radius: 12px;
      background: var(--dentapp-primary); color: var(--dentapp-on-primary); font-size: 0.875rem; font-variant-numeric: tabular-nums; }
    .selector { padding: 0 var(--dentapp-space-4) var(--dentapp-space-2); max-inline-size: 560px; }
    .selector mat-form-field { inline-size: 100%; }
    .nav { display: flex; position: fixed; inset-inline: 0; inset-block-end: 0; z-index: 5; background: var(--dentapp-surface); border-block-start: 1px solid var(--dentapp-divider); }
    .nav a { flex: 1; display: flex; align-items: center; justify-content: center; text-align: center; min-block-size: 56px; padding: var(--dentapp-space-2); color: var(--dentapp-ink); text-decoration: none; border-block-start: 3px solid transparent; }
    .nav a.activo { border-block-start-color: var(--dentapp-primary); font-weight: 500; background: var(--dentapp-primary-container); }
    main { flex: 1; inline-size: 100%; max-inline-size: 960px; margin-inline: auto; box-sizing: border-box; padding: var(--dentapp-space-6) var(--dentapp-space-4) 96px; font-size: 1.0625rem; line-height: 1.55; }
    main:focus { outline: none; }
    .pie { padding: 0 var(--dentapp-space-4) var(--dentapp-space-6); max-inline-size: 960px; margin-inline: auto; inline-size: 100%; box-sizing: border-box; }
    .pie--nav { padding-block-end: 72px; }
    @media (min-width: 768px) { .cab__fila, .selector { padding-inline: var(--dentapp-space-6); } main, .pie { padding-inline: var(--dentapp-space-6); } }
    @media (min-width: 1280px) {
      .cab__fila { padding-inline: var(--dentapp-space-8); }
      .selector { padding-inline: var(--dentapp-space-8); }
      .nav { position: static; border: 0; justify-content: flex-start; padding-inline: var(--dentapp-space-8); }
      .nav a { flex: none; padding-inline: var(--dentapp-space-4); min-block-size: 48px; border-block-start: 0; border-block-end: 3px solid transparent; }
      .nav a.activo { border-block-end-color: var(--dentapp-primary); }
      main { padding-block-end: var(--dentapp-space-8); }
      .pie, .pie--nav { padding-block-end: var(--dentapp-space-6); padding-inline: var(--dentapp-space-8); }
    }
  `,
  template: `
    <header class="cab">
      <div class="cab__fila">
        <a class="marca" [routerLink]="completa() ? '/portal' : '/portal/entrar'" aria-label="DentApp, ir al inicio">Dent<span>App</span></a>
        @if (clinica()) { <span class="clinica">{{ clinica() }}</span> }
        <span class="espacio"></span>
        <div class="acciones">
          @if (completa() && telefono()) {
            <a mat-stroked-button class="btn-neutro" [href]="'tel:' + telefono()"><dentapp-icon name="phone_android" /> Llamar</a>
          }
          @if (completa()) {
            <a mat-button class="avisos" routerLink="/portal/avisos">
              Avisos
              @if (noLeidas() > 0) { <span class="insignia" aria-hidden="true">{{ noLeidas() }}</span><span class="sr-only">, {{ noLeidas() === 1 ? '1 aviso nuevo' : noLeidas() + ' avisos nuevos' }}</span> }
            </a>
          }
          @if (sesion.autenticado()) { <button mat-button type="button" (click)="salir()">Cerrar sesión</button> }
        </div>
      </div>
      @if (completa() && sesion.enlaces().length >= 2) {
        <div class="selector">
          <mat-form-field appearance="outline" subscriptSizing="dynamic">
            <mat-label>Ver información de</mat-label>
            <mat-select [value]="sesion.enlaceId()" (selectionChange)="elegir($event.value)" placeholder="Elige una opción">
              @for (e of sesion.enlaces(); track e.enlaceId) {
                <mat-option [value]="e.enlaceId" [disabled]="e.suspendido">
                  {{ persona(e) }} · {{ e.clinica.nombre }}{{ e.suspendido ? ' (Acceso en revisión por la clínica)' : '' }}
                </mat-option>
              }
            </mat-select>
          </mat-form-field>
        </div>
      }
      @if (completa()) {
        <nav class="nav" aria-label="Principal">
          <a routerLink="/portal" [class.activo]="url() === '/portal'" [attr.aria-current]="url() === '/portal' ? 'page' : null">Inicio</a>
          <a routerLink="/portal/citas" [class.activo]="url().startsWith('/portal/citas') || url().startsWith('/portal/apartar')" [attr.aria-current]="url().startsWith('/portal/citas') ? 'page' : null">Citas</a>
          <a routerLink="/portal/mis-datos" [class.activo]="enInformacion()" [attr.aria-current]="enInformacion() ? 'page' : null">Mi información</a>
          <a routerLink="/portal/mi-cuenta" [class.activo]="url().startsWith('/portal/mi-cuenta')" [attr.aria-current]="url().startsWith('/portal/mi-cuenta') ? 'page' : null">Cuenta</a>
        </nav>
      }
    </header>
    <main id="contenido" tabindex="-1"><router-outlet /></main>
    <footer class="pie" [class.pie--nav]="completa()"><dentapp-enlaces-legales /></footer>
  `,
})
export class PortalLayout {
  protected readonly sesion = inject(PortalSesionService);
  private readonly inactividad = inject(PortalInactividadService);
  private readonly avisos = inject(PortalNotificacionesService);
  private readonly dialogo = inject(MatDialog);
  private readonly anunciador = inject(LiveAnnouncer);
  private readonly router = inject(Router);
  private readonly doc = inject(DOCUMENT);

  protected readonly url = toSignal(
    this.router.events.pipe(
      filter((e) => e instanceof NavigationEnd),
      map((e) => e.urlAfterRedirects.split('?')[0]),
    ),
    { initialValue: this.router.url.split('?')[0] },
  );
  /** Sesión completa: navegación y acciones solo cuando no hay contraseña temporal pendiente. */
  protected readonly completa = computed(() => this.sesion.autenticado() && !this.sesion.debeCambiarPassword());
  protected readonly clinica = computed(() => this.sesion.enlaceActivo()?.clinica.nombre ?? null);
  protected readonly telefono = computed(() => (this.sesion.enlaceActivo()?.clinica.telefono ?? '').replace(/[^\d+]/g, '') || null);
  protected readonly noLeidas = this.avisos.noLeidas;
  protected readonly persona = personaDe;
  protected readonly enInformacion = computed(() => INFORMACION.some((r) => this.url().startsWith(r)));

  private aviso: MatDialogRef<PortalInactividadDialogo> | null = null;
  private abriendo = false;

  constructor() {
    effect(() => {
      if (this.inactividad.avisoVisible()) void this.abrirAvisoInactividad();
      else if (this.aviso) {
        this.aviso.close();
        this.aviso = null;
      }
    });
    // Sin sesión no debe quedar ningún diálogo abierto ni nada de la sesión anterior en memoria.
    effect(() => {
      if (!this.sesion.autenticado()) {
        untracked(() => {
          this.dialogo.closeAll();
          this.avisos.limpiar();
        });
      }
    });
    // Sondeo de avisos cada 2 min con la pestaña en primer plano. Falla en silencio (el endpoint es del bloque B5).
    effect((limpiar) => {
      if (!this.completa()) return;
      const sondear = () => {
        if (this.doc.visibilityState === 'visible') this.avisos.refrescar().catch(() => undefined);
      };
      untracked(sondear);
      const reloj = setInterval(sondear, SONDEO_MS);
      limpiar(() => clearInterval(reloj));
    });
    inject(DestroyRef).onDestroy(() => this.dialogo.closeAll());
    // Al cambiar de pantalla el foco va al campo marcado o al h1 (lectores de pantalla).
    let primera = true;
    this.router.events.pipe(takeUntilDestroyed(), filter((e) => e instanceof NavigationEnd)).subscribe(() => {
      const esPrimera = primera;
      primera = false;
      setTimeout(() => {
        const main = this.doc.getElementById('contenido');
        const campo = main?.querySelector<HTMLElement>('[data-autofoco]');
        if (campo) return campo.focus();
        if (esPrimera) return;
        const h1 = main?.querySelector<HTMLElement>('h1');
        if (h1) {
          h1.setAttribute('tabindex', '-1');
          h1.focus();
        }
      });
    });
  }

  protected elegir(enlaceId: string): void {
    this.sesion.elegirEnlace(enlaceId);
    const e = this.sesion.enlaceActivo();
    if (e) void this.anunciador.announce(`Ahora ves la información de ${personaDe(e)} en ${e.clinica.nombre}.`, 'polite');
  }

  protected salir(): void {
    void this.sesion.cerrarSesion();
  }

  private async abrirAvisoInactividad(): Promise<void> {
    if (this.aviso || this.abriendo) return;
    this.abriendo = true;
    try {
      const { PortalInactividadDialogo } = await import('./portal-inactividad-dialogo');
      if (this.inactividad.avisoVisible()) {
        const ref = this.dialogo.open(PortalInactividadDialogo, { disableClose: true, maxWidth: '480px', role: 'alertdialog' });
        this.aviso = ref;
        ref.afterClosed().subscribe(() => (this.aviso = null));
      }
    } finally {
      this.abriendo = false;
    }
  }
}
