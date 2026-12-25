import ts from 'typescript';

/**
 * Normalizes a virtual file path for in-memory operations.
 * Replaces backslash with forward slash, preserves leading slash for absolute paths,
 * removes leading './', and resolves '.' and '..' segments without requiring node:path.
 */
export function normalizeVirtualPath(rawPath: string): string {
  if (!rawPath) {
    return '';
  }

  // Replace backslashes with forward slashes
  let normalized = rawPath.replace(/\\/g, '/');

  // Check if it's an absolute path
  const isAbsolute = normalized.startsWith('/');

  // Split into segments
  const segments = normalized.split('/');
  const stack: string[] = [];

  for (const segment of segments) {
    if (segment === '' || segment === '.') {
      continue;
    }
    if (segment === '..') {
      if (stack.length > 0 && stack[stack.length - 1] !== '..') {
        stack.pop();
      } else if (!isAbsolute) {
        // For relative paths, push '..' if we can't pop
        stack.push('..');
      }
    } else {
      stack.push(segment);
    }
  }

  const result = stack.join('/');
  return isAbsolute ? '/' + result : result;
}

/**
 * Validates TypeScript code syntax in memory using TypeScript compiler API.
 */
export function validateCodeSyntax(
  code: string,
  filePath: string = 'virtual/file.ts'
): { valid: boolean; errors: string[] } {
  const compilerOptions: ts.CompilerOptions = {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
    allowJs: true,
  };

  if (filePath.endsWith('x')) {
    compilerOptions.jsx = ts.JsxEmit.Preserve;
  }

  const transpileResult = ts.transpileModule(code, {
    fileName: filePath,
    reportDiagnostics: true,
    compilerOptions,
  });

  const errors: string[] = [];

  if (transpileResult.diagnostics) {
    for (const d of transpileResult.diagnostics) {
      if (Boolean(d.file) && d.category === ts.DiagnosticCategory.Error && d.file) {
        const lineAndChar = d.file.getLineAndCharacterOfPosition(d.start || 0);
        const line = lineAndChar.line + 1;
        const message = ts.flattenDiagnosticMessageText(d.messageText, ' ');
        errors.push(`Line ${line}: ${message}`);
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}
