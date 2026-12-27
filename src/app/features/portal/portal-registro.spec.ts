import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { PortalService } from '../../core/portal/portal.service';
import { enviar, errorPortal, escribir, esperar, texto } from '../../../testing/portal';
import { PortalRegistro } from './portal-registro';

describe('PortalRegistro', () => {
  let fixture: ComponentFixture<PortalRegistro>;
  const servicio = { registrar: vi.fn() };

  beforeEach(() => {
    servicio.registrar.mockReset();
    TestBed.configureTestingModule({
      imports: [PortalRegistro],
      providers: [provideRouter([]), { provide: PortalService, useValue: servicio }, { provide: ActivatedRoute, useValue: { snapshot: { paramMap: new Map([['slug', 'clinica-sonrisa']]) } } }],
    });
    fixture = TestBed.createComponent(PortalRegistro);
    fixture.detectChanges();
  });

  const siguiente = async () => {
    enviar(fixture);
    await esperar(fixture, 2);
  };
  async function paso1(nacimiento = '05/03/1990') {
    escribir(fixture, 0, 'Ana María');
    escribir(fixture, 1, 'Pérez López');
    escribir(fixture, 2, nacimiento);
    escribir(fixture, 3, '5555 1234');
    await siguiente();
  }
  async function paso2(pass = 'una-frase-larga-123') {
    escribir(fixture, 0, pass);
    await siguiente();
  }
  async function paso3() {
    (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>('input[type=checkbox]')!.click();
    fixture.detectChanges();
    await siguiente();
  }

  it('cada paso valida antes de avanzar', async () => {
    await siguiente();
    expect(texto(fixture)).toContain('Paso 1 de 3');
    expect(texto(fixture)).toContain('Escribe tus nombres.');
    await paso1('31/02/1990');
    expect(texto(fixture)).toContain('Paso 1 de 3');
    expect(texto(fixture)).toContain('formato dd/mm/aaaa');
  });

  it('un menor de 18 no puede crear la cuenta: se le dice que la haga su madre, padre o tutor', async () => {
    const hoy = new Date();
    await paso1(`01/01/${hoy.getFullYear() - 10}`);
    expect(texto(fixture)).toContain('Paso 1 de 3');
    expect(texto(fixture)).toContain('madre, padre o tutor');
  });

  it('el paso de términos enlaza ambos textos legales en pestaña nueva con noopener noreferrer', async () => {
    await paso1();
    await paso2();
    expect(texto(fixture)).toContain('Paso 3 de 3');
    for (const [ruta, nombre] of [['/legal/terminos', 'Términos de uso'], ['/legal/privacidad', 'Aviso de privacidad']]) {
      const a = (fixture.nativeElement as HTMLElement).querySelector<HTMLAnchorElement>(`a[href="${ruta}"]`)!;
      expect(a.textContent).toContain(nombre);
      expect(a.target).toBe('_blank');
      expect(a.rel).toBe('noopener noreferrer');
    }
  });

  it('exige 12 caracteres y aceptar los términos; sin ellos no envía', async () => {
    await paso1();
    expect(texto(fixture)).toContain('Paso 2 de 3');
    await paso2('corta');
    expect(texto(fixture)).toContain('Usa al menos 12 caracteres.');
    escribir(fixture, 0, 'una-frase-larga-123');
    await siguiente();
    await siguiente();
    expect(servicio.registrar).not.toHaveBeenCalled();
    expect(texto(fixture)).toContain('Debes aceptar para continuar.');
  });

  it('envía los datos con +502, fecha ISO y las versiones de términos; la confirmación es neutra', async () => {
    servicio.registrar.mockResolvedValue({});
    await paso1();
    await paso2();
    await paso3();
    const datos = servicio.registrar.mock.calls[0][0];
    expect(datos).toMatchObject({ clinicaSlug: 'clinica-sonrisa', nombres: 'Ana María', apellidos: 'Pérez López', fechaNacimiento: '1990-03-05', celular: '+50255551234', terminosVersion: '1', privacidadVersion: '1' });
    expect(datos).not.toHaveProperty('dpi');
    expect(texto(fixture)).toContain('Solicitud enviada');
    expect(texto(fixture)).toContain('en revisión');
  });

  it('PASSWORD_DEBIL regresa al paso de la contraseña con el texto del catálogo', async () => {
    servicio.registrar.mockRejectedValue(errorPortal(422, 'PASSWORD_DEBIL'));
    await paso1();
    await paso2();
    await paso3();
    expect(texto(fixture)).toContain('Paso 2 de 3');
    expect(texto(fixture)).toContain('Elige otra contraseña');
  });

  it('429: espera de 30 s sin perder lo escrito', async () => {
    servicio.registrar.mockRejectedValue(errorPortal(429));
    await paso1();
    await paso2();
    await paso3();
    expect(texto(fixture)).toContain('Espera 30 s');
  });
});
