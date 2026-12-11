// INDEX.md（索引）に載っていないファイルを出す
//   node tools/index-check.mjs
// ・画面の .js、gas/ のファイル、tools/ のファイル、.github/workflows/ のファイルが、INDEX.md に名前で出てくるかを確かめる
// ・i18n-es-*.js は、まとめて1行（i18n-es-*.js）で載せてあるので、名前の後ろ（chizu など）が書いてあればよい
// ・全部載っていれば何も出さずに終わる（終わりのコード 0）。載っていないものがあれば出して、コード 1
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const index = readFileSync(join(root, 'INDEX.md'), 'utf8');
const list = (dir, re) => existsSync(join(root, dir)) ? readdirSync(join(root, dir)).filter(f => re.test(f)) : [];

const missing = [];
for (const f of list('.', /\.(js|html)$/)) {
  const m = f.match(/^i18n-es-(.+)\.js$/);
  if (m ? !index.includes(m[1]) : !index.includes(f)) missing.push(f);
}
for (const [dir, re] of [['gas', /\.(gs|json)$/], ['tools', /./], ['.github/workflows', /\.ya?ml$/]]) {
  for (const f of list(dir, re)) if (!index.includes(f)) missing.push(dir + '/' + f);
}
if (missing.length) {
  console.log('INDEX.md に載っていないファイル：\n' + missing.map(f => '  ' + f).join('\n'));
  process.exit(1);
}
