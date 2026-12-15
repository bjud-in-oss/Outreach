import { describe, it, expect } from 'vitest';
import { z } from 'zod';
import { PathRecipeSchema, BaseNodeSchema, StepNodeSchema, PortNodeSchema } from '../contracts/pathSchema';

describe('PathRecipeSchema Nodvalidering', () => {
  it('Att Vända Om: Avvisar recept med ogiltiga noder', () => {
    const ogiltigtRecept = {
      id: 'r1',
      name: 'Test Recept',
      description: 'Beskrivning',
      nodes: ['trasig-nod']
    };

    const resultat = PathRecipeSchema.safeParse(ogiltigtRecept);
    expect(resultat.success).toBe(false);
  });

  it('Att Följa: Godkänner giltigt recept med STEP-nod', () => {
    const giltigtRecept = {
      id: 'r2',
      name: 'Giltigt Recept',
      description: 'Beskrivning',
      nodes: [
        {
          id: 'n1',
          name: 'Steg 1',
          type: 'STEP',
          execute: async () => ({ success: true })
        }
      ]
    };

    const resultat = PathRecipeSchema.safeParse(giltigtRecept);
    expect(resultat.success).toBe(true);
  });

  it('Strukturell validering av noder', () => {
    const nodUtanId = { name: 'Namn', type: 'STEP' };
    const nodResultat = z.union([StepNodeSchema, PortNodeSchema]).safeParse(nodUtanId);
    expect(nodResultat.success).toBe(false);
  });
});
