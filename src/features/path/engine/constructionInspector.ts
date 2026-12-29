import ts from 'typescript';
import { normalizeVirtualPath } from './inMemoryTypeCheck';
import { findGlobalMutationLines } from './preFailFirstReview';

export type ConstructionViolationRule = 'EMPTY_CATCH' | 'FORBIDDEN_IMPORT' | 'FSD_BOUNDARY' | 'LINE_LIMIT' | 'SCOPE_VIOLATION' | 'TYPE_CHEAT' | 'GLOBAL_MUTATION';
export interface ConstructionViolation { file: string; rule: ConstructionViolationRule; message: string; line?: number; }
export interface ConstructionInspectOptions { isMaint?: boolean; targetFiles?: string[]; allowedFiles?: string[]; previousFiles?: Record<string, string>; }
export interface ConstructionInspectResult { godkand: boolean; violations: ConstructionViolation[]; felmeddelande?: string; }

function getScriptKind(f: string): ts.ScriptKind {
  if (f.endsWith('.tsx')) return ts.ScriptKind.TSX;
  if (f.endsWith('.ts')) return ts.ScriptKind.TS;
  if (f.endsWith('.jsx')) return ts.ScriptKind.JSX;
  if (f.endsWith('.js')) return ts.ScriptKind.JS;
  return ts.ScriptKind.Unknown;
}

function isTestFile(f: string): boolean { return /(^|\/)__tests__\/|\.(test|spec|legacy)\.[tj]sx?$/i.test(f); }

export function findTypeCheatIssues(code: string, filePath?: string): Array<{ line: number; message: string }> {
  const normFile = filePath ? normalizeVirtualPath(filePath) : 'unknown.ts';
  const scriptKind = getScriptKind(normFile);
  const sf = ts.createSourceFile(normFile, code, ts.ScriptTarget.ES2022, true, scriptKind);
  const issues: Array<{ line: number; message: string }> = [];

  function unwrapParens(node: ts.Expression): ts.Expression {
    let curr = node;
    while (ts.isParenthesizedExpression(curr)) {
      curr = curr.expression;
    }
    return curr;
  }

  function isAnyType(typeNode: ts.TypeNode | undefined): boolean {
    if (!typeNode) return false;
    return typeNode.kind === ts.SyntaxKind.AnyKeyword;
  }

  function checkNode(node: ts.Node) {
    if (ts.isAsExpression(node)) {
      if (isAnyType(node.type)) {
        const line = sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;
        issues.push({ line, message: 'Forbidden "as any" cast detected.' });
      }
    }

    if (ts.isTypeAssertionExpression(node)) {
      if (isAnyType(node.type)) {
        const line = sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;
        issues.push({ line, message: 'Forbidden "<any>" cast detected.' });
      }
    }

    if (ts.isBinaryExpression(node) &&
      (node.operatorToken.kind === ts.SyntaxKind.EqualsEqualsToken ||
        node.operatorToken.kind === ts.SyntaxKind.EqualsEqualsEqualsToken ||
        node.operatorToken.kind === ts.SyntaxKind.ExclamationEqualsToken ||
        node.operatorToken.kind === ts.SyntaxKind.ExclamationEqualsEqualsToken)) {
      const left = unwrapParens(node.left);
      const right = unwrapParens(node.right);

      const isLeftCast = ts.isAsExpression(left) || ts.isTypeAssertionExpression(left);
      const isRightCast = ts.isAsExpression(right) || ts.isTypeAssertionExpression(right);

      if (isLeftCast && isRightCast) {
        const line = sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;
        issues.push({ line, message: 'Both sides of binary comparison are type casts.' });
      }
    }

    ts.forEachChild(node, checkNode);
  }

  checkNode(sf);
  return issues;
}

const forbiddenBare = new Set(['fs', 'fs/promises', 'path', 'child_process', 'module', 'url', 'os', 'crypto']);

function checkImport(importPath: string, node: ts.Node, sf: ts.SourceFile, normFile: string, curDom: string, violations: ConstructionViolation[]) {
  if (importPath === 'vitest' || importPath.startsWith('vitest/') || importPath.startsWith('vitest\\') || importPath.startsWith('@testing-library/') || importPath.startsWith('node:') || forbiddenBare.has(importPath)) {
    const line = sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;
    violations.push({ file: normFile, rule: 'FORBIDDEN_IMPORT', message: `Forbidden import: '${importPath}'.`, line });
  }

  const aliasMatch = importPath.match(/^@\/features\/([^/]+)(\/.*)?$/);
  if (aliasMatch) {
    const targetDom = aliasMatch[1];
    if (targetDom !== curDom && targetDom !== 'shared') {
      const line = sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;
      violations.push({ file: normFile, rule: 'FSD_BOUNDARY', message: `FSD boundary violation: '${targetDom}'.`, line });
    }
  } else if (importPath.startsWith('./') || importPath.startsWith('../')) {
    const lastSlash = normFile.lastIndexOf('/');
    const fileDir = lastSlash !== -1 ? normFile.substring(0, lastSlash) : '';
    const resolved = normalizeVirtualPath(fileDir + '/' + importPath);
    const resolvedMatch = resolved.match(/^src\/features\/([^/]+)(\/.*)?$/);
    if (resolvedMatch) {
      const targetDom = resolvedMatch[1];
      if (targetDom !== curDom && targetDom !== 'shared') {
        const line = sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;
        violations.push({ file: normFile, rule: 'FSD_BOUNDARY', message: `FSD boundary relative violation: '${targetDom}'.`, line });
      }
    }
  }
}

function inspectAST(node: ts.Node, sf: ts.SourceFile, normFile: string, dom: string | null, violations: ConstructionViolation[]) {
  if (ts.isCatchClause(node) && node.block.statements.length === 0) {
    const line = sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;
    violations.push({ file: normFile, rule: 'EMPTY_CATCH', message: 'Empty catch clause.', line });
  }

  if (dom !== null) {
    let importPath: string | null = null;
    let importNode: ts.Node | null = null;

    if (ts.isImportDeclaration(node) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) {
      importPath = node.moduleSpecifier.text; importNode = node.moduleSpecifier;
    } else if (ts.isExportDeclaration(node) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) {
      importPath = node.moduleSpecifier.text; importNode = node.moduleSpecifier;
    } else if (ts.isImportEqualsDeclaration(node) && ts.isExternalModuleReference(node.moduleReference) && ts.isStringLiteral(node.moduleReference.expression)) {
      importPath = node.moduleReference.expression.text; importNode = node.moduleReference.expression;
    } else if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword && node.arguments.length > 0 && ts.isStringLiteral(node.arguments[0])) {
      importPath = (node.arguments[0] as ts.StringLiteral).text; importNode = node.arguments[0];
    }

    if (importPath !== null && importNode !== null) {
      checkImport(importPath, importNode, sf, normFile, dom, violations);
    }
  }
  ts.forEachChild(node, (c) => inspectAST(c, sf, normFile, dom, violations));
}

export function inspectConstructionFiles(files: Record<string, string>, options?: ConstructionInspectOptions): ConstructionInspectResult {
  const targetSet = options?.targetFiles ? new Set(options.targetFiles.map((f) => normalizeVirtualPath(f))) : null;
  const allowedSet = options?.allowedFiles ? new Set(options.allowedFiles.map((f) => normalizeVirtualPath(f))) : null;
  const violations: ConstructionViolation[] = [];

  for (const [rawPath, content] of Object.entries(files)) {
    const normFile = normalizeVirtualPath(rawPath);
    if (targetSet && targetSet.size > 0 && !targetSet.has(normFile)) continue;

    if (allowedSet && !allowedSet.has(normFile)) {
      const isMaint = Boolean(options?.isMaint);
      const isBarrel = /^src\/features\/[^/]+\/index\.ts$/.test(normFile);
      if (isMaint || !isBarrel) {
        violations.push({ file: normFile, rule: 'SCOPE_VIOLATION', message: `Not allowed: ${normFile}.` });
      }
    }

    const lineCount = content.split('\n').length;
    if (isTestFile(normFile)) {
      if (lineCount > 350) violations.push({ file: normFile, rule: 'LINE_LIMIT', message: `Test line limit exceeded: ${lineCount}.` });
    } else if (/\.[jt]sx?$/i.test(normFile)) {
      if (normFile.startsWith('src/') && normFile.endsWith('.tsx')) {
        if (lineCount > 125) violations.push({ file: normFile, rule: 'LINE_LIMIT', message: `TSX line limit exceeded: ${lineCount}.` });
      } else {
        if (lineCount > 250) violations.push({ file: normFile, rule: 'LINE_LIMIT', message: `Prod line limit exceeded: ${lineCount}.` });
      }
    }

    if (/\.[jt]sx?$/i.test(normFile) && !isTestFile(normFile)) {
      const sf = ts.createSourceFile(normFile, content, ts.ScriptTarget.ES2022, true, getScriptKind(normFile));
      const domMatch = normFile.match(/^src\/features\/([^/]+)\//);
      inspectAST(sf, sf, normFile, domMatch ? domMatch[1] : null, violations);

      const cheatIssues = findTypeCheatIssues(content, normFile);
      if (options?.previousFiles && normFile in options.previousFiles) {
        const prevContent = options.previousFiles[normFile];
        const prevCount = findTypeCheatIssues(prevContent, normFile).length;
        if (cheatIssues.length > prevCount) {
          violations.push({
            file: normFile,
            rule: 'TYPE_CHEAT',
            message: `New TYPE_CHEAT violations added: ${cheatIssues.length - prevCount}.`,
            line: cheatIssues[cheatIssues.length - 1].line
          });
        }
      } else {
        for (const issue of cheatIssues) {
          violations.push({
            file: normFile,
            rule: 'TYPE_CHEAT',
            message: issue.message,
            line: issue.line
          });
        }
      }

      const mutationLines = findGlobalMutationLines(content, normFile);
      if (options?.previousFiles && normFile in options.previousFiles) {
        const prevContent = options.previousFiles[normFile];
        const prevMutationLines = findGlobalMutationLines(prevContent, normFile);
        if (mutationLines.length > prevMutationLines.length) {
          for (let i = prevMutationLines.length; i < mutationLines.length; i++) {
            violations.push({
              file: normFile,
              rule: 'GLOBAL_MUTATION',
              message: 'Global mutation detected.',
              line: mutationLines[i]
            });
          }
        }
      } else {
        for (const line of mutationLines) {
          violations.push({
            file: normFile,
            rule: 'GLOBAL_MUTATION',
            message: 'Global mutation detected.',
            line
          });
        }
      }
    }
  }

  const godkand = violations.length === 0;
  return { godkand, violations, felmeddelande: godkand ? undefined : `Inspection failed with ${violations.length} violations.` };
}
