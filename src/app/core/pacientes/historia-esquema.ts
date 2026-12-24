import { DatosHistoria } from './pacientes.models';

/**
 * Formulario 1 (historia dental estándar, 6 secciones) como tabla. Replica los límites de
 * `DentApp-BackEnd/src/modules/historia-clinica/historia-v1.ts` (la fuente es el servidor, que aplica lista blanca estricta).
 */
export type Opcion = readonly [valor: string, etiqueta: string];

export type CampoHistoria =
  | { t: 'ant'; ruta: string; etiqueta: string }
  | { t: 'opciones'; ruta: string; etiqueta: string; opciones: readonly Opcion[] }
  | { t: 'texto'; ruta: string; etiqueta: string; max: number; largo?: boolean }
  | { t: 'bool'; ruta: string; etiqueta: string }
  | { t: 'entero'; ruta: string; etiqueta: string; min: number; max: number }
  | { t: 'medicamentos'; ruta: string; etiqueta: string };

export interface SeccionHistoria {
  id: string;
  titulo: string;
  campos: readonly CampoHistoria[];
}

export const SI_NO_NOSABE: readonly Opcion[] = [['SI', 'Sí'], ['NO', 'No'], ['NO_SABE', 'No sabe']];
const SI_NO: readonly Opcion[] = [['SI', 'Sí'], ['NO', 'No']];
const SI_NO_APLICA: readonly Opcion[] = [['SI', 'Sí'], ['NO', 'No'], ['NO_APLICA', 'No aplica']];

const ants = (bloque: string, lista: readonly (readonly [string, string])[]): CampoHistoria[] =>
  lista.map(([k, etiqueta]) => ({ t: 'ant', ruta: `${bloque}.${k}`, etiqueta }));

export const MAX_DETALLE = 300;
export const MAX_MOTIVO = 500;
export const MAX_MEDICAMENTOS = 30;

export const SECCIONES: readonly SeccionHistoria[] = [
  {
    id: 'motivo',
    titulo: 'Motivo de consulta',
    campos: [
      { t: 'texto', ruta: 'motivo.motivoConsulta', etiqueta: 'Motivo de consulta', max: MAX_MOTIVO, largo: true },
      { t: 'texto', ruta: 'motivo.medicoCabecera.nombre', etiqueta: 'Médico de cabecera', max: 120 },
      { t: 'texto', ruta: 'motivo.medicoCabecera.telefono', etiqueta: 'Teléfono del médico de cabecera', max: 20 },
    ],
  },
  {
    id: 'antecedentesMedicos',
    titulo: 'Antecedentes médicos',
    campos: [
      ...ants('antecedentesMedicos', [
        ['hipertension', 'Hipertensión'],
        ['diabetes', 'Diabetes'],
        ['enfermedadCorazon', 'Enfermedad del corazón'],
        ['marcapasosValvula', 'Marcapasos o válvula cardíaca'],
        ['coagulacion', 'Problemas de coagulación'],
        ['respiratoria', 'Enfermedad respiratoria'],
        ['epilepsia', 'Epilepsia'],
        ['higado', 'Enfermedad del hígado'],
        ['rinon', 'Enfermedad del riñón'],
        ['tiroides', 'Tiroides'],
        ['inmunosupresion', 'Inmunosupresión'],
        ['cancer', 'Cáncer'],
        ['osteoporosis', 'Osteoporosis'],
        ['psiquiatricoNeurologico', 'Condición psiquiátrica o neurológica'],
        ['otra', 'Otra enfermedad'],
      ]),
      { t: 'bool', ruta: 'antecedentesMedicos.cancerCabezaCuello', etiqueta: 'Cáncer de cabeza o cuello' },
      { t: 'texto', ruta: 'antecedentesMedicos.cirugiasPrevias', etiqueta: 'Cirugías previas', max: 500, largo: true },
      { t: 'opciones', ruta: 'antecedentesMedicos.embarazo.estado', etiqueta: 'Embarazo', opciones: SI_NO_APLICA },
      { t: 'entero', ruta: 'antecedentesMedicos.embarazo.semanas', etiqueta: 'Semanas de embarazo', min: 1, max: 45 },
      { t: 'opciones', ruta: 'antecedentesMedicos.lactancia.estado', etiqueta: 'Lactancia', opciones: SI_NO_APLICA },
    ],
  },
  {
    id: 'alergias',
    titulo: 'Alergias',
    campos: ants('alergias', [
      ['penicilina', 'Penicilina u otros antibióticos'],
      ['analgesicos', 'Analgésicos'],
      ['anestesiaLocal', 'Anestesia local'],
      ['latex', 'Látex'],
      ['otras', 'Otras alergias'],
    ]),
  },
  {
    id: 'medicamentos',
    titulo: 'Medicamentos',
    campos: [
      { t: 'medicamentos', ruta: 'medicamentos.lista', etiqueta: 'Medicamentos que toma' },
      { t: 'bool', ruta: 'medicamentos.anticoagulantes', etiqueta: 'Anticoagulantes' },
      { t: 'bool', ruta: 'medicamentos.bifosfonatos', etiqueta: 'Bifosfonatos' },
      { t: 'bool', ruta: 'medicamentos.corticoides', etiqueta: 'Corticoides' },
      { t: 'bool', ruta: 'medicamentos.insulina', etiqueta: 'Insulina' },
    ],
  },
  {
    id: 'odontologicos',
    titulo: 'Antecedentes odontológicos',
    campos: [
      ...ants('odontologicos', [
        ['problemasAnestesia', 'Problemas con la anestesia'],
        ['complicacionesExtraccion', 'Complicaciones en extracciones'],
        ['sangradoEncias', 'Sangrado de encías'],
        ['sensibilidad', 'Sensibilidad dental'],
        ['atm', 'Problemas de la articulación (ATM)'],
        ['ortodonciaPrevia', 'Ortodoncia previa'],
        ['protesis', 'Prótesis'],
      ]),
      { t: 'texto', ruta: 'odontologicos.ultimaVisita', etiqueta: 'Última visita al dentista', max: 40 },
    ],
  },
  {
    id: 'habitos',
    titulo: 'Hábitos',
    campos: [
      { t: 'opciones', ruta: 'habitos.tabaco.estado', etiqueta: 'Tabaco', opciones: [['NO', 'No'], ['SI', 'Sí'], ['EXFUMADOR', 'Exfumador']] },
      { t: 'entero', ruta: 'habitos.tabaco.cantidadDia', etiqueta: 'Cigarrillos al día', min: 0, max: 200 },
      { t: 'texto', ruta: 'habitos.alcohol', etiqueta: 'Alcohol', max: 80 },
      ...ants('habitos', [
        ['bruxismo', 'Bruxismo (rechinar los dientes)'],
        ['morderUnasObjetos', 'Muerde uñas u objetos'],
        ['respiracionBucal', 'Respiración bucal'],
        ['succionDedoChupon', 'Succión de dedo o chupón'],
      ]),
      { t: 'entero', ruta: 'habitos.cepilladosDia', etiqueta: 'Cepillados al día', min: 0, max: 10 },
      { t: 'opciones', ruta: 'habitos.hiloDental', etiqueta: 'Usa hilo dental', opciones: SI_NO },
      { t: 'opciones', ruta: 'habitos.azucaresFrecuentes', etiqueta: 'Consume azúcares con frecuencia', opciones: SI_NO },
    ],
  },
];

export const ETIQUETA_OPCION = (opciones: readonly Opcion[], valor: unknown): string => opciones.find(([v]) => v === valor)?.[1] ?? '';

// ---------- Acceso por ruta («bloque.campo.sub») ----------

export function leer(datos: DatosHistoria, ruta: string): unknown {
  let actual: unknown = datos;
  for (const k of ruta.split('.')) {
    if (actual === null || typeof actual !== 'object') return undefined;
    actual = (actual as Record<string, unknown>)[k];
  }
  return actual;
}

/** Copia con el valor escrito en la ruta (no muta el original). `undefined` borra la clave. */
export function escribir(datos: DatosHistoria, ruta: string, valor: unknown): DatosHistoria {
  const copia = structuredClone(datos) as Record<string, unknown>;
  const claves = ruta.split('.');
  let nivel = copia;
  for (const k of claves.slice(0, -1)) {
    const siguiente = nivel[k];
    nivel[k] = siguiente !== null && typeof siguiente === 'object' && !Array.isArray(siguiente) ? siguiente : {};
    nivel = nivel[k] as Record<string, unknown>;
  }
  const ultima = claves[claves.length - 1];
  if (valor === undefined) delete nivel[ultima];
  else nivel[ultima] = valor;
  return copia as DatosHistoria;
}

/**
 * Deja solo lo que el servidor acepta: sin textos vacíos, sin objetos vacíos; un `detalle` huérfano
 * (sin respuesta) se descarta. Todo es opcional: una historia vacía es válida.
 */
export function limpiarDatos(datos: DatosHistoria): DatosHistoria {
  const limpiar = (v: unknown): unknown => {
    if (typeof v === 'string') return v.trim() === '' ? undefined : v.trim();
    if (Array.isArray(v)) {
      const lista = v.map(limpiar).filter((x) => x !== undefined);
      return lista.length ? lista : undefined;
    }
    if (v !== null && typeof v === 'object') {
      const obj = v as Record<string, unknown>;
      const sal: Record<string, unknown> = {};
      for (const [k, x] of Object.entries(obj)) {
        if (k === 'detalle' && obj['respuesta'] === undefined) continue;
        const l = limpiar(x);
        if (l !== undefined) sal[k] = l;
      }
      return Object.keys(sal).length ? sal : undefined;
    }
    return v === null ? undefined : v;
  };
  return (limpiar(datos) as DatosHistoria | undefined) ?? {};
}

// ---------- Alertas ----------

/** Claves de alerta manual permitidas = todos los antecedentes (`bloque.antecedente`), igual que el servidor. */
export const ANTECEDENTES: readonly { clave: string; etiqueta: string }[] = SECCIONES.flatMap((s) =>
  s.campos.filter((c) => c.t === 'ant').map((c) => ({ clave: c.ruta, etiqueta: c.etiqueta })),
);

const ETIQUETA_AUTO: Record<string, string> = {
  ALERGIA_ANTIBIOTICOS: 'Alergia a penicilina o antibióticos',
  ALERGIA_ANALGESICOS: 'Alergia a analgésicos',
  ALERGIA_ANESTESIA: 'Alergia a la anestesia local',
  ALERGIA_LATEX: 'Alergia al látex',
  ALERGIA_OTRA: 'Otra alergia',
  COAGULACION: 'Problemas de coagulación',
  ANTICOAGULANTES: 'Anticoagulantes',
  BIFOSFONATOS: 'Bifosfonatos',
  ENFERMEDAD_CORAZON: 'Enfermedad del corazón',
  MARCAPASOS_VALVULA: 'Marcapasos o válvula cardíaca',
  DIABETES: 'Diabetes',
  EMBARAZO: 'Embarazo',
  EPILEPSIA: 'Epilepsia',
};

/** Clave → texto en español. Una clave desconocida se muestra tal cual (decisión del CTO). */
export function etiquetaAlerta(clave: string): string {
  return ETIQUETA_AUTO[clave] ?? ANTECEDENTES.find((a) => a.clave === clave)?.etiqueta ?? clave;
}

interface Medicamento {
  nombre?: string;
  dosis?: string;
  frecuencia?: string;
}

/** Texto de solo lectura de un campo («Sí — detalle»); vacío si no hay dato. */
export function textoCampo(datos: DatosHistoria, c: CampoHistoria): string {
  const v = leer(datos, c.ruta);
  switch (c.t) {
    case 'ant': {
      const r = leer(datos, `${c.ruta}.respuesta`);
      if (!r) return '';
      const det = leer(datos, `${c.ruta}.detalle`);
      return `${ETIQUETA_OPCION(SI_NO_NOSABE, r)}${typeof det === 'string' && det ? ' — ' + det : ''}`;
    }
    case 'opciones': return v ? ETIQUETA_OPCION(c.opciones, v) : '';
    case 'bool': return v === true ? 'Sí' : '';
    case 'entero': return typeof v === 'number' ? String(v) : '';
    case 'texto': return typeof v === 'string' ? v : '';
    case 'medicamentos':
      return ((v as Medicamento[] | undefined) ?? []).map((m) => [m.nombre, m.dosis, m.frecuencia].filter(Boolean).join(' · ')).filter(Boolean).join('; ');
  }
}
