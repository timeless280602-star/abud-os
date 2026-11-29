// Small patch for an ABUD that is already installed: a slim app.asar with only ABUD's own code.
// main.cjs and the UI are fully bundled by esbuild/Vite, so the installed node_modules are not needed.
// Run after `npm run build`. Output: release-patch/app.asar and release-patch/PATCH-INFO.txt.
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync, existsSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { createPackage } from '@electron/asar';

const out = 'release-patch', stage = join(out, 'stage');
rmSync(out, { recursive: true, force: true });
mkdirSync(stage, { recursive: true });
for (const dir of ['dist', 'dist-electron', 'third-party/openjarvis']) {
  if (!existsSync(dir)) throw Error(`${dir} is missing: run npm run build first`);
  cpSync(dir, join(stage, dir), { recursive: true });
}
const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
const stamp = readFileSync('dist-electron/build.txt', 'utf8').trim();
if (readFileSync('dist-electron/main.cjs', 'utf8').includes('__ABUD_BUILD__')) throw Error('main.cjs has no build stamp');
// Only what Electron reads at runtime: name, version, main. No dependencies, no build config.
writeFileSync(join(stage, 'package.json'), JSON.stringify({ name: pkg.name, productName: pkg.build.productName, version: pkg.version, description: pkg.description, author: pkg.author, main: pkg.main, abudBuild: stamp }, null, 2));
await createPackage(stage, join(out, 'app.asar'));
rmSync(stage, { recursive: true, force: true });
const asar = readFileSync(join(out, 'app.asar'));
const sha = createHash('sha256').update(asar).digest('hex');
writeFileSync(join(out, 'PATCH-INFO.txt'), `ABUD OS patch\nversion ${pkg.version}\nbuild ${stamp}\napp.asar ${(statSync(join(out, 'app.asar')).size / 2 ** 20).toFixed(1)} MB\nsha256 ${sha}\n`);
console.log(readFileSync(join(out, 'PATCH-INFO.txt'), 'utf8'));
