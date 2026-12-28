import { describe, expect, it } from 'vitest';
import { aidStatusSchema } from './census.schema.js';

describe('aidStatusSchema', () => {
  it('acepta el estatus REMITIDO', () => {
    expect(aidStatusSchema.parse('REMITIDO')).toBe('REMITIDO');
  });

  it('acepta el estatus CERRADO', () => {
    expect(aidStatusSchema.parse('CERRADO')).toBe('CERRADO');
  });

  it('rechaza un estatus desconocido', () => {
    expect(aidStatusSchema.safeParse('FINALIZADO').success).toBe(false);
  });
});
