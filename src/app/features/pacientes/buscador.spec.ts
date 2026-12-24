import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { PacientesService } from '../../core/pacientes/pacientes.service';
import { errorHttp } from '../../../testing/expediente';
import { BuscadorPacientes } from './buscador';

describe('BuscadorPacientes', () => {
  const servicio = { buscar: vi.fn() };
  const esperar = () => new Promise((r) => setTimeout(r, 400));

  async function escribir(texto: string) {
    TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: PacientesService, useValue: servicio }] });
    const f = TestBed.createComponent(BuscadorPacientes);
    document.body.appendChild(f.nativeElement);
    f.detectChanges();
    const input = f.nativeElement.querySelector('input') as HTMLInputElement;
    input.value = texto;
    input.dispatchEvent(new Event('input'));
    await esperar();
    await f.whenStable();
    f.detectChanges();
    return f.nativeElement as HTMLElement;
  }
  afterEach(() => {
    document.querySelectorAll('dentapp-buscador-pacientes').forEach((n) => n.remove());
    servicio.buscar.mockReset();
  });

  it('con menos de 3 caracteres no consulta al API', async () => {
    const el = await escribir('an');
    expect(servicio.buscar).not.toHaveBeenCalled();
    expect(el.textContent).toContain('Escribe al menos 3 letras');
  });

  it('lista resultados con teléfono parcial y enlace al expediente', async () => {
    servicio.buscar.mockResolvedValue([{ id: 'p1', nombres: 'Ana', apellidos: 'Pérez', telefonoParcial: '****1234', proximaCita: null }]);
    const el = await escribir('ana');
    expect(servicio.buscar).toHaveBeenCalledWith('ana');
    expect(el.textContent).toContain('Ana Pérez');
    expect(el.textContent).toContain('****1234');
    expect(el.querySelector('a')!.getAttribute('href')).toBe('/pacientes/p1');
    expect(el.textContent).toContain('1 resultado');
  });

  it('vacío y error con Reintentar', async () => {
    servicio.buscar.mockResolvedValue([]);
    expect((await escribir('zzz')).textContent).toContain('No encontramos pacientes');
    document.querySelectorAll('dentapp-buscador-pacientes').forEach((n) => n.remove());
    TestBed.resetTestingModule();
    servicio.buscar.mockRejectedValue(errorHttp(500));
    const el = await escribir('zzz');
    expect(el.textContent).toContain('No se pudo cargar. Intenta de nuevo.');
    expect(el.textContent).toContain('Reintentar');
  });

  it('el texto buscado no se guarda en la URL ni en storage', async () => {
    servicio.buscar.mockResolvedValue([]);
    localStorage.clear();
    await escribir('secreto');
    expect(location.href).not.toContain('secreto');
    expect(JSON.stringify({ ...localStorage })).not.toContain('secreto');
    expect(JSON.stringify({ ...sessionStorage })).not.toContain('secreto');
  });
});
