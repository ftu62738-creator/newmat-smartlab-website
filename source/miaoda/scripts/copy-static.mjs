// Keep the platform's static-resource copy portable to Windows Git Bash.
import fs from 'node:fs';
import path from 'node:path';

const [source, destination] = process.argv.slice(2);
if (!source || !destination) throw new Error('Source and destination are required');
const excluded = new Set(['.ts', '.tsx', '.js', '.jsx']);
fs.cpSync(source, destination, {
  recursive: true,
  filter: file => fs.statSync(file).isDirectory() || !excluded.has(path.extname(file)),
});
