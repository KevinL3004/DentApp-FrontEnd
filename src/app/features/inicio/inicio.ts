import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { AuthService } from '../../core/auth/auth.service';
import { AppConfigService } from '../../core/config/app-config.service';
import { leerError } from '../../core/http/api-error';
import { ResumenInicio } from '../../core/inicio/inicio.models';
import { InicioService } from '../../core/inicio/inicio.service';
import {
  barrasSemana,
  fechaLarga,
  montoQuetzales,
  resumenSemana,
  textoCitas,
  textoSaludo,
} from '../../core/inicio/inicio.util';
import { Aviso } from '../../shared/aviso/aviso';
import { Icon } from '../../shared/state/icon';
import { State } from '../../shared/state/state';
import { CitasProximas } from './citas-proximas';
import { FilaPendiente, Pendientes } from './pendientes';
import { SemanaGrafico } from './semana-grafico';
import { soloHora } from '../../shared/util/fechas';

type Carga = 'cargando' | 'listo' | 'error';

export const TEXTO_ERROR_RESUMEN = 'Revisa tu conexión e inténtalo de nuevo.';
export const TEXTO_ERROR_429 = 'Hiciste muchas consultas seguidas. Espera un momento e inténtalo de nuevo.';
export const TEXTO_ERROR_CONFIG = 'La aplicación no está configurada correctamente. Contacta al administrador del sistema.';

/**
 * Inicio del personal: bienvenida y resumen de la clínica (`GET /inicio/resumen`). Un bloque que el API no envía (`finanzas`
 * para la ASISTENTE) no se dibuja: la interfaz no decide permisos. Un contador de turno descarta respuestas fuera de orden.
 */
@Component({
  selector: 'dentapp-inicio',
  imports: [MatCardModule, MatButtonModule, RouterLink, State, Aviso, Icon, SemanaGrafico, CitasProximas, Pendientes],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './inicio.html',
  styleUrl: './inicio.scss',
})
export class Inicio {
  private readonly servicio = inject(InicioService);
  private readonly auth = inject(AuthService);
  private readonly config = inject(AppConfigService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly estadoHost = viewChild(State);
  private readonly titulo = viewChild<ElementRef<HTMLElement>>('titulo');

  protected readonly carga = signal<Carga>('cargando');
  protected readonly datos = signal<ResumenInicio | null>(null);
  protected readonly mensajeError = signal(TEXTO_ERROR_RESUMEN);
  protected readonly configError = this.config.configError();
  /** Un refresco que falla conserva los datos anteriores y lo avisa. */
  protected readonly falloRefresco = signal(false);
  protected readonly actualizando = signal(false);
  private readonly ahora = signal(new Date());

  private turno = 0;

  protected readonly saludo = computed(() => textoSaludo(this.ahora(), this.datos()?.usuario.nombre ?? this.auth.usuario()?.nombre));
  protected readonly subtitulo = computed(() => {
    const d = this.datos();
    return d ? `${d.clinica.nombre} · ${fechaLarga(d.hoy.fecha)}` : '';
  });
  protected readonly actualizadoA = computed(() => {
    const d = this.datos();
    return d ? soloHora(d.generadoEn) : '';
  });

  protected readonly filas = computed<FilaPendiente[]>(() => {
    const p = this.datos()?.pendientes;
    if (!p) return [];
    return [
      { clave: 'comprobantes', texto: 'Comprobantes por revisar', total: p.comprobantesPorRevisar, ruta: '/portal-admin/comprobantes' },
      { clave: 'solicitudes', texto: 'Solicitudes de acceso al portal', total: p.solicitudesAccesoPortal, ruta: '/portal-admin/solicitudes' },
      { clave: 'citas', texto: 'Citas por aceptar', total: p.citasPorAceptar, nota: 'Se aceptan en la app móvil.' },
    ];
  });

  protected readonly finanzas = computed(() => {
    const f = this.datos()?.finanzas;
    return f
      ? [
          { clave: 'hoy', etiqueta: 'Cobrado hoy', valor: montoQuetzales(f.cobradoHoy) },
          { clave: 'mes', etiqueta: 'Cobrado este mes', valor: montoQuetzales(f.cobradoMes) },
          { clave: 'saldo', etiqueta: 'Saldo pendiente total', valor: montoQuetzales(f.saldoPendienteTotal) },
        ]
      : null;
  });

  protected readonly semana = computed(() => {
    const d = this.datos();
    if (!d) return null;
    const s = barrasSemana(d.semana, d.hoy.fecha);
    return { ...s, resumen: resumenSemana(s.barras) };
  });

  protected readonly textoCitas = textoCitas;

  constructor() {
    if (this.configError) {
      this.carga.set('error');
      this.mensajeError.set(TEXTO_ERROR_CONFIG);
    } else {
      void this.cargar();
    }
    this.destroyRef.onDestroy(() => this.turno++);
  }

  protected reintentar(): void {
    if (this.carga() === 'cargando') return;
    // El botón desaparece al cargar: el foco pasa al estado (sigue montado) y, si carga, al saludo.
    this.estadoHost()?.focus();
    void this.cargar().then(() => {
      if (this.carga() === 'listo') this.titulo()?.nativeElement.focus();
      else this.estadoHost()?.focus();
    });
  }

  protected actualizar(): void {
    if (this.carga() === 'cargando' || this.actualizando() || this.configError) return;
    void this.cargar();
  }

  private async cargar(): Promise<void> {
    const mio = ++this.turno;
    const conDatos = this.datos() !== null;
    if (conDatos) this.actualizando.set(true);
    else this.carga.set('cargando');
    this.falloRefresco.set(false);
    try {
      const r = await this.servicio.resumen();
      if (mio !== this.turno) return;
      this.datos.set(r);
      this.ahora.set(new Date());
      this.carga.set('listo');
    } catch (e) {
      if (mio !== this.turno) return;
      const err = leerError(e);
      if (err.status === 403) {
        void this.router.navigateByUrl('/sin-acceso');
        return;
      }
      if (conDatos) {
        this.falloRefresco.set(true);
      } else {
        this.mensajeError.set(err.status === 429 ? TEXTO_ERROR_429 : TEXTO_ERROR_RESUMEN);
        this.carga.set('error');
      }
    } finally {
      if (mio === this.turno) this.actualizando.set(false);
    }
  }
}
