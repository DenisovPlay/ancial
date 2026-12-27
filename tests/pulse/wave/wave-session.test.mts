import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { WaveSession } from '../../../app/pulse/wave/wave-session.ts';

test('Wave second batch excludes previous and same-batch duplicates, even after removing a row', () => {
  const session = new WaveSession();
  assert.deepEqual(session.take([{ sid: 1 }, { sid: '02' }, { sid: 'ext_yandex_3' }]).map(t => t.sid),
    [1, '02', 'ext_yandex_3']);
  session.remember([{ sid: 2 }, { sid: 15 }]);
  assert.deepEqual(session.exclusions(), ['1', '2', 'ext_yandex_3', '15']);
  assert.deepEqual(session.take([{ sid: '1' }, { sid: 2 }, { sid: 15 }, { sid: 'ext_yandex_3' },
    { sid: 4 }, { sid: '04' }, { sid: 5 }]).map(t => t.sid), [4, 5]);
  assert.deepEqual(session.take([{ sid: 1 }, { sid: 4 }, { sid: 5 }]), []);
});

test('Wave holds session history beyond the API window and starts fresh only for a new session', () => {
  const session = new WaveSession();
  session.take(Array.from({ length: 250 }, (_, i) => ({ sid: i + 1 })));
  assert.equal(session.exclusions().length, 200);
  assert.equal(session.exclusions()[0], '51');
  assert.deepEqual(session.take([{ sid: 1 }, { sid: 251 }]), [{ sid: 251 }]);
  assert.deepEqual(new WaveSession().take([{ sid: 1 }]), [{ sid: 1 }]);
});

test('Wave skips a track that was already selected under its virtual or database ID', () => {
  const session = new WaveSession();
  session.take([{ sid: 'ext_yandex_7' }, { sid: 20 }]);
  assert.deepEqual(session.take([{ sid: 19 }, { sid: 'ext_yandex_8' }, { sid: 21 }], {
    ext_yandex_7: 19, ext_yandex_8: 20,
  }), [{ sid: 21 }]);
});

test('Wave continuation skips album/single duplicates with different IDs without dropping other tracks', () => {
  const session = new WaveSession();
  const first = [
    { sid: 311, title: 'ДИНАСТИЯ', artist: 'VILLIAN, madk1d', src: '/track.php?track=311.mp3' },
    { sid: 450, title: 'Доставщик дискомфорта', artist: 'Воровская лапа', src: '/stream.php?id=450' },
  ];
  assert.deepEqual(session.take(first), first);
  const version = { sid: 921, title: 'Династия (Live)', artist: 'Villian, madk1d' };
  const otherArtist = { sid: 922, title: 'Династия', artist: 'Booker' };
  assert.deepEqual(session.take([
    { sid: 9210, title: ' Династия ', artist: 'madk1d,Villian', src: '/stream.php?id=9210' },
    { sid: 9220, title: 'Unrelated metadata', artist: 'Other credits', src: '/stream.php?id=450' },
    version, otherArtist,
  ]), [version, otherArtist]);
});


test('Wave GetPlaylist continuation sends the first IDs and rejects the same IDs even if PHP returns them', async () => {
  const rows = [
    { sid: 421, title: 'ДИНАСТИЯ', artist: 'VILLIAN, madk1d' },
    { sid: 422, title: 'Доставщик дискомфорта', artist: 'Воровская лапа' },
  ];
  const fresh = { sid: 456, title: 'Another song', artist: 'Booker' };
  const requests: URL[] = [];
  const { outputText } = ts.transpileModule(readFileSync(new URL('../../../app/lib/api-v2.ts', import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ESNext },
  });
  const exports = {};
  const dependencies: Record<string, unknown> = {
    './api-url': { apiUrl: (value: string) => new URL(value, 'https://fixture.test').href },
    './platform': { IS_NATIVE_APP: true },
    './format-api-message': {},
    './auth-fetch': { authFetch: async (url: string, options: RequestInit) => {
      assert.equal(options.cache, 'no-store');
      requests.push(new URL(url, 'https://fixture.test'));
      const tracks = requests.length === 1 ? rows : [{ ...rows[0], sid: '0421' }, rows[1], fresh];
      return Response.json({ success: true, data: { tracks } });
    } },
  };
  new Function('exports', 'require', outputText)(exports, (id: string) => dependencies[id]);
  const { AncialAPI } = exports as typeof import('../../../app/lib/api-v2');
  const session = new WaveSession();
  assert.deepEqual(session.take(await AncialAPI.pulseGetWave<typeof rows>()), rows);
  assert.deepEqual(session.take(await AncialAPI.pulseGetWave<typeof rows>(session.exclusions())), [fresh]);
  assert.equal(requests[0].pathname, '/api/V2/pulse/GetPlaylist.php');
  assert.equal(requests[0].searchParams.get('gid'), 'Wave');
  assert.equal(requests[0].searchParams.has('exclude'), false);
  assert.equal(requests[1].searchParams.get('exclude'), '421,422');
});

test('Radio session sends unplayed tail + resolved external IDs in exclude and filters duplicates', async () => {
  const session = new WaveSession();
  const batch1 = [
    { sid: 10, title: 'Seed', artist: 'A', src: '/10.mp3' },
    { sid: 'ext_yandex_77', title: 'External Hit', artist: 'B', src: '/ext.mp3' },
    { sid: 18, title: 'Tail Track 1', artist: 'C', src: '/18.mp3' },
    { sid: 19, title: 'Tail Track 2', artist: 'D', src: '/19.mp3' },
  ];
  session.remember(batch1);
  const resolved = { ext_yandex_77: 901 };
  const exclusions = session.exclusions(resolved);
  assert.deepEqual(exclusions, ['10', 'ext_yandex_77', '901', '18', '19']);

  const batch2 = [
    { sid: 901, title: 'External Hit', artist: 'B', src: '/901.mp3' },
    { sid: 18, title: 'Tail Track 1', artist: 'C', src: '/18.mp3' },
    { sid: 1900, title: 'Tail Track 2', artist: 'D', src: '/alt-19.mp3' },
    { sid: 25, title: 'Brand New', artist: 'E', src: '/25.mp3' },
  ];
  assert.deepEqual(session.take(batch2, resolved).map((t) => t.sid), [25]);

  session.reset();
  session.rememberIds([10]);
  assert.deepEqual(session.exclusions(), ['10']);
});
