import { expect, it } from 'vitest';
import { KonstruktionsportOptionsSchema } from '../contracts/pathSchema';
import { skapaKonstruktionsport } from '../engine/konstruktionsport';
import { FilInspekterare, KonstruktionsportOptions } from '../model/types';

it('1. Zod-kontrakt och synkron validering', async () => {
  const validMin: KonstruktionsportOptions = {
    matris: [],
    inspekterare: async () => ({ existerar: true, antalRader: 1 })
  };
  expect(() => skapaKonstruktionsport(validMin)).not.toThrow();

  const validFull: KonstruktionsportOptions = {
    matris: [],
    inspekterare: async () => ({ existerar: true, antalRader: 1 }),
    previousFiles: { 'src/features/alpha/foo.ts': 'export const a = 1;' },
    allowModularExpansion: true,
    activeDomain: 'alpha'
  };
  const parseResult = KonstruktionsportOptionsSchema.safeParse(validFull);
  expect(parseResult.success).toBe(true);

  const invModular = { ...validMin, allowModularExpansion: 'true' as unknown as boolean };
  const parseBadMod = KonstruktionsportOptionsSchema.safeParse(invModular);
  expect(parseBadMod.success).toBe(false);

  const invPrev = { ...validMin, previousFiles: 'not-an-object' as unknown as Record<string, string> };
  const parseBadPrev = KonstruktionsportOptionsSchema.safeParse(invPrev);
  expect(parseBadPrev.success).toBe(false);

  expect(() => skapaKonstruktionsport(invModular)).toThrow();
  expect(() => skapaKonstruktionsport(invPrev)).toThrow();
});

it('2. Triangulerad positiv MODULÄR_EXPANSION och typkontroll', async () => {
  const bigFileLines: string[] = [];
  for (let i = 0; i < 190; i++) {
    bigFileLines.push('// line ' + i);
  }
  bigFileLines.push('export const mainVal = 1;');
  const bigFileContent = bigFileLines.join('\n');

  const previousFiles = {
    'src/features/alpha/index.ts': bigFileContent,
    'src/features/alpha/neighbor.ts': 'export const fail = (x as any) + 1;',
    'src/features/beta/index.ts': bigFileContent
  };

  const matris = [
    { filVag: 'src/features/alpha/index.ts', maxRader: 250 },
    { filVag: 'src/features/beta/index.ts', maxRader: 250 }
  ];

  const inspekterare: FilInspekterare = async (krav) => ({
    existerar: Boolean(krav.filVag),
    antalRader: krav.filVag.includes('index.ts') ? 192 : 10
  });

  // A) Clean help file -> OPPNAD TRUE
  const vFilesSuccess: Record<string, string> = {
    ...previousFiles,
    'src/features/alpha/helper.ts': 'export const helperVal = 42;'
  };

  const portSuccess = skapaKonstruktionsport({
    matris,
    inspekterare,
    barrelVag: 'src/features/alpha/index.ts',
    virtualFiles: vFilesSuccess,
    targetFiles: ['src/features/alpha/index.ts'],
    allowedFiles: ['src/features/alpha/index.ts'],
    previousFiles,
    allowModularExpansion: true,
    activeDomain: 'alpha'
  });

  const resSuccess = await portSuccess({});
  expect(resSuccess.orsak).toBeUndefined();
  expect(resSuccess.oppnad).toBe(true);

  // B) Type faulty help file (references undeclared variable) -> OPPNAD FALSE
  const vFilesFail: Record<string, string> = {
    ...previousFiles,
    'src/features/alpha/helper.ts': 'export const helperVal = undeclaredVar;'
  };

  const portFail = skapaKonstruktionsport({
    matris,
    inspekterare,
    barrelVag: 'src/features/alpha/index.ts',
    virtualFiles: vFilesFail,
    targetFiles: ['src/features/alpha/index.ts'],
    allowedFiles: ['src/features/alpha/index.ts'],
    previousFiles,
    allowModularExpansion: true,
    activeDomain: 'alpha'
  });

  const resFail = await portFail({});
  expect(resFail.oppnad).toBe(false);
  expect(resFail.omvandelseKrav).toBe('ÅTGÄRDA_TYPFEL');
  expect(resFail.orsak).toContain('TS2304');
});

it('3. Negativt skydd mot kringgående och oförminskade AST-grindar', async () => {
  const lineArray: string[] = [];
  for (let i = 0; i < 195; i++) {
    lineArray.push('// line ' + i);
  }
  lineArray.push('export const main = 1;');
  const bigFile = lineArray.join('\n');

  const matrisLong = [{ filVag: 'src/features/alpha/index.ts', maxRader: 250 }];
  const matrisShort = [{ filVag: 'src/features/alpha/index.ts', maxRader: 50 }];

  const baseInspekterare: FilInspekterare = async (krav) => ({
    existerar: true,
    antalRader: krav.filVag.includes('index.ts') ? 195 : 10
  });

  // (a) no line pressure (main file 10 lines)
  const portA = skapaKonstruktionsport({
    matris: matrisShort,
    inspekterare: async () => ({ existerar: true, antalRader: 10 }),
    virtualFiles: {
      'src/features/alpha/index.ts': 'export const a = 1;',
      'src/features/alpha/helper.ts': 'export const b = 2;'
    },
    previousFiles: { 'src/features/alpha/index.ts': 'export const a = 1;' },
    allowedFiles: ['src/features/alpha/index.ts'],
    allowModularExpansion: true,
    activeDomain: 'alpha'
  });
  const resA = await portA({});
  expect(resA.oppnad).toBe(false);
  expect(resA.omvandelseKrav).toBe('ÅTGÄRDA_OMFÅNG');
  expect(resA.orsak).toContain('SCOPE_VIOLATION');

  // (b) new file in other domain
  const portB = skapaKonstruktionsport({
    matris: matrisLong,
    inspekterare: baseInspekterare,
    virtualFiles: {
      'src/features/alpha/index.ts': bigFile,
      'src/features/beta/helper.ts': 'export const b = 2;'
    },
    previousFiles: { 'src/features/alpha/index.ts': bigFile },
    allowedFiles: ['src/features/alpha/index.ts'],
    targetFiles: ['src/features/alpha/index.ts'],
    allowModularExpansion: true,
    activeDomain: 'alpha'
  });
  const resB = await portB({});
  expect(resB.oppnad).toBe(false);
  expect(resB.omvandelseKrav).toBe('ÅTGÄRDA_OMFÅNG');
  expect(resB.orsak).toContain('SCOPE_VIOLATION');

  // (c) isMaint: true
  const portC = skapaKonstruktionsport({
    matris: matrisLong,
    inspekterare: baseInspekterare,
    virtualFiles: {
      'src/features/alpha/index.ts': bigFile,
      'src/features/alpha/helper.ts': 'export const b = 2;'
    },
    previousFiles: { 'src/features/alpha/index.ts': bigFile },
    allowedFiles: ['src/features/alpha/index.ts'],
    allowModularExpansion: true,
    activeDomain: 'alpha',
    isMaint: true
  });
  const resC = await portC({});
  expect(resC.oppnad).toBe(false);
  expect(resC.omvandelseKrav).toBe('ÅTGÄRDA_OMFÅNG');
  expect(resC.orsak).toContain('SCOPE_VIOLATION');

  // (d) EMPTY_CATCH and TYPE_CHEAT
  const badHelper = '\nexport function foo() {\n  try {\n  } catch (e) {\n  }\n  return 1 as any;\n}\n';
  const portD = skapaKonstruktionsport({
    matris: matrisLong,
    inspekterare: baseInspekterare,
    virtualFiles: {
      'src/features/alpha/index.ts': bigFile,
      'src/features/alpha/helper.ts': badHelper
    },
    previousFiles: { 'src/features/alpha/index.ts': bigFile },
    allowedFiles: ['src/features/alpha/index.ts'],
    targetFiles: ['src/features/alpha/index.ts'],
    allowModularExpansion: true,
    activeDomain: 'alpha'
  });
  const resD = await portD({});
  expect(resD.oppnad).toBe(false);
  expect(resD.omvandelseKrav).toBe('ÅTGÄRDA_KONSTRUKTION');
  expect(resD.orsak).toContain('EMPTY_CATCH');
  expect(resD.orsak).toContain('TYPE_CHEAT');
});

it('4. Diff-scopad brownfield-inspektion via previousFiles', async () => {
  const bigFileLines: string[] = [];
  for (let i = 0; i < 195; i++) {
    bigFileLines.push('// line ' + i);
  }
  bigFileLines.push('export const main = 1;');
  const bigFile = bigFileLines.join('\n');

  const inspekterare: FilInspekterare = async () => ({ existerar: true, antalRader: 195 });

  const prevFiles = {
    'src/features/alpha/index.ts': bigFile + '\nexport const legacy = (1 as unknown);\n',
  };

  // Adding clean code
  const cleanNewFiles = {
    'src/features/alpha/index.ts': bigFile + '\nexport const legacy = (1 as unknown);\nexport const clean = 1;\n',
  };

  const portClean = skapaKonstruktionsport({
    matris: [{ filVag: 'src/features/alpha/index.ts', maxRader: 250 }],
    inspekterare,
    virtualFiles: cleanNewFiles,
    previousFiles: prevFiles,
    allowedFiles: ['src/features/alpha/index.ts'],
    targetFiles: ['src/features/alpha/index.ts'],
    allowModularExpansion: true,
    activeDomain: 'alpha'
  });
  const resClean = await portClean({});
  expect(resClean.orsak).toBeUndefined();
  expect(resClean.oppnad).toBe(true);

  // Adding new TYPE_CHEAT
  const dirtyNewFiles = {
    'src/features/alpha/index.ts': bigFile + '\nexport const legacy = (1 as unknown);\nexport const fail = (2 as any);\n',
  };

  const portDirty = skapaKonstruktionsport({
    matris: [{ filVag: 'src/features/alpha/index.ts', maxRader: 250 }],
    inspekterare,
    virtualFiles: dirtyNewFiles,
    previousFiles: prevFiles,
    allowedFiles: ['src/features/alpha/index.ts'],
    targetFiles: ['src/features/alpha/index.ts'],
    allowModularExpansion: true,
    activeDomain: 'alpha'
  });
  const resDirty = await portDirty({});
  expect(resDirty.oppnad).toBe(false);
  expect(resDirty.omvandelseKrav).toBe('ÅTGÄRDA_KONSTRUKTION');
  expect(resDirty.orsak).toContain('TYPE_CHEAT');

  // Adding new GLOBAL_MUTATION (declared so TS doesn't complain)
  const globalMutFiles = {
    'src/features/alpha/index.ts': bigFile + '\ndeclare const window: any;\nwindow.log = 1;\n',
  };

  const portGlobal = skapaKonstruktionsport({
    matris: [{ filVag: 'src/features/alpha/index.ts', maxRader: 250 }],
    inspekterare,
    virtualFiles: globalMutFiles,
    previousFiles: prevFiles,
    allowedFiles: ['src/features/alpha/index.ts'],
    targetFiles: ['src/features/alpha/index.ts'],
    allowModularExpansion: true,
    activeDomain: 'alpha'
  });
  const resGlobal = await portGlobal({});
  expect(resGlobal.oppnad).toBe(false);
  expect(resGlobal.omvandelseKrav).toBe('ÅTGÄRDA_KONSTRUKTION');
  expect(resGlobal.orsak).toContain('GLOBAL_MUTATION');
});
