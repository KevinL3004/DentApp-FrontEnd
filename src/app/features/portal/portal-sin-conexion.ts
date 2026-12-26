import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { Router } from '@angular/router';
import { TEXTO_SIN_RED } from '../../core/portal/portal-errores';
import { State } from '../../shared/state/state';

/** Red caída o servidor con error al restaurar la sesión: no se manda al login (la sesión puede seguir vigente). */
@Component({
  selector: 'dentapp-portal-sin-conexion',
  imports: [State, MatButtonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h1 class="titulo" tabindex="-1">Sin conexión</h1>
    <dentapp-state kind="error" [message]="texto"><button mat-stroked-button type="button" (click)="reintentar()">Reintentar</button></dentapp-state>
  `,
})
export class PortalSinConexion {
  private readonly router = inject(Router);
  protected readonly texto = TEXTO_SIN_RED;
  protected reintentar(): void {
    void this.router.navigate(['/portal']);
  }
}
