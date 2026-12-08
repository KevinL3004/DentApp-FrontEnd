import { Intencion } from './intencion';

const UUID4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

describe('Intencion (idempotencia: opId e id viven con la pantalla)', () => {
  it('genera UUID v4 al primer uso', () => {
    const i = new Intencion().para('a');
    expect(i.opId).toMatch(UUID4);
    expect(i.id).toMatch(UUID4);
    expect(i.opId).not.toBe(i.id);
  });

  it('reutiliza opId e id mientras el contenido no cambie (reintento tras timeout o error de red)', () => {
    const n = new Intencion();
    const a = n.para('contenido');
    expect(n.para('contenido')).toEqual(a);
  });

  it('renueva ambos si el contenido cambia (edición)', () => {
    const n = new Intencion();
    const a = { ...n.para('uno') };
    const b = n.para('dos');
    expect(b.opId).not.toBe(a.opId);
    expect(b.id).not.toBe(a.id);
  });

  it('renueva tras un éxito, aunque el contenido sea idéntico', () => {
    const n = new Intencion();
    const a = { ...n.para('x') };
    n.concluir();
    expect(n.para('x').opId).not.toBe(a.opId);
  });
});
