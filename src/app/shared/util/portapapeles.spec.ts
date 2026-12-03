import { copiar } from './portapapeles';

describe('copiar', () => {
  const writeText = vi.fn();
  beforeEach(() => {
    vi.useFakeTimers();
    writeText.mockReset().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
  });
  afterEach(() => vi.useRealTimers());

  it('copia y a los 60 s vacía el portapapeles si el documento sigue enfocado', async () => {
    vi.spyOn(document, 'hasFocus').mockReturnValue(true);
    expect(await copiar('secreto')).toBe(true);
    expect(writeText).toHaveBeenCalledWith('secreto');
    vi.advanceTimersByTime(59_000);
    expect(writeText).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1_000);
    expect(writeText).toHaveBeenLastCalledWith('');
  });

  it('sin foco no intenta vaciar', async () => {
    vi.spyOn(document, 'hasFocus').mockReturnValue(false);
    await copiar('x');
    vi.advanceTimersByTime(61_000);
    expect(writeText).toHaveBeenCalledTimes(1);
  });

  it('si copiar falla devuelve false', async () => {
    writeText.mockRejectedValue(new Error('no'));
    expect(await copiar('x')).toBe(false);
  });
});
