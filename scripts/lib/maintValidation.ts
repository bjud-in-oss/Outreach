import { execSync } from 'child_process';
import { extractErrorSignature } from './ticketAndAnchor.js';

function runCheck(command: string, name: string) {
  console.log(`\n🔍 [MAINT]: Kör ${name}...`);
  try {
    execSync(command, { stdio: 'pipe', cwd: process.cwd(), encoding: 'utf-8' });
  } catch (err: any) {
    const output = err.stdout || '';
    const stderr = err.stderr || '';
    const fullLog = output + stderr;
    
    console.error(`❌ [MAINT]: ${name} fallerade.`);
    
    const importantText = extractErrorSignature(fullLog, 25);
    
    if (importantText.length > 0) {
      console.error(importantText);
    }
    
    console.error('--- FULLSTÄNDIG UTGÅNG ---');
    console.error(fullLog);
    console.error('--------------------------');
    
    process.exit(1);
  }
}

async function main() {
  // 1. Arkitekturkontroll
  runCheck('node scripts/verify-architecture.js', 'arkitekturkontroll');

  // 2. Skripttester
  runCheck('npx vitest run scripts/__tests__/', 'skripttester');

  // 3. Regressionssvit
  runCheck('pnpm test', 'full regressionssvit');

  // 4. Esbuild
  runCheck('npx esbuild scripts/run-planera-live.ts scripts/run-path.ts scripts/lib/*.ts --bundle --platform=node --format=esm --packages=external --outdir=/tmp/outreach-script-check', 'esbuild-buntning');

  // 5. Typkontroll (tsc)
  runCheck('npx tsc -p scripts/tsconfig.json --noEmit', 'typkontroll för signaturfel');

  console.log('\n✅ [MAINT]: Alla lokala skriptkontroller godkända i separat process!');
}

main().catch(err => {
  console.error('\n💥 [MAINT-VALIDERING] Kritiskt fel:', err);
  process.exit(1);
});
