import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { permisosPortalAdmin } from '../../core/portal-admin/portal-admin.util';

/** Marco de la administración del portal: navegación entre bandejas y configuración. Cada pantalla trae su propio `h1`. */
@Component({
  selector: 'dentapp-portal-admin-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host { display: block; max-inline-size: 960px; }
    nav { display: flex; flex-wrap: wrap; gap: var(--dentapp-space-1) var(--dentapp-space-4); margin-block-end: var(--dentapp-space-4); border-block-end: 1px solid var(--dentapp-divider); }
    nav a { display: inline-flex; align-items: center; min-block-size: 44px; padding-inline: var(--dentapp-space-1); color: var(--dentapp-ink-muted); text-decoration: none; border-block-end: 3px solid transparent; }
    nav a.activo { color: var(--dentapp-primary); border-block-end-color: var(--dentapp-primary); font-weight: 500; }
    nav a:focus-visible { outline: 3px solid var(--dentapp-focus); outline-offset: 2px; }
  `,
  template: `
    <nav aria-label="Portal de pacientes">
      @for (e of enlaces(); track e.ruta) {
        <a [routerLink]="e.ruta" routerLinkActive="activo" ariaCurrentWhenActive="page">{{ e.texto }}</a>
      }
    </nav>
    <router-outlet />
  `,
})
export class PortalAdminShell {
  private readonly auth = inject(AuthService);
  protected readonly enlaces = computed(() => {
    const p = permisosPortalAdmin(this.auth.usuario()?.rol);
    return [
      { ruta: 'solicitudes', texto: 'Solicitudes de cuenta' },
      { ruta: 'comprobantes', texto: 'Pagos por validar' },
      ...(p.resolverAccesos ? [{ ruta: 'solicitudes-borrado', texto: 'Borrado de cuentas' }] : []),
      ...(p.configurar ? [{ ruta: 'configuracion', texto: 'Configuración del portal' }] : []),
    ];
  });
}
