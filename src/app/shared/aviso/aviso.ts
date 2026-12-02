import { ChangeDetectionStrategy, Component, ElementRef, inject, input } from '@angular/core';
import { Icon, IconName } from '../state/icon';

export type AvisoKind = 'info' | 'error' | 'warning' | 'success';
const ICONO: Record<AvisoKind, IconName> = { info: 'info', error: 'error', warning: 'warning', success: 'check_circle' };

/** Banner con icono + texto (el estado nunca se indica solo con color). */
@Component({
  selector: 'dentapp-aviso',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class]': "'aviso aviso--' + kind()", '[attr.role]': 'rol()', tabindex: '-1' },
  template: `<dentapp-icon [name]="icono()" /><div class="aviso__texto"><ng-content /></div>`,
  styles: `
    :host { display: flex; gap: var(--dentapp-space-3); align-items: flex-start; padding: var(--dentapp-space-3) var(--dentapp-space-4);
      border-radius: var(--dentapp-radius-md); border: 1px solid; box-sizing: border-box; }
    :host(.aviso--info) { background: var(--dentapp-primary-container); border-color: var(--dentapp-primary); color: var(--dentapp-ink); }
    :host(.aviso--error) { background: var(--dentapp-error-bg); border-color: var(--dentapp-error); color: var(--dentapp-ink); }
    :host(.aviso--warning) { background: var(--dentapp-warning-bg); border-color: var(--dentapp-warning); color: var(--dentapp-ink); }
    :host(.aviso--success) { background: var(--dentapp-success-bg); border-color: var(--dentapp-success); color: var(--dentapp-ink); }
    :host(.aviso--info) dentapp-icon { color: var(--dentapp-primary); }
    :host(.aviso--error) dentapp-icon { color: var(--dentapp-error); }
    :host(.aviso--warning) dentapp-icon { color: var(--dentapp-warning); }
    :host(.aviso--success) dentapp-icon { color: var(--dentapp-success); }
    .aviso__texto { flex: 1; min-inline-size: 0; overflow-wrap: anywhere; }
  `,
})
export class Aviso {
  readonly kind = input<AvisoKind>('info');
  /** alert para errores, status para confirmaciones, note para avisos fijos. */
  readonly rol = input<'alert' | 'status' | 'note'>('status');
  protected icono = () => ICONO[this.kind()];
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  focus(): void {
    this.host.nativeElement.focus();
  }
}
