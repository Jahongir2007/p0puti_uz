import { Injectable } from '@nestjs/common';
import { performance } from 'node:perf_hooks';

export const SLOW_MS = 300;
@Injectable()
export class MetricsService {

    start(name: string) {
        const start = performance.now();

        return {
            end: (metadata?: Record<string, unknown>) => {
                const duration = performance.now() - start;

                if (duration >= SLOW_MS) {
                    console.warn(`Slow: ${name} took ${duration.toFixed(0)} ms`, metadata ?? '');
                }

                return duration;
            },
        };
    }
}