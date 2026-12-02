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
import { InactividadService } from './core/auth/inactividad.service';
import { InactividadDialogo } from './shared/dialogos/inactividad';
import { Icon } from './shared/state/icon';
import { State } from './shared/state/state';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, MatToolbarModule, MatButtonModule, MatMenuModule, Icon, State],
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
  protected readonly ancho = toSignal(inject(BreakpointObserver).observe('(min-width: 768px)').pipe(map((r) => r.matches)), { initialValue: true });

  /** El menú aparece solo con sesión completa (sin códigos pendientes ni cambio de contraseña obligatorio). */
  protected readonly mostrarMenu = computed(() => {
    const u = this.auth.usuario();
    return !!u && this.auth.autenticado() && !u.debeCambiarPassword && !this.auth.codigosPendientes();
  });

  protected readonly enlaces = computed(() => {
    const rol = this.auth.usuario()?.rol;
    const lista = [{ ruta: '/', texto: 'Inicio', exacto: true }];
    if (rol === 'DOCTOR' || rol === 'ASISTENTE_ENCARGADA') lista.push({ ruta: '/administracion/usuarios', texto: 'Usuarios', exacto: false });
    if (rol === 'DOCTOR') lista.push({ ruta: '/administracion/bitacora', texto: 'Bitácora', exacto: false });
    return lista;
  });

  private avisoInactividad: MatDialogRef<InactividadDialogo> | null = null;

  constructor() {
    effect(() => {
      if (this.inactividad.avisoVisible()) {
        this.avisoInactividad ??= this.dialogo.open(InactividadDialogo, { disableClose: true, maxWidth: '480px' });
      } else if (this.avisoInactividad) {
        this.avisoInactividad.close();
        this.avisoInactividad = null;
      }
    });

    // Al cambiar de pantalla el foco va al campo marcado o al h1 (lectores de pantalla); en la carga inicial solo a campos marcados.
    let primera = true;
    this.router.events.pipe(filter((e) => e instanceof NavigationEnd)).subscribe(() => {
      const esPrimera = primera;
      primera = false;
      setTimeout(() => this.enfocarContenido(esPrimera));
    });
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
