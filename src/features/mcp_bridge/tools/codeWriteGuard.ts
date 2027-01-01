import { normalizeToolVfsPath } from './vfsOutlineHelper.ts';
import type { CodeWriteErrorCode, CodeWriteScopePolicyInput } from '../contracts/mcpSchema.ts';

export type CodeWriteOperation = 'apply_code_patch' | 'save_code';

export interface CodeWriteGuardDecision {
  allowed: boolean;
  normalizedPath?: string;
  code?: CodeWriteErrorCode;
  reason?: string;
}

export function isNoOpPatch(searchBlock: string, replaceBlock: string): boolean {
  return searchBlock.replace(/\r\n/g, '\n') === replaceBlock.replace(/\r\n/g, '\n');
}

export function isTestFilePath(normalizedPath: string): boolean {
  return /(?:^|\/)__tests__\/|\.(?:test|spec)\.[cm]?[jt]sx?$/i.test(normalizedPath);
}

function safeNormalize(pathStr: string): string {
  if (typeof pathStr !== 'string' || pathStr.includes('\0') || /^[a-zA-Z]:/.test(pathStr)) {
    throw new Error('OGILTIG_VFS_SOKVAG');
  }
  return normalizeToolVfsPath(pathStr);
}

export function validateCodeWriteScope(
  rawFilePath: string,
  operation: CodeWriteOperation,
  fileExists: boolean,
  policy?: CodeWriteScopePolicyInput
): CodeWriteGuardDecision {
  let normalizedPath: string;
  try {
    normalizedPath = safeNormalize(rawFilePath);
  } catch (err: unknown) {
    const reason = err instanceof Error ? err.message : 'Ogiltig VFS sökväg';
    return { allowed: false, code: 'OGILTIG_VFS_SOKVAG', reason };
  }

  if (operation === 'save_code' && fileExists === true) {
    return {
      allowed: false,
      normalizedPath,
      code: 'FILE_ALREADY_EXISTS',
      reason: 'Filen existerar redan och kan inte skrivas över med save_code.',
    };
  }

  if (!policy) {
    return { allowed: true, normalizedPath };
  }

  const allowedExistingNormal: string[] = [];
  if (policy.allowedExistingFiles) {
    for (const f of policy.allowedExistingFiles) {
      try {
        allowedExistingNormal.push(safeNormalize(f));
      } catch {
        return {
          allowed: false,
          normalizedPath,
          code: 'OGILTIG_VFS_SOKVAG',
          reason: `Ogiltig filväg i policy: ${f}`,
        };
      }
    }
  }

  const protectedTestNormal: string[] = [];
  if (policy.protectedTestFiles) {
    for (const f of policy.protectedTestFiles) {
      try {
        protectedTestNormal.push(safeNormalize(f));
      } catch {
        return {
          allowed: false,
          normalizedPath,
          code: 'OGILTIG_VFS_SOKVAG',
          reason: `Ogiltig testfilväg i policy: ${f}`,
        };
      }
    }
  }

  const testMatch = isTestFilePath(normalizedPath);
  const isProtectedTest = protectedTestNormal.includes(normalizedPath) || testMatch;

  if (policy.allowTestWritesOnly === true) {
    const isTransientTest = normalizedPath.startsWith('src/__tests__/transient_') && testMatch;
    const allowedByList = protectedTestNormal.includes(normalizedPath);
    if (!allowedByList && (!(policy.protectedTestFiles ? policy.protectedTestFiles.length === 0 : true) || !isTransientTest)) {
      return {
        allowed: false,
        normalizedPath,
        code: 'ADR_019_TEST_ONLY_MODE',
        reason: 'Endast skrivning till skyddade eller transienta testfiler är tillåten i test-only läge.',
      };
    }
  }

  if (!policy.isMaint && !policy.allowTestWritesOnly) {
    if (isProtectedTest) {
      return {
        allowed: false,
        normalizedPath,
        code: 'ADR_019_TEST_LOCKED',
        reason: 'Testfiler är låsta mot ändringar utanför underhållsläge.',
      };
    }

    if (
      normalizedPath.startsWith('doc/') ||
      normalizedPath.startsWith('.agents/') ||
      normalizedPath.startsWith('scripts/') ||
      normalizedPath === 'AGENTS.md' ||
      normalizedPath === 'package.json'
    ) {
      return {
        allowed: false,
        normalizedPath,
        code: 'UTANFOR_OMFANG',
        reason: 'Sökvägen ligger utanför tillåtet källkods- och domänumfang.',
      };
    }

    if (policy.targetDomain) {
      const requiredPrefix = `src/features/${policy.targetDomain}/`;
      if (!normalizedPath.startsWith(requiredPrefix)) {
        return {
          allowed: false,
          normalizedPath,
          code: 'UTANFOR_OMFANG',
          reason: `Sökvägen tillhör inte måldomänen ${policy.targetDomain}.`,
        };
      }
    }
  }

  if (allowedExistingNormal.length > 0 && (operation === 'apply_code_patch' || fileExists === true)) {
    const isIndexFile = policy.targetDomain ? normalizedPath === `src/features/${policy.targetDomain}/index.ts` : false;
    const isAllowedInList = allowedExistingNormal.includes(normalizedPath);
    if (!isAllowedInList && !isIndexFile) {
      return {
        allowed: false,
        normalizedPath,
        code: 'UTANFOR_MALFILER',
        reason: 'Filen finns inte med i listan över tillåtna existerande målfiler.',
      };
    }
  }

  return { allowed: true, normalizedPath };
}
