jest.mock('node-fetch', () => {
  const mockFn = jest.fn();
  const original = jest.requireActual('node-fetch');
  return Object.assign(mockFn, original, { default: mockFn });
});

const fetch = require('node-fetch');
const exchangeRateService = require('../services/exchangeRateService');

describe('exchangeRateService', () => {
  beforeEach(() => {
    fetch.mockClear();
    exchangeRateService._resetCacheForTests();
    jest.useRealTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  afterAll(() => {
    jest.useRealTimers();
  });

  it('fetches and caches the exchange rate', async () => {
    fetch.mockResolvedValueOnce({ ok: true, json: async () => ({ result: 100 }) });
    const rate1 = await exchangeRateService.getRate();
    expect(rate1).toBe(100);
    const rate2 = await exchangeRateService.getRate();
    expect(rate2).toBe(100);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('falls back to env fallback if fetch fails', async () => {
    fetch.mockRejectedValueOnce(new Error('fail'));
    const rate = await exchangeRateService.getRate();
    expect(rate).toBeGreaterThan(0);
  });

  it('respects cache TTL', async () => {
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] });
    const t0 = Date.now();
    jest.setSystemTime(t0);

    fetch.mockResolvedValueOnce({ ok: true, json: async () => ({ result: 200 }) });
    const rate1 = await exchangeRateService.getRate();
    expect(rate1).toBe(200);

    jest.advanceTimersByTime(2 * 60 * 60 * 1000 + 1000);

    fetch.mockResolvedValueOnce({ ok: true, json: async () => ({ result: 300 }) });
    const rate2 = await exchangeRateService.getRate();
    expect(rate2).toBe(300);
  });

  it('convertSLLtoUSD and convertUSDtoSLL work', async () => {
    fetch.mockResolvedValueOnce({ ok: true, json: async () => ({ result: 100 }) });
    const usd = await exchangeRateService.convertSLLtoUSD(1000);
    expect(usd).toBeCloseTo(10);
    const sll = await exchangeRateService.convertUSDtoSLL(10);
    expect(sll).toBe(1000);
  });
});
