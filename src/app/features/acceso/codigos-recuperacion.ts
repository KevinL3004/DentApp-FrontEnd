import { ChangeDetectionStrategy, Component, HostListener, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { Router } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { Aviso } from '../../shared/aviso/aviso';
import { Icon } from '../../shared/state/icon';
import { fechaCorta } from '../../shared/util/fechas';
import { copiar } from '../../shared/util/portapapeles';

@Component({
  selector: 'dentapp-codigos-recuperacion',
  imports: [MatCardModule, MatButtonModule, MatCheckboxModule, Aviso, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    ol.codigos { list-style: decimal; padding-inline-start: 2rem; margin: 0; display: grid; gap: var(--dentapp-space-2) var(--dentapp-space-6); font-size: 1.125rem; }
    @media (min-width: 768px) { ol.codigos { grid-template-columns: 1fr 1fr; grid-auto-flow: column; grid-template-rows: repeat(5, auto); } }
    .impresion h2 { font-size: 1.25rem; }
    .impresion ol { font-size: 1.125rem; }
  `,
  template: `
    <div class="acceso no-imprimir">
      <p class="acceso__marca" aria-hidden="true">Dent<span>App</span></p>
      <mat-card appearance="outlined" class="acceso__tarjeta acceso__tarjeta--ancha">
        <h1 class="titulo" tabindex="-1">Guarda tus códigos de recuperación</h1>
        <div class="pila">
          <dentapp-aviso kind="warning" rol="note">
            Solo los verás ahora. Si pierdes tu teléfono, cada código te deja entrar una vez. Guárdalos fuera del teléfono,
            por ejemplo impresos, en un lugar seguro. Si sales sin guardarlos, tendrás que pedir que te restablezcan la verificación.
          </dentapp-aviso>
          <ol class="codigos mono" aria-label="Códigos de recuperación">
            @for (c of codigos(); track c) { <li>{{ c }}</li> }
          </ol>
          <div class="fila-acciones">
            <button mat-stroked-button type="button" (click)="copiarTodos()"><dentapp-icon name="content_copy" /> Copiar todos</button>
            <button mat-stroked-button type="button" (click)="imprimir()"><dentapp-icon name="print" /> Imprimir</button>
          </div>
          <p class="texto-suave" role="status">{{ estadoCopia() }}</p>
          <mat-checkbox [checked]="guardados()" (change)="guardados.set($event.checked)">Guardé mis códigos en un lugar seguro</mat-checkbox>
          <button mat-flat-button type="button" [disabled]="!guardados()" (click)="continuar()">Continuar</button>
        </div>
      </mat-card>
    </div>
    <section class="solo-impresion impresion">
      <h2>Códigos de recuperación de DentApp</h2>
      <p>{{ correo() }} · {{ fecha }}</p>
      <ol class="mono">@for (c of codigos(); track c) { <li>{{ c }}</li> }</ol>
      <p>Cada código sirve una sola vez.</p>
    </section>
  `,
})
export class CodigosRecuperacion {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  protected readonly codigos = () => this.auth.codigosPendientes()?.codigos ?? [];
  protected readonly correo = () => this.auth.codigosPendientes()?.correo ?? '';
  protected readonly fecha = fechaCorta(new Date());
  protected readonly guardados = signal(false);
  protected readonly estadoCopia = signal('');

  /** Sin "Omitir": hasta confirmar, el navegador avisa antes de cerrar o recargar. */
  @HostListener('window:beforeunload', ['$event'])
  protected avisarAntesDeSalir(ev: BeforeUnloadEvent): void {
    if (this.auth.codigosPendientes()) ev.preventDefault();
  }

  protected async copiarTodos(): Promise<void> {
    const ok = await copiar(this.codigos().join('\n'));
    this.estadoCopia.set(ok ? 'Códigos copiados. Pégalos solo en un lugar seguro.' : 'No se pudo copiar. Anótalos a mano.');
  }

  protected imprimir(): void {
    window.print();
  }

  protected async continuar(): Promise<void> {
    this.auth.descartarCodigos();
    await this.router.navigateByUrl(this.auth.destinoPostLogin());
  }
}
