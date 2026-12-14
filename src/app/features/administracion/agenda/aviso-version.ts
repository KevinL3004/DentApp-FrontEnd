import { ChangeDetectionStrategy, Component, afterNextRender, output, viewChild } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { Aviso } from '../../../shared/aviso/aviso';
import { TEXTO_CONFLICTO_VERSION } from './textos-agenda';

/** 409 `VERSION_DESACTUALIZADA`: banner con «Cargar los datos nuevos»; el foco va al banner (spec §13.1). */
@Component({
  selector: 'dentapp-aviso-version',
  imports: [Aviso, MatButtonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <dentapp-aviso kind="error" rol="alert">
      {{ texto }}
      <div><button mat-stroked-button type="button" (click)="recargar.emit()">Cargar los datos nuevos</button></div>
    </dentapp-aviso>
  `,
  styles: `:host { display: block; } button { margin-block-start: var(--dentapp-space-2); }`,
})
export class AvisoVersion {
  readonly recargar = output<void>();
  protected readonly texto = TEXTO_CONFLICTO_VERSION;
  private readonly aviso = viewChild.required(Aviso);

  constructor() {
    afterNextRender(() => this.aviso().focus());
  }
}
