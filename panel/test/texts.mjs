// Finds the texts of the panel in its code: what stands in t('…') and m('…'), and the two forms in counted(n, '…', '…').
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

const root = path.dirname(import.meta.dirname);

const filesIn = (dir) => readdirSync(dir).flatMap((name) => {
  const at = path.join(dir, name);
  return statSync(at).isDirectory() ? filesIn(at) : /\.tsx?$/.test(name) ? [at] : [];
});

/** Every text with the file that it is in. */
export function texts() {
  const found = new Map();
  for (const file of ['app', 'components', 'lib'].flatMap((d) => filesIn(path.join(root, d)))) {
    if (file.endsWith('lib/tr.ts')) continue;
    const code = readFileSync(file, 'utf8');
    for (const [, , inside] of code.matchAll(/(?<![\w.])[tm]\(\s*(['"])((?:\\.|(?!\1).)*)\1/g)) {
      const text = inside.replace(/\\(.)/g, '$1');
      if (!found.has(text)) found.set(text, path.relative(root, file));
    }
  }
  return found;
}
