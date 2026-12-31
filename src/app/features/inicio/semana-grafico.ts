import { ChangeDetectionStrategy, Component, input, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { BarraSemana } from '../../core/inicio/inicio.util';

/**
 * Gráfico de barras de la semana en HTML/CSS (sin librerías). Accesible: la figura es `role="img"` con el resumen y la misma
 * información va en una tabla (oculta a la vista, o visible con «Ver como tabla»).
 */
@Component({
  selector: 'dentapp-inicio-semana',
  imports: [MatButtonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './semana-grafico.html',
  styleUrl: './semana-grafico.scss',
})
export class SemanaGrafico {
  readonly barras = input.required<BarraSemana[]>();
  readonly resumen = input.required<string>();
  readonly vacia = input(false);
  protected readonly verTabla = signal(false);
}
