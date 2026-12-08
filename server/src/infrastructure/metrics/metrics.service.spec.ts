import { performance } from 'node:perf_hooks';
import { MetricsService, SLOW_MS } from './metrics.service.js';
import { Test, TestingModule } from '@nestjs/testing';

describe('MetricsService', () => {
  let service: MetricsService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [MetricsService],
    }).compile();

    service = module.get<MetricsService>(MetricsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('says nothing about fast operations', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(performance, 'now').mockReturnValueOnce(1000).mockReturnValueOnce(1000 + SLOW_MS - 1);
    expect(service.start('AdService.searchAds').end()).toBe(SLOW_MS - 1);
    expect(warn).not.toHaveBeenCalled();
    expect(log).not.toHaveBeenCalled();
  });

  it('warns about slow ones, with the name and time', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(performance, 'now').mockReturnValueOnce(1000).mockReturnValueOnce(1450);
    service.start('AdService.searchAds').end();
    expect(warn).toHaveBeenCalledWith('Slow: AdService.searchAds took 450 ms', '');
  });
});
