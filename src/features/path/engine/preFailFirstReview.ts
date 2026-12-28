import ts from 'typescript';
import { z } from 'zod';
import type { SessionAdapter } from '../model/types';

export const PreFailFirstIssueKindSchema = z.enum([
  'LOGISK_MOTSAGELSE',
  'GRANSBROTT_MIN_MAX',
  'SKIFTLAGESKANSLIG_PROSA',
  'PAHITTAT_KONTRAKT',
  'SAKNAD_NEGATIV_TACKNING',
  'URVATTNAD_ASSERTION',
  'GLOBAL_KAPNING',
]);

export type PreFailFirstIssueKind = z.infer<typeof PreFailFirstIssueKindSchema>;

export const PreFailFirstFindingSchema = z.object({
  kategori: PreFailFirstIssueKindSchema,
  radnummer: z.number().int().min(1),
  beskrivning: z.string().min(1),
});

export type PreFailFirstFinding = z.infer<typeof PreFailFirstFindingSchema>;

export const PreFailFirstReviewResultSchema = z.object({
  godkand: z.boolean(),
  fynd: z.array(PreFailFirstFindingSchema).default([]),
  sammanfattning: z.string().optional(),
});

export type PreFailFirstReviewResult = z.infer<typeof PreFailFirstReviewResultSchema>;

export type PreFailFirstGranskare = (input: {
  testFilVag: string;
  testKod: string;
  tsFel: string[];
}) => Promise<PreFailFirstReviewResult>;

function getStartLine(node: ts.Node, sourceFile: ts.SourceFile): number {
  return sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1;
}

export function findUnawaitedAsyncAssertionLines(testKod: string, filePath = 'virtual.test.ts'): number[] {
  const sourceFile = ts.createSourceFile(filePath, testKod, ts.ScriptTarget.ES2022, true);
  const unawaitedLines: number[] = [];

  function visit(node: ts.Node) {
    if (ts.isExpressionStatement(node)) {
      let isAwaited = false;
      let expr = node.expression;
      while (ts.isAwaitExpression(expr)) {
        isAwaited = true;
        expr = expr.expression;
      }
      let current: ts.Node = expr;
      let hasChainedPromiseMethod = false;

      while (ts.isCallExpression(current) || ts.isPropertyAccessExpression(current)) {
        if (ts.isPropertyAccessExpression(current)) {
          const propName = current.name.text;
          if (['rejects', 'resolves', 'then', 'catch', 'finally', 'reject'].includes(propName)) {
            hasChainedPromiseMethod = true;
          }
          current = current.expression;
        } else if (ts.isCallExpression(current)) {
          current = current.expression;
        }
      }

      if (hasChainedPromiseMethod && !isAwaited) {
        const line = getStartLine(expr, sourceFile);
        if (!unawaitedLines.includes(line)) {
          unawaitedLines.push(line);
        }
      }
    }
    ts.forEachChild(node, visit);
  }

  ts.forEachChild(sourceFile, visit);
  return unawaitedLines;
}

function isMutationRoot(node: ts.Expression): boolean {
  if (ts.isIdentifier(node)) {
    const name = node.text;
    return name === 'console' || name === 'window' || name === 'global' || name === 'globalThis';
  }
  if (ts.isPropertyAccessExpression(node)) {
    return isMutationRoot(node.expression);
  }
  if (ts.isParenthesizedExpression(node) || ts.isAsExpression(node) || ts.isTypeAssertionExpression(node)) {
    return isMutationRoot(node.expression);
  }
  return false;
}

export function findGlobalMutationLines(testKod: string, filePath = 'virtual.test.ts'): number[] {
  const sourceFile = ts.createSourceFile(filePath, testKod, ts.ScriptTarget.ES2022, true);
  const mutLines: number[] = [];

  function visit(node: ts.Node) {
    if (ts.isBinaryExpression(node)) {
      if (node.operatorToken.kind === ts.SyntaxKind.EqualsToken) {
        if (isMutationRoot(node.left)) {
          const line = getStartLine(node, sourceFile);
          if (!mutLines.includes(line)) mutLines.push(line);
        }
      }
    } else if (ts.isCallExpression(node)) {
      if (ts.isPropertyAccessExpression(node.expression)) {
        const obj = node.expression.expression;
        const prop = node.expression.name.text;
        if (obj.getText(sourceFile) === 'Object') {
          if (prop === 'assign' || prop === 'defineProperty' || prop === 'defineProperties') {
            if (node.arguments.length > 0 && isMutationRoot(node.arguments[0])) {
              const line = getStartLine(node, sourceFile);
              if (!mutLines.includes(line)) mutLines.push(line);
            }
          }
        }
      }
    }
    ts.forEachChild(node, visit);
  }

  ts.forEachChild(sourceFile, visit);
  return mutLines;
}

export function byggForgranskningsAnkare(params: {
  biljettKontrakt: string;
  testFilVag: string;
  testKod: string;
  befintligaMalfiler?: Record<string, string>;
  tsFel?: string[];
  maxKontraktTecken?: number;
}): string {
  const maxTecken = params.maxKontraktTecken ?? 6500;
  let traktat = params.biljettKontrakt;

  traktat = traktat.replace(/Målfiler:\s*([^\r\n]+)/gim, (_, paths) => {
    return 'Målfiler: ' + (paths as string).split(' ').map(() => 'SKRIVSKYDDAD REFERENS').join(' ');
  });
  traktat = traktat.replace(/(?:målfil|Målfil)\s+([^\s\r\n]+)/g, () => 'målfil SKRIVSKYDDAD REFERENS');

  if (traktat.length > maxTecken) {
    traktat = traktat.slice(0, maxTecken) + '\n... [KONTRAKT TRUNKERAT VID MAXGRÄNS]';
  }

  const rader = params.testKod.split('\n');
  const numreradKod = rader
    .map((rad, idx) => `${idx + 1}. ${rad}`)
    .join('\n');

  const tsErrBlock = params.tsFel && params.tsFel.length > 0
    ? `\n\nBEFINTLIGA TS-FEL I KÖRTID:\n${params.tsFel.join('\n')}`
    : '\n\nINGA AKTIVA TS-FEL DETEKTERADE.';

  const malFilerBlock = params.befintligaMalfiler && Object.keys(params.befintligaMalfiler).length > 0
    ? `\n\nBEFINTLIGA MÅLFILER (SKRIVSKYDDAD REFERENS):\n` + Object.entries(params.befintligaMalfiler).map(([vag, innehall]) => {
        const basename = vag.split(/[/\\]/).pop() || vag;
        return `--- ${basename} ---\n${innehall}`;
      }).join('\n\n')
    : '\n\nGASTAT FLÖDE (INGA BEFINTLIGA MÅLFILER ANGIVNA).';

  return `=== FÖRGRANSKNINGSANKARE ===
KONTRAKTSTEXT:
${traktat}
${malFilerBlock}${tsErrBlock}

EXAKT KODSTRÖM FÖR TESTFIL (${params.testFilVag}):
${numreradKod}
===============================`;
}

export async function korSemantiskTestGranskning(
  adapter: SessionAdapter,
  params: {
    biljettKontrakt: string;
    testFilVag: string;
    testKod: string;
    befintligaMalfiler?: Record<string, string>;
    tsFel?: string[];
  }
): Promise<PreFailFirstReviewResult> {
  const ankare = byggForgranskningsAnkare({
    biljettKontrakt: params.biljettKontrakt,
    testFilVag: params.testFilVag,
    testKod: params.testKod,
    befintligaMalfiler: params.befintligaMalfiler,
    tsFel: params.tsFel,
  });

  const promptText = `Utför semantisk granskning av följande testkod och kontrakt.
Instruktioner:
1. Identifiera URVATTNAD_ASSERTION, logiska motsägelser, gränsbrott (min/max), saknad negativ täckning.
2. Friande av strängliteral-fixtures: ren jämförelse av strängar i expect utan testlogik är tillåtet.
3. Trimma och analysera radskiften noga.
4. Svara ENBART i ett Markdown JSON-block som matchar PreFailFirstReviewResultSchema.

${ankare}`;

  const res = await adapter.skicka({
    systemInstruction: 'Du är en strikt semantisk granskare för testkvalitet. Du svarar uteslutande med ett JSON-objekt förankrat i PreFailFirstReviewResultSchema.',
    userPrompt: promptText,
    thinkingLevel: 'MINIMAL',
  });

  const svar = res.svar || '';
  const jsonMatch = svar.match(/```(?:json)?\s*(\{[\s\S]*?\})\s*```/);
  const jsonStr = jsonMatch ? jsonMatch[1].trim() : svar.trim();

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonStr);
  } catch (e) {
    throw new Error(`Semantisk granskning misslyckades: Kunde ej parsa JSON. Rådatan var:\n${svar}`);
  }

  const validation = PreFailFirstReviewResultSchema.safeParse(parsed);
  if (!validation.success) {
    throw new Error(`Semantisk granskning misslyckades: Valideringsfel mot schema eller okänd kategori i fynd. Detaljer: ${JSON.stringify(validation.error.format())}`);
  }

  const resultat = validation.data;
  if (resultat.fynd && resultat.fynd.length > 0) {
    return {
      ...resultat,
      godkand: false,
    };
  }

  return resultat;
}
