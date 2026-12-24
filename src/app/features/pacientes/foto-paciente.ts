import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { iniciales } from '../../core/pacientes/expediente.util';
import { PacientesService } from '../../core/pacientes/pacientes.service';

/**
 * Avatar del paciente: foto (descargada en memoria, nunca guardada) o iniciales sobre `surface-alt`.
 * Con foto lleva `alt="Foto de {nombre}"`; las iniciales son decorativas (`aria-hidden`).
 */
@Component({
  selector: 'dentapp-foto-paciente',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[style.--tam]': 'tam() + "px"' },
  styles: `
    :host { display: inline-flex; flex: none; inline-size: var(--tam); block-size: var(--tam); }
    img, .iniciales { inline-size: 100%; block-size: 100%; border-radius: 50%; }
    img { object-fit: cover; border: 1px solid var(--dentapp-divider); }
    .iniciales { display: inline-flex; align-items: center; justify-content: center; background: var(--dentapp-surface-alt); color: var(--dentapp-ink);
      font-weight: 500; font-size: calc(var(--tam) * 0.38); border: 1px solid var(--dentapp-divider); box-sizing: border-box; }
  `,
  template: `
    @if (url()) {
      <img [src]="url()" [alt]="'Foto de ' + nombre()" />
    } @else {
      <span class="iniciales" aria-hidden="true">{{ letras() }}</span>
    }
  `,
})
export class FotoPaciente {
  private readonly servicio = inject(PacientesService);
  readonly archivoId = input<string | null>(null);
  readonly nombres = input('');
  readonly apellidos = input('');
  readonly tam = input(40);
  /** Cambia cuando se sube una foto nueva sin cambiar el id (por si el API lo reutiliza). */
  readonly version = input(0);

  protected readonly url = signal<string | null>(null);
  protected readonly letras = computed(() => iniciales(this.nombres(), this.apellidos()));
  protected readonly nombre = computed(() => `${this.nombres()} ${this.apellidos()}`.trim());
  private pedido = 0;

  constructor() {
    effect(() => {
      const id = this.archivoId();
      this.version();
      const n = ++this.pedido;
      this.url.set(null);
      if (!id) return;
      this.servicio
        .imagen(id)
        .then((u) => {
          if (n === this.pedido) this.url.set(u);
        })
        .catch(() => {
          // Sin foto disponible: quedan las iniciales (la pantalla no depende de la imagen).
        });
    });
  }
}
