import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { PRIVACIDAD_VERSION, TERMINOS_VERSION } from '../../core/portal/portal.constantes';
import { PENDIENTE } from './texto-legal';
import { PaginaLegal } from './pagina-legal';

describe('PaginaLegal', () => {
  let http: HttpTestingController;
  let fixture: ComponentFixture<PaginaLegal>;
  const html = () => fixture.nativeElement as HTMLElement;
  const texto = () => html().textContent ?? '';

  function abrir(documento: 'privacidad' | 'terminos') {
    TestBed.configureTestingModule({
      imports: [PaginaLegal],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting(), { provide: ActivatedRoute, useValue: { snapshot: { data: { documento } } } }],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(PaginaLegal);
    fixture.detectChanges();
  }
  const responder = async (url: string, cuerpo: string) => {
    http.expectOne(url).flush(cuerpo);
    await fixture.whenStable();
    fixture.detectChanges();
  };

  afterEach(() => http.verify());

  it('muestra «Cargando…» y luego el texto, con título, versión de privacidad y encabezados', async () => {
    abrir('privacidad');
    expect(texto()).toContain('Cargando');
    await responder('/legal/privacidad.md', '# Qué datos recogemos\n\nNombre y teléfono.\n\n- uno\n- dos');
    expect(html().querySelector('h1')!.textContent).toContain('Aviso de privacidad');
    expect(texto()).toContain(`Versión ${PRIVACIDAD_VERSION}`);
    expect(html().querySelector('h2')!.textContent).toContain('Qué datos recogemos');
    expect(texto()).toContain('Nombre y teléfono.');
    expect(html().querySelectorAll('li')).toHaveLength(2);
    expect(texto()).not.toContain('Cargando');
  });

  it('los términos piden su archivo y muestran la versión de términos', async () => {
    abrir('terminos');
    await responder('/legal/terminos.md', 'Texto de los términos.');
    expect(html().querySelector('h1')!.textContent).toContain('Términos de uso');
    expect(texto()).toContain(`Versión ${TERMINOS_VERSION}`);
    expect(texto()).toContain('Texto de los términos.');
  });

  it('con el marcador PENDIENTE muestra «Documento en preparación» y no pinta el comentario', async () => {
    abrir('privacidad');
    await responder('/legal/privacidad.md', `${PENDIENTE}\n\nDocumento en preparación.`);
    expect(texto()).toContain('Documento en preparación');
    expect(texto()).not.toContain('PENDIENTE');
  });

  it('error de carga: mensaje con Reintentar, y al reintentar vuelve a pedir el archivo', async () => {
    abrir('privacidad');
    http.expectOne('/legal/privacidad.md').flush('x', { status: 500, statusText: 'Error' });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(texto()).toContain('No pudimos cargar este documento');
    const boton = [...html().querySelectorAll('button')].find((b) => b.textContent?.includes('Reintentar'))!;
    boton.click();
    fixture.detectChanges();
    await responder('/legal/privacidad.md', 'Ya cargó.');
    expect(texto()).toContain('Ya cargó.');
    expect(texto()).not.toContain('No pudimos cargar');
  });

  it('si el servidor devuelve index.html en lugar del texto (archivo ausente) lo trata como error', async () => {
    abrir('terminos');
    await responder('/legal/terminos.md', '<!doctype html><html><body><app-root></app-root></body></html>');
    expect(texto()).toContain('No pudimos cargar este documento');
    expect(texto()).not.toContain('app-root');
  });

  it('una respuesta vacía también es error (no se publica una página en blanco)', async () => {
    abrir('terminos');
    await responder('/legal/terminos.md', '  \n ');
    expect(texto()).toContain('No pudimos cargar este documento');
  });

  it('el HTML del archivo se muestra como texto, nunca como elementos', async () => {
    abrir('privacidad');
    await responder('/legal/privacidad.md', 'Hola <img src=x onerror=alert(1)> <b>negrita</b>');
    expect(html().querySelector('img')).toBeNull();
    expect(html().querySelector('b')).toBeNull();
    expect(texto()).toContain('<b>negrita</b>');
  });

  it('un documento desconocido en la ruta muestra el error y no pide ni muestra ningún otro texto', () => {
    TestBed.configureTestingModule({
      imports: [PaginaLegal],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting(), { provide: ActivatedRoute, useValue: { snapshot: { data: { documento: 'otro' } } } }],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(PaginaLegal);
    fixture.detectChanges();
    http.expectNone(() => true);
    expect(texto()).toContain('No pudimos cargar este documento');
    expect(texto()).not.toContain('Aviso de privacidad');
    expect(texto()).not.toContain('Versión');
    expect([...html().querySelectorAll('button')].some((b) => b.textContent?.includes('Reintentar'))).toBe(false);
  });

  it('enlaza al otro documento en una pestaña nueva con noopener noreferrer', async () => {
    abrir('privacidad');
    await responder('/legal/privacidad.md', 'Texto.');
    const a = html().querySelector<HTMLAnchorElement>('a[href="/legal/terminos"]')!;
    expect(a).not.toBeNull();
    expect(a.target).toBe('_blank');
    expect(a.rel).toBe('noopener noreferrer');
    const e = html().querySelector<HTMLAnchorElement>('a[href="/legal/eliminar-cuenta"]')!;
    expect(e.target).toBe('_blank');
    expect(e.rel).toBe('noopener noreferrer');
  });
});

describe('rutas legales', () => {
  it('son públicas: sin guardas y con el documento en `data`', async () => {
    const { routes } = await import('../../app.routes');
    const priv = routes.find((r) => r.path === 'legal/privacidad')!;
    const term = routes.find((r) => r.path === 'legal/terminos')!;
    expect(priv.canActivate).toBeUndefined();
    expect(term.canActivate).toBeUndefined();
    expect(priv.data).toEqual({ documento: 'privacidad' });
    expect(term.data).toEqual({ documento: 'terminos' });
    expect(routes.find((r) => r.path === 'legal/eliminar-cuenta')!.canActivate).toBeUndefined();
  });
});
