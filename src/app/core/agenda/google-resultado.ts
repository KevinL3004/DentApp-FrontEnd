export type ResultadoGoogle = 'ok' | 'cancelado' | 'error' | 'permisos_insuficientes';
export type KindResultado = 'success' | 'info' | 'warning' | 'error';

export interface AvisoResultado {
  kind: KindResultado;
  rol: 'status' | 'alert';
  texto: string;
}

const RESULTADOS: readonly ResultadoGoogle[] = ['ok', 'cancelado', 'error', 'permisos_insuficientes'];
/** Lista cerrada de motivos que puede traer `resultado=error` (nunca texto de Google). */
const MOTIVOS = ['GOOGLE_RECHAZO', 'ESTADO_INVALIDO', 'SESION_INVALIDA', 'GOOGLE_NO_RESPONDE', 'SIN_PERMISO_PERMANENTE', 'YA_IMPORTADO'] as const;
type Motivo = (typeof MOTIVOS)[number];

const TEXTO_ERROR = 'No pudimos conectar con Google. Inténtalo de nuevo. Si vuelve a pasar, avisa a quien administra DentApp.';
const POR_MOTIVO: Record<Motivo, string> = {
  GOOGLE_RECHAZO: 'Google no aceptó la conexión. Inténtalo de nuevo. Si vuelve a pasar, avisa a quien administra DentApp.',
  ESTADO_INVALIDO: 'La conexión caducó mientras estabas en Google o se abrió en otro navegador. Inténtalo de nuevo desde aquí.',
  SESION_INVALIDA: 'Tu sesión de DentApp cambió mientras estabas en Google. Inténtalo de nuevo.',
  GOOGLE_NO_RESPONDE: 'Google no respondió. Inténtalo de nuevo en unos minutos.',
  SIN_PERMISO_PERMANENTE: 'Google no dejó un permiso que DentApp pueda usar. Inténtalo de nuevo y deja marcadas todas las casillas.',
  YA_IMPORTADO: 'Esta clínica ya importó sus eventos de Google. La importación se hace una sola vez y no se repite.',
};

/** Lee `?resultado=` y `?motivo=` de la URL de regreso; todo lo que no esté en la lista cerrada se ignora. */
export function leerResultado(resultado: unknown, motivo: unknown, aviso?: unknown): AvisoResultado | null {
  if (typeof resultado !== 'string' || !RESULTADOS.includes(resultado as ResultadoGoogle)) return null;
  switch (resultado as ResultadoGoogle) {
    case 'ok':
      return {
        kind: 'success',
        rol: 'status',
        texto:
          aviso === 'OTRA_CUENTA'
            ? 'Listo. Conectaste una cuenta de Google distinta a la anterior, así que los calendarios elegidos se borraron. Elige de nuevo de qué calendarios importar tus eventos.'
            : 'Listo. DentApp quedó conectado con Google. Ahora elige de qué calendarios importar tus eventos.',
      };
    case 'cancelado':
      return { kind: 'info', rol: 'status', texto: 'No se conectó. Cancelaste el permiso en Google. Puedes intentarlo de nuevo cuando quieras.' };
    case 'permisos_insuficientes':
      return { kind: 'warning', rol: 'alert', texto: 'Google no nos dio todos los permisos. En la pantalla de Google deja marcadas todas las casillas y vuelve a intentarlo.' };
    case 'error':
      return { kind: 'error', rol: 'alert', texto: typeof motivo === 'string' && (MOTIVOS as readonly string[]).includes(motivo) ? POR_MOTIVO[motivo as Motivo] : TEXTO_ERROR };
  }
}
