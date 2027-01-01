import ts from 'typescript';

function unwrapParens(node) {
  let cur = node;
  while (ts.isParenthesizedExpression(cur)) cur = cur.expression;
  return cur;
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
  const record = (label, init) => {
    const val = readVal(init);
    if (val !== null && (val.includes('\n') || val.length >= 40)) {
      const lines = val.split('\n');
      const head = `• ${label}: ${val.length} tecken, ${lines.length} rader`;
      const detail = lines.length > 1 ? '\n  ' + lines.slice(0, 25).map((l, i) => `${i + 1}:${l.trim() ? l.trim().slice(0, 60) : '<TOM>'}`).join(' | ') : '';
      const entry = head + detail; if (!rows.includes(entry)) rows.push(entry);
    }
  };
  const walk = (n) => {
    if (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name) && n.initializer) record(n.name.text, n.initializer);
    else if (ts.isPropertyAssignment(n) && (ts.isIdentifier(n.name) || ts.isStringLiteral(n.name))) record(n.name.text, n.initializer);
    else if (ts.isArrayLiteralExpression(n) && n.elements.length === 2 && ts.isStringLiteral(n.elements[0]) && !n.elements[0].text.includes('\n') && n.elements[0].text.length <= 120 && !(n.parent && ts.isPropertyAccessExpression(n.parent) && n.parent.name.text === 'join')) record(n.elements[0].text, n.elements[1]);
    else if (ts.isCallExpression(n) && n.arguments.length >= 2 && ts.isStringLiteral(n.arguments[0]) && !n.arguments[0].text.includes('\n') && n.arguments[0].text.length <= 120) {
      const callee = ts.isPropertyAccessExpression(n.expression) ? n.expression.name.text : ts.isIdentifier(n.expression) ? n.expression.text : '';
      if (callee && !['it', 'test', 'describe', 'expect', 'replace', 'replaceAll', 'split', 'match'].includes(callee)) record(n.arguments[0].text, n.arguments[1]);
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

function editDist(a, b) {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      dp[i][j] = a[i - 1] === b[j - 1] ? dp[i - 1][j - 1] : 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
    }
  }
  return dp[a.length][b.length];
}

export function findNearEnumTypoAssertions(code, ticketText = '', filePath = 'test.test.ts') {
  const enums = new Set();
  for (const m of String(ticketText || '').matchAll(/z\.enum\s*\(\s*\[([\s\S]*?)\]\s*\)/g)) {
    for (const sLit of m[1].matchAll(/['"]([A-Z][A-Z0-9_]{7,})['"]/g)) enums.add(sLit[1]);
  }
  if (enums.size === 0) return [];
  const enumList = Array.from(enums);
  const isJsx = filePath.endsWith('.tsx') || filePath.endsWith('.jsx');
  const sf = ts.createSourceFile(filePath, code, ts.ScriptTarget.ES2022, true, isJsx ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const issues = [];
  const isExpectRoot = (expr) => {
    let cur = unwrapParens(expr);
    while (ts.isPropertyAccessExpression(cur)) cur = unwrapParens(cur.expression);
    return ts.isCallExpression(cur) && ts.isIdentifier(cur.expression) && cur.expression.text === 'expect';
  };
  const walk = (n) => {
    if (ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression) && ['toBe', 'toEqual', 'toStrictEqual', 'toContain'].includes(n.expression.name.text) && isExpectRoot(n.expression.expression)) {
      for (const arg of n.arguments) {
        if (!ts.isStringLiteral(arg) && !ts.isNoSubstitutionTemplateLiteral(arg)) continue;
        const val = arg.text;
        if (!/^[A-Z][A-Z0-9_]{7,}$/.test(val) || enums.has(val) || ticketText.includes(val)) continue;
        const maxD = val.length >= 14 ? 3 : 2;
        const scored = enumList.map((e) => ({ e, d: editDist(val, e) })).filter((x) => x.d <= maxD).sort((a, b) => a.d - b.d);
        if (scored.length > 0 && (scored.length === 1 || scored[0].d < scored[1].d)) {
          const line = sf.getLineAndCharacterOfPosition(arg.getStart()).line + 1;
          issues.push(`ENUM-STAVFEL (rad ${line}): '${val}' finns inte i kontraktet — menade du '${scored[0].e}'?`);
        }
      }
    }
    ts.forEachChild(n, walk);
  };
  walk(sf);
  return issues;
}
