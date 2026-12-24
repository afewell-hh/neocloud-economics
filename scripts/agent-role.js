'use strict';
const fs = require('node:fs');
const roles = require('../docs/agents/roles.json');

// Run only on default-branch issues and issue comments. PRs keep native tag mode.
// Accept a single leading command. Issue text never becomes a CLI argument.
function route(event) {
  if (!event.issue || event.issue.pull_request || event.sender?.type !== 'User') return null;
  let fields;
  if (event.action === 'opened') fields = [event.issue.title, event.issue.body];
  else if (event.action === 'created' && event.comment) fields = [event.comment.body];
  else return null;
  const commands = fields.filter(t => typeof t === 'string' && /^@claude(?=\s|$)/i.test(t.trim()));
  if (commands.length !== 1) return null;
  const text = commands[0].trim();
  if ((text.match(/@claude(?=\s|$)/gi) || []).length !== 1) return null;
  const match = /^@claude\s+role:([a-z]+)(?=\s|$)/.exec(text);
  const tags = text.match(/\brole\s*:/gi) || [];
  if (tags.length && (!match || tags.length !== 1)) return null;
  const role = match ? match[1] : 'planner';
  if (!Object.hasOwn(roles, role)) return null;
  // Existing plain mentions can request triage. Never assume implementation authority.
  const scope = role === 'builder' ? 'Check the explicit writer grant before editing.' :
    'Read only. Return one issue response. Do not change files, create other issues or start agents.';
  const prompt = 'Role ' + role + '. ' + roles[role] + ' ' + scope +
    ' Intake labels may still be pending. Follow AGENTS.md and CONTRIBUTING.md. Name the role, evidence, gaps and next owner. No dispatch, merge or publication.';
  if (!/^[a-zA-Z0-9 .,-]+$/.test(prompt)) throw Error('Unexpected character in role instructions');
  const denied = ['Agent','Task'];
  if (role !== 'builder') denied.push('Edit','Write','MultiEdit','NotebookEdit','Bash','PowerShell',
    'mcp__github_file_ops__commit_files','mcp__github_file_ops__delete_files');
  const args = '--append-system-prompt "' + prompt + '" --disallowedTools "' + denied.join(',') + '"';
  return {role, prompt, args};
}

if (require.main === module) {
  const result = route(JSON.parse(fs.readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8')));
  fs.appendFileSync(process.env.GITHUB_OUTPUT, result
    ? 'approved=true\nrole=' + result.role + '\nargs=' + result.args + '\n'
    : 'approved=false\n');
  if (!result && process.env.GITHUB_STEP_SUMMARY) {
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,
      '### No specialist dispatched\nStart a fresh comment with one leading Claude mention and a recognized lowercase role. See docs/agents/README.md.\n');
    console.log('::notice::Skipped specialist request. Check the command format in the job summary.');
  }
  console.log(result ? 'Requested role: ' + result.role :
    'Skipped. Use one leading Claude mention and one recognized role on a new issue or comment.');
}
module.exports = {route};
