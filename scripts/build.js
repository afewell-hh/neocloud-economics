const fs=require('node:fs');
const {book,validateAll}=require('./catalog');
validateAll();
const read=x=>fs.readFileSync(x,'utf8');
const catalog=JSON.stringify(book).replaceAll('<','\\u003c');
const engine=require('node:crypto').createHash('sha256').update(read('economy/model.js')).digest('hex');
const script='const ENGINE='+JSON.stringify(engine)+';const CATALOG='+catalog+';\n'+read('economy/model.js')+'\n'+read('web/ui.js');
new (require('node:vm').Script)(script);
const html=read('web/index.html').replace('/*styles*/',()=>read('web/style.css')).replace('/*code*/',()=>script);
fs.mkdirSync('dist/releases',{recursive:true});
fs.writeFileSync('dist/index.html',html);
fs.writeFileSync('dist/release.json',JSON.stringify({snapshot:book.version,path:'releases/'+book.version+'.json',model:'model.js',sha256:engine},null,2));
fs.copyFileSync('economy/model.js','dist/model.js');
for(const file of fs.readdirSync('economy/releases').filter(x=>x.endsWith('.json'))){
  fs.copyFileSync('economy/releases/'+file,'dist/releases/'+file);
}
