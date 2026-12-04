import { ChangeDetectionStrategy, Component, ElementRef, afterNextRender, inject, signal, viewChild } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { Aviso } from '../aviso/aviso';
import { Icon } from '../state/icon';
import { fechaHora } from '../util/fechas';
import { copiar } from '../util/portapapeles';

export interface DatosPasswordTemporal {
  nombre: string;
  password: string;
  venceEn?: string | null;
}

/** Muestra la contraseña temporal una sola vez; no se cierra hasta marcar que ya se copió o entregó (UX-7). */
@Component({
  selector: 'dentapp-password-temporal',
  imports: [MatDialogModule, MatButtonModule, MatCheckboxModule, Aviso, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 mat-dialog-title tabindex="-1" #titulo>Contraseña temporal para {{ datos.nombre }}</h2>
    <mat-dialog-content>
      <p>Entrégala a {{ datos.nombre }} en persona o por llamada. No la pegues en chats ni correos.</p>
      <div class="secreto" role="group" aria-label="Contraseña temporal">
        <span class="secreto__valor mono">@for (b of bloques; track $index) {<span class="bloque">{{ b }}</span>}</span>
        <button mat-stroked-button type="button" (click)="copiarClave()"><dentapp-icon name="content_copy" /> Copiar</button>
      </div>
      <p class="nota">Distingue mayúsculas y minúsculas.</p>
      <p class="sr-only" role="status">{{ anuncio() }}</p>
      @if (copiaFallida()) { <p class="nota">No se pudo copiar. Anótala a mano.</p> }
      <p>
        @if (datos.venceEn) {
          Vence el {{ vence }}. Después tendrás que asignar otra.
        } @else {
          Vence pronto. Si no se usa a tiempo, tendrás que asignar otra.
        }
        {{ datos.nombre }} deberá cambiarla al entrar y configurar su verificación en dos pasos.
      </p>
      <dentapp-aviso kind="warning" rol="note">Se muestra solo esta vez. Al cerrar esta ventana no podrás verla de nuevo.</dentapp-aviso>
      <mat-checkbox [checked]="listo()" (change)="listo.set($event.checked)">Ya la copié o la entregué</mat-checkbox>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-flat-button type="button" [mat-dialog-close]="true" [disabled]="!listo()">Listo</button>
    </mat-dialog-actions>
  `,
  styles: `
    .secreto { display: flex; flex-wrap: wrap; gap: var(--dentapp-space-3); align-items: center; padding: var(--dentapp-space-3); background: var(--dentapp-bg);
      border: 1px solid var(--dentapp-border); border-radius: var(--dentapp-radius-md); }
    .secreto__valor { font-size: 1.25rem; letter-spacing: 0.05em; overflow-wrap: anywhere; }
    .bloque { display: inline-block; margin-inline-end: 0.6em; }
    .nota { color: var(--dentapp-ink-muted); font-size: 0.875rem; margin-block: var(--dentapp-space-1) var(--dentapp-space-3); }
    dentapp-aviso { margin-block: var(--dentapp-space-3); }
  `,
})
export class PasswordTemporalDialogo {
  protected readonly datos = inject<DatosPasswordTemporal>(MAT_DIALOG_DATA);
  private readonly titulo = viewChild.required<ElementRef<HTMLElement>>('titulo');
  protected readonly listo = signal(false);
  protected readonly anuncio = signal('');
  protected readonly copiaFallida = signal(false);

  /** Bloques de 4 separados por margen CSS, no por guiones ni espacios reales: seleccionar y copiar no los incluye. */
  protected readonly bloques = this.datos.password.match(/.{1,4}/g) ?? [];
  protected readonly vence = this.datos.venceEn ? this.formatearVence(this.datos.venceEn) : '';

  constructor() {
    afterNextRender(() => this.titulo().nativeElement.focus());
  }

  private formatearVence(iso: string): string {
    const [fecha, hora] = fechaHora(iso).split(' ');
    return `${fecha} a las ${hora}`;
  }

  protected async copiarClave(): Promise<void> {
    const ok = await copiar(this.datos.password);
    this.copiaFallida.set(!ok);
    this.anuncio.set(ok ? 'Contraseña copiada' : '');
  }
}
