import assert from 'node:assert/strict';
import test from 'node:test';

import { detectTextLanguage, translatePostText, translateToLang } from '../../app/lib/translate.ts';

test('язык поста не определяется по адресам картинок в карусели', () => {
  const content = '[carousel]/image.php?file=posts%2Fpost_1_1790884218_cdf4cfb9.webp||/image.php?file=posts%2Fpost_1_1790884225_1810ef0686053df0.webp[/carousel]Про вкусы не спорят, но какой-то странный вайбик у нас получается.';
  assert.equal(detectTextLanguage(content), 'ru');
  assert.equal(detectTextLanguage('[carousel]/image.php?file=posts%2Fabc.webp[/carousel]'), null);
  assert.equal(detectTextLanguage('Hello world, this is an English post'), 'en');
});

for (const status of [429, 503]) {
  test(`перевод отклоняет HTTP ${status} до чтения тела ответа`, async (t) => {
    const response = Response.json({ error: 'Unavailable' }, { status });
    t.mock.method(globalThis, 'fetch', async () => response);

    await assert.rejects(translatePostText('Hello!', 'ru'), new RegExp(String(status)));
    assert.equal(response.bodyUsed, false);
  });
}

test('при HTTP 200 переводит текст, но не отправляет медиаблоки на перевод', async (t) => {
  const media = '[carousel]/one.webp[/carousel][collage]/two.webp[/collage]';
  const fetchMock = t.mock.method(globalThis, 'fetch', async (url: string) => {
    assert.equal(new URL(url).searchParams.get('q'), 'Hello world!');
    return Response.json([[['Привет, '], ['мир!']]]);
  });

  assert.equal(await translatePostText(`Hello world!${media}`, 'ru'), `Привет, мир!${media}`);
  assert.equal(await translateToLang('  ', 'ru'), '  ');
  assert.equal(fetchMock.mock.callCount(), 1);
});
