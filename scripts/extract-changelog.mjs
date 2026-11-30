import { readFileSync } from 'node:fs';

const rawVersion = process.argv[2];
if (!rawVersion) {
  console.error('Usage: node scripts/extract-changelog.mjs <version> [changelogPath]');
  process.exit(1);
}

const targetVersion = rawVersion.replace(/^v(?=\d)/, '');
const changelogPath = process.argv[3] ?? 'CHANGELOG.md';
const lines = readFileSync(changelogPath, 'utf8').replace(/\r\n/g, '\n').split('\n');

const versionHeadingPattern = /^##\s+\[?([^\]\s]+)\]?(?:\([^)]*\))?(?:\s+-\s+\S.*)?\s*$/;
let startIndex = -1;
let endIndex = lines.length;
let inCodeFence = false;

for (let i = 0; i < lines.length; i++) {
  const line = lines[i];
  if (line.trimStart().startsWith('```')) {
    inCodeFence = !inCodeFence;
    continue;
  }
  if (inCodeFence) continue;

  if (startIndex >= 0) {
    if (/^##\s+/.test(line) || /^\[[^\]]+\]:\s/.test(line)) {
      endIndex = i;
      break;
    }
    continue;
  }

  const match = versionHeadingPattern.exec(line);
  if (match && match[1].replace(/^v(?=\d)/, '') === targetVersion) {
    startIndex = i + 1;
  }
}

if (startIndex === -1) {
  console.error(`Version "${targetVersion}" not found in ${changelogPath}`);
  process.exit(1);
}

const body = lines.slice(startIndex, endIndex).join('\n').trim();
if (!body) {
  console.error(`Changelog section for version "${targetVersion}" in ${changelogPath} is empty`);
  process.exit(1);
}

process.stdout.write(`${body}\n`);
