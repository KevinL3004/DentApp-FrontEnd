import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialogModule } from '@angular/material/dialog';
import { AuthService } from '../../core/auth/auth.service';
import { InactividadService } from '../../core/auth/inactividad.service';

@Component({
  selector: 'dentapp-inactividad',
  imports: [MatDialogModule, MatButtonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 mat-dialog-title>Tu sesión está por cerrarse</h2>
    <mat-dialog-content>
      <p>Llevas un rato sin actividad. Por seguridad, cerraremos tu sesión en <strong>{{ texto() }}</strong>.</p>
      <p class="sr-only" role="status">{{ anuncio() }}</p>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button type="button" (click)="cerrar()">Cerrar sesión</button>
      <button mat-flat-button type="button" cdkFocusInitial (click)="seguir()">Seguir conectado</button>
    </mat-dialog-actions>
  `,
})
export class InactividadDialogo {
  private readonly inactividad = inject(InactividadService);
  private readonly auth = inject(AuthService);

  protected readonly texto = () => {
    const s = this.inactividad.segundosRestantes();
    const min = Math.floor(s / 60);
    const seg = s % 60;
    return `${min}:${String(seg).padStart(2, '0')}`;
  };

  /** Solo cambia a 60 s y a 10 s: así el lector de pantalla anuncia dos veces, no cada segundo. */
  protected readonly anuncio = computed(() => {
    const s = this.inactividad.segundosRestantes();
    if (s <= 10) return 'Quedan menos de 10 segundos para cerrar la sesión.';
    if (s <= 60) return 'Queda menos de un minuto para cerrar la sesión.';
    return '';
  });

  protected seguir(): void {
    void this.inactividad.seguirConectado();
  }
  protected cerrar(): void {
    void this.auth.cerrarSesion();
  }
}
