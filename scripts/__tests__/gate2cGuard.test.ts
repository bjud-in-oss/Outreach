import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { execFileSync } from 'child_process';
import { runGate2cCheck } from '../lib/gate2cGuard.js';

describe('gate2cGuard', () => {
  let tmpDir: string;
  let srcDir: string;
  let featuresDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gate2c-test-'));
    srcDir = path.join(tmpDir, 'src');
    featuresDir = path.join(srcDir, 'features');
    fs.mkdirSync(srcDir);
    fs.mkdirSync(featuresDir);
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('should return 1 for unknown domain', () => {
    const exitCode = runGate2cCheck(tmpDir, ['--check-catch-blocks', '--domain', 'nonexistent']);
    expect(exitCode).toBe(1);
  });

  it('should return 1 for empty domain directory', () => {
    const domainName = 'emptydomain';
    fs.mkdirSync(path.join(featuresDir, domainName));
    
    const exitCode = runGate2cCheck(tmpDir, ['--check-catch-blocks', '--domain', domainName]);
    expect(exitCode).toBe(1);
  });

  it('should return 1 for empty catch block', () => {
    const domainName = 'badcatch';
    const domainPath = path.join(featuresDir, domainName);
    fs.mkdirSync(domainPath);
    
    const tsFilePath = path.join(domainPath, 'component.ts');
    fs.writeFileSync(tsFilePath, `
      try {
        console.log('test');
      } catch (e) {
        // empty
      }
    `);

    const exitCode = runGate2cCheck(tmpDir, ['--check-catch-blocks', '--domain', domainName]);
    expect(exitCode).toBe(1);
  });

  it('should return 0 for valid domain with proper catch block', () => {
    const domainName = 'gooddomain';
    const domainPath = path.join(featuresDir, domainName);
    fs.mkdirSync(domainPath);
    
    const tsFilePath = path.join(domainPath, 'component.ts');
    fs.writeFileSync(tsFilePath, `
      try {
        console.log('test');
      } catch (e) {
        console.error(e);
      }
    `);

    const exitCode = runGate2cCheck(tmpDir, ['--check-catch-blocks', '--domain', domainName]);
    expect(exitCode).toBe(0);
  });
});
