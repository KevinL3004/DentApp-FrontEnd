import { nombreDispositivo } from './dispositivo-nombre';

describe('nombreDispositivo', () => {
  it('resume el User-Agent a navegador y sistema', () => {
    expect(nombreDispositivo('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36')).toBe('Chrome en macOS');
    expect(nombreDispositivo('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0 Safari/537.36 Edg/126.0')).toBe('Edge en Windows');
    expect(nombreDispositivo('Mozilla/5.0 (X11; Linux x86_64; rv:127.0) Gecko/20100101 Firefox/127.0')).toBe('Firefox en Linux');
    expect(nombreDispositivo('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile Safari/604.1')).toBe('Safari en iOS');
  });
  it('sin dato reconocible, texto neutro', () => {
    expect(nombreDispositivo(null)).toBe('Dispositivo sin nombre');
    expect(nombreDispositivo('')).toBe('Dispositivo sin nombre');
    expect(nombreDispositivo('curl/8')).toBe('Dispositivo sin nombre');
  });
});
