import fs from 'fs';
import path from 'path';
import ts from 'typescript';

export function runGate2cCheck(rootDir, args = []) {
  console.log('🔒 [Gate 2c AST] Skannar källkod efter tysta catch-block och produktionsmockar...');
  
  let targetDomain = '';
  const domainArg = args.find(a => a.startsWith('--domain'));
  
  if (domainArg) {
    if (domainArg.startsWith('--domain=')) {
      targetDomain = domainArg.split('=')[1];
    } else {
      const idx = args.indexOf('--domain');
      if (idx !== -1 && args[idx + 1]) {
        targetDomain = args[idx + 1];
      }
    }
  }

  let srcDir;
  if (targetDomain) {
    srcDir = path.join(rootDir, 'src', 'features', targetDomain);
  } else {
    const targetArg = args.find(a => !a.startsWith('--') && a !== '--check-catch-blocks');
    srcDir = targetArg ? path.resolve(rootDir, targetArg) : path.join(rootDir, 'src');
  }

  console.log("   🎯 Målområde för Gate 2c: " + path.relative(rootDir, srcDir));

  if (!fs.existsSync(srcDir)) {
    console.error(`❌ GATE 2c BROTT: Sökvägen saknas: ${srcDir}`);
    return 1;
  }

  let catchViolations = 0;
  let mockViolations = 0;
  let scannedFiles = 0;

  function checkProdNode(node, filePath, sourceFile) {
    if (ts.isCatchClause(node)) {
      const block = node.block;
      if (!block || block.statements.length === 0) {
        const { line } = sourceFile.getLineAndCharacterOfPosition(node.getStart());
        const lineText = sourceFile.text.split('\n')[line]?.trim() || '';
        console.error(`❌ GATE 2c BROTT: Tomt catch-block i ${path.relative(rootDir, filePath)}:${line + 1} -> ${lineText}`);
        catchViolations++;
      }
    }

    if (!filePath.includes('__tests__') && !filePath.includes('.legacy.') && !filePath.includes('.test.') && !filePath.includes('.spec.')) {
      if (ts.isIdentifier(node)) {
        if (node.text === 'isTestMode' || node.text === 'generateDeterministicFallback') {
          const { line } = sourceFile.getLineAndCharacterOfPosition(node.getStart());
          console.error(`❌ KONTROLL 7 BROTT: Otillåten testflagga '${node.text}' i produktionskod: ${path.relative(rootDir, filePath)}:${line + 1}`);
          mockViolations++;
        }
      }
    }

    ts.forEachChild(node, n => checkProdNode(n, filePath, sourceFile));
  }

  function scan(targetPath) {
    if (!fs.existsSync(targetPath)) return;
    const stat = fs.statSync(targetPath);
    if (!stat.isDirectory()) {
      if (targetPath.endsWith('.ts') || targetPath.endsWith('.tsx')) {
        const content = fs.readFileSync(targetPath, 'utf-8');
        const sf = ts.createSourceFile(targetPath, content, ts.ScriptTarget.Latest, true);
        checkProdNode(sf, targetPath, sf);
        scannedFiles++;
      }
      return;
    }
    
    for (const entry of fs.readdirSync(targetPath, { withFileTypes: true })) {
      const full = path.join(targetPath, entry.name);
      if (entry.isDirectory()) {
        if (entry.name !== 'node_modules' && entry.name !== '__tests__') {
          scan(full);
        }
      } else if (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) {
        if (!entry.name.endsWith('.test.ts') && !entry.name.endsWith('.spec.ts') && !entry.name.endsWith('.test.tsx') && !entry.name.endsWith('.spec.tsx')) {
          const content = fs.readFileSync(full, 'utf-8');
          const sf = ts.createSourceFile(full, content, ts.ScriptTarget.Latest, true);
          checkProdNode(sf, full, sf);
          scannedFiles++;
        }
      }
    }
  }

  scan(srcDir);

  if (scannedFiles === 0) {
    console.error(`❌ GATE 2c BROTT: Inga produktionsfiler hittades att skanna i ${srcDir}`);
    return 1;
  }

  if (catchViolations > 0 || mockViolations > 0) {
    console.error(`\n💥 Gate 2c underkändes: ${catchViolations} tysta catch, ${mockViolations} testmockar i prod.`);
    return 1;
  }
  
  console.log(`✅ Gate 2c godkänd: ${scannedFiles} filer skannade. Alla catch-block propagerar fel och produktionskoden är ren från mockar.`);
  return 0;
}
