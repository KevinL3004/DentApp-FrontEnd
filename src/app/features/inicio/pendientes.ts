import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Icon } from '../../shared/state/icon';

export interface FilaPendiente {
  clave: string;
  texto: string;
  total: number;
  /** Sin ruta web (se gestiona en la app móvil) la fila no es un enlace. */
  ruta?: string;
  nota?: string;
}

/** Filas de «Pendientes por atender»: enlace real si hay pantalla web; 0 = «Al día» (sigue siendo enlace). */
@Component({
  selector: 'dentapp-inicio-pendientes',
  imports: [RouterLink, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './pendientes.html',
  styleUrl: './pendientes.scss',
})
export class Pendientes {
  readonly filas = input.required<FilaPendiente[]>();
}
