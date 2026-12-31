import { ChangeDetectionStrategy, Component, model } from '@angular/core';
import { MatCheckboxModule } from '@angular/material/checkbox';

/** «Confiar en este dispositivo 90 días»: marcada por defecto (decisión de Kevin); en equipos compartidos se desmarca. */
@Component({
  selector: 'dentapp-recordar-dispositivo',
  imports: [MatCheckboxModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host { display: block; }
    .ayuda { margin: 0; padding-inline-start: var(--dentapp-space-2); color: var(--dentapp-ink-muted); font-size: 0.875rem; line-height: 1.25rem; }
  `,
  template: `
    <mat-checkbox [checked]="marcada()" (change)="marcada.set($event.checked)" aria-describedby="recordar-ayuda">
      Confiar en este dispositivo durante 90 días
    </mat-checkbox>
    <p id="recordar-ayuda" class="ayuda">No la marques en computadoras compartidas. Puedes quitarlo en Mis sesiones.</p>
  `,
})
export class RecordarDispositivo {
  readonly marcada = model(true);
}
