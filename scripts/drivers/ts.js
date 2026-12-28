/**
 * scripts/drivers/ts.js
 * 
 * OUTREACH COORDINATION ENGINE (v10.4)
 * Fullständig intern AST-grind via TypeScript Compiler API.
 * Täcker kontroll 2, 3, 4, 5, 6 och 7 i matrisen utan externa beroenden.
 */

import fs from 'fs';
import path from 'path';
import ts from 'typescript';
import { runGate2cCheck } from '../lib/gate2cGuard.js';
import { validateTestFileSyntax, findUnawaitedAsyncAssertionLines, findGlobalMutationLines, findTypeCheatIssues, findShadowedRequiredCalls } from '../lib/gate3aSyntaxGuard.js';

const ROOT_DIR = process.cwd();
const args = process.argv.slice(2);

// GATE 2c: AST-KONTROLL MOT TYSTA CATCH-BLOCK (Kontroll 6 & 7)
if (args.includes('--check-catch-blocks')) {
  process.exit(runGate2cCheck(ROOT_DIR, args));
}

// GATE 3a: ALIBI-SPÄRR (Kontroll 2, 3, 4, 5)
if (args.includes('--check-alibi')) {
  const fileIndex = args.indexOf('--file');
  const targetFile = fileIndex !== -1 ? args[fileIndex + 1] : null;

  if (!targetFile || !fs.existsSync(path.resolve(ROOT_DIR, targetFile))) {
    console.error(`❌ Ingen giltig testfil angiven för --check-alibi: ${targetFile}`);
    process.exit(1);
  }

  const fullPath = path.resolve(ROOT_DIR, targetFile);
  const content = fs.readFileSync(fullPath, 'utf-8');

  console.log(`🔒 [Gate 3a AST] Granskar testfil mot alibi-mönster: ${targetFile}`);
  const syntaxResult = validateTestFileSyntax(content, targetFile);
  if (!syntaxResult.valid) {
    console.error(`❌ GATE 3a BROTT (SYNTAXFEL) i ${targetFile}:`);
    console.error(syntaxResult.errors.join('\n'));
    process.exit(1);
  }
  const unawaited = findUnawaitedAsyncAssertionLines(content, targetFile);
  if (unawaited.length > 0) {
    console.error(`❌ GATE 3a BROTT (OAVVAKTAD ASYNC-ASSERTION) i ${targetFile}: rad ${unawaited.join(', ')} saknar await före .rejects/.resolves/.then(). Lägg till async () => och await!`);
    process.exit(1);
  }
  const globMut = findGlobalMutationLines(content, targetFile);
  if (globMut.length > 0) {
    console.error(`❌ GATE 3a BROTT (GLOBAL KAPNING) i ${targetFile}: rad ${globMut.join(', ')} muterar console/window/globalThis. Injicera callback/env i stället!`);
    process.exit(1);
  }
  const anyCasts = findTypeCheatIssues(content, targetFile).filter((m) => m.startsWith('as any'));
  if (anyCasts.length > 0) {
    console.error(`❌ GATE 3a BROTT (AS ANY I TEST) i ${targetFile}: ${anyCasts.join(', ')}. Använd 'as never' eller 'unknown'!`);
    process.exit(1);
  }

  const sf = ts.createSourceFile(fullPath, content, ts.ScriptTarget.Latest, true);

  let hasSpies = false;
  let hasRuntimeAnchor = false;
  let hasTautologyAssertion = false;
  let hasSourceTextAssertion = false;
  let hasToStringCall = false;
  let hasIllegalFsRead = false;
  let hasForbiddenPortFactoryMock = false;
  let forbiddenPortFactoryName = '';
  let calledFns = new Set();
  const requiredCalls = [];
  const minTestsIdx = args.indexOf('--min-tests');
  const minTests = (minTestsIdx !== -1 && minTestsIdx + 1 < args.length) ? (parseInt(args[minTestsIdx + 1], 10) || 0) : 0;
  let testCaseCount = 0;
  const requiredCallsIndex = args.indexOf('--require-calls');
  if (requiredCallsIndex !== -1 && requiredCallsIndex + 1 < args.length) {
    const rawCalls = args[requiredCallsIndex + 1];
    rawCalls.split(',').forEach(c => requiredCalls.push(c.trim()));
  }
  const PORT_FACTORIES = ['skapaAvsiktsport', 'skapaProvningsport', 'skapaKonstruktionsport', 'skapaBesiktningsport'];
  const isDirectFactoryTest = PORT_FACTORIES.some(pf => targetFile.toLowerCase().includes(pf.toLowerCase().replace('skapa', '')));

  const RUNTIME_ANCHORS = [
    'emit', 'addEventListener', 'dispatchEvent', 'fetch', 'WebSocket',
    'AudioContext', 'EventBus', 'swarmEventBus', 'crypto'
  ];

  const FORBIDDEN_TEXT_ASSERTIONS = ['export function', 'export const', 'export interface', 'import '];

  function inspectTestNode(node) {
    // Kontroll 2: Alibi-spioner
    if (ts.isCallExpression(node)) {
      const text = node.expression.getText(sf);
      const callee = ts.isIdentifier(node.expression) ? node.expression.text : ts.isPropertyAccessExpression(node.expression) ? node.expression.name.text : '';
      if (callee) calledFns.add(callee);
      if (callee === 'toString') hasToStringCall = true;
      if (ts.isIdentifier(node.expression) && (node.expression.text === 'it' || node.expression.text === 'test')) { testCaseCount++; }
      else if (ts.isPropertyAccessExpression(node.expression) && ts.isIdentifier(node.expression.expression) && (node.expression.expression.text === 'it' || node.expression.expression.text === 'test') && ['only', 'concurrent', 'sequential'].includes(node.expression.name.text)) { testCaseCount++; }
      if (text.includes('vi.fn') || text.includes('vi.spyOn') || text.includes('jest.fn')) {
        hasSpies = true;
      }

      // Kontroll 4: Otillåten filinspektion inuti testet (fs.readFileSync mot källkod)
      if (text.includes('readFileSync') || text.includes('fs.read')) {
        hasIllegalFsRead = true;
      }

      // Kontroll 3: Assertions mot rå källkodstext i stället för funktionell exekvering
      if (text.includes('toContain') || text.includes('toMatch')) {
        for (const arg of node.arguments) {
          if (ts.isStringLiteral(arg) && FORBIDDEN_TEXT_ASSERTIONS.some(kw => arg.text.includes(kw))) {
            hasSourceTextAssertion = true;
          }
        }
      }

      if (!isDirectFactoryTest) {
        for (const pf of PORT_FACTORIES) {
          if (requiredCalls.includes(pf)) continue;
          if (text === pf || text.startsWith(pf + '(') || text.endsWith('.' + pf)) {
            hasForbiddenPortFactoryMock = true;
            forbiddenPortFactoryName = pf;
          }
        }
      }
      for (const anchor of RUNTIME_ANCHORS) {
        if (text.includes(anchor)) hasRuntimeAnchor = true;
      }

      // Kontroll: Upptäck tautologiska alibi-assertions
      if (ts.isPropertyAccessExpression(node.expression)) {
        const matcherName = node.expression.name.getText(sf);
        if (['toBe', 'toEqual', 'toStrictEqual'].includes(matcherName)) {
          if (ts.isCallExpression(node.expression.expression) && 
              node.expression.expression.expression.getText(sf) === 'expect') {
            const expectArgs = node.expression.expression.arguments;
            const matcherArgs = node.arguments;

            if (expectArgs.length > 0 && matcherArgs.length > 0) {
              const arg1 = expectArgs[0];
              const arg2 = matcherArgs[0];

              let isTautology = false;

              // Booleska literaler
              if ((arg1.kind === ts.SyntaxKind.TrueKeyword && arg2.kind === ts.SyntaxKind.TrueKeyword) ||
                  (arg1.kind === ts.SyntaxKind.FalseKeyword && arg2.kind === ts.SyntaxKind.FalseKeyword)) {
                isTautology = true;
              }

              // Sträng eller Numeriska literaler
              if ((ts.isStringLiteral(arg1) && ts.isStringLiteral(arg2)) ||
                  (ts.isNumericLiteral(arg1) && ts.isNumericLiteral(arg2))) {
                if (arg1.text === arg2.text) {
                  isTautology = true;
                }
              }

              if (isTautology) {
                hasTautologyAssertion = true;
              }
            }
          }
        }
      }
    } else if (ts.isIdentifier(node)) {
      if (RUNTIME_ANCHORS.includes(node.text)) {
        hasRuntimeAnchor = true;
      }
    }
    ts.forEachChild(node, inspectTestNode);
  }

  inspectTestNode(sf);

  if (hasTautologyAssertion) { console.error(`❌ GATE 3a BROTT i ${targetFile}: Tautologisk alibi-assertion (t.ex. expect(true).toBe(true)) är förbjuden!`); process.exit(1); }
  if (hasIllegalFsRead) {
    console.error(`❌ GATE 3a BROTT i ${targetFile}:`);
    console.error(`   Testet anropar fs.readFileSync! Tester ska testa funktionellt i minnet, inte läsa filer.`);
    process.exit(1);
  }

  if (hasSourceTextAssertion && (hasToStringCall || hasIllegalFsRead)) {
    console.error(`❌ GATE 3a BROTT i ${targetFile}:`);
    console.error(`   Testet assertar på rå källkodstext ('export function' etc.) i stället för exekverbar logik!`);
    process.exit(1);
  }

  if (hasForbiddenPortFactoryMock) {
    console.error(`❌ GATE 3a BROTT i ${targetFile}:`);
    console.error(`   Testet anropar '${forbiddenPortFactoryName}' som mock! Använd rena asynkrona lambdas (async () => ({ oppnad: true })) vid testning av recept/runners.`);
    process.exit(1);
  }

  if (hasSpies && !hasRuntimeAnchor) {
    console.error(`❌ GATE 3a BROTT i ${targetFile}:`);
    console.error(`   Testet använder syntetiska spioner (vi.fn/vi.spyOn) utan fysiskt körtidsankare!`);
    console.error(`   MÖNSTERSPÄRR: Ersätt vi.fn() med explicita AST-primitiver för att bryta låsningen.`);
    console.error(`   FULLSTÄNDIGT TYPISCRIPT-KODEXEMPEL SOM SKALL ANVÄNDAS:`);
    console.error(`   let anropad = false;`);
    console.error(`   const fn = () => { anropad = true; };`);
    console.error(`   // Använd 'fn' i din logik i stället för vi.fn()`);
    process.exit(1);
  }

  const missingCalls = requiredCalls.filter(fn => !calledFns.has(fn));
  if (missingCalls.length > 0) {
    console.error(`❌ GATE 3a BROTT i ${targetFile}: Utlovade funktioner anropas inte i testet: ${missingCalls.join(', ')}`);
    process.exit(1);
  }
  const shadowedCalls = findShadowedRequiredCalls(content, requiredCalls, targetFile);
  if (shadowedCalls.length > 0) {
    console.error(`❌ GATE 3a BROTT (LOKAL SKUGGNING) i ${targetFile}: ${shadowedCalls.join(', ')} definieras lokalt i testfilen. Ta bort lokala kopior och importera från källkoden!`);
    process.exit(1);
  }
  if (minTests > 0 && testCaseCount < minTests) {
    console.error(`❌ GATE 3a BROTT i ${targetFile}: För få testfall (${testCaseCount} < ${minTests} krav i Mekanisk Acceptans). Skriv ett separat it()/test()-fall per krav!`);
    process.exit(1);
  }
  console.log('✅ Gate 3a godkänd: Testet är fritt från alibin och förankrat mot körtid.');
  process.exit(0);
}

console.log('Ingen giltig flagga angiven till ts.js.');
