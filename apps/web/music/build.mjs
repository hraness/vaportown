import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {mkdir, readFile, readdir, rm, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {build} from 'esbuild';

const source = path.dirname(fileURLToPath(import.meta.url));
const publicRoot = path.resolve(source, '../public');
const require = createRequire(import.meta.url);
const sha = data => createHash('sha256').update(data).digest('hex');

async function addTree(files, directory, prefix) {
  for (const entry of await readdir(directory, {withFileTypes: true})) {
    const file = path.join(directory, entry.name);
    const name = prefix + '/' + entry.name;
    if (entry.isDirectory()) await addTree(files, file, name);
    else if (entry.isFile()) {
      if (files.has(name)) throw Error('Duplicate music asset ' + name);
      files.set(name, await readFile(file));
    }
  }
}

export async function prepareMusic() {
  const root = path.dirname(require.resolve('vapor-music/package.json'));
  const {version} = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'));
  const files = new Map();
  await addTree(files, path.join(root, 'runtime'), 'runtime');
  for (const name of ['score.mjs', 'sound.mjs', 'LICENSE', 'THIRD_PARTY.md'])
    files.set(name, await readFile(path.join(root, name)));
  await addTree(files, path.join(root, 'licenses'), 'licenses');
  // The open score (edition 19 on): the language, the synthesizer and the composer, with the player that draws them.
  for (const tree of ['track', 'audio', 'compose']) await addTree(files, path.join(root, tree), tree);
  for (const name of ['index.mjs', 'check.mjs', 'examples/tracks.mjs', 'skill/SKILL.md', 'docs/language.md', 'docs/composing.md', 'docs/reference.md', 'docs/dj.md'])
    files.set(name, await readFile(path.join(root, name)));
  await addTree(files, path.join(source, 'open'), 'open');
  const selector = await build({
    entryPoints: [require.resolve('@vaportown/ui/search-select')], platform: 'browser', format: 'esm',
    bundle: true, write: false, minify: true,
  });
  files.set('open/search-select.mjs', selector.outputFiles[0].contents);
  files.set('open/search-select.css', await readFile(require.resolve('@vaportown/ui/search-select.css')));
  await addTree(files, path.join(source, 'musicbox'), 'runtime/musicbox');
  await addTree(files, path.join(source, 'vendor'), 'runtime');
  await addTree(files, path.join(source, 'transfer'), 'runtime/transfer');
  files.delete('runtime/transfer/index.html');

  const {manifest} = await import(pathToFileURL(path.join(root, 'runtime/painter/tiny-assets.mjs')));
  for (const [name, checksum] of manifest) {
    if (sha(files.get('runtime/models/' + name)) !== checksum) throw Error('Invalid music model ' + name);
  }
  const three = await build({
    entryPoints: [path.join(source, 'three.mjs')], platform: 'browser', format: 'esm',
    bundle: true, write: false, minify: true, legalComments: 'eof',
  });
  files.set('runtime/three.mjs', three.outputFiles[0].contents);
  const threeRoot = path.resolve(path.dirname(require.resolve('three')), '..');
  files.set('runtime/licenses/three.txt', await readFile(path.join(threeRoot, 'LICENSE')));

  const scoreEditor = await build({
    entryPoints: [path.join(source, 'editor/view.mjs')], platform: 'browser', format: 'esm',
    external: ['../track/language.mjs'], bundle: true, write: false, minify: true, metafile: true,
    banner: {js: '/*! CodeMirror and dependencies · licenses in editor-licenses.txt */'}, legalComments: 'eof',
  });
  files.set('open/editor-view.mjs', scoreEditor.outputFiles[0].contents);
  const dependencies = new Set(Object.keys(scoreEditor.metafile.inputs).flatMap(input => {
    const match = /(?:^|\/)node_modules\/((?:@[^/]+\/)?[^/]+)\//.exec(input);
    return match ? [path.resolve(input.slice(0, match.index), 'node_modules', match[1])] : [];
  }));
  const licenses = await Promise.all([...dependencies].sort().map(async directory => {
    const {name} = JSON.parse(await readFile(path.join(directory, 'package.json'), 'utf8'));
    return name + '\n' + await readFile(path.join(directory, 'LICENSE'), 'utf8');
  }));
  files.set('open/editor-licenses.txt', licenses.join('\n'));

  // The complete module graph, including both worker entry points, shares one immutable URL.
  const fingerprint = createHash('sha256');
  for (const name of [...files.keys()].sort()) fingerprint.update(name + '\0' + sha(files.get(name)) + '\n');
  const id = version + '-' + fingerprint.digest('hex').slice(0, 16);
  const base = '/music-assets/' + id;
  for (const [name, bytes] of files) {
    const target = path.join(publicRoot, base, name);
    await mkdir(path.dirname(target), {recursive: true});
    await writeFile(target, bytes);
  }
  // The player for text scores is the front door; signed scores from editions 1 to 18 keep the desk they were made on.
  for (const [from, to] of [['player.html', 'music'], ['legacy.html', 'music/legacy'], ['docs.html', 'music/docs'], ['transfer/index.html', 'music/transfer']]) {
    const template = await readFile(path.join(source, from), 'utf8');
    const directory = path.join(publicRoot, to);
    await mkdir(directory, {recursive: true});
    await writeFile(path.join(directory, 'index.html'), template.replaceAll('__MUSIC_ASSETS__', base + '/runtime').replaceAll('__MUSIC_BASE__', base)
      .replaceAll('__MUSIC_PACKAGE__', `https://github.com/vaportown/vapor-music/releases/download/v${version}/vapor-music-${version}.tgz`));
  }
  // The skill has one address that never changes, so a person can hand it to any agent.
  await writeFile(path.join(publicRoot, 'music', 'skill.md'), files.get('skill/SKILL.md'));
  // Keep builds from accumulating stale copies when an app, dependency or model changes.
  const assets = path.join(publicRoot, 'music-assets');
  for (const old of await readdir(assets)) {
    if (old !== id && /^\d+\.\d+\.\d+-[a-f0-9]{16}$/.test(old)) await rm(path.join(assets, old), {recursive: true});
  }
  return id;
}
