import { describe, it, expect } from 'vitest';
import { 
  KonstruktionsportOptionsSchema, 
  FilKravSchema 
} from '../contracts/pathSchema';
import { skapaKonstruktionsport } from '../engine/konstruktionsport';
import { inspectConstructionFiles } from '../engine/constructionInspector';
import { runInMemoryTypeCheck } from '../engine/inMemoryTypeCheck';

describe('transient_TCK-063B2-KONSTRUKTIONSPORT', () => {
  it('should validate KonstruktionsportOptionsSchema synchronous constraints and preserve optional fields', () => {
    const validMatris = [
      { filVag: 'src/features/domain/index.ts', maxRader: 100, kravsExport: true }
    ];
    const dummyInspekterare = async () => ({
      existerar: true,
      antalRader: 50,
      exporteradIIndex: true,
    });

    const fullOptions = {
      matris: validMatris,
      inspekterare: dummyInspekterare,
      barrelVag: 'src/features/domain/index.ts',
      virtualFiles: { 'src/features/domain/index.ts': 'export const test = 1;' },
      targetFiles: ['src/features/domain/index.ts'],
      allowedFiles: ['src/features/domain/index.ts'],
      isMaint: false,
      allowedMissingModules: ['some-module'],
      checkUnusedLocals: true,
    };

    const parsed = KonstruktionsportOptionsSchema.parse(fullOptions);
    expect(parsed.barrelVag).toBe('src/features/domain/index.ts');
    expect(parsed.isMaint).toBe(false);
    expect(parsed.checkUnusedLocals).toBe(true);

    expect(() => {
      KonstruktionsportOptionsSchema.parse({
        matris: [],
        inspekterare: 'ej-fn'
      });
    }).toThrow();
  });

  it('fail-first check: skapaKonstruktionsport must throw synchronously when inspekterare is not a function', () => {
    expect(() => 
      skapaKonstruktionsport({ matris: [], inspekterare: 'ej-fn' } as never)
    ).toThrow();
  });

  it('RAM AST policy grind and type check integration', async () => {
    const matris = [
      { filVag: 'src/features/domain/Target.tsx', maxRader: 125, kravsExport: true }
    ];
    const inspekterare = async () => ({
      existerar: true,
      antalRader: 50,
      exporteradIIndex: true,
    });

    const port = skapaKonstruktionsport({
      matris,
      inspekterare,
      virtualFiles: {
        'src/features/domain/Target.tsx': 'export const Target = () => <div>Test</div>;'
      },
      targetFiles: ['src/features/domain/Target.tsx'],
      allowedFiles: ['src/features/domain/Allowed.tsx'],
      isMaint: false,
    });

    const result = await port({});
    expect(result.oppnad).toBe(false);
  });

  it('validate domain scoped type check handling', async () => {
    const matris = [
      { filVag: 'src/features/domain/Module.ts', maxRader: 100 }
    ];
    const inspekterare = async () => ({
      existerar: true,
      antalRader: 20,
      exporteradIIndex: true,
    });

    const port = skapaKonstruktionsport({
      matris,
      inspekterare,
      virtualFiles: {
        'src/features/domain/Module.ts': 'export const x: string = undeclaredVar;'
      },
      targetFiles: ['src/features/domain/Module.ts'],
      isMaint: true,
    });

    const result = await port({});
    expect(result.oppnad).toBe(false);
  });
});
