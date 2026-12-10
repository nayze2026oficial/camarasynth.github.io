import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const srcWasm = path.join(root, 'node_modules', '@mediapipe', 'tasks-vision', 'wasm');
const destWasm = path.join(root, 'public', 'mediapipe', 'wasm');

if (fs.existsSync(srcWasm)) {
  fs.mkdirSync(destWasm, { recursive: true });
  for (const entry of fs.readdirSync(srcWasm)) {
    fs.copyFileSync(path.join(srcWasm, entry), path.join(destWasm, entry));
  }
  console.log(`Copied MediaPipe WASM assets to ${destWasm}`);
}
