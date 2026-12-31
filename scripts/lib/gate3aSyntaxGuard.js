import ts from 'typescript';

export function validateTestFileSyntax(code, filePath = 'transient.test.ts') {
  const isJsx = filePath.endsWith('.tsx') || filePath.endsWith('.jsx');
  const result = ts.transpileModule(code, {
    fileName: filePath,
    reportDiagnostics: true,
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.ESNext,
      allowJs: true,
      jsx: isJsx ? ts.JsxEmit.ReactJSX : ts.JsxEmit.None
    }
  });

  const diagnostics = result.diagnostics || [];
  const errors = diagnostics
    .filter(d => Boolean(d.file) && d.category === ts.DiagnosticCategory.Error)
    .map(d => {
      const pos = d.file.getLineAndCharacterOfPosition(d.start || 0);
      const line = pos.line + 1;
      const text = ts.flattenDiagnosticMessageText(d.messageText, ' ');
      return `Line ${line}: ${text}`;
    });

  return {
    valid: errors.length === 0,
    errors
  };
}

export function findEmptyCatchLines(code, filePath = 'file.ts') {
  const sf = ts.createSourceFile(filePath, code, ts.ScriptTarget.ES2022, true);
  const bad = [];
  const walk = (n) => {
    if (ts.isCatchClause(n) && (!n.block || n.block.statements.length === 0)) {
      bad.push(sf.getLineAndCharacterOfPosition(n.getStart()).line + 1);
    }
    ts.forEachChild(n, walk);
  };
  walk(sf);
  return bad;
}

function unwrapParens(node) {
  let cur = node;
  while (ts.isParenthesizedExpression(cur)) cur = cur.expression;
  return cur;
}

export function findTypeCheatIssues(code, filePath = 'file.ts') {
  const isJsx = filePath.endsWith('.tsx') || filePath.endsWith('.jsx');
  const sf = ts.createSourceFile(filePath, code, ts.ScriptTarget.ES2022, true, isJsx ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const issues = [];
  const eqOps = new Set([ts.SyntaxKind.EqualsEqualsEqualsToken, ts.SyntaxKind.ExclamationEqualsEqualsToken, ts.SyntaxKind.EqualsEqualsToken, ts.SyntaxKind.ExclamationEqualsToken]);
  const isCast = (n) => ts.isAsExpression(n) || ts.isTypeAssertionExpression(n);
  const walk = (n) => {
    if (isCast(n) && n.type.kind === ts.SyntaxKind.AnyKeyword) {
      issues.push(`as any (rad ${sf.getLineAndCharacterOfPosition(n.getStart()).line + 1})`);
    } else if (ts.isBinaryExpression(n) && eqOps.has(n.operatorToken.kind) && isCast(unwrapParens(n.left)) && isCast(unwrapParens(n.right))) {
      issues.push(`dubbelsidig typ-cast vid jämförelse (rad ${sf.getLineAndCharacterOfPosition(n.getStart()).line + 1})`);
    }
    ts.forEachChild(n, walk);
  };
  walk(sf);
  return issues;
}

export function findUnawaitedAsyncAssertionLines(code, filePath = 'test.test.ts') {
  const isJsx = filePath.endsWith('.tsx') || filePath.endsWith('.jsx');
  const sf = ts.createSourceFile(filePath, code, ts.ScriptTarget.ES2022, true, isJsx ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const bad = [];
  const hasPromiseMatcherChain = (expr) => {
    let cur = unwrapParens(expr);
    while (ts.isCallExpression(cur) || ts.isPropertyAccessExpression(cur)) {
      if (ts.isPropertyAccessExpression(cur) && (cur.name.text === 'rejects' || cur.name.text === 'resolves')) return true;
      cur = unwrapParens(cur.expression);
    }
    return false;
  };
  const walk = (n) => {
    if (ts.isExpressionStatement(n)) {
      const expr = unwrapParens(n.expression);
      if (!ts.isAwaitExpression(expr)) {
        const isThen = ts.isCallExpression(expr) && ts.isPropertyAccessExpression(expr.expression) && expr.expression.name.text === 'then';
        if (isThen || hasPromiseMatcherChain(expr)) {
          bad.push(sf.getLineAndCharacterOfPosition(n.getStart()).line + 1);
        }
      }
    }
    ts.forEachChild(n, walk);
  };
  walk(sf);
  return bad;
}

export function findGlobalMutationLines(code, filePath = 'test.test.ts') {
  const isJsx = filePath.endsWith('.tsx') || filePath.endsWith('.jsx');
  const sf = ts.createSourceFile(filePath, code, ts.ScriptTarget.ES2022, true, isJsx ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const bad = [];
  const globals = new Set(['console', 'window', 'global', 'globalThis']);
  const getRootName = (expr) => {
    let cur = unwrapParens(expr);
    while (ts.isAsExpression(cur) || ts.isTypeAssertionExpression(cur)) cur = unwrapParens(cur.expression);
    if (ts.isIdentifier(cur)) return cur.text;
    if (ts.isPropertyAccessExpression(cur) || ts.isElementAccessExpression(cur)) return getRootName(cur.expression);
    return '';
  };
  const walk = (n) => {
    if (ts.isBinaryExpression(n) && n.operatorToken.kind === ts.SyntaxKind.EqualsToken) {
      const left = unwrapParens(n.left);
      if ((ts.isPropertyAccessExpression(left) || ts.isElementAccessExpression(left)) && globals.has(getRootName(left.expression))) {
        bad.push(sf.getLineAndCharacterOfPosition(n.getStart()).line + 1);
      }
    } else if (ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression) && ts.isIdentifier(n.expression.expression) && n.expression.expression.text === 'Object' && ['assign', 'defineProperty', 'defineProperties'].includes(n.expression.name.text) && n.arguments.length > 0 && globals.has(getRootName(n.arguments[0]))) {
      bad.push(sf.getLineAndCharacterOfPosition(n.getStart()).line + 1);
    }
    ts.forEachChild(n, walk);
  };
  walk(sf);
  return bad;
}

export function findShadowedRequiredCalls(code, requiredCalls = [], filePath = 'test.test.ts') {
  if (!requiredCalls || requiredCalls.length === 0) return [];
  const isJsx = filePath.endsWith('.tsx') || filePath.endsWith('.jsx');
  const sf = ts.createSourceFile(filePath, code, ts.ScriptTarget.ES2022, true, isJsx ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const imported = new Set();
  const declared = new Set();
  const walk = (n) => {
    if (ts.isImportDeclaration(n) && n.importClause) {
      if (n.importClause.name) imported.add(n.importClause.name.text);
      const nb = n.importClause.namedBindings;
      if (nb && ts.isNamespaceImport(nb)) imported.add(nb.name.text);
      if (nb && ts.isNamedImports(nb)) nb.elements.forEach((e) => imported.add(e.name.text));
    } else if ((ts.isFunctionDeclaration(n) || ts.isClassDeclaration(n)) && n.name) {
      declared.add(n.name.text);
    } else if (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name)) {
      declared.add(n.name.text);
    }
    ts.forEachChild(n, walk);
  };
  walk(sf);
  return requiredCalls.filter((req) => declared.has(req) && !imported.has(req));
}

export function findDeadBranchLines(code, filePath = 'test.test.ts') {
  const isJsx = filePath.endsWith('.tsx') || filePath.endsWith('.jsx');
  const sf = ts.createSourceFile(filePath, code, ts.ScriptTarget.ES2022, true, isJsx ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const bad = [];
  const isFalseLit = (expr) => {
    const c = unwrapParens(expr);
    return c.kind === ts.SyntaxKind.FalseKeyword || c.kind === ts.SyntaxKind.NullKeyword ||
      (ts.isNumericLiteral(c) && Number(c.text) === 0) || (ts.isIdentifier(c) && c.text === 'undefined');
  };
  const walk = (n) => {
    if (ts.isIfStatement(n) && isFalseLit(n.expression)) bad.push(sf.getLineAndCharacterOfPosition(n.getStart()).line + 1);
    ts.forEachChild(n, walk);
  };
  walk(sf);
  return bad;
}

export function findModuleMockAndAmbientLines(code, filePath = 'test.test.ts') {
  const isJsx = filePath.endsWith('.tsx') || filePath.endsWith('.jsx');
  const sf = ts.createSourceFile(filePath, code, ts.ScriptTarget.ES2022, true, isJsx ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const bad = [];
  const walk = (n) => {
    if (ts.isModuleDeclaration(n) && ts.isStringLiteral(n.name)) {
      bad.push(sf.getLineAndCharacterOfPosition(n.getStart()).line + 1);
    } else if (ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression) && ts.isIdentifier(n.expression.expression) && ['vi', 'jest'].includes(n.expression.expression.text) && ['mock', 'doMock'].includes(n.expression.name.text)) {
      bad.push(sf.getLineAndCharacterOfPosition(n.getStart()).line + 1);
    }
    ts.forEachChild(n, walk);
  };
  walk(sf);
  return bad;
}

export function extractTestFixtureFacts(code, filePath = 'test.test.ts', maxChars = 2500) {
  const isJsx = filePath.endsWith('.tsx') || filePath.endsWith('.jsx');
  const sf = ts.createSourceFile(filePath, code, ts.ScriptTarget.ES2022, true, isJsx ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const rows = [];
  const readVal = (init) => {
    if (!init) return null;
    if (ts.isCallExpression(init) && ts.isPropertyAccessExpression(init.expression) && init.expression.name.text === 'trim') {
      const inner = readVal(init.expression.expression);
      return inner === null ? null : inner.trim();
    }
    if (ts.isStringLiteral(init) || ts.isNoSubstitutionTemplateLiteral(init)) return init.text;
    if (ts.isCallExpression(init) && ts.isPropertyAccessExpression(init.expression) && init.expression.name.text === 'join' && ts.isArrayLiteralExpression(init.expression.expression)) {
      const sep = init.arguments[0] && ts.isStringLiteral(init.arguments[0]) ? init.arguments[0].text : ',';
      const parts = init.expression.expression.elements.map((e) => (ts.isStringLiteral(e) || ts.isNoSubstitutionTemplateLiteral(e) ? e.text : null));
      if (parts.every((x) => x !== null)) return parts.join(sep);
    }
    return null;
  };
  const walk = (n) => {
    if (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name) && n.initializer) {
      const val = readVal(n.initializer);
      if (val !== null && (val.includes('\n') || val.length >= 40)) {
        const lines = val.split('\n');
        const head = `• ${n.name.text}: ${val.length} tecken, ${lines.length} rader`;
        const detail = lines.length > 1 ? '\n  ' + lines.slice(0, 25).map((l, i) => `${i + 1}:${l.trim() ? l.trim().slice(0, 60) : '<TOM>'}`).join(' | ') : '';
        rows.push(head + detail);
      }
    }
    ts.forEachChild(n, walk);
  };
  walk(sf);
  return rows.join('\n').slice(0, maxChars);
}

export function detectAssertionStripping(beforeCode, afterCode, filePath = 'test.test.ts') {
  const isJsx = filePath.endsWith('.tsx') || filePath.endsWith('.jsx');
  const kind = isJsx ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const analyze = (code) => {
    const sf = ts.createSourceFile(filePath, code, ts.ScriptTarget.ES2022, true, kind);
    let total = 0;
    const blocks = [];
    const countExp = (node) => {
      let c = 0;
      const w = (n) => {
        if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && n.expression.text === 'expect') c++;
        ts.forEachChild(n, w);
      };
      w(node);
      return c;
    };
    const walk = (n) => {
      if (ts.isCallExpression(n)) {
        const ex = n.expression;
        if (ts.isIdentifier(ex) && ex.text === 'expect') total++;
        const isTest = (ts.isIdentifier(ex) && (ex.text === 'it' || ex.text === 'test')) ||
          (ts.isPropertyAccessExpression(ex) && ts.isIdentifier(ex.expression) && (ex.expression.text === 'it' || ex.expression.text === 'test'));
        if (isTest && n.arguments.length >= 2) blocks.push(countExp(n.arguments[1]));
      }
      ts.forEachChild(n, walk);
    };
    walk(sf);
    return { total, blocks };
  };
  const b = analyze(beforeCode), a = analyze(afterCode);
  const bZero = b.blocks.filter((c) => c === 0).length;
  const aZero = a.blocks.filter((c) => c === 0).length;
  const emptiedBlocks = b.blocks.some((c) => c > 0) ? Math.max(0, aZero - bZero) : 0;
  const stripped = a.total <= b.total - 2 || emptiedBlocks > 0 || (b.total > 0 && a.total === 0);
  return { stripped, beforeTotal: b.total, afterTotal: a.total, emptiedBlocks };
}

export function findNoOpExpectLines(code, filePath = 'test.test.ts') {
  const isJsx = filePath.endsWith('.tsx') || filePath.endsWith('.jsx');
  const sf = ts.createSourceFile(filePath, code, ts.ScriptTarget.ES2022, true, isJsx ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const bad = [];
  const addLine = (node) => { const line = sf.getLineAndCharacterOfPosition(node.getStart()).line + 1; if (!bad.includes(line)) bad.push(line); };
  const rootExpect = (expr) => {
    let cur = unwrapParens(expr);
    while (ts.isPropertyAccessExpression(cur)) cur = unwrapParens(cur.expression);
    return ts.isCallExpression(cur) && ts.isIdentifier(cur.expression) && cur.expression.text === 'expect' ? cur : null;
  };
  const walk = (n) => {
    if (ts.isExpressionStatement(n)) {
      const expr = unwrapParens(n.expression);
      if ((ts.isPropertyAccessExpression(expr) && rootExpect(expr)) || (ts.isCallExpression(expr) && ts.isIdentifier(expr.expression) && expr.expression.text === 'expect')) {
        addLine(expr);
      }
    } else if (ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression)) {
      const m = n.expression.name.text;
      if (m === 'toBeTruthy' || m === 'toBeDefined') {
        const expCall = rootExpect(n.expression.expression);
        if (expCall && expCall.arguments.length > 0) {
          const a0 = unwrapParens(expCall.arguments[0]);
          if (ts.isArrowFunction(a0) || ts.isFunctionExpression(a0)) addLine(n);
        }
      }
    }
    ts.forEachChild(n, walk);
  };
  walk(sf);
  return bad;
}
