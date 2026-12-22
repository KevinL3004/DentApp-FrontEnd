import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatCardModule } from '@angular/material/card';
import { MatRadioModule } from '@angular/material/radio';
import { PreferenciaTema, TemaService } from '../../core/tema/tema.service';

const OPCIONES: { valor: PreferenciaTema; texto: string }[] = [
  { valor: 'sistema', texto: 'Igual que el dispositivo' },
  { valor: 'claro', texto: 'Claro' },
  { valor: 'oscuro', texto: 'Oscuro' },
];

/** Cuenta → Apariencia: tema claro / oscuro / sistema. Cambio inmediato; se guarda solo en este dispositivo. */
@Component({
  selector: 'dentapp-apariencia',
  imports: [MatCardModule, MatRadioModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .tarjeta { padding: var(--dentapp-space-4); }
    mat-radio-group { display: flex; flex-direction: column; }
    @media (min-width: 768px) { .tarjeta { padding: var(--dentapp-space-6); } }
  `,
  template: `
    <div class="pagina--estrecha">
      <h1 class="titulo" tabindex="-1">Apariencia</h1>
      <mat-card appearance="outlined" class="tarjeta">
        <p id="tema-etiqueta" class="subtitulo">Tema</p>
        <mat-radio-group aria-labelledby="tema-etiqueta" [value]="tema.preferencia()" (change)="tema.elegir($event.value)">
          @for (o of opciones; track o.valor) {
            <mat-radio-button [value]="o.valor">{{ o.texto }}</mat-radio-button>
          }
        </mat-radio-group>
        <p class="texto-suave">Se guarda solo en este dispositivo.</p>
      </mat-card>
    </div>
  `,
})
export class Apariencia {
  protected readonly tema = inject(TemaService);
  protected readonly opciones = OPCIONES;
}
