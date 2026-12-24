import fs from 'node:fs';
import path from 'node:path';

const srcDir = path.resolve('node_modules', 'stockfish', 'src');
const destDir = path.resolve('public', 'stockfish');

if (!fs.existsSync(srcDir)) {
  console.warn('stockfish/src not found, skipping copy.');
  process.exit(0);
}

fs.mkdirSync(destDir, { recursive: true });

const files = fs.readdirSync(srcDir).filter((f) => f.includes('lite-single'));
if (files.length === 0) {
  throw new Error('Could not find lite-single stockfish build in node_modules/stockfish/src');
}

for (const file of files) {
  fs.copyFileSync(path.join(srcDir, file), path.join(destDir, file));
  console.log(`Copied ${file} -> public/stockfish/${file}`);
}
