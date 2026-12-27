import { Avisos } from './portal-admin.models';
import { PermisosPortalAdmin, fechaHora12, nombreCompleto } from './portal-admin.util';

export interface ItemAviso {
  clave: string;
  texto: string;
  /** Texto secundario (fecha); nunca datos clínicos. */
  detalle?: string;
  /** Ruta interna a la bandeja o ficha; sin ruta no es un enlace. */
  ruta?: string;
  /** Alerta destacada («Sin atender más de 72 h»): texto + icono, nunca solo color. */
  alerta?: string;
}

export interface SeccionAviso {
  clave: string;
  titulo: string;
  items: ItemAviso[];
}

const TEXTO_CAMBIO = {
  PASSWORD: 'cambió su contraseña',
  IDENTIFICADOR: 'cambió su celular o correo de acceso',
  CUENTA_ELIMINADA: 'eliminó su cuenta del portal',
} as const;

const fichaDe = (id: string, pestana = 'datos') => `/pacientes/${id}/${pestana}`;
const primero = (p: { id: string }[]): string | undefined => p[0]?.id;

/**
 * Agrupa `GET /avisos` para la campana. Las secciones de acceso (borrado, reactivación, cambios de credenciales) son de los
 * gestores; «Accesos fallidos repetidos» y «Actividad inusual» solo del DOCTOR. El filtro por rol es de la interfaz (no se confía en que el API ya filtre).
 * Sin «leído»: cada aviso desaparece cuando se resuelve.
 */
export function seccionesAvisos(a: Avisos, permisos: PermisosPortalAdmin): SeccionAviso[] {
  const out: SeccionAviso[] = [];
  const poner = (clave: string, titulo: string, items: ItemAviso[]) => {
    if (items.length > 0) out.push({ clave, titulo, items });
  };
  poner('solicitudes', 'Solicitudes de cuenta', a.solicitudesPortal.map((s) => ({
    clave: s.id,
    texto: `${nombreCompleto(s)} · ${s.tipo === 'TUTOR' ? 'Tutor' : 'Titular'}`,
    detalle: fechaHora12(s.creadoEn),
    ruta: `/portal-admin/solicitudes/${s.id}`,
    alerta: s.vencida72h ? 'Sin atender más de 72 h' : undefined,
  })));
  poner('comprobantes', 'Comprobantes por validar', a.comprobantesPorValidar.map((c) => ({
    clave: c.id, texto: nombreCompleto(c.paciente), detalle: `Cita ${fechaHora12(c.inicio)}`, ruta: '/portal-admin/comprobantes',
  })));
  poner('citas-sin-pago', 'Citas sin pagar', a.citasSinPago.map((c) => ({
    clave: c.citaId,
    texto: nombreCompleto(c.paciente),
    detalle: `Cita ${fechaHora12(c.inicio)} · ${c.comprobantePendiente ? 'Comprobante por validar' : 'Reserva sin pagar'}`,
    ruta: fichaDe(c.paciente.id, 'citas'),
    alerta: Date.parse(c.inicio) < Date.now() ? 'Sigue apartada y no se cancela sola' : undefined,
  })));
  poner('planes', 'Planes vencidos', a.planesVencidos.map((p) => ({
    clave: p.planId, texto: nombreCompleto(p.paciente), detalle: `Venció el ${fechaHora12(p.vencidoEn).split(',')[0]}`, ruta: fichaDe(p.paciente.id, 'plan'),
  })));
  if (permisos.resolverAccesos) {
    poner('borrado', 'Solicitudes de borrado de cuenta', a.solicitudesBorrado.map((b) => ({
      clave: b.id, texto: 'Pidieron borrar una cuenta del portal', detalle: fechaHora12(b.creadoEn), ruta: '/portal-admin/solicitudes-borrado',
    })));
    poner('reactivar', 'Pacientes que piden reactivar su acceso', a.reactivacionesPendientes.map((r) => ({
      clave: r.enlaceId, texto: nombreCompleto(r.paciente), detalle: `Suspendido el ${fechaHora12(r.suspendidoEn).split(',')[0]}`, ruta: fichaDe(r.paciente.id),
    })));
    poner('credenciales', 'Cambios de acceso', a.cambiosDeCredenciales.map((c, i) => ({
      clave: `${c.tipo}:${c.creadoEn}:${i}`,
      texto: `${c.pacientes.length ? c.pacientes.map(nombreCompleto).join(', ') : 'Una cuenta'} ${TEXTO_CAMBIO[c.tipo] ?? 'cambió su acceso'}`,
      detalle: fechaHora12(c.creadoEn),
      ruta: primero(c.pacientes) ? fichaDe(primero(c.pacientes)!) : undefined,
    })));
  }
  if (permisos.verActividadInusual) {
    poner('fallidos', 'Accesos fallidos repetidos', a.accesosFallidosRepetidos.map((f, i) => ({
      clave: `${f.ultimoEn}:${i}`,
      texto: `${f.pacientes.map(nombreCompleto).join(', ')}: cuenta bloqueada ${f.bloqueos} ${f.bloqueos === 1 ? 'vez' : 'veces'}`,
      detalle: fechaHora12(f.ultimoEn),
      ruta: primero(f.pacientes) ? fichaDe(primero(f.pacientes)!) : undefined,
    })));
    poner('inusual', 'Actividad inusual en accesos del portal', a.actividadInusual.map((x) => ({
      clave: x.usuarioId,
      texto: `${x.nombre}: ${x.eventos} ${x.eventos === 1 ? 'acción frenada' : 'acciones frenadas'} por el límite por hora`,
      detalle: fechaHora12(x.ultimoEn),
      ruta: '/administracion/bitacora',
    })));
  }
  return out;
}

export const totalAvisos = (secciones: SeccionAviso[]): number => secciones.reduce((n, s) => n + s.items.length, 0);

/** Ids de lo nuevo que se anuncia en voz («1 comprobante nuevo»): solicitudes y comprobantes. */
export function idsAnunciables(a: Avisos): { solicitudes: string[]; comprobantes: string[] } {
  return { solicitudes: a.solicitudesPortal.map((s) => s.id), comprobantes: a.comprobantesPorValidar.map((c) => c.id) };
}

export function textoAnuncio(nuevasSolicitudes: number, nuevosComprobantes: number): string {
  const partes: string[] = [];
  if (nuevasSolicitudes > 0) partes.push(`${nuevasSolicitudes} ${nuevasSolicitudes === 1 ? 'solicitud nueva' : 'solicitudes nuevas'}`);
  if (nuevosComprobantes > 0) partes.push(`${nuevosComprobantes} ${nuevosComprobantes === 1 ? 'comprobante nuevo' : 'comprobantes nuevos'}`);
  return partes.join(' y ');
}
