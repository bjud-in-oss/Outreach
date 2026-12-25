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

export interface TypeCheckDiagnostic {
  file: string;
  line: number;
  column: number;
  code: number;
  message: string;
}

export interface InMemoryTypeCheckOptions {
  targetFiles?: string[];
  allowedMissingModules?: string[];
  checkUnusedLocals?: boolean;
}

export interface InMemoryTypeCheckResult {
  valid: boolean;
  errors: TypeCheckDiagnostic[];
}

export function runInMemoryTypeCheck(
  files: Record<string, string>,
  options?: InMemoryTypeCheckOptions
): InMemoryTypeCheckResult {
  const targetFiles = options?.targetFiles?.map((f) => normalizeVirtualPath(f));
  const allowedMissingModules = options?.allowedMissingModules?.map((m) => normalizeVirtualPath(m));

  const normalizedFilesMap = new Map<string, string>();
  const reverseMap = new Map<string, string>();

  for (const [rawPath, content] of Object.entries(files)) {
    const norm = normalizeVirtualPath(rawPath);
    const absPath = norm.startsWith('/') ? norm : '/' + norm;
    normalizedFilesMap.set(absPath, content);
    reverseMap.set(absPath, norm);
  }

  const rootNames = Array.from(normalizedFilesMap.keys());

  const compilerHost: ts.CompilerHost = {
    getSourceFile: (fileName, languageVersion) => {
      const content = normalizedFilesMap.get(fileName);
      if (content !== undefined) {
        return ts.createSourceFile(fileName, content, languageVersion, true);
      }
      return undefined;
    },
    getDefaultLibFileName: () => 'lib.d.ts',
    writeFile: () => {},
    getCurrentDirectory: () => '/',
    getDirectories: () => [],
    fileExists: (fileName) => normalizedFilesMap.has(fileName),
    readFile: (fileName) => normalizedFilesMap.get(fileName),
    getCanonicalFileName: (fileName) => fileName,
    useCaseSensitiveFileNames: () => true,
    getNewLine: () => '\n',
  };

  const compilerOptions: ts.CompilerOptions = {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    strict: true,
    noEmit: true,
    noLib: true,
    skipLibCheck: true,
    allowImportingTsExtensions: true,
    isolatedModules: true,
    noUnusedLocals: Boolean(options?.checkUnusedLocals),
  };

  const program = ts.createProgram({
    rootNames,
    options: compilerOptions,
    host: compilerHost,
  });

  const rawDiagnostics = ts.getPreEmitDiagnostics(program);
  const errors: TypeCheckDiagnostic[] = [];

  for (const d of rawDiagnostics) {
    if (d.category !== ts.DiagnosticCategory.Error || !d.file) {
      continue;
    }

    const absPath = d.file.fileName;
    const normFile = reverseMap.get(absPath) || absPath;

    if (targetFiles && targetFiles.length > 0 && !targetFiles.includes(normFile)) {
      continue;
    }

    if (d.code === 2307) {
      const msgText = typeof d.messageText === 'object' ? d.messageText.messageText : d.messageText;
      const match = msgText.match(/'([^']+)'/);
      if (match) {
        const missingMod = match[1];
        const normMissing = normalizeVirtualPath(missingMod);
        const cleanMod = missingMod.replace(/^(\.\/|\.\.\/)+/, '');
        const isAllowed = allowedMissingModules && allowedMissingModules.some((m) => 
          m === missingMod || m === normMissing || m === cleanMod || m.endsWith('/' + cleanMod)
        );
        if (isAllowed) {
          continue;
        }
      }
    }

    const lineAndChar = d.file.getLineAndCharacterOfPosition(d.start || 0);
    const line = lineAndChar.line + 1;
    const column = lineAndChar.character + 1;
    const message = ts.flattenDiagnosticMessageText(d.messageText, ' ');

    errors.push({
      file: normFile,
      line,
      column,
      code: d.code,
      message,
    });
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

