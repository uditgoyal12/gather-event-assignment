import { build, context } from 'esbuild-wasm';
import { mkdir, readFile, writeFile } from 'node:fs/promises';

await mkdir('dist/assets', { recursive: true });
const html = await readFile('index.html', 'utf8');
await writeFile('dist/index.html', html
  .replace('</head>', '<link rel="stylesheet" href="/assets/main.css"></head>')
  .replace('/src/main.jsx', '/assets/main.js'));

const options = {
  entryPoints: ['src/main.jsx'], outdir: 'dist/assets', bundle: true,
  minify: !process.argv.includes('--watch'), sourcemap: process.argv.includes('--watch'),
  define: { 'process.env.NODE_ENV': JSON.stringify(process.argv.includes('--watch') ? 'development' : 'production') },
};
if (process.argv.includes('--watch')) {
  const builder = await context(options);
  await builder.watch();
} else {
  await build(options);
}
