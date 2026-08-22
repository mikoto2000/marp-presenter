const fs = require('node:fs');
const path = require('node:path');

const SCRIPT_PATHS = [
  'src/presentation.js',
  'src/annotation.js',
  'src/sync.js',
  'src/marp-document.js',
  'src/app.js'
];

function replaceOnce(html, marker, replacement) {
  if (!html.includes(marker)) throw new Error(`Build marker was not found: ${marker}`);
  return html.replace(marker, replacement);
}

function buildHtml(projectRoot, requestedVersion) {
  let html = fs.readFileSync(path.join(projectRoot, 'index.html'), 'utf8');
  const license = fs.readFileSync(path.join(projectRoot, 'LICENSE'), 'utf8').trim();
  if (license.includes('-->')) throw new Error('LICENSE cannot be embedded safely in an HTML comment.');
  const packageVersion = JSON.parse(fs.readFileSync(path.join(projectRoot, 'package.json'), 'utf8')).version;
  const version = requestedVersion || process.env.MARP_PRESENTER_VERSION || packageVersion;
  if (!/^[0-9A-Za-z][0-9A-Za-z._+-]*$/.test(version)) throw new Error(`Invalid application version: ${version}`);
  const css = fs.readFileSync(path.join(projectRoot, 'styles.css'), 'utf8').replace(/<\/style/gi, '<\\/style');
  html = replaceOnce(html, '<link rel="stylesheet" href="styles.css">', `<style>\n${css}\n</style>`);
  for (const relativePath of SCRIPT_PATHS) {
    const source = fs.readFileSync(path.join(projectRoot, relativePath), 'utf8').replace(/<\/script/gi, '<\\/script');
    html = replaceOnce(html, `<script src="${relativePath}"></script>`, `<script>\n${source}\n</script>`);
  }
  return `<!--\n${license}\n-->\n<!-- Marp Presenter version: ${version} -->\n${html}`;
}

function writeDistribution(projectRoot) {
  const outputDirectory = path.join(projectRoot, 'dist');
  fs.mkdirSync(outputDirectory, { recursive:true });
  const outputPath = path.join(outputDirectory, 'marp-presenter.html');
  fs.writeFileSync(outputPath, buildHtml(projectRoot));
  return outputPath;
}

if (require.main === module) {
  const projectRoot = path.resolve(__dirname, '..');
  const outputPath = writeDistribution(projectRoot);
  process.stdout.write(`Built ${outputPath}\n`);
}

module.exports = { buildHtml, writeDistribution };
