import { describe, expect, it } from 'vitest';
import { C25K_PLAN } from '../data/c25k';
import { estimateDistanceM, formatKmApprox, personalFactor } from './estimate';

const seg = (id: string) => C25K_PLAN.find((s) => s.id === id)!.segments;

describe('distance estimate', () => {
  it('gives realistic beginner distances', () => {
    expect(estimateDistanceM(seg('w1d1')) / 1000).toBeGreaterThan(2.8);
    expect(estimateDistanceM(seg('w1d1')) / 1000).toBeLessThan(3.4);
    expect(estimateDistanceM(seg('w9d3')) / 1000).toBeGreaterThan(4.8);
    expect(estimateDistanceM(seg('w9d3')) / 1000).toBeLessThan(5.2);
  });

  it('grows across the plan', () => {
    expect(estimateDistanceM(seg('w9d1'))).toBeGreaterThan(estimateDistanceM(seg('w1d1')));
  });

  it('personal factor needs 2 samples, averages and clamps', () => {
    const w1 = seg('w1d1');
    const est = estimateDistanceM(w1);
    expect(personalFactor([{ segments: w1, distanceM: est * 0.9 }])).toBeNull();
    expect(personalFactor([{ segments: w1, distanceM: est * 0.9 }, { segments: w1, distanceM: est * 1.1 }])).toBeCloseTo(1);
    expect(personalFactor([{ segments: w1, distanceM: est * 5 }, { segments: w1, distanceM: est * 5 }])).toBe(1.6);
    expect(personalFactor([{ segments: w1, distanceM: 0 }, { segments: w1, distanceM: 0 }])).toBeNull();
  });

  it('formats with one decimal and a comma', () => {
    expect(formatKmApprox(3420)).toBe('≈ 3,4 km');
    expect(formatKmApprox(5000)).toBe('≈ 5,0 km');
  });
});
