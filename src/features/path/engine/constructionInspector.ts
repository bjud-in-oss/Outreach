import ts from 'typescript';
import { normalizeVirtualPath } from './inMemoryTypeCheck';

export type ConstructionViolationRule = 'EMPTY_CATCH' | 'FORBIDDEN_IMPORT' | 'FSD_BOUNDARY' | 'LINE_LIMIT' | 'SCOPE_VIOLATION';

export interface ConstructionViolation {
  file: string;
  rule: ConstructionViolationRule;
  message: string;
  line?: number;
}

export interface ConstructionInspectOptions {
  isMaint?: boolean;
  targetFiles?: string[];
  allowedFiles?: string[];
}

export interface ConstructionInspectResult {
  godkand: boolean;
  violations: ConstructionViolation[];
  felmeddelande?: string;
}

const TEST_FILE_REGEX = /(^|\/)__tests__\/|\.(test|spec|legacy)\.[tj]sx?$/i;
const isTestFile = (normPath: string) => TEST_FILE_REGEX.test(normPath);

const FORBIDDEN_EXACT = new Set(['vitest', 'fs', 'fs/promises', 'path', 'child_process', 'module', 'url', 'os', 'crypto']);

const isForbiddenImport = (mod: string) =>
  FORBIDDEN_EXACT.has(mod) ||
  mod.startsWith('vitest/') ||
  mod.startsWith('vite/') ||
  mod.startsWith('@testing-library/') ||
  mod.startsWith('node:');

function checkFsdBoundary(normFile: string, domain: string, importedModule: string): boolean {
  if (
    importedModule === domain || importedModule.startsWith(domain + '/') ||
    importedModule === 'shared' || importedModule.startsWith('shared/') ||
    importedModule === '@/shared' || importedModule.startsWith('@/shared/')
  ) return false;

  let normalizedImportedPath = '';
  if (importedModule.startsWith('@/features/')) normalizedImportedPath = normalizeVirtualPath('src/' + importedModule.slice(2));
  else if (importedModule.startsWith('@/shared/')) normalizedImportedPath = normalizeVirtualPath('src/' + importedModule.slice(2));
  else if (importedModule.startsWith('src/features/')) normalizedImportedPath = normalizeVirtualPath(importedModule);
  else if (importedModule.startsWith('./') || importedModule.startsWith('../')) {
    const lastSlash = normFile.lastIndexOf('/');
    const dir = lastSlash !== -1 ? normFile.slice(0, lastSlash) : '';
    normalizedImportedPath = normalizeVirtualPath(dir + '/' + importedModule);
  } else if (importedModule.startsWith('/') && importedModule.startsWith('/features/')) normalizedImportedPath = normalizeVirtualPath('src' + importedModule);
  else return false;

  if (normalizedImportedPath.startsWith('src/features/')) {
    const afterFeatures = normalizedImportedPath.slice('src/features/'.length);
    const slashIdx = afterFeatures.indexOf('/');
    const annan = slashIdx !== -1 ? afterFeatures.slice(0, slashIdx) : afterFeatures;
    if (annan !== domain && annan !== 'shared') return true;
  }
  return false;
}

const getDomainFromPath = (normFile: string): string | undefined =>
  normFile.startsWith('src/features/') ? (normFile.slice(13).indexOf('/') !== -1 ? normFile.slice(13).split('/')[0] : undefined) : undefined;

const getScriptKind = (filePath: string): ts.ScriptKind =>
  filePath.endsWith('.tsx') ? ts.ScriptKind.TSX : filePath.endsWith('.ts') ? ts.ScriptKind.TS : filePath.endsWith('.jsx') ? ts.ScriptKind.JSX : ts.ScriptKind.TS;

export function inspectConstructionFiles(files: Record<string, string>, options?: ConstructionInspectOptions): ConstructionInspectResult {
  const violations: ConstructionViolation[] = [];
  const normTargetFiles = options?.targetFiles?.map(normalizeVirtualPath);
  const hasTargetFiles = normTargetFiles !== undefined && normTargetFiles.length > 0;
  const normAllowedFiles = options?.allowedFiles?.map(normalizeVirtualPath);
  const hasAllowedFiles = normAllowedFiles !== undefined;

  for (const [rawPath, content] of Object.entries(files)) {
    const normFile = normalizeVirtualPath(rawPath);
    if (hasTargetFiles && (!normTargetFiles || !normTargetFiles.includes(normFile))) continue;
    const testFile = isTestFile(normFile);

    if (hasAllowedFiles && normAllowedFiles) {
      const isDomainIndexBarrel = /^src\/features\/[^/]+\/index\.ts$/.test(normFile);
      let isAllowed = normAllowedFiles.includes(normFile);
      if (options?.isMaint && isDomainIndexBarrel) {
        isAllowed = false;
      }
      if (!isAllowed) {
        let domainIndexException = !options?.isMaint && isDomainIndexBarrel;
        if (!domainIndexException && normFile.startsWith('src/features/')) {
          const domain = getDomainFromPath(normFile);
          if (domain) {
            const barrelPath = normalizeVirtualPath(`src/features/${domain}/index.ts`);
            domainIndexException = !options?.isMaint && normAllowedFiles.includes(barrelPath);
          }
        }
        if (!domainIndexException) {
          violations.push({
            file: normFile,
            rule: 'SCOPE_VIOLATION',
            message: `File ${normFile} is not in allowedFiles and does not fall under scope exceptions.`,
          });
        }
      }
    }

    const lines = content.split('\n');
    const lineCount = lines.length;

    if (testFile) {
      if (lineCount > 350) violations.push({
        file: normFile,
        rule: 'LINE_LIMIT',
        message: `Test file ${normFile} exceeds 350 lines (${lineCount})`,
        line: lineCount,
      });
    } else if (normFile.startsWith('src/') && (normFile.endsWith('.ts') || normFile.endsWith('.tsx') || normFile.endsWith('.js') || normFile.endsWith('.jsx'))) {
      if (normFile.endsWith('.tsx') && lineCount > 125) violations.push({
        file: normFile,
        rule: 'LINE_LIMIT',
        message: `Production .tsx file ${normFile} exceeds 125 lines (${lineCount})`,
        line: lineCount,
      });
      else if (!normFile.endsWith('.tsx') && lineCount > 250) violations.push({
        file: normFile,
        rule: 'LINE_LIMIT',
        message: `Production file ${normFile} exceeds 250 lines (${lineCount})`,
        line: lineCount,
      });
    }

    const isProdCodeFile = !testFile && (normFile.endsWith('.ts') || normFile.endsWith('.tsx') || normFile.endsWith('.js') || normFile.endsWith('.jsx'));
    if (isProdCodeFile) {
      const sourceFile = ts.createSourceFile(normFile, content, ts.ScriptTarget.ES2022, true, getScriptKind(normFile));
      const domain = getDomainFromPath(normFile);

      function visit(node: ts.Node) {
        if (ts.isCatchClause(node) && node.block.statements.length === 0) {
          violations.push({
            file: normFile,
            rule: 'EMPTY_CATCH',
            message: 'Empty catch clause found with no statements.',
            line: sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1,
          });
        }
        if (domain) {
          const checkMod = (mod: string, startNode: ts.Node) => {
            const line = sourceFile.getLineAndCharacterOfPosition(startNode.getStart(sourceFile)).line + 1;
            if (isForbiddenImport(mod)) violations.push({ file: normFile, rule: 'FORBIDDEN_IMPORT', message: `Forbidden import '${mod}' detected.`, line });
            else if (checkFsdBoundary(normFile, domain, mod)) violations.push({ file: normFile, rule: 'FSD_BOUNDARY', message: `FSD boundary violation for import '${mod}' in domain '${domain}'.`, line });
          };
          if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) {
            checkMod(node.moduleSpecifier.text, node);
          } else if (ts.isCallExpression(node) && (node.expression.kind === ts.SyntaxKind.ImportKeyword || (ts.isIdentifier(node.expression) && node.expression.text === 'import')) && node.arguments.length > 0 && ts.isStringLiteral(node.arguments[0])) {
            checkMod(node.arguments[0].text, node);
          }
        }
        ts.forEachChild(node, visit);
      }
      visit(sourceFile);
    }
  }

  return {
    godkand: violations.length === 0,
    violations,
    felmeddelande: violations.length > 0 ? violations.map((x) => `${x.rule} @ ${x.file}: ${x.message}`).join('; ') : undefined,
  };
}
