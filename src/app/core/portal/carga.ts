import { Signal, WritableSignal, signal } from '@angular/core';
import { esNoEncontrado, esperaTras429, mensajePortal } from './portal-errores';
import { Espera, crearEspera } from './portal.util';

export type EstadoCarga = 'cargando' | 'listo' | 'error';

export interface Carga<T> {
  readonly estado: Signal<EstadoCarga>;
  readonly datos: WritableSignal<T | null>;
  readonly mensaje: Signal<string>;
  /** El servidor respondió 404 (uniforme: ni existe, ni es tuyo, ni está activo). */
  readonly noEncontrado: Signal<boolean>;
  /** Cuenta regresiva del botón «Reintentar» tras un 429. */
  readonly espera: Espera;
  /** `silencioso`: refresca sin volver a «cargando» (tras una acción). Devuelve `true` si cargó. */
  cargar(silencioso?: boolean): Promise<boolean>;
}

/**
 * Patrón de lectura de las pantallas del portal: cargando / listo / error con reintento, 429 con espera y respuestas fuera de
 * orden descartadas (si el paciente cambia de clínica o reintenta, solo vale la última petición). Se crea en un contexto de inyección.
 */
export function crearCarga<T>(pedir: () => Promise<T>): Carga<T> {
  const estado = signal<EstadoCarga>('cargando');
  const datos = signal<T | null>(null);
  const mensaje = signal('');
  const noEncontrado = signal(false);
  const espera = crearEspera();
  let n = 0;

  return {
    estado: estado.asReadonly(),
    datos,
    mensaje: mensaje.asReadonly(),
    noEncontrado: noEncontrado.asReadonly(),
    espera,
    async cargar(silencioso = false): Promise<boolean> {
      const mio = ++n;
      if (!silencioso) {
        estado.set('cargando');
        datos.set(null);
      }
      try {
        const r = await pedir();
        if (mio !== n) return true;
        datos.set(r);
        noEncontrado.set(false);
        estado.set('listo');
        return true;
      } catch (e) {
        if (mio !== n) return false;
        if (!silencioso) {
          mensaje.set(mensajePortal(e));
          noEncontrado.set(esNoEncontrado(e));
          const s = esperaTras429(e);
          if (s) espera.iniciar(s);
          estado.set('error');
        }
        return false;
      }
    },
  };
}
