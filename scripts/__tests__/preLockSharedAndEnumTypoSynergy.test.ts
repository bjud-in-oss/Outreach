import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  extractNeighborSignatures,
  annotateTscErrorsWithSourceLines,
} from '../lib/fas2TestReviewHelpers.js';
import { findNearEnumTypoAssertions } from '../lib/gate3aSyntaxGuard.js';

describe('Synergi Factory TDD: delade shared-kontrakt, radkontext i TS-fel & enum-stavfel', () => {
  it('1. extractNeighborSignatures tar med direkt importerade src/shared/-kontrakt från befintliga målfiler', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'outreach-shared-nb-'));
    try {
      const targetRel = 'src/features/demo/tools/worker.ts';
      const usedShared = 'src/shared/contracts/usedPort.ts';
      const unusedShared = 'src/shared/contracts/unusedPort.ts';
      for (const rel of [targetRel, usedShared, unusedShared]) {
        fs.mkdirSync(path.dirname(path.join(tmp, rel)), { recursive: true });
      }
      fs.writeFileSync(
        path.join(tmp, targetRel),
        "import { IUsedPort } from '../../../shared/contracts/usedPort.ts';\nexport const run = (p: IUsedPort) => p.ping();\n"
      );
      fs.writeFileSync(path.join(tmp, usedShared), 'export interface IUsedPort {\n  ping(): string;\n}\n');
      fs.writeFileSync(path.join(tmp, unusedShared), 'export interface IUnusedPort {\n  nope(): void;\n}\n');

      const sigs = extractNeighborSignatures(tmp, 'demo', [targetRel]);
      expect(sigs).toContain('src/shared/contracts/usedPort.ts');
      expect(sigs).toContain('export interface IUsedPort');
      expect(sigs).toContain('ping(): string;');
      expect(sigs).not.toContain('IUnusedPort');
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('2. annotateTscErrorsWithSourceLines bifogar exakt felrad utan att ändra rader utan radnummer', () => {
    const code = [
      'const a = 1;',
      'const minStore: IMcpDriveStore = { applyPatch: () => "", listFiles: () => [] };',
      'const b = 2;',
    ].join('\n');
    const errs = [
      "src/__tests__/t.test.ts(2,58): error TS2353: 'listFiles' does not exist in type 'IMcpDriveStore'.",
      'Allmän rad utan radnummer',
    ];
    const annotated = annotateTscErrorsWithSourceLines(errs, code);
    expect(annotated).toHaveLength(2);
    expect(annotated[0]).toContain('const minStore: IMcpDriveStore');
    expect(annotated[0]).toContain('rad 2:');
    expect(annotated[1]).toBe('Allmän rad utan radnummer');
  });

  it('3. findNearEnumTypoAssertions fångar felstavade z.enum-koder i expect-assertions med 0 falsklarm', () => {
    const ticket = [
      '## Exakta Kontrakt',
      "- `CodeWriteErrorCodeSchema`: `z.enum(['OGILTIG_VFS_SOKVAG', 'FILE_ALREADY_EXISTS', 'ADR_019_TEST_LOCKED'])`",
    ].join('\n');
    const badTest = [
      "expect(res1.code).toBe('OGILTIGT_VFS_SOKVAG');",
      "expect(res2.code).toContain('OGILTIGVES_SOKVAG');",
      "expect(res3.code).toBe('OGILTIG_VFS_SOKVAG');",
      "expect(errText).toContain('CUSTOM_ERR_1');",
      "expect(CodeWriteErrorCodeSchema.safeParse('OGILTIGT_VFS_SOKVAG').success).toBe(false);",
    ].join('\n');
    const issues = findNearEnumTypoAssertions(badTest, ticket, 't.test.ts');
    expect(issues).toHaveLength(2);
    expect(issues[0]).toContain('OGILTIGT_VFS_SOKVAG');
    expect(issues[0]).toContain('OGILTIG_VFS_SOKVAG');
    expect(issues[1]).toContain('OGILTIGVES_SOKVAG');
    expect(issues[1]).toContain('OGILTIG_VFS_SOKVAG');
  });
});
