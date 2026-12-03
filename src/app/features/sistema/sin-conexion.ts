import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { ActivatedRoute, Router } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { rutaInternaSegura } from '../../core/auth/ruta-segura';
import { State } from '../../shared/state/state';

/** El arranque no pudo confirmar la sesión por un problema de red o del servidor: no es "sin sesión". */
@Component({
  selector: 'dentapp-sin-conexion',
  imports: [State, MatButtonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h1 class="titulo" tabindex="-1">No pudimos abrir tu sesión</h1>
    @if (reintentando()) {
      <dentapp-state kind="loading" message="Comprobando…" />
    } @else {
      <dentapp-state kind="error" [message]="mensaje()">
        <button mat-stroked-button type="button" (click)="reintentar()">Reintentar</button>
      </dentapp-state>
    }
  `,
})
export class SinConexion {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly destino = rutaInternaSegura(inject(ActivatedRoute).snapshot.queryParamMap.get('volver')) ?? '/';
  protected readonly reintentando = signal(false);
  protected readonly mensaje = () => this.auth.errorInicio() ?? 'No hay conexión con el servidor. Revisa tu internet e inténtalo de nuevo.';

  protected async reintentar(): Promise<void> {
    this.reintentando.set(true);
    const estado = await this.auth.iniciar();
    this.reintentando.set(false);
    if (estado === 'ok') await this.router.navigateByUrl(this.destino);
    else if (estado === 'sin-sesion') await this.router.navigate(['/iniciar-sesion']);
  }
}
