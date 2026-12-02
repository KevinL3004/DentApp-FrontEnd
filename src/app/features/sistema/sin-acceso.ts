import { ChangeDetectionStrategy, Component } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { RouterLink } from '@angular/router';
import { State } from '../../shared/state/state';

@Component({
  selector: 'dentapp-sin-acceso',
  imports: [State, MatButtonModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h1 class="titulo" tabindex="-1">Sin acceso</h1>
    <dentapp-state kind="error" message="No tienes acceso a esta sección.">
      <a mat-stroked-button routerLink="/">Volver al inicio</a>
    </dentapp-state>
  `,
})
export class SinAcceso {}
