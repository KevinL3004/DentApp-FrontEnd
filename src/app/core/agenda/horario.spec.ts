import { DiaHorario } from './agenda.models';
import { DiaEditable, TEXTO_HORARIO, aApi, aEditable, abrirDia, copiarLunes, validarHorario } from './horario';

/** Horario provisional de la clínica: L–V 8:00–17:00 con pausa 12:00–13:00; sábado y domingo cerrados. */
const provisional: DiaHorario[] = [
  ...[1, 2, 3, 4, 5].map((dia) => ({ dia, abierto: true, apertura: 480, cierre: 1020, pausaInicio: 720, pausaFin: 780 })),
  { dia: 6, abierto: false },
  { dia: 7, abierto: false },
];

describe('horario semanal', () => {
  it('pasa del API al editor y de vuelta sin perder datos', () => {
    const e = aEditable(provisional);
    expect(e).toHaveLength(7);
    expect(e[0]).toEqual({ dia: 1, abierto: true, apertura: 480, cierre: 1020, conPausa: true, pausaInicio: 720, pausaFin: 780 });
    expect(e[5]).toMatchObject({ dia: 6, abierto: false, apertura: null, conPausa: false });
    expect(aApi(e)).toEqual(provisional);
  });

  it('completa con días cerrados los que falten y respeta el orden', () => {
    const e = aEditable([{ dia: 3, abierto: true, apertura: 540, cierre: 600 }]);
    expect(e.map((d) => d.dia)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(e[2]).toMatchObject({ abierto: true, conPausa: false });
    expect(e[0].abierto).toBe(false);
  });

  it('un día sin pausa marcada no manda pausa; cerrado no manda horas', () => {
    const e = aEditable(provisional);
    e[1] = { ...e[1], conPausa: false };
    const api = aApi(e);
    expect(api[1]).toEqual({ dia: 2, abierto: true, apertura: 480, cierre: 1020 });
    expect(api[6]).toEqual({ dia: 7, abierto: false });
  });

  it('copiar lunes: solo los demás días abiertos; los cerrados siguen cerrados', () => {
    const base = aEditable(provisional);
    base[0] = { ...base[0], apertura: 540, cierre: 960, conPausa: false, pausaInicio: null, pausaFin: null };
    const r = copiarLunes(base);
    expect(r[1]).toMatchObject({ dia: 2, apertura: 540, cierre: 960, conPausa: false });
    expect(r[4]).toMatchObject({ dia: 5, apertura: 540, cierre: 960 });
    expect(r[5].abierto).toBe(false);
    expect(r[6].abierto).toBe(false);
    expect(copiarLunes(aEditable([{ dia: 1, abierto: false }]))).toHaveLength(7);
  });

  it('abrir un día cerrado usa 8:00 a. m.–5:00 p. m., o el horario del lunes si ya existe', () => {
    const sinLunes = abrirDia(aEditable([]), 2);
    expect(sinLunes[2]).toMatchObject({ dia: 3, abierto: true, apertura: 480, cierre: 1020, conPausa: false });
    const conLunes = abrirDia(aEditable(provisional), 5);
    expect(conLunes[5]).toMatchObject({ dia: 6, abierto: true, apertura: 480, cierre: 1020, conPausa: true, pausaInicio: 720 });
  });
});

describe('validarHorario (AG-76)', () => {
  const dia = (extra: Partial<DiaEditable>): DiaEditable[] => {
    const d = aEditable(provisional);
    d[0] = { ...d[0], ...extra };
    return d;
  };

  it('el horario provisional es válido', () => {
    const r = validarHorario(aEditable(provisional));
    expect(r.diasConError).toBe(0);
    expect(r.todosCerrados).toBe(false);
  });

  it('abierto sin apertura o cierre', () => {
    expect(validarHorario(dia({ apertura: null })).errores[1]).toEqual({ apertura: TEXTO_HORARIO.elegirApertura });
    expect(validarHorario(dia({ cierre: null })).errores[1]).toEqual({ cierre: TEXTO_HORARIO.elegirCierre });
  });

  it('apertura >= cierre', () => {
    expect(validarHorario(dia({ apertura: 1020, cierre: 1020 })).errores[1]?.cierre).toBe(TEXTO_HORARIO.aperturaAntes);
    expect(validarHorario(dia({ apertura: 1080, cierre: 600, conPausa: false })).errores[1]?.cierre).toBe(TEXTO_HORARIO.aperturaAntes);
  });

  it('pausa: sin horas, invertida y fuera del horario', () => {
    expect(validarHorario(dia({ pausaInicio: null })).errores[1]?.pausa).toBe(TEXTO_HORARIO.elegirPausa);
    expect(validarHorario(dia({ pausaInicio: 780, pausaFin: 720 })).errores[1]?.pausa).toBe(TEXTO_HORARIO.pausaOrden);
    expect(validarHorario(dia({ pausaInicio: 780, pausaFin: 780 })).errores[1]?.pausa).toBe(TEXTO_HORARIO.pausaOrden);
    // pausa que empieza justo a la apertura o termina justo al cierre: el diseño exige desigualdad estricta
    expect(validarHorario(dia({ pausaInicio: 480, pausaFin: 540 })).errores[1]?.pausa).toBe(TEXTO_HORARIO.pausaDentro);
    expect(validarHorario(dia({ pausaInicio: 960, pausaFin: 1020 })).errores[1]?.pausa).toBe(TEXTO_HORARIO.pausaDentro);
    expect(validarHorario(dia({ pausaInicio: 900, pausaFin: 1080 })).errores[1]?.pausa).toBe(TEXTO_HORARIO.pausaDentro);
    expect(validarHorario(dia({ pausaInicio: 481, pausaFin: 1019 })).diasConError).toBe(0);
  });

  it('cuenta los días con error y no valida los días cerrados', () => {
    const d = aEditable(provisional);
    d[0] = { ...d[0], apertura: null };
    d[1] = { ...d[1], cierre: null };
    d[5] = { ...d[5], abierto: false, apertura: 900, cierre: 100 };
    expect(validarHorario(d).diasConError).toBe(2);
  });

  it('todos cerrados es una advertencia, no un error', () => {
    const r = validarHorario(aEditable([]));
    expect(r.todosCerrados).toBe(true);
    expect(r.diasConError).toBe(0);
  });
});
