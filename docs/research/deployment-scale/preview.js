// Generate local previews outside the repository and the approved Pages build.
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const {execFileSync} = require('node:child_process');
const book = require('../../../economy/releases/2026-12-21.1.json');
const engine = execFileSync('git', ['show',
  '92202cd5c2e5fc4c6c5b70b99ad0fbe3719cfae9:economy/model.js'
], {cwd:__dirname, encoding:'utf8'});
const target = fs.mkdtempSync(path.join(os.tmpdir(),'economics-preview-'));
const read = name => fs.readFileSync(path.join(__dirname,name),'utf8');
for (const [name, source] of [['compare.html', read('scale.js')], ['decision.html',engine]]) {
  const html = read(name).replace('/* engine */',()=>source)
    .replace('/* inputs */',()=> 'const book='+JSON.stringify(book).replaceAll('<','\\u003c')+';');
  fs.writeFileSync(path.join(target,name),html);
}
console.log(target);
