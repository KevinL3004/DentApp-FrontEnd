import { LiveAnnouncer } from '@angular/cdk/a11y';
import { TestBed } from '@angular/core/testing';
import { CLAVE_TEMA, TemaService, leerPreferenciaTema } from './tema.service';

const matchMediaOriginal = window.matchMedia;
function fijarMatchMedia(mq: unknown): void {
  window.matchMedia = (() => mq) as unknown as typeof window.matchMedia;
}

type Escucha = (e: { matches: boolean }) => void;

/** matchMedia simulado: permite cambiar el tema del dispositivo en vivo. */
function simularSistema(oscuro: boolean) {
  const escuchas: Escucha[] = [];
  const mq = {
    matches: oscuro,
    addEventListener: (_: string, fn: Escucha) => escuchas.push(fn),
    removeEventListener: () => undefined,
  };
  // Con ambas APIs (moderna y antigua): CDK BreakpointObserver usa addListener.
  Object.assign(mq, {
    addListener: (fn: Escucha) => escuchas.push(fn),
    removeListener: () => undefined,
  });
  fijarMatchMedia(mq);
  return {
    cambiar(valor: boolean) {
      mq.matches = valor;
      escuchas.forEach((f) => f({ matches: valor }));
    },
  };
}

describe('leerPreferenciaTema', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.restoreAllMocks());

  it('por defecto es «sistema»', () => {
    expect(leerPreferenciaTema()).toBe('sistema');
  });

  it('lee un valor válido y descarta uno inválido', () => {
    localStorage.setItem(CLAVE_TEMA, 'oscuro');
    expect(leerPreferenciaTema()).toBe('oscuro');
    localStorage.setItem(CLAVE_TEMA, '<script>');
    expect(leerPreferenciaTema()).toBe('sistema');
  });

  it('si localStorage lanza, usa «sistema»', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('bloqueado');
    });
    expect(leerPreferenciaTema()).toBe('sistema');
  });
});

describe('TemaService', () => {
  let anuncios: string[];

  function crear() {
    TestBed.resetTestingModule();
    anuncios = [];
    TestBed.configureTestingModule({
      providers: [{ provide: LiveAnnouncer, useValue: { announce: (m: string) => (anuncios.push(m), Promise.resolve()) } }],
    });
    return TestBed.inject(TemaService);
  }

  beforeEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute('data-tema');
    document.head.querySelector('meta[name="theme-color"]')?.remove();
    const meta = document.createElement('meta');
    meta.name = 'theme-color';
    meta.content = '#0b7480';
    document.head.append(meta);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    window.matchMedia = matchMediaOriginal;
  });

  it('arranca en «sistema», sigue al dispositivo y reacciona en vivo', () => {
    const sistema = simularSistema(false);
    const s = crear();
    expect(s.preferencia()).toBe('sistema');
    expect(document.documentElement.getAttribute('data-tema')).toBe('sistema');
    expect(s.efectivo()).toBe('claro');
    sistema.cambiar(true);
    expect(s.efectivo()).toBe('oscuro');
    expect(document.head.querySelector('meta[name="theme-color"]')?.getAttribute('content')).toBe('#0d1b1f');
  });

  it('elegir guarda solo en el dispositivo, aplica data-tema y anuncia', () => {
    simularSistema(false);
    const s = crear();
    s.elegir('oscuro');
    expect(s.preferencia()).toBe('oscuro');
    expect(s.efectivo()).toBe('oscuro');
    expect(localStorage.getItem(CLAVE_TEMA)).toBe('oscuro');
    expect(document.documentElement.getAttribute('data-tema')).toBe('oscuro');
    expect(anuncios).toEqual(['Tema oscuro activado.']);
    s.elegir('claro');
    expect(document.documentElement.getAttribute('data-tema')).toBe('claro');
    expect(document.head.querySelector('meta[name="theme-color"]')?.getAttribute('content')).toBe('#0b7480');
  });

  it('una preferencia guardada manda sobre el dispositivo', () => {
    simularSistema(true);
    localStorage.setItem(CLAVE_TEMA, 'claro');
    const s = crear();
    expect(s.efectivo()).toBe('claro');
  });

  it('ignora valores inválidos y no falla si el almacenamiento está bloqueado', () => {
    simularSistema(false);
    const s = crear();
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('bloqueado');
    });
    s.elegir('oscuro');
    expect(s.preferencia()).toBe('oscuro');
    // @ts-expect-error valor fuera del tipo
    s.elegir('rojo');
    expect(s.preferencia()).toBe('oscuro');
  });

  it('con un matchMedia solo con addListener (API antigua) sigue al dispositivo', () => {
    const escuchas: Escucha[] = [];
    const mq = { matches: false, addListener: (fn: Escucha) => escuchas.push(fn), removeListener: () => undefined };
    fijarMatchMedia(mq);
    const s = crear();
    escuchas.forEach((f) => f({ matches: true }));
    expect(s.efectivo()).toBe('oscuro');
  });

  it('con un matchMedia sin addEventListener ni addListener no lanza', () => {
    fijarMatchMedia({ matches: true });
    const s = crear();
    expect(s.efectivo()).toBe('oscuro');
  });

  it('nunca llama a la red: la preferencia no sale del dispositivo', () => {
    simularSistema(false);
    const fetchEspia = vi.spyOn(globalThis, 'fetch');
    crear().elegir('claro');
    expect(fetchEspia).not.toHaveBeenCalled();
  });
});
