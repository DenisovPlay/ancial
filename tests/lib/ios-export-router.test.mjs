import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const swiftAvailable = spawnSync('swiftc', ['--version'], { stdio: 'ignore' }).status === 0;
const source = fileURLToPath(new URL('../../ios/App/App/ZypoExportRouter.swift', import.meta.url));

test('iOS WebView reload returns the exported Pulse document, not the home page', { skip: !swiftAvailable }, () => {
  const temp = mkdtempSync(join(tmpdir(), 'zypo-ios-export-'));
  try {
    const bundle = join(temp, 'public');
    for (const [file, contents] of [
      ['index.html', 'home search'],
      ['pulse/index.html', 'Pulse home'],
      ['pulse/my/index.html', 'Pulse collection'],
      ['pulse/playlist/_/index.html', 'Pulse playlist shell'],
      ['pulse/index.txt', 'Next route data'],
    ]) {
      const absolute = join(bundle, file);
      mkdirSync(join(absolute, '..'), { recursive: true });
      writeFileSync(absolute, contents);
    }
    const runner = join(temp, 'main.swift');
    writeFileSync(runner, `import Foundation
let router = ZypoExportRouter(basePath: CommandLine.arguments[1])
for path in CommandLine.arguments.dropFirst(2) {
    print(try String(contentsOfFile: router.route(for: path), encoding: .utf8))
}
`);
    const program = join(temp, 'fixture');
    const compile = spawnSync('swiftc', [source, runner, '-o', program], { encoding: 'utf8' });
    assert.equal(compile.status, 0, compile.stderr);
    const run = spawnSync(program, [
      bundle, '/', '/pulse', '/pulse/', '/pulse/my/', '/pulse/playlist/_/',
      '/pulse/playlist/489/', '/pulse/index.txt', '/pulse/../pulse/',
    ], { encoding: 'utf8' });
    assert.equal(run.status, 0, run.stderr);
    assert.deepEqual(run.stdout.trim().split('\n'), [
      'home search', 'Pulse home', 'Pulse home', 'Pulse collection', 'Pulse playlist shell',
      'home search', 'Next route data', 'home search',
    ]);
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
});
