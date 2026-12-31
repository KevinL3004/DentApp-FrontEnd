import { BreakpointObserver } from '@angular/cdk/layout';
import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { MatMenuModule } from '@angular/material/menu';
import { MatToolbarModule } from '@angular/material/toolbar';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { AuthService } from './core/auth/auth.service';
import { enlacePortalAdmin, enlacesMenu } from './core/navegacion';
import { InactividadService } from './core/auth/inactividad.service';
import { TemaService } from './core/tema/tema.service';
import { Campana } from './features/portal-admin/campana';
import type { InactividadDialogo } from './shared/dialogos/inactividad';
import { Icon } from './shared/state/icon';
import { State } from './shared/state/state';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, MatToolbarModule, MatButtonModule, MatMenuModule, Icon, State, Campana],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  protected readonly auth = inject(AuthService);
  private readonly inactividad = inject(InactividadService);
  private readonly dialogo = inject(MatDialog);
  private readonly router = inject(Router);
  private readonly doc = inject(DOCUMENT);
  /** Menú completo en la barra solo cuando cabe (DOCTOR tiene 7 enlaces); por debajo, menú colapsado. */
  protected readonly ancho = toSignal(inject(BreakpointObserver).observe('(min-width: 1200px)').pipe(map((r) => r.matches)), { initialValue: true });

  /** El portal del paciente (`/portal/*`, `/p/*`) tiene su propia sesión y su propio encabezado: aquí no se muestra nada del personal. */
  private readonly urlActual = toSignal(
    this.router.events.pipe(
      filter((e) => e instanceof NavigationEnd),
      map((e) => e.urlAfterRedirects),
    ),
    { initialValue: this.doc.location?.pathname ?? '/' },
  );
  protected readonly esPortal = computed(() => /^\/(portal|p)(\/|\?|#|$)/.test(this.urlActual()));
  /** Textos legales y recuperación de contraseña son públicos y no pasan por ninguna guarda que restaure la sesión: no deben esperar su «Cargando…» (`auth.cargando()` seguiría en true). */
  protected readonly esPublicaSinSesion = computed(() => /^\/(legal|recuperar-password|restablecer-password)(\/|\?|#|$)/.test(this.urlActual()));

  /** El menú aparece solo con sesión completa (sin códigos pendientes ni cambio de contraseña obligatorio). */
  protected readonly mostrarMenu = computed(() => {
    const u = this.auth.usuario();
    return !!u && this.auth.autenticado() && !u.debeCambiarPassword && !this.auth.codigosPendientes();
  });

  protected readonly enlaces = computed(() => [...enlacesMenu(this.auth.usuario()?.rol), ...enlacePortalAdmin(this.auth.usuario()?.rol)]);

  private avisoInactividad: MatDialogRef<InactividadDialogo> | null = null;
  private abriendoAviso = false;

  constructor() {
    // Se crea al arrancar para que el tema valga también en login/MFA.
    inject(TemaService);
    effect(() => {
      if (this.inactividad.avisoVisible()) {
        void this.abrirAvisoInactividad();
      } else if (this.avisoInactividad) {
        this.avisoInactividad.close();
        this.avisoInactividad = null;
      }
    });

    // Sin usuario no debe quedar ningún diálogo abierto (contraseña temporal, confirmaciones…).
    effect(() => {
      if (!this.auth.usuario()) this.dialogo.closeAll();
    });

    // Al cambiar de pantalla el foco va al campo marcado o al h1 (lectores de pantalla); en la carga inicial solo a campos marcados.
    let primera = true;
    this.router.events.pipe(filter((e) => e instanceof NavigationEnd)).subscribe(() => {
      const esPrimera = primera;
      primera = false;
      setTimeout(() => this.enfocarContenido(esPrimera));
    });
  }

  /** El diálogo se carga en diferido: no pesa en el bundle inicial. */
  private async abrirAvisoInactividad(): Promise<void> {
    if (this.avisoInactividad || this.abriendoAviso) return;
    this.abriendoAviso = true;
    try {
      const { InactividadDialogo } = await import('./shared/dialogos/inactividad');
      if (this.inactividad.avisoVisible()) {
        const ref = this.dialogo.open(InactividadDialogo, { disableClose: true, maxWidth: '480px' });
        this.avisoInactividad = ref;
        ref.afterClosed().subscribe(() => (this.avisoInactividad = null));
      }
    } finally {
      this.abriendoAviso = false;
    }
  }

  private enfocarContenido(soloCampo: boolean): void {
    const main = this.doc.getElementById('contenido');
    const campo = main?.querySelector<HTMLElement>('[data-autofoco]');
    if (campo) return campo.focus();
    if (soloCampo) return;
    const h1 = main?.querySelector<HTMLElement>('h1');
    if (h1) {
      h1.setAttribute('tabindex', '-1');
      h1.focus();
    }
  }

  protected cerrarSesion(): void {
    void this.auth.cerrarSesion();
  }
}
