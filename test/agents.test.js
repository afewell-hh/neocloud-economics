const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const roles = require('../docs/agents/roles.json');
const labels = require('../docs/agents/labels.json');
const {route} = require('../scripts/agent-role');
const {intake, facts, summary} = require('../scripts/work-queue');

function comment(body) {
  return {sender:{type:'User'},action:'created',issue:{},comment:{body}};
}
function issue(number, key, asset) {
  return {number,labels:[],body:[
    '### Work type','model','### Primary area','services',
    '### Work key',key,'### Shared assets',asset
  ].join('\n\n')};
}
test('every role supplies fixed instructions and only the builder may seek a grant', () => {
  for(const [name, instructions] of Object.entries(roles)) {
    const r = route(comment('@claude role:'+name+'\nPrivate task details'));
    assert.equal(r.role,name);
    assert.ok(r.prompt.includes(instructions));
    assert.equal(r.prompt.includes('Read only.'),name!=='builder');
    assert.ok(!r.args.includes('Private task details'));
    const denied = r.args.split('--disallowedTools "')[1].slice(0,-1).split(',');
    assert.ok(denied.includes('Agent'));
    for (const tool of ['Edit','Write','Bash','NotebookEdit','PowerShell',
      'mcp__github_file_ops__commit_files','mcp__github_file_ops__delete_files'])
      assert.equal(denied.includes(tool),name!=='builder');
    assert.ok(!denied.includes('mcp__github_comment__update_claude_comment'));
  }
  assert.equal(route(comment('@claude plan this')).role,'planner');
  const opened={action:'opened',sender:{type:'User'},issue:{title:'@claude role:engineer',body:'Review fabric'}};
  assert.equal(route(opened).role,'engineer');
  assert.equal(route({...opened,action:'assigned'}),null);
  opened.issue.body='@claude role:builder';
  assert.equal(route(opened),null);
});
test('passive, malformed, duplicate and non-issue events cannot pick a specialist', () => {
  for(const body of ['ordinary intake','@claude-bot role:analyst','@claude.other','Example @claude role:builder','@claude role:missing',
    '@claude role:constructor','@claude role:modeler role:builder','@claude role:builder;echo',
    '@claude role:planner\n@claude role:builder','@claude role:']) assert.equal(route(comment(body)),null);
  const e=comment('@claude role:builder');
  assert.equal(route({...e,sender:{type:'Bot'}}),null);
  assert.equal(route({...e,issue:{pull_request:{}}}),null);
  for(const action of ['edited','labeled','reopened','assigned','closed'])
    assert.equal(route({...e,action}),null);
});
test('intake adds only known missing labels and respects existing state', () => {
  const item=issue(2,'rental-unit','economy/model.js');
  assert.deepEqual(intake(item),['type:model','area:services','state:intake']);
  item.labels=[{name:'state:blocked'},{name:'area:finance'}];
  assert.deepEqual(intake(item),['type:model']);
  item.body+='\n### Work type\nresearch\n### State\nactive';
  assert.deepEqual(intake(item),[]);
  assert.deepEqual(intake({body:'State = active',labels:[]}),['state:intake']);
  assert.match(summary([item],'org/repo'),/check area/);
});
test('overlap hints distinguish same topic from conflicting writes', () => {
  const a=issue(1,'rental-unit','economy/model.js, web/ui.js');
  const b=issue(2,'rental-unit','docs/example.md');
  const c=issue(3,'demand-forecast','web/ui.js');
  const d=issue(4,'unknown','_No response_');
  assert.equal(facts(d).key,null);
  const result=summary([a,b,c,d],'org/repo',{name:'Review market evidence',id:10,conclusion:'failure'});
  const row=result.split('\n').find(line=>line.startsWith('| [#1]'));
  assert.match(row,/same topic #2/);
  assert.match(row,/shared asset #3/);
  assert.doesNotMatch(row,/shared asset #2/);
  assert.match(result,/market collection needs inspection/);
  assert.match(result,/confirm key/);
});
test('form and label vocabulary agree', () => {
  const form=fs.readFileSync('.github/ISSUE_TEMPLATE/work.yml','utf8');
  assert.deepEqual([...form.matchAll(/^        - ([a-z-]+)$/gm)].map(m=>m[1]),[...labels.type,...labels.area]);
  assert.doesNotMatch(form,/@claude/i);
});
test('pilot #13: reconcile service calendar independently of the cost denominator', () => {
  const months=Array.from({length:36},(_,i)=>i+1);
  const installed=8*730*months.length;
  const available=months.filter(m=>m>2).reduce(sum=>sum+8*730,0);
  assert.equal(installed-available,2*8*730);
  assert.equal(available,198560);
  const billed=available*0.8;
  assert.equal(billed,158848);
  const components=[400000-40000,150000].map(dollars=>dollars/billed);
  const total=components.reduce((a,b)=>a+b,0);
  assert.equal(total.toFixed(4),'3.2106');
  assert.equal(Math.round(total*billed),510000);
  assert.equal((total*8).toFixed(4),'25.6849');
});
