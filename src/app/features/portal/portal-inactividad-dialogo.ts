import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialogModule } from '@angular/material/dialog';
import { PortalInactividadService } from '../../core/portal/portal-inactividad.service';
import { PortalSesionService } from '../../core/portal/portal-sesion.service';

/** Aviso de inactividad del portal (`role=alertdialog`): relleno «Seguir», texto «Cerrar sesión». */
@Component({
  selector: 'dentapp-portal-inactividad',
  imports: [MatDialogModule, MatButtonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 mat-dialog-title>Tu sesión va a cerrarse por inactividad</h2>
    <mat-dialog-content>
      <p>¿Seguir aquí? Por seguridad, cerraremos tu sesión en <strong>{{ texto() }}</strong>.</p>
      <p class="sr-only" role="status">{{ anuncio() }}</p>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button type="button" (click)="cerrar()">Cerrar sesión</button>
      <button mat-flat-button type="button" cdkFocusInitial (click)="seguir()">Seguir</button>
    </mat-dialog-actions>
  `,
})
export class PortalInactividadDialogo {
  private readonly inactividad = inject(PortalInactividadService);
  private readonly sesion = inject(PortalSesionService);

  protected readonly texto = computed(() => {
    const s = this.inactividad.segundosRestantes();
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  });
  /** Solo cambia a 60 s y a 10 s: el lector de pantalla anuncia dos veces, no cada segundo. */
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
    void this.sesion.cerrarSesion();
  }
}
