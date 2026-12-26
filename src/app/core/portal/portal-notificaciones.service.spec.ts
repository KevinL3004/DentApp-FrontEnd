import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AppConfigService } from '../config/app-config.service';
import { PortalNotificacionesService, textoNotificacion } from './portal-notificaciones.service';

const API = 'http://localhost:3001/api/v1';

describe('PortalNotificacionesService (B5, con respuestas simuladas)', () => {
  let s: PortalNotificacionesService;
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), { provide: AppConfigService, useValue: { apiUrl: () => API } }] });
    s = TestBed.inject(PortalNotificacionesService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('refrescar llena la lista y cuenta las no leídas', async () => {
    const p = s.refrescar();
    http.expectOne(`${API}/portal/notificaciones`).flush([
      { id: 'n1', tipo: 'CITA_CONFIRMADA', creadoEn: '2026-12-25T10:00:00Z', leidaEn: null },
      { id: 'n2', tipo: 'PASSWORD_CAMBIADA', creadoEn: '2026-12-24T10:00:00Z', leidaEn: '2026-12-24T11:00:00Z' },
    ]);
    await p;
    expect(s.lista()).toHaveLength(2);
    expect(s.noLeidas()).toBe(1);
  });

  it('un fallo (por ejemplo 404 porque B5 aún no existe) lanza para que el sondeo lo silencie y la lista no cambia', async () => {
    const p = s.refrescar();
    http.expectOne(`${API}/portal/notificaciones`).flush({}, { status: 404, statusText: 'x' });
    await expect(p).rejects.toBeTruthy();
    expect(s.lista()).toEqual([]);
  });

  it('marcarLeidas envía los ids; sin ids no llama', async () => {
    await s.marcarLeidas([]);
    const p = s.marcarLeidas(['n1']);
    const r = http.expectOne(`${API}/portal/notificaciones/leidas`);
    expect(r.request.body).toEqual({ ids: ['n1'] });
    r.flush(null);
    await p;
    s.marcarLeidasLocal(['n1']);
  });

  it('limpiar vacía la lista', async () => {
    const p = s.refrescar();
    http.expectOne(`${API}/portal/notificaciones`).flush([{ id: 'n1', tipo: 'X', creadoEn: '2026-12-25T10:00:00Z' }]);
    await p;
    s.limpiar();
    expect(s.lista()).toEqual([]);
  });

  it('texto fijo por tipo y texto neutro para un tipo desconocido', () => {
    expect(textoNotificacion('CITA_CONFIRMADA')).toBe('Tu cita fue confirmada.');
    expect(textoNotificacion('TIPO_NUEVO')).toBe('Tienes un aviso nuevo.');
  });

  it('una respuesta que llega después de limpiar (cierre de sesión) no vuelve a llenar la lista', async () => {
    const p = s.refrescar();
    s.limpiar();
    http.expectOne(`${API}/portal/notificaciones`).flush([{ id: 'n1', tipo: 'CITA_CONFIRMADA', creadoEn: '2026-12-25T10:00:00Z', leidaEn: null }]);
    await p;
    expect(s.lista()).toEqual([]);
    expect(s.noLeidas()).toBe(0);
  });
});
