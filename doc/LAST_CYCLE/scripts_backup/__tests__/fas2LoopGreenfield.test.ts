import { describe, it, expect } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { shouldRunDomainRegression } from '../lib/fas2Loop';

describe('shouldRunDomainRegression', () => {
  it('returns false when __tests__ directory does not exist', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fas2-test-'));
    try {
      const result = shouldRunDomainRegression(tmpDir, 'non-existent-domain');
      expect(result).toBe(false);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('returns true when __tests__ directory exists but is empty', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fas2-test-'));
    try {
      const domain = 'empty-test-domain';
      const testDir = path.join(tmpDir, 'src', 'features', domain, '__tests__');
      fs.mkdirSync(testDir, { recursive: true });
      
      const result = shouldRunDomainRegression(tmpDir, domain);
      expect(result).toBe(true);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('returns true when __tests__ directory contains a file', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fas2-test-'));
    try {
      const domain = 'existing-test-domain';
      const testDir = path.join(tmpDir, 'src', 'features', domain, '__tests__');
      fs.mkdirSync(testDir, { recursive: true });
      fs.writeFileSync(path.join(testDir, 'dummy.test.ts'), '// dummy test');
      
      const result = shouldRunDomainRegression(tmpDir, domain);
      expect(result).toBe(true);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
