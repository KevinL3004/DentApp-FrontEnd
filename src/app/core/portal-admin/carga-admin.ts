import { Signal, WritableSignal, signal } from '@angular/core';
import { EstadoCarga } from '../portal/carga';
import { Espera, crearEspera } from '../portal/portal.util';
import { esNoEncontradoAdmin, esperaAdmin429, mensajeAdmin } from './portal-admin-errores';

export interface CargaAdmin<T> {
  readonly estado: Signal<EstadoCarga>;
  readonly datos: WritableSignal<T | null>;
  readonly mensaje: Signal<string>;
  readonly noEncontrado: Signal<boolean>;
  /** Cuenta regresiva del botón «Reintentar» tras un 429. */
  readonly espera: Espera;
  /** `silencioso`: refresca sin volver a «cargando» (tras una acción). Devuelve `true` si cargó. */
  cargar(silencioso?: boolean): Promise<boolean>;
}

/**
 * Lectura de una pantalla de administración: cargando / listo / error con reintento, 429 con espera y respuestas fuera de orden
 * descartadas (solo vale la última petición, también si el contexto cambió entre tanto). Se crea en un contexto de inyección.
 */
export function crearCargaAdmin<T>(pedir: () => Promise<T>): CargaAdmin<T> {
  const estado = signal<EstadoCarga>('cargando');
  const datos = signal<T | null>(null);
  const mensaje = signal('');
  const noEncontrado = signal(false);
  const espera = crearEspera();
  let turno = 0;

  return {
    estado: estado.asReadonly(),
    datos,
    mensaje: mensaje.asReadonly(),
    noEncontrado: noEncontrado.asReadonly(),
    espera,
    async cargar(silencioso = false): Promise<boolean> {
      const mio = ++turno;
      if (!silencioso) {
        estado.set('cargando');
        datos.set(null);
      }
      try {
        const r = await pedir();
        if (mio !== turno) return true;
        datos.set(r);
        noEncontrado.set(false);
        estado.set('listo');
        return true;
      } catch (e) {
        if (mio !== turno) return false;
        if (!silencioso) {
          mensaje.set(mensajeAdmin(e));
          noEncontrado.set(esNoEncontradoAdmin(e));
          const s = esperaAdmin429(e);
          if (s) espera.iniciar(s);
          estado.set('error');
        }
        return false;
      }
    },
  };
}
