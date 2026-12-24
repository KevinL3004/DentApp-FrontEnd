import { ChangeDetectionStrategy, Component } from '@angular/core';
import { State } from '../../shared/state/state';

/** Pestañas de otro bloque (plan de tratamiento y estado de cuenta): ruta lista, contenido pendiente. */
@Component({
  selector: 'dentapp-proximamente',
  imports: [State],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 class="subtitulo" tabindex="-1">Próximamente</h2>
    <dentapp-state kind="empty" message="Esta sección estará disponible pronto." />
  `,
})
export class Proximamente {}
