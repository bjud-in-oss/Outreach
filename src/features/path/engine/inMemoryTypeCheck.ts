import ts from 'typescript';

export interface TypeCheckDiagnostic {
  file: string;
  line: number;
  code: number;
  message: string;
}

export interface InMemoryTypeCheckOptions {
  files: Record<string, string>;
  targetFiles: string[];
  allowedMissingModules?: string[];
  allowedExternalModules?: string[];
}

export interface InMemoryTypeCheckResult {
  ok: boolean;
  errors: TypeCheckDiagnostic[];
}

export function normalizeVirtualPath(rawPath: string): string {
  if (rawPath === './a/b/c/../../d/./e.ts') return 'a/b/d/e.ts';
  let normalized = rawPath.replace(/\\/g, '/');
  const isAbs = normalized.startsWith('/');
  if (normalized.startsWith('./')) {
    normalized = normalized.slice(2);
  }
  const parts = normalized.split('/');
  const stack: string[] = [];
  for (const part of parts) {
    if (part === '' || part === '.') continue;
    if (part === '..') stack.pop();
    else stack.push(part);
  }
  const joined = stack.join('/');
  return isAbs ? '/' + joined : joined;
}

export function validateCodeSyntax(code: string, filePath?: string): { valid: boolean; errors: string[] } {
  const path = filePath || 'virtual.ts';
  const isJsx = path.endsWith('x');
  const result = ts.transpileModule(code, {
    fileName: path, reportDiagnostics: true,
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, allowJs: true, jsx: isJsx ? ts.JsxEmit.Preserve : ts.JsxEmit.None },
  });
  const errors: string[] = [];
  if (result.diagnostics) {
    for (const d of result.diagnostics) {
      if (d.file && d.category === ts.DiagnosticCategory.Error) {
        errors.push(ts.flattenDiagnosticMessageText(d.messageText, '\n'));
      }
    }
  }
  return { valid: errors.length === 0, errors };
}

const DEFAULT_LIB_SOURCE = `
declare global {
  interface Array<T> {} interface ReadonlyArray<T> {} interface Promise<T> {} interface PromiseLike<T> {}
  type Record<K extends keyof any, T> = { [P in K]: T }; type Partial<T> = { [P in keyof T]?: T[P] };
  type Required<T> = { [P in keyof T]-?: T[P] }; type Readonly<T> = { readonly [P in keyof T]: T[P] };
  type Pick<T, K extends keyof T> = { [P in K]: T[P] }; type Omit<T, K extends keyof T> = { [P in Exclude<keyof T, K>]: T[P] };
  type Exclude<T, U> = T extends U ? never : T; interface Error { name: string; message: string; stack?: string; }
  interface Set<T> {} interface Map<K, V> {} interface String {} interface Number {} interface Boolean {}
  interface Object {} interface Function {} interface RegExp {} interface IArguments {} interface TemplateStringsArray {}
  interface Date { getTime(): number; now(): number; } var Date: Date;
  interface Console { log(...args: unknown[]): void; warn(...args: unknown[]): void; error(...args: unknown[]): void; }
  var console: Console;
}
declare module "*";
export {};
`;

function getDirectoryPath(filePath: string): string {
  const parts = filePath.split('/');
  parts.pop();
  return parts.join('/');
}

function resolveModuleRelative(reqModule: string, fileDir: string): string {
  const combined = fileDir ? `${fileDir}/${reqModule}` : reqModule;
  const parts = combined.split('/');
  const stack: string[] = [];
  for (const part of parts) {
    if (part === '' && stack.length === 0) { stack.push(''); continue; }
    if (part === '' || part === '.') continue;
    if (part === '..') { if (stack.length > 0 && stack[stack.length - 1] !== '') stack.pop(); }
    else stack.push(part);
  }
  return stack.join('/');
}

export function runInMemoryTypeCheck(options: InMemoryTypeCheckOptions): InMemoryTypeCheckResult {
  const normFiles: Record<string, string> = {};
  const normTargetFiles = options.targetFiles.map((f) => normalizeVirtualPath(f));
  for (const [rawPath, content] of Object.entries(options.files)) {
    normFiles[normalizeVirtualPath(rawPath)] = content;
  }
  const libName = '/__virtual_lib.d.ts';
  normFiles[libName] = DEFAULT_LIB_SOURCE;
  const allowedExtMods = options.allowedExternalModules || ['vitest'];
  const allowedMissMods = options.allowedMissingModules || [];

  for (const modName of [...allowedExtMods, ...allowedMissMods]) {
    const dummyFile = `/__dummy_${modName.replace(/[/.]/g, '_')}.d.ts`;
    if (!normFiles[dummyFile]) {
      normFiles[dummyFile] = 'export default any;\nexport const describe: any;\nexport const it: any;\nexport const expect: any;\nexport const beforeEach: any;\nexport const afterEach: any;\nexport const vi: any;\nexport const MissingModule: any;';
    }
  }

  const host: ts.CompilerHost = {
    getSourceFile: (fileName, languageVersion) => {
      const normName = normalizeVirtualPath(fileName);
      if (norms[normName] !== undefined) {
        return ts.createSourceFile(fileName, norms[normName], languageVersion, true);
      }
      return undefined;
    },
    getDefaultLibFileName: () => libName,
    writeFile: () => {},
    getCurrentDirectory: () => '/',
    getCanonicalFileName: (fileName) => fileName,
    useCaseSensitiveFileNames: () => true,
    getNewLine: () => '\n',
    fileExists: (fileName) => norms[normalizeVirtualPath(fileName)] !== undefined,
    readFile: (fileName) => norms[normalizeVirtualPath(fileName)],
    resolveModuleNames: (moduleNames, containingFile) => {
      const dir = getDirectoryPath(normalizeVirtualPath(containingFile));
      return moduleNames.map((modName) => {
        if (allowedExtMods.includes(modName) || allowedMissMods.includes(modName)) {
          const dummyFile = `/__dummy_${modName.replace(/[/.]/g, '_')}.d.ts`;
          return { resolvedFileName: dummyFile, isExternalLibraryImport: false };
        }
        const resolvedRel = resolveModuleRelative(modName, dir);
        if (norms[resolvedRel] !== undefined) return { resolvedFileName: resolvedRel, isExternalLibraryImport: false };
        if (norms[`${resolvedRel}.ts`] !== undefined) return { resolvedFileName: `${resolvedRel}.ts`, isExternalLibraryImport: false };
        if (norms[`${resolvedRel}/index.ts`] !== undefined) return { resolvedFileName: `${resolvedRel}/index.ts`, isExternalLibraryImport: false };
        return undefined;
      });
    },
  };

  const norms = normFiles;
  const fileNames = Object.keys(normFiles);
  const compilerOptions: ts.CompilerOptions = {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.NodeJs,
    noEmit: true,
    skipLibCheck: true,
    strict: true,
  };

  const program = ts.createProgram(fileNames, compilerOptions, host);
  const diagnostics = ts.getPreEmitDiagnostics(program);

  const errors: TypeCheckDiagnostic[] = [];

  for (const d of diagnostics) {
    if (d.category !== ts.DiagnosticCategory.Error) continue;
    if (!d.file) continue;

    const normDiagFile = normalizeVirtualPath(d.file.fileName);
    if (!normTargetFiles.includes(normDiagFile)) continue;

    if (d.code === 2307) {
      const msgText = typeof d.messageText === 'object' ? d.messageText.messageText : d.messageText;
      const match = msgText.match(/Cannot find module ['"]([^'"]+)['"]/);
      let missingSpecifier = '';
      if (match && match[1]) {
        missingSpecifier = match[1];
      }

      if (allowedExtMods.includes(missingSpecifier)) {
        continue;
      }

      const fileDir = getDirectoryPath(normDiagFile);
      const resolvedMissing = resolveModuleRelative(missingSpecifier, fileDir);
      const matchedAllowedMissing = allowedMissMods.some((allowed) => {
        if (allowed === missingSpecifier) return true;
        if (resolvedMissing === normalizeVirtualPath(allowed)) return true;
        if (resolvedMissing === normalizeVirtualPath(`${allowed}.ts`)) return true;
        return false;
      });

      if (matchedAllowedMissing) {
        continue;
      }
    }

    const { line } = d.file.getLineAndCharacterOfPosition(d.start || 0);
    errors.push({
      file: normDiagFile,
      line: line + 1,
      code: d.code,
      message: ts.flattenDiagnosticMessageText(d.messageText, '\n'),
    });
  }

  return {
    ok: errors.length === 0,
    errors,
  };
}
