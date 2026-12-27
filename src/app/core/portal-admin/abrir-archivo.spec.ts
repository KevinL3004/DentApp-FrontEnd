import { UrlArchivoNoSegura, abrirUrlArchivo } from './abrir-archivo';

describe('abrirUrlArchivo', () => {
  const ventana = { opener: 'x' as unknown, location: { replace: vi.fn() }, close: vi.fn() };
  let abrir: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    abrir = vi.spyOn(window, 'open').mockReturnValue(ventana as unknown as Window);
  });
  afterEach(() => {
    abrir.mockRestore();
    ventana.location.replace.mockReset();
    ventana.close.mockReset();
    ventana.opener = 'x';
  });

  it('abre la ventana dentro del clic, sin opener, y navega solo a https', async () => {
    const r = await abrirUrlArchivo(async () => ({ url: 'https://almacen.test/c?firma=1' }), false);
    expect(abrir).toHaveBeenCalledWith('about:blank', '_blank');
    expect(ventana.opener).toBeNull();
    expect(ventana.location.replace).toHaveBeenCalledWith('https://almacen.test/c?firma=1');
    expect(r).toBeNull();
  });

  it.each(['http://almacen.test/c', 'javascript:alert(1)', 'data:text/html,hola', 'ftp://x/y', 'no es url'])('rechaza %s y cierra la ventana en blanco', async (url) => {
    await expect(abrirUrlArchivo(async () => ({ url }), false)).rejects.toBeInstanceOf(UrlArchivoNoSegura);
    expect(ventana.location.replace).not.toHaveBeenCalled();
    expect(ventana.close).toHaveBeenCalled();
  });

  it('http://localhost solo con permiso de desarrollo (isDevMode)', async () => {
    await expect(abrirUrlArchivo(async () => ({ url: 'http://localhost:9000/c' }), false)).rejects.toBeInstanceOf(UrlArchivoNoSegura);
    await abrirUrlArchivo(async () => ({ url: 'http://localhost:9000/c' }), true);
    expect(ventana.location.replace).toHaveBeenCalledWith('http://localhost:9000/c');
  });

  it('si ya no está vigente tras el await (sesión o diálogo cerrados), no navega, cierra la ventana y no devuelve enlace', async () => {
    const r = await abrirUrlArchivo(async () => ({ url: 'https://almacen.test/c?firma=1' }), false, () => false);
    expect(r).toBeNull();
    expect(ventana.location.replace).not.toHaveBeenCalled();
    expect(ventana.close).toHaveBeenCalled();
  });

  it('si la API falla cierra la ventana y propaga el error', async () => {
    await expect(abrirUrlArchivo(() => Promise.reject(new Error('x')), false)).rejects.toThrow('x');
    expect(ventana.close).toHaveBeenCalled();
  });

  it('si el navegador bloqueó la ventana devuelve el enlace de respaldo', async () => {
    abrir.mockReturnValue(null);
    expect(await abrirUrlArchivo(async () => ({ url: 'https://almacen.test/c' }), false)).toBe('https://almacen.test/c');
  });
});
