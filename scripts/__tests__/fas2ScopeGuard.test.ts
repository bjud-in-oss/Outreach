import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { execFileSync } from 'child_process';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { createFas2ToolExecutor } from '../lib/fas2Tooling';

describe('fas2ScopeGuard & createFas2ToolExecutor', () => {
  let tempDir: string;
  let ticketPath: string;
  let codeSaved = { value: false };

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fas2-test-'));
    ticketPath = path.join(tempDir, 'TCK-MAINT-070E.md');
    fs.writeFileSync(ticketPath, '**Målfiler:** `src/features/path/engine/ok.ts`\n');
    codeSaved.value = false;
  });

  afterEach(() => {
    if (fs.existsSync(tempDir)) {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });

  test('execFileSync ts.js --check-catch-blocks', () => {
    const tsPath = path.resolve(process.cwd(), 'scripts/drivers/ts.js');
    
    expect(() => {
      execFileSync('node', [tsPath, '--check-catch-blocks', '--domain', 'finns_ej_alls'], { stdio: 'pipe' });
    }).toThrow();

    const passOutput = execFileSync('node', [tsPath, '--check-catch-blocks', '--domain', 'path'], { stdio: 'pipe' });
    expect(passOutput).toBeDefined();
  }, 15000);

  test('createFas2ToolExecutor scope checks', () => {
    const executor = createFas2ToolExecutor(
      false,
      'path',
      [],
      [],
      codeSaved,
      ticketPath,
      ticketPath,
      tempDir
    );

    const forbidden = [
      '../escape.ts',
      '.git/config',
      'scripts/drivers/ts.js',
      'src/features/path_evil/x.ts',
      'src/features/path/__tests__/t.test.ts'
    ];

    for (const file of forbidden) {
      expect(() => {
        executor('save_code', { file_path: file, code: 'export const x = 1;' });
      }).toThrow();
    }
  });

  test('allows transient test in executeTestOnlyTools but blocks direct apply_patch', () => {
    const executor = createFas2ToolExecutor(
      false,
      'path',
      [],
      [],
      codeSaved,
      ticketPath,
      ticketPath,
      tempDir
    );

    const transientFile = 'src/__tests__/transient_TCK-069A.test.ts';
    const testCode = 'export const test = true;';
    
    function executeTestOnlyTools() {
      return executor('save_code', { file_path: transientFile, code: testCode });
    }

    const result = executeTestOnlyTools();
    expect(result).toContain('Fil sparad till');

    expect(() => {
      executor('apply_patch', { 
        file_path: transientFile, 
        search_block: 'export const test = true;', 
        replace_block: 'export const test = false;' 
      });
    }).toThrow(/ADR-019/);
  });

  test('creates valid module and validates MAIT rules', () => {
    const executor = createFas2ToolExecutor(
      false,
      'path',
      [],
      [],
      codeSaved,
      ticketPath,
      ticketPath,
      tempDir
    );

    const validFile = 'src/features/path/engine/ok.ts';
    const code = 'export const ok = true;';
    
    const result = executor('save_code', { file_path: validFile, code });
    expect(result).toContain('Fil sparad till');

    const maintExecutor = createFas2ToolExecutor(
      true,
      'path',
      [],
      [],
      codeSaved,
      ticketPath,
      ticketPath,
      tempDir
    );

    expect(() => {
      maintExecutor('save_code', { file_path: 'src/features/path/index.ts', code: 'export * from "./engine/ok";' });
    }).toThrow();

    expect(() => {
      maintExecutor('save_code', { file_path: 'scripts/unknown.js', code: 'console.log(1);' });
    }).toThrow();
  });

  test('validates Mötesbryggan PWA whitelist rules for MAINT and non-MAINT', () => {
    const maintTicketPath = path.join(tempDir, 'TCK-MAINT-088.md');
    const allowedPwaFiles = [
      'public/sw.js',
      'public/manifest.webmanifest',
      'motesbryggan.html',
      'src/motesbryggan-main.tsx',
      'src/motesbryggan-shell.ts'
    ];
    fs.writeFileSync(maintTicketPath, `**Målfiler:** ${allowedPwaFiles.map(f => '`' + f + '`').join(' ')}\n`);

    const maintExecutor = createFas2ToolExecutor(
      true,
      'scripts',
      [],
      [],
      codeSaved,
      maintTicketPath,
      maintTicketPath,
      tempDir
    );

    for (const file of allowedPwaFiles) {
      const result = maintExecutor('save_code', { file_path: file, code: '// PWA file' });
      expect(result).toContain('Fil sparad till');
    }

    const forbiddenMaint = [
      'public/okand.js',
      'public_evil/x.js',
      'motesbryggan.html.bak',
      'src/features/motesbryggan/index.ts',
      'src/__tests__/other.test.ts'
    ];

    for (const file of forbiddenMaint) {
      expect(() => {
        maintExecutor('save_code', { file_path: file, code: '// forbidden' });
      }).toThrow();
    }

    const nonMaintExecutor = createFas2ToolExecutor(
      false,
      'path',
      [],
      [],
      codeSaved,
      ticketPath,
      ticketPath,
      tempDir
    );

    const nonMaintDenied = [
      'public/sw.js',
      'motesbryggan.html',
      'src/motesbryggan-main.tsx'
    ];

    for (const file of nonMaintDenied) {
      expect(() => {
        nonMaintExecutor('save_code', { file_path: file, code: '// forbidden for non-maint' });
      }).toThrow();
    }
  });
  test('blocks non-MAINT writes to neighbor files not listed in Målfiler', () => {
    const executor = createFas2ToolExecutor(false, 'path', [], [], codeSaved, ticketPath, ticketPath, tempDir);
    expect(() => {
      executor('save_code', { file_path: 'src/features/path/engine/bidiLiveTurnRunner.ts', code: 'export const x = 1;' });
    }).toThrow(/Målfiler/);
  });
});
