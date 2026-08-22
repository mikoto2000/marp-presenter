const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('release workflow builds and uploads single HTML for v tags', () => {
  const workflow = fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', 'release.yml'), 'utf8');
  assert.match(workflow, /tags:\s*\n\s*- ['"]v\*['"]/);
  assert.match(workflow, /permissions:\s*\n\s*contents: write/);
  assert.match(workflow, /npm test/);
  assert.match(workflow, /npm run build/);
  assert.match(workflow, /MARP_PRESENTER_VERSION: \$\{\{ github\.ref_name \}\}/);
  assert.match(workflow, /gh release upload/);
  assert.match(workflow, /dist\/marp-presenter\.html/);
});
