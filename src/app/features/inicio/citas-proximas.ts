import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { ProximaCita } from '../../core/inicio/inicio.models';
import { ESTADO_CITA, hora12 } from '../../core/inicio/inicio.util';
import { Icon } from '../../shared/state/icon';

/** Lista de las próximas citas del día. Sin enlaces: la agenda es de la app móvil y la web no tiene ruta de citas por id. */
@Component({
  selector: 'dentapp-inicio-citas',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './citas-proximas.html',
  styleUrl: './citas-proximas.scss',
})
export class CitasProximas {
  readonly citas = input.required<ProximaCita[]>();
  protected readonly estadoCita = ESTADO_CITA;
  protected readonly hora12 = hora12;
}
