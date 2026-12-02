import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { Subscription } from 'rxjs';
import { AppConfigService } from '../../core/config/app-config.service';
import { HealthService } from '../../core/health/health.service';
import { State, StateKind } from '../../shared/state/state';

type HealthState = 'loading' | 'ok' | 'error' | 'config-error';

@Component({
  selector: 'dentapp-inicio',
  imports: [MatCardModule, MatButtonModule, State],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './inicio.html',
  styleUrl: './inicio.scss',
})
export class Inicio {
  private readonly health = inject(HealthService);
  private readonly config = inject(AppConfigService);
  private readonly destroyRef = inject(DestroyRef);
  private current?: Subscription;

  protected readonly status = signal<HealthState>('loading');
  protected readonly checkedAt = signal<Date | null>(null);

  /** Contenido del único <dentapp-state> (estable entre estados para no perder el foco). */
  protected readonly view = computed<{ kind: StateKind; title?: string; message: string }>(() => {
    switch (this.status()) {
      case 'loading':
        return { kind: 'loading', message: 'Comprobando conexión con el servidor…' };
      case 'ok': {
        const at = this.checkedAt();
        return {
          kind: 'success',
          title: 'Conectado al servidor',
          message: at ? `Última comprobación: ${at.toLocaleTimeString('es-GT')}` : '',
        };
      }
      case 'error':
        return {
          kind: 'error',
          title: 'Sin conexión',
          message: 'No se pudo conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.',
        };
      case 'config-error':
        return {
          kind: 'error',
          title: 'Error de configuración',
          message: 'La aplicación no está configurada correctamente. Contacta al administrador del sistema.',
        };
    }
  });

  constructor() {
    if (this.config.configError()) {
      this.status.set('config-error');
    } else {
      this.check();
    }
  }

  protected retry(): void {
    if (this.status() === 'loading') return; // botón aria-disabled: ignora clics durante la carga
    this.check();
  }

  private check(): void {
    this.current?.unsubscribe();
    this.status.set('loading');
    this.current = this.health
      .check()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        complete: () => {
          this.checkedAt.set(new Date());
          this.status.set('ok');
        },
        error: () => this.status.set('error'),
      });
  }
}
