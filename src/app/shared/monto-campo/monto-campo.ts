import { ChangeDetectionStrategy, ChangeDetectorRef, Component, effect, inject, input } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { normalizarMonto } from '../util/moneda';

/**
 * Campo de dinero: prefijo «Q», teclado decimal, sin `type=number` (sin rueda ni flotantes) y 2 decimales al salir.
 * El valor del control es el texto («200.00»); el error lo pone quien valida con `control.setErrors({ api: texto })`.
 */
@Component({
  selector: 'dentapp-monto-campo',
  imports: [ReactiveFormsModule, MatFormFieldModule, MatInputModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <mat-form-field appearance="outline" class="campo">
      <mat-label>{{ etiqueta() }} (Q)</mat-label>
      <span matTextPrefix>Q&nbsp;</span>
      <input
        matInput
        type="text"
        inputmode="decimal"
        autocomplete="off"
        spellcheck="false"
        class="cifras"
        [formControl]="control()"
        [readonly]="soloLectura()"
        [attr.aria-required]="requerido() ? 'true' : null"
        (blur)="formatear()"
      />
      @if (ayuda()) {
        <mat-hint>{{ ayuda() }}</mat-hint>
      }
      <mat-error>{{ mensaje() }}</mat-error>
    </mat-form-field>
  `,
  styles: `
    :host { display: block; }
    .campo { inline-size: 100%; }
    .cifras { font-variant-numeric: tabular-nums; text-align: end; }
  `,
})
export class MontoCampo {
  readonly control = input.required<FormControl<string>>();
  readonly etiqueta = input.required<string>();
  readonly ayuda = input<string | null>(null);
  readonly soloLectura = input(false);
  readonly requerido = input(false);

  private readonly cdr = inject(ChangeDetectorRef);

  constructor() {
    effect((limpiar) => {
      const sub = this.control().events.subscribe(() => this.cdr.markForCheck());
      limpiar(() => sub.unsubscribe());
    });
  }

  protected formatear(): void {
    if (this.soloLectura()) return;
    const c = this.control();
    const n = normalizarMonto(c.value);
    if (n !== c.value) c.setValue(n);
  }

  protected mensaje(): string {
    const api = this.control().errors?.['api'];
    return typeof api === 'string' ? api : 'Revisa este campo.';
  }
}
