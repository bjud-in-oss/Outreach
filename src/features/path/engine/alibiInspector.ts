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

export function inspectTestAlibis(testKod: string, options?: AlibiInspectOptions): AlibiInspectResult {
  const filePath = options?.filePath || 'virtual.test.ts';
  const sourceFile = ts.createSourceFile(filePath, testKod, ts.ScriptTarget.Latest, true);

  const violations: string[] = [];
  let testCaseCount = 0;

  const allIdentifiers = new Set<string>();
  const importedNames = new Set<string>();
  const localDeclaredNames = new Set<string>();
  const calledNames = new Set<string>();
  const spiesCalled: string[] = [];

  function walk(node: ts.Node) {
    if (ts.isIdentifier(node)) {
      allIdentifiers.add(node.text);
    }

    if (ts.isImportDeclaration(node)) {
      const clause = node.importClause;
      if (clause) {
        if (clause.name) {
          importedNames.add(clause.name.text);
        }
        if (clause.namedBindings) {
          const b = clause.namedBindings;
          if (ts.isNamespaceImport(b)) {
            importedNames.add(b.name.text);
          } else if (ts.isNamedImports(b)) {
            for (const elem of b.elements) {
              importedNames.add(elem.name.text);
            }
          }
        }
      }
    }

    if (ts.isFunctionDeclaration(node) && node.name) {
      localDeclaredNames.add(node.name.text);
    }

    if (ts.isVariableStatement(node)) {
      for (const decl of node.declarationList.declarations) {
        if (ts.isIdentifier(decl.name) && decl.initializer) {
          const init = decl.initializer;
          if (ts.isArrowFunction(init) || ts.isFunctionExpression(init) || ts.isFunctionDeclaration(init)) {
            localDeclaredNames.add(decl.name.text);
          }
        }
      }
    }

    if (ts.isCallExpression(node)) {
      const callee = node.expression;
      let isTestCall = false;
      if (ts.isIdentifier(callee)) {
        if (callee.text === 'it' || callee.text === 'test') {
          isTestCall = true;
        }
      } else if (ts.isPropertyAccessExpression(callee)) {
        if (ts.isIdentifier(callee.expression) && (callee.expression.text === 'it' || callee.expression.text === 'test')) {
          const mod = callee.name.text;
          if (mod === 'only' || mod === 'concurrent' || mod === 'sequential') {
            isTestCall = true;
          }
        }
      }
      if (isTestCall) {
        testCaseCount++;
      }

      function getCalledIds(expr: ts.Expression): string[] {
        if (ts.isIdentifier(expr)) return [expr.text];
        if (ts.isPropertyAccessExpression(expr)) {
          return [...getCalledIds(expr.expression), expr.name.text];
        }
        return [];
      }
      const ids = getCalledIds(node.expression);
      for (const id of ids) {
        calledNames.add(id);
      }

      const getCallStr = (expr: ts.Expression): string => {
        if (ts.isIdentifier(expr)) return expr.text;
        if (ts.isPropertyAccessExpression(expr)) {
          return getCallStr(expr.expression) + '.' + expr.name.text;
        }
        return '';
      };
      const callStr = getCallStr(node.expression);
      if (callStr) {
        if (callStr === 'fs.readFileSync' || callStr === 'readFileSync' || callStr === 'fs.readFile' || callStr === 'process.exit') {
          violations.push(`Otillåtet anrop: ${callStr} i testkod`);
        }
        if (callStr.includes('toBeInTheDocument') || callStr.includes('toHaveAttribute')) {
          violations.push(`Otillåtet anrop: matcher ${callStr} utan jest-dom konfiguration`);
        }
        if (callStr.includes('vi.fn') || callStr.includes('vi.spyOn') || callStr.includes('jest.fn')) {
          spiesCalled.push(callStr);
        }
      }

      const cleanSource = node.getText().replace(/\s+/g, '');
      if (cleanSource.includes('expect(true).to.be.true') || cleanSource.includes('expect(false).to.be.false')) {
        violations.push('Tautologisk assertion: expect(true/false).to.be.true/false');
      } else {
        const expr = node.expression;
        if (ts.isPropertyAccessExpression(expr) && node.arguments.length === 1) {
          const methodName = expr.name.text;
          if (methodName === 'toBe' || methodName === 'toEqual' || methodName === 'toStrictEqual') {
            const receiver = expr.expression;
            if (ts.isCallExpression(receiver) && ts.isIdentifier(receiver.expression) && receiver.expression.text === 'expect' && receiver.arguments.length === 1) {
              const expectArg = receiver.arguments[0];
              const matchArg = node.arguments[0];

              let isTaut = false;
              if ((expectArg.kind === ts.SyntaxKind.TrueKeyword && matchArg.kind === ts.SyntaxKind.TrueKeyword) ||
                  (expectArg.kind === ts.SyntaxKind.FalseKeyword && matchArg.kind === ts.SyntaxKind.FalseKeyword)) {
                isTaut = true;
              } else if (ts.isIdentifier(expectArg) && ts.isIdentifier(matchArg) && expectArg.text === matchArg.text) {
                if (expectArg.text === 'true' || expectArg.text === 'false') {
                  isTaut = true;
                }
              } else if (ts.isStringLiteral(expectArg) && ts.isStringLiteral(matchArg) && expectArg.text === matchArg.text) {
                isTaut = true;
              } else if (ts.isNumericLiteral(expectArg) && ts.isNumericLiteral(matchArg) && expectArg.text === matchArg.text) {
                isTaut = true;
              }

              if (isTaut) {
                violations.push(`Tautologisk assertion: identiskt uttryck i expect och ${methodName}`);
              }
            }
          }
        }
      }
    }

    if (ts.isAsExpression(node) || ts.isTypeAssertionExpression(node)) {
      if (node.type.kind === ts.SyntaxKind.AnyKeyword) {
        violations.push('Otillåtet typtvång med as any');
      }
    }

    ts.forEachChild(node, walk);
  }

  ts.forEachChild(sourceFile, walk);

  const validAnchors = ['emit', 'addEventListener', 'dispatchEvent', 'fetch', 'WebSocket', 'AudioContext', 'EventBus', 'swarmEventBus', 'crypto'];
  const hasAnchor = validAnchors.some(anchor => allIdentifiers.has(anchor));
  if (spiesCalled.length > 0 && !hasAnchor) {
    violations.push('Otillåtet anrop: spion utan erkänt körtidsankare');
  }

  const minRequired = options?.minTests !== undefined ? options.minTests : (options?.requiredCalls ? 0 : 1);
  if (testCaseCount < minRequired) {
    violations.push(`För få testfall: hittade ${testCaseCount}, krävde minst ${minRequired}`);
  }

  if (options?.requiredCalls) {
    for (const req of options.requiredCalls) {
      const isCalled = calledNames.has(req);
      const isLocallyDeclaredWithoutImport = localDeclaredNames.has(req) && !importedNames.has(req);
      if (!isCalled) {
        violations.push(`Krav på funktion ej uppfyllt: ${req} anropas ej`);
      } else if (isLocallyDeclaredWithoutImport) {
        violations.push(`Krav på funktion underkänd: ${req} är lokalt skuggad utan import`);
      }
    }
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
