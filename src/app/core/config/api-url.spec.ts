import { resolveApiUrl } from './api-url';

describe('resolveApiUrl', () => {
  it('acepta https desde cualquier host de la página', () => {
    expect(resolveApiUrl('https://api.dentapp.example/api/v1', 'app.dentapp.example')).toBe(
      'https://api.dentapp.example/api/v1',
    );
  });

  it('acepta http solo si la página se sirve desde localhost', () => {
    expect(resolveApiUrl('http://localhost:3001/api/v1', 'localhost')).toBe('http://localhost:3001/api/v1');
  });

  it('acepta http si la página se sirve desde 127.0.0.1', () => {
    expect(resolveApiUrl('http://localhost:3001/api/v1', '127.0.0.1')).toBe('http://localhost:3001/api/v1');
  });

  it('rechaza http cuando la página no es localhost (fail-secure)', () => {
    expect(resolveApiUrl('http://api.dentapp.example/api/v1', 'app.dentapp.example')).toBeNull();
    expect(resolveApiUrl('http://localhost:3001/api/v1', 'localhost.evil.example')).toBeNull();
  });

  it('quita espacios y la barra final', () => {
    expect(resolveApiUrl('  https://api.dentapp.example/api/v1/  ', 'x.example')).toBe(
      'https://api.dentapp.example/api/v1',
    );
  });

  it.each([undefined, null, 42, {}, '', '   ', 'no-es-url', '/api/v1', 'ftp://x.example/api', 'javascript:alert(1)'])(
    'rechaza valores no válidos: %s',
    (value) => {
      expect(resolveApiUrl(value, 'localhost')).toBeNull();
    },
  );

  it('rechaza URLs con credenciales incrustadas', () => {
    expect(resolveApiUrl('https://user:pass@api.dentapp.example/api/v1', 'x.example')).toBeNull();
  });

  describe('host de la API para http', () => {
    it('rechaza http hacia un host externo aunque la página sea localhost', () => {
      expect(resolveApiUrl('http://api.externa.com/api/v1', 'localhost')).toBeNull();
    });

    it.each(['http://localhost.evil.com/api', 'http://127.0.0.1.nip.io/api', 'http://evil.com@localhost/api'])(
      'rechaza host parecido a local: %s',
      (url) => {
        expect(resolveApiUrl(url, 'localhost')).toBeNull();
      },
    );

    it('acepta http local sin importar mayúsculas', () => {
      expect(resolveApiUrl('http://LOCALHOST:3001/api/v1', 'LocalHost')).toBe('http://localhost:3001/api/v1');
    });

    it('acepta http hacia [::1] y 127.0.0.1', () => {
      expect(resolveApiUrl('http://[::1]:3001/api/v1', 'localhost')).toBe('http://[::1]:3001/api/v1');
      expect(resolveApiUrl('http://127.0.0.1:3001/api/v1', '[::1]')).toBe('http://127.0.0.1:3001/api/v1');
    });
  });

  describe('normalización', () => {
    it.each(['https://api.x.example/api?x=1', 'https://api.x.example/api#frag', 'https://api.x.example/api?'])(
      'rechaza search o hash: %s',
      (url) => {
        expect(resolveApiUrl(url, 'x.example')).toBeNull();
      },
    );

    it('devuelve origin + pathname sin barra final', () => {
      expect(resolveApiUrl('HTTPS://API.X.example:443/api/v1//', 'x.example')).toBe('https://api.x.example/api/v1');
      expect(resolveApiUrl('https://api.x.example/', 'x.example')).toBe('https://api.x.example');
    });
  });
});
