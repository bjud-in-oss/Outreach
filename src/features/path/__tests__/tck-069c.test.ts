import { describe, it, expect } from 'vitest';
import { skapaStegExekverare } from '../engine/runtimeAdapter';
import { korPathCykel } from '../engine/pathOrchestrator';
import { SessionAdapter, CompiledPrompt, PathRecipe } from '../model/types';

describe('TCK-069C Integration Tests', () => {
  it('skapaStegExekverare captures systemInstruction with config context', async () => {
    let capturedSystem = '';
    const mockAdapter: SessionAdapter = {
      skicka: async (prompt: CompiledPrompt) => {
        capturedSystem = prompt.systemInstruction;
        return { svar: 'Test Svar' };
      }
    };

    const exekverare = skapaStegExekverare(mockAdapter, {
      ticketId: 'TCK-069C',
      malDoman: 'path',
      basUppdrag: 'Sync'
    });

    await exekverare('steg-1', { data: 'test' });

    expect(capturedSystem).toContain('TCK-069C');
    expect(capturedSystem).toContain('path');
    expect(capturedSystem).toContain('Sync');
  });

  it('korPathCykel includes completion log on success', async () => {
    // Construct a minimal valid PathRecipe for korPathCykel
    const recipe: PathRecipe = {
      id: 'test-recept',
      avsikt: async () => ({ oppnad: true }),
      provning: async () => ({ oppnad: true }),
      konstruktion: async () => ({ oppnad: true }),
      besiktning: async () => ({ oppnad: true }),
      steg: []
    };

    const res = await korPathCykel(recipe, {});

    expect(res.logg).toContain('Recept slutfört: test-recept');
  });
});
