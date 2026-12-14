import { ChangeDetectionStrategy, ChangeDetectorRef, Component, effect, inject, input, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { Icon } from '../state/icon';

let siguiente = 0;

/**
 * Campo de formulario con etiqueta visible, error textual y, si es contraseña, mostrar/ocultar.
 * `errores` mapea la clave del validador a su texto; un error `api` (string) se muestra tal cual.
 * El estado del control (tocado, errores) no es una señal: se escucha `control.events` para repintar.
 */
@Component({
  selector: 'dentapp-campo',
  imports: [ReactiveFormsModule, MatFormFieldModule, MatInputModule, MatButtonModule, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <mat-form-field appearance="outline" class="campo">
      <mat-label>{{ etiqueta() }}</mat-label>
      <input
        matInput
        [id]="id"
        [type]="visible() ? 'text' : tipo()"
        [formControl]="control()"
        [attr.autocomplete]="autocomplete()"
        [attr.inputmode]="inputmode()"
        [attr.maxlength]="maxlength()"
        [attr.pattern]="patron()"
        [attr.autocapitalize]="autocapitalize()"
        [attr.data-autofoco]="autofoco() ? '' : null"
        [class.mono]="mono()"
        [readonly]="soloLectura()"
        spellcheck="false"
      />
      @if (tipo() === 'password') {
        <button
          matSuffix
          mat-icon-button
          type="button"
          [attr.aria-label]="visible() ? 'Ocultar contraseña' : 'Mostrar contraseña'"
          [attr.aria-pressed]="visible()"
          (click)="visible.set(!visible())"
        >
          <dentapp-icon [name]="visible() ? 'visibility_off' : 'visibility'" />
        </button>
      }
      @if (ayuda()) {
        <mat-hint>{{ ayuda() }}</mat-hint>
      }
      <!-- El contador es visual (aria-hidden): anunciarlo en cada tecla sería ruido; al llegar al tope se avisa una vez con texto. -->
      @if (contador() && maxlength()) {
        <mat-hint align="end" aria-hidden="true">{{ largo() }}/{{ maxlength() }}</mat-hint>
      }
      @if (contador() && maxlength() && largo() >= maxlength()!) {
        <mat-hint class="sr-only">Máximo {{ maxlength() }} caracteres.</mat-hint>
      }
      <mat-error>{{ mensaje() }}</mat-error>
    </mat-form-field>
  `,
  styles: `
    :host { display: block; }
    .campo { inline-size: 100%; }
    .mono { font-family: ui-monospace, Menlo, Consolas, monospace; letter-spacing: 0.08em; }
  `,
})
export class Campo {
  readonly control = input.required<FormControl<string>>();
  readonly etiqueta = input.required<string>();
  readonly tipo = input<'text' | 'email' | 'password' | 'date'>('text');
  readonly autocomplete = input<string | null>('off');
  readonly inputmode = input<string | null>(null);
  readonly maxlength = input<number | null>(null);
  /** Muestra «n/máximo» bajo el campo: el atributo `maxlength` corta lo escrito sin avisar. */
  readonly contador = input(false);
  readonly autocapitalize = input<string | null>(null);
  readonly patron = input<string | null>(null);
  readonly ayuda = input<string | null>(null);
  readonly errores = input<Record<string, string>>({});
  readonly autofoco = input(false);
  readonly mono = input(false);
  readonly soloLectura = input(false);

  private readonly cdr = inject(ChangeDetectorRef);
  protected readonly visible = signal(false);
  protected readonly id = `dentapp-campo-${siguiente++}`;

  constructor() {
    effect((limpiar) => {
      const sub = this.control().events.subscribe(() => this.cdr.markForCheck());
      limpiar(() => sub.unsubscribe());
    });
  }

  protected largo(): number {
    return this.control().value?.length ?? 0;
  }

  protected mensaje(): string {
    const errs = this.control().errors;
    if (!errs) return '';
    const api = errs['api'];
    if (typeof api === 'string') return api;
    for (const clave of Object.keys(errs)) {
      const texto = this.errores()[clave];
      if (texto) return texto;
    }
    return 'Revisa este campo.';
  }
}
