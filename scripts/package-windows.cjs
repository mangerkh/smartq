const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { transformSync } = require('../client/node_modules/esbuild');

const root = path.resolve(__dirname, '..');
const stage = fs.mkdtempSync(path.join(root, '.smartquiz-package-'));
const output = path.join(root, 'SmartQuiz-AI.exe');

try {
  const server = path.join(stage, 'server');
  fs.mkdirSync(path.join(server, 'data'), { recursive: true });
  for (const file of fs.readdirSync(path.join(root, 'server')).filter((name) => name.endsWith('.js'))) {
    fs.copyFileSync(path.join(root, 'server', file), path.join(server, file));
  }
  fs.copyFileSync(path.join(root, 'server', 'data', 'questions.json'), path.join(server, 'data', 'questions.json'));
  fs.cpSync(path.join(root, 'client', 'dist'), path.join(stage, 'client', 'dist'), { recursive: true });
  fs.copyFileSync(path.join(root, 'SmartQuiz-AI-Project-Guide.pdf'), path.join(stage, 'SmartQuiz-AI-Project-Guide.pdf'));

  const shared = fs.readFileSync(path.join(root, 'shared', 'studentIdentity.mjs'), 'utf8');
  fs.writeFileSync(path.join(server, 'studentIdentity.cjs'), transformSync(shared, { format: 'cjs', target: 'node22' }).code);
  const dbFile = path.join(server, 'studentsDb.js');
  const db = fs.readFileSync(dbFile, 'utf8');
  const originalImport = "import('../shared/studentIdentity.mjs')";
  if (!db.includes(originalImport)) throw new Error('Expected shared identity import in studentsDb.js');
  fs.writeFileSync(dbFile, db.replace(originalImport, "Promise.resolve(require('./studentIdentity.cjs'))"));

  const { name, version, bin, dependencies, pkg } = require('../package.json');
  fs.writeFileSync(path.join(stage, 'package.json'), JSON.stringify({
    name, version, bin, dependencies,
    pkg: { ...pkg, assets: pkg.assets.filter((file) => file !== 'shared/studentIdentity.mjs') }
  }));
  const flags = ['.', '--target', 'node22-win-x64', '--output', output];
  const cli = process.env.SMARTQUIZ_PKG_CLI;
  const packaging = cli
    ? spawnSync(process.execPath, [cli, ...flags], { cwd: stage, stdio: 'inherit' })
    : spawnSync(process.env.ComSpec || 'cmd.exe',
      ['/d', '/c', 'npx.cmd', '--yes', '@yao-pkg/pkg@6.26.2', ...flags.map((flag) => flag.includes(' ') ? '"' + flag + '"' : flag)],
      { cwd: stage, stdio: 'inherit' });
  if (packaging.error) throw packaging.error;
  if (packaging.status !== 0) process.exitCode = packaging.status || 1;
} finally {
  if (path.dirname(fs.realpathSync(stage)) === fs.realpathSync(root)) {
    fs.rmSync(stage, { recursive: true, force: true });
  }
}
