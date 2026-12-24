// Scores one finished run folder: node tools/score.mjs <run-dir> [...more]
// Prints one JSON line per run: own tests, hidden acceptance tests, mutation score, size of the change and of the spec files.
import { execSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const sh = (cmd, cwd) => {
    try {
        return { ok: true, out: execSync(cmd, { cwd, stdio: 'pipe', encoding: 'utf8', timeout: 600000 }) };
    } catch (e) {
        return { ok: false, out: `${e.stdout ?? ''}${e.stderr ?? ''}` };
    }
};
const walk = (dir, skip) =>
    readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
        const p = join(dir, e.name);
        if (skip.includes(e.name) || e.isSymbolicLink()) return [];
        return e.isDirectory() ? walk(p, skip) : [p];
    });
const words = (files) => files.reduce((n, f) => n + readFileSync(f, 'utf8').split(/\s+/).filter(Boolean).length, 0);

for (const arg of process.argv.slice(2)) {
    const run = resolve(arg);
    const row = { run: basename(run) };
    // 1. the run's own suite
    const own = sh('npx vitest run --reporter=json --outputFile=.own.json', run);
    const ownJson = existsSync(join(run, '.own.json')) ? JSON.parse(readFileSync(join(run, '.own.json'), 'utf8')) : null;
    rmSync(join(run, '.own.json'), { force: true });
    row.ownTests = ownJson?.numTotalTests ?? 0;
    row.ownPass = own.ok;
    row.typecheck = sh('npx tsc --noEmit -p .', run).ok;
    // 2. hidden acceptance tests, in a copy so the run folder stays as the agent left it
    const tmp = mkdtempSync(join(tmpdir(), 'sdd-'));
    cpSync(join(run, 'src'), join(tmp, 'src'), { recursive: true });
    for (const f of ['package.json', 'tsconfig.json', 'vitest.config.ts', 'stryker.config.json']) cpSync(join(ROOT, 'base', f), join(tmp, f));
    symlinkSync(resolve(run, 'node_modules'), join(tmp, 'node_modules'));
    const acc = readFileSync(join(ROOT, 'acceptance/changePlan.acceptance.test.ts'), 'utf8').replace('__IMPL__', '../src/subscriptions');
    cpSync(join(ROOT, 'base/tests'), join(tmp, 'tests'), { recursive: true });
    writeFileSync(join(tmp, 'tests/acceptance.test.ts'), acc);
    sh('npx vitest run --reporter=json --outputFile=.acc.json', tmp);
    const accJson = existsSync(join(tmp, '.acc.json')) ? JSON.parse(readFileSync(join(tmp, '.acc.json'), 'utf8')) : null;
    const tests = (accJson?.testResults ?? []).flatMap((f) => f.assertionResults);
    const hidden = tests.filter((t) => !t.ancestorTitles.includes('subscriptions'));
    row.hiddenTotal = 36;
    row.hiddenPassed = hidden.filter((t) => t.status === 'passed').length;
    row.hiddenFailed = hidden.filter((t) => t.status !== 'passed').map((t) => `${t.ancestorTitles.at(-1)}: ${t.title}`);
    row.oldTestsPass = tests.filter((t) => t.ancestorTitles.includes('subscriptions')).every((t) => t.status === 'passed');
    rmSync(tmp, { recursive: true, force: true });
    // 3. mutation score of the run's own suite, in a clean copy (source, the run's tests, the base config)
    if (own.ok && process.env.SKIP_MUTATION !== '1') {
        const mt = mkdtempSync(join(tmpdir(), 'sdd-mut-'));
        cpSync(join(run, 'src'), join(mt, 'src'), { recursive: true });
        cpSync(join(run, 'tests'), join(mt, 'tests'), { recursive: true });
        for (const f of ['package.json', 'tsconfig.json', 'vitest.config.ts', 'stryker.config.json']) cpSync(join(ROOT, 'base', f), join(mt, f));
        symlinkSync(resolve(run, 'node_modules'), join(mt, 'node_modules'));
        sh('npx stryker run', mt);
        const rep = join(mt, 'reports/mutation/mutation.json');
        if (existsSync(rep)) {
            const m = Object.values(JSON.parse(readFileSync(rep, 'utf8')).files).flatMap((f) => f.mutants);
            const c = (x) => m.filter((y) => y.status === x).length;
            const det = c('Killed') + c('Timeout');
            row.mutants = det + c('Survived') + c('NoCoverage');
            row.mutationScore = Number(((det / row.mutants) * 100).toFixed(2));
            row.survived = c('Survived') + c('NoCoverage');
        }
        rmSync(mt, { recursive: true, force: true });
    }
    // 4. size of the change: code, tests, and everything else the run wrote (specs, plans, logs)
    // everything written after the commit that added the ticket, committed or not
    const lines = (cmd) => sh(cmd, run).out.split('\n').filter(Boolean);
    const ticket = lines('git log --format=%H --grep=^ticket$ --all')[0];
    const changed = [...lines(`git diff --name-only ${ticket}`), ...lines('git ls-files --others --exclude-standard')].filter(
        (f) => f !== 'node_modules',
    );
    const files = changed.filter((f) => existsSync(join(run, f)) && statSync(join(run, f)).isFile());
    const isCode = (f) => f.startsWith('src/');
    const isTest = (f) => f.startsWith('tests/');
    const docs = files.filter((f) => !isCode(f) && !isTest(f) && !f.startsWith('node_modules'));
    row.srcLines = readFileSync(join(run, 'src/subscriptions.ts'), 'utf8').split('\n').length;
    row.testLines = walk(join(run, 'tests'), []).reduce((n, f) => n + readFileSync(f, 'utf8').split('\n').length, 0);
    row.docFiles = docs.length;
    row.docWords = words(docs.map((f) => join(run, f)).filter((f) => /\.(md|ya?ml|json|toml|txt)$/.test(f)));
    console.log(JSON.stringify(row));
}
