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
