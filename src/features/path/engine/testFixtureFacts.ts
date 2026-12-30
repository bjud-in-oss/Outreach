import ts from 'typescript';
import { z } from 'zod';

export const TestFixtureFactSchema = z.object({
  variabelNamn: z.string().min(1),
  deklarationsRad: z.number().int().min(1),
  teckenLangd: z.number().int().min(0),
  antalRader: z.number().int().min(1),
  rader: z.array(z.string()),
});

export type TestFixtureFact = z.infer<typeof TestFixtureFactSchema>;

function getStartLine(node: ts.Node, sourceFile: ts.SourceFile): number {
  return sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1;
}

function evaluateStaticFixture(expr: ts.Expression, sourceFile: ts.SourceFile): { str: string; valid: boolean } {
  if (ts.isStringLiteral(expr) || ts.isNoSubstitutionTemplateLiteral(expr)) {
    return { str: expr.text, valid: true };
  }

  if (ts.isCallExpression(expr)) {
    const fn = expr.expression;
    if (ts.isPropertyAccessExpression(fn) && fn.name.text === 'trim' && expr.arguments.length === 0) {
      const inner = evaluateStaticFixture(fn.expression, sourceFile);
      if (inner.valid) {
        return { str: inner.str.trim(), valid: true };
      }
    }

    if (ts.isPropertyAccessExpression(fn) && fn.name.text === 'join') {
      const arrLiteral = fn.expression;
      if (ts.isArrayLiteralExpression(arrLiteral)) {
        const strList: string[] = [];
        for (const elem of arrLiteral.elements) {
          const evalElem = evaluateStaticFixture(elem, sourceFile);
          if (!evalElem.valid) {
            return { str: '', valid: false };
          }
          strList.push(evalElem.str);
        }

        let sep = ',';
        if (expr.arguments.length === 1 && ts.isStringLiteral(expr.arguments[0])) {
          sep = expr.arguments[0].text;
        } else if (expr.arguments.length > 1) {
          return { str: '', valid: false };
        }

        return { str: strList.join(sep), valid: true };
      }
    }

    if (ts.isPropertyAccessExpression(fn) && fn.name.text === 'repeat') {
      const receiver = fn.expression;
      const inner = evaluateStaticFixture(receiver, sourceFile);
      if (inner.valid && expr.arguments.length === 1) {
        const arg = expr.arguments[0];
        const numVal = ts.isNumericLiteral(arg)
          ? Number(arg.text)
          : parseFloat(arg.getText(sourceFile));
        if (!Number.isNaN(numVal) && Number.isInteger(numVal) && numVal >= 0 && numVal <= 100000) {
          return { str: inner.str.repeat(numVal), valid: true };
        }
      }
    }
  }

  return { str: '', valid: false };
}

export function extractTestFixtureFacts(
  testKod: string,
  filePath = 'virtual.test.ts'
): TestFixtureFact[] {
  const sourceFile = ts.createSourceFile(filePath, testKod, ts.ScriptTarget.ES2022, true);
  const facts: TestFixtureFact[] = [];

  function visit(node: ts.Node) {
    if (ts.isVariableDeclaration(node) && node.name && ts.isIdentifier(node.name) && node.initializer) {
      const variabelNamn = node.name.text;
      const res = evaluateStaticFixture(node.initializer, sourceFile);
      if (res.valid) {
        const deklarationsRad = getStartLine(node, sourceFile);
        const rader = res.str.split('\n');
        const fact = {
          variabelNamn,
          deklarationsRad,
          teckenLangd: res.str.length,
          antalRader: rader.length,
          rader,
        };
        const parsed = TestFixtureFactSchema.safeParse(fact);
        if (parsed.success) {
          facts.push(parsed.data);
        }
      }
    }
    ts.forEachChild(node, visit);
  }

  ts.forEachChild(sourceFile, visit);
  return facts;
}

export function formatTestFixtureFacts(
  facts: TestFixtureFact[],
  maxRaderPerFixture = 12
): string {
  if (facts.length === 0) {
    return '';
  }

  return facts
    .map((fact) => {
      const header = `- ${fact.variabelNamn} (rad ${fact.deklarationsRad}): ${fact.teckenLangd} tecken, ${fact.antalRader} rader`;
      if (fact.antalRader <= 1) {
        return header;
      }

      const linesToDisplay = Math.min(fact.rader.length, Math.max(1, maxRaderPerFixture));
      const bodyLines: string[] = [];

      for (let i = 0; i < linesToDisplay; i++) {
        bodyLines.push(`  ${i + 1}: ${fact.rader[i]}`);
      }

      if (fact.rader.length > linesToDisplay) {
        const remaining = fact.rader.length - linesToDisplay;
        bodyLines.push(`  ... (+${remaining} rader)`);
      }

      return `${header}\n${bodyLines.join('\n')}`;
    })
    .join('\n');
}
