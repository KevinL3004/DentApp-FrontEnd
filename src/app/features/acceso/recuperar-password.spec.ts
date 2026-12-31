import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RecuperacionService } from '../../core/auth/recuperacion.service';
import { RecuperarPassword, TEXTO_ENVIADO, TEXTO_ERROR_429, TEXTO_ERROR_ENVIO } from './recuperar-password';

describe('RecuperarPassword', () => {
  const servicio = { solicitar: vi.fn() };

  function crear() {
    TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: RecuperacionService, useValue: servicio }] });
    const f = TestBed.createComponent(RecuperarPassword);
    document.body.appendChild(f.nativeElement);
    f.detectChanges();
    return f;
  }
  afterEach(() => {
    document.querySelectorAll('dentapp-recuperar-password').forEach((n) => n.remove());
    servicio.solicitar.mockReset();
  });
  const el = (f: { nativeElement: HTMLElement }) => f.nativeElement;
  async function enviar(f: ReturnType<typeof crear>, correo: string) {
    const i = el(f).querySelector('input')!;
    i.value = correo;
    i.dispatchEvent(new Event('input'));
    el(f).querySelector('form')!.dispatchEvent(new Event('submit'));
    await f.whenStable();
    f.detectChanges();
  }

  it('tiene h1, campo de correo con autocomplete email y enlace para volver', () => {
    const f = crear();
    expect(el(f).querySelector('h1')?.textContent).toContain('Recuperar contraseña');
    expect(el(f).querySelector('input')!.getAttribute('autocomplete')).toBe('email');
    expect(el(f).querySelector('a[href="/iniciar-sesion"]')).not.toBeNull();
  });

  it('correo vacío o inválido: error en el campo y no llama a la API', async () => {
    const f = crear();
    await enviar(f, 'no-es-correo');
    expect(servicio.solicitar).not.toHaveBeenCalled();
    expect(el(f).textContent).toContain('Escribe un correo válido.');
  });

  it('envía el correo recortado y en minúsculas y muestra siempre el mismo mensaje genérico', async () => {
    servicio.solicitar.mockResolvedValue(undefined);
    const f = crear();
    await enviar(f, '  Ana@Clinica.COM ');
    expect(servicio.solicitar).toHaveBeenCalledWith('ana@clinica.com');
    expect(el(f).textContent).toContain(TEXTO_ENVIADO);
    expect(el(f).textContent).toContain('vence en 30 minutos');
    // El mensaje no repite el correo escrito: no revela nada de la cuenta.
    expect(el(f).textContent).not.toContain('ana@clinica.com');
  });

  it('429 y fallo de red muestran su texto y permiten reintentar sin perder el correo', async () => {
    servicio.solicitar.mockRejectedValueOnce(new HttpErrorResponse({ status: 429 }));
    const f = crear();
    await enviar(f, 'ana@clinica.com');
    expect(el(f).querySelector('[role="alert"]')?.textContent).toContain(TEXTO_ERROR_429);
    servicio.solicitar.mockRejectedValueOnce(new HttpErrorResponse({ status: 0 }));
    await enviar(f, 'ana@clinica.com');
    expect(el(f).querySelector('[role="alert"]')?.textContent).toContain(TEXTO_ERROR_ENVIO);
    expect(el(f).querySelector('input')!.value).toBe('ana@clinica.com');
    expect(el(f).textContent).not.toContain(TEXTO_ENVIADO);
  });
});
