import { describe, expect, it } from 'vitest';
import { buildTopCounts, type CountDatum } from './topCounts';

const items: CountDatum[] = [
  { name: 'Uno', count: 50 },
  { name: 'Dos', count: 30 },
  { name: 'Tres', count: 10 },
  { name: 'Cuatro', count: 6 },
  { name: 'Cinco', count: 4 },
];

describe('buildTopCounts', () => {
  it('ordena y agrupa el resto en una sola fila', () => {
    const summary = buildTopCounts(items, 3, 'Otras');

    expect(summary.rows.map((row) => [row.name, row.count])).toEqual([
      ['Uno', 50],
      ['Dos', 30],
      ['Tres', 10],
      ['Otras', 10],
    ]);
    expect(summary.rows[3]).toMatchObject({ isOther: true, share: 0.1 });
    expect(summary.total).toBe(100);
    expect(summary.shownTotal).toBe(90);
    expect(summary.otherTotal).toBe(10);
    expect(summary.categoryCount).toBe(5);
    expect(summary.shownCategoryCount).toBe(3);
    expect(summary.otherCategoryCount).toBe(2);
  });

  it('no agrega la fila agregada cuando todos caben en el límite', () => {
    const summary = buildTopCounts(items, 5, 'Otras');

    expect(summary.rows).toHaveLength(5);
    expect(summary.rows.some((row) => row.isOther)).toBe(false);
    expect(summary.shownCategoryCount).toBe(5);
    expect(summary.otherCategoryCount).toBe(0);
    expect(summary.rows.every((row) => row.isOther === false)).toBe(true);
  });

  it('ordena de mayor a menor sin modificar el arreglo original', () => {
    const unordered: CountDatum[] = [
      { name: 'Menor', count: 2 },
      { name: 'Mayor', count: 9 },
      { name: 'Medio', count: 5 },
    ];
    const original = unordered.map((item) => item.name);
    const summary = buildTopCounts(unordered, 2, 'Otras');

    expect(summary.rows.map((row) => row.name)).toEqual(['Mayor', 'Medio', 'Otras']);
    expect(unordered.map((item) => item.name)).toEqual(original);
  });

  it('calcula participaciones en cero cuando no hay solicitudes', () => {
    const summary = buildTopCounts([{ name: 'Sin datos', count: 0 }], 5, 'Otras');

    expect(summary.total).toBe(0);
    expect(summary.rows[0].share).toBe(0);
  });
});
