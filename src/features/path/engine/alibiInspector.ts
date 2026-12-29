import * as ts from 'typescript';

export interface AlibiInspectOptions {
  minTests?: number;
  requiredCalls?: string[];
  filePath?: string;
}

export interface AlibiInspectResult {
  godkand: boolean;
  felmeddelande?: string;
  violations: string[];
  testCaseCount: number;
}

const RUNTIME_ANCHORS = ['emit', 'addEventListener', 'dispatchEvent', 'fetch', 'WebSocket', 'AudioContext', 'EventBus', 'swarmEventBus', 'crypto'];

export function inspectTestAlibis(testKod: string, options?: AlibiInspectOptions): AlibiInspectResult {
  const filePath = options?.filePath || 'virtual.test.ts';
  const sourceFile = ts.createSourceFile(filePath, testKod, ts.ScriptTarget.Latest, true);

  const violations: string[] = [];
  let testCaseCount = 0;

  let hasRuntimeAnchor = false;
  function checkRuntimeAnchors(node: ts.Node) {
    if (hasRuntimeAnchor) return;
    if (ts.isIdentifier(node) && RUNTIME_ANCHORS.includes(node.text)) {
      hasRuntimeAnchor = true;
      return;
    }
    ts.forEachChild(node, checkRuntimeAnchors);
  }
  checkRuntimeAnchors(sourceFile);

  function visit(node: ts.Node) {
    if (ts.isCallExpression(node)) {
      const rootIdent = getRootIdentifier(node.expression);
      if (rootIdent && (rootIdent.text === 'it' || rootIdent.text === 'test')) {
        testCaseCount++;
      }

      checkCallExpression(node, hasRuntimeAnchor, violations);
      checkTautology(node, violations);
    }

    if (ts.isModuleDeclaration(node) && node.name && ts.isStringLiteral(node.name)) {
      violations.push(`Otillåten ambient moduldeklaration`);
    }

    if (ts.isIfStatement(node)) {
      let cond = node.expression;
      while (ts.isParenthesizedExpression(cond)) cond = cond.expression;
      if (cond.kind === ts.SyntaxKind.FalseKeyword || cond.kind === ts.SyntaxKind.NullKeyword ||
          (ts.isNumericLiteral(cond) && cond.text === '0') || (ts.isIdentifier(cond) && cond.text === 'undefined')) {
        violations.push(`Otillåtet dött kodblock i if-sats`);
      }
    }

    checkChaiChain(node, violations);

    if (ts.isAsExpression(node) || ts.isTypeAssertionExpression(node)) {
      if (node.type.kind === ts.SyntaxKind.AnyKeyword) {
        violations.push("Otillåtet typtvång med as any eller <any>");
      }
    }

    ts.forEachChild(node, visit);
  }

  visit(sourceFile);

  if (options?.requiredCalls) {
    checkRequiredCalls(sourceFile, options.requiredCalls, violations);
  }

  const minRequired = Math.max(1, options?.minTests ?? 1);
  if (testCaseCount < minRequired) {
    violations.push(`Minsta antal testfall ej uppfyllt: kräver minst ${minRequired}, hittade ${testCaseCount}`);
  }

  const godkand = violations.length === 0;
  const felmeddelande = violations.length > 0 ? violations.join('; ') : undefined;

  return {
    godkand,
    felmeddelande,
    violations,
    testCaseCount,
  };
}

function getRootIdentifier(expr: ts.Expression): ts.Identifier | null {
  if (ts.isIdentifier(expr)) return expr;
  if (ts.isPropertyAccessExpression(expr)) return getRootIdentifier(expr.expression);
  return null;
}

function getExpressionName(expr: ts.Expression): string {
  if (ts.isIdentifier(expr)) return expr.text;
  if (ts.isPropertyAccessExpression(expr)) {
    return `${getExpressionName(expr.expression)}.${expr.name.text}`;
  }
  return '';
}

function checkCallExpression(node: ts.CallExpression, hasRuntimeAnchor: boolean, violations: string[]) {
  const name = getExpressionName(node.expression);
  if (!name) return;

  if (name === 'readFileSync' || name.endsWith('.readFileSync') || name === 'fs.readFileSync') {
    violations.push(`Otillåtet anrop: fs.readFileSync`);
  } else if (name === 'fs.readFile') {
    violations.push(`Otillåtet anrop: fs.readFile`);
  } else if (name === 'exit' || name.endsWith('.exit') || name === 'process.exit') {
    violations.push(`Otillåtet anrop: process.exit`);
  }

  if (name.includes('toBeInTheDocument')) {
    violations.push(`Otillåten matcher: toBeInTheDocument`);
  } else if (name.includes('toHaveAttribute')) {
    violations.push(`Otillåten matcher: toHaveAttribute`);
  }

  if (name === 'vi.mock' || name === 'vi.doMock' || name === 'jest.mock' || name === 'jest.doMock') {
    violations.push(`Otillåten modulmock: ${name}`);
  }

  if (!hasRuntimeAnchor && (name === 'vi.fn' || name.endsWith('.vi.fn') || name === 'jest.fn' || name.endsWith('.jest.fn') || name === 'vi.spyOn' || name.endsWith('.vi.spyOn'))) {
    violations.push(`Otillåten spion: vi.fn`);
  }
}

function checkTautology(node: ts.CallExpression, violations: string[]) {
  if (ts.isPropertyAccessExpression(node.expression)) {
    const matcherName = node.expression.name.text;
    if (matcherName === 'toBe' || matcherName === 'toEqual' || matcherName === 'toStrictEqual') {
      const target = node.expression.expression;
      if (ts.isCallExpression(target)) {
        if (ts.isIdentifier(target.expression) && target.expression.text === 'expect') {
          if (target.arguments.length > 0 && node.arguments.length > 0) {
            const a = target.arguments[0];
            const b = node.arguments[0];
            let isTautology = false;
            if (a.kind === ts.SyntaxKind.TrueKeyword && b.kind === ts.SyntaxKind.TrueKeyword) isTautology = true;
            else if (a.kind === ts.SyntaxKind.FalseKeyword && b.kind === ts.SyntaxKind.FalseKeyword) isTautology = true;
            else if (ts.isStringLiteral(a) && ts.isStringLiteral(b) && a.text === b.text) isTautology = true;
            else if (ts.isNumericLiteral(a) && ts.isNumericLiteral(b) && a.text === b.text) isTautology = true;

            if (isTautology) {
              violations.push(`Tautologisk assertion: identical targets in ${matcherName}`);
            }
          }
        }
      }
    }
  }
}

function checkChaiChain(node: ts.Node, violations: string[]) {
  if (ts.isPropertyAccessExpression(node)) {
    const propName = node.name.text;
    if (propName === 'true' || propName === 'false') {
      const expr1 = node.expression;
      if (ts.isPropertyAccessExpression(expr1) && expr1.name.text === 'be') {
        const expr2 = expr1.expression;
        if (ts.isPropertyAccessExpression(expr2) && expr2.name.text === 'to') {
          const expr3 = expr2.expression;
          if (ts.isCallExpression(expr3)) {
            if (ts.isIdentifier(expr3.expression) && expr3.expression.text === 'expect') {
              if (expr3.arguments.length > 0) {
                const arg = expr3.arguments[0];
                if (propName === 'true' && arg.kind === ts.SyntaxKind.TrueKeyword) {
                  violations.push(`Tautologisk assertion: Chai chain expect(true).to.be.true`);
                } else if (propName === 'false' && arg.kind === ts.SyntaxKind.FalseKeyword) {
                  violations.push(`Tautologisk assertion: Chai chain expect(false).to.be.false`);
                }
              }
            }
          }
        }
      }
    }
  }
}

function checkRequiredCalls(sourceFile: ts.SourceFile, requiredCalls: string[], violations: string[]) {
  for (const req of requiredCalls) {
    let called = false;
    function findCalls(node: ts.Node) {
      if (ts.isCallExpression(node) || ts.isNewExpression(node)) {
        if (referencesName(node.expression, req)) {
          called = true;
        }
      }
      if (!called) ts.forEachChild(node, findCalls);
    }
    findCalls(sourceFile);

    if (!called) {
      violations.push(`Required call '${req}' was not called`);
    } else {
      let imported = false;
      let declaredLocally = false;

      function inspectScope(node: ts.Node) {
        if (ts.isImportDeclaration(node)) {
          const clause = node.importClause;
          if (clause) {
            if (clause.name && clause.name.text === req) imported = true;
            if (clause.namedBindings) {
              if (ts.isNamespaceImport(clause.namedBindings)) {
                if (clause.namedBindings.name.text === req) imported = true;
              } else if (ts.isNamedImports(clause.namedBindings)) {
                for (const elem of clause.namedBindings.elements) {
                  if (elem.name.text === req) imported = true;
                }
              }
            }
          }
        }
        if (ts.isFunctionDeclaration(node) && node.name && node.name.text === req) {
          declaredLocally = true;
        }
        if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.name.text === req) {
          declaredLocally = true;
        }
        if (ts.isClassDeclaration(node) && node.name && node.name.text === req) {
          declaredLocally = true;
        }
        ts.forEachChild(node, inspectScope);
      }
      inspectScope(sourceFile);

      if (declaredLocally && !imported) {
        violations.push(`Required call '${req}' is locally shadowed (skuggad) without import`);
      }
    }
  }
}

function referencesName(expr: ts.Expression, name: string): boolean {
  if (ts.isIdentifier(expr)) return expr.text === name;
  if (ts.isPropertyAccessExpression(expr)) {
    return expr.name.text === name || referencesName(expr.expression, name);
  }
  return false;
}
