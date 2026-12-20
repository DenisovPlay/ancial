import assert from 'node:assert/strict';
import test from 'node:test';

import { appsSearchHref, classifySearchInput, isWeatherQuery, parseSearchTab, searchHref } from '../../app/lib/search-query.ts';

test('вкладка: неизвестное значение — «Интернет»', () => {
  assert.equal(parseSearchTab('images'), 'images');
  assert.equal(parseSearchTab('hack'), 'web');
  assert.equal(parseSearchTab(null), 'web');
});

test('адрес результатов: запрос кодируется, вкладка по умолчанию не пишется', () => {
  assert.equal(searchHref('кот и пёс'), '/?q=%D0%BA%D0%BE%D1%82+%D0%B8+%D0%BF%D1%91%D1%81');
  assert.equal(searchHref(' zypo ', 'music'), '/?q=zypo&tab=music');
  assert.equal(searchHref('x'.repeat(300)).length < 260, true);
});

test('строка поиска: пустая, запрос или адрес сайта', () => {
  assert.deepEqual(classifySearchInput('   '), { kind: 'empty' });
  assert.deepEqual(classifySearchInput(' погода '), { kind: 'query', query: 'погода' });
  assert.deepEqual(classifySearchInput('www.zypo.cc'), { kind: 'url', url: 'https://www.zypo.cc' });
  assert.deepEqual(classifySearchInput('http://a.b/c'), { kind: 'url', url: 'http://a.b/c' });
  assert.deepEqual(classifySearchInput('example.com/pulse'), { kind: 'url', url: 'https://example.com/pulse' });
  assert.equal(classifySearchInput('как дела.com ты').kind, 'query');
});

test('голый домен Zypo и его путь открываются как адрес, а опечатки и файлы остаются запросом', () => {
  for (const input of ['zypo.cc', 'Zypo.cc', 'zypo.cc/@creator?tab=posts#recent', 'example.dev/']) {
    assert.deepEqual(classifySearchInput(input), { kind: 'url', url: `https://${input}` });
  }
  for (const input of ['README.md', 'словo.НеАдрес', 'zypo.cc@evil.com', 'zypo.cc:70000', 'javascript:alert(1)']) {
    assert.deepEqual(classifySearchInput(input), { kind: 'query', query: input });
  }
});

test('адрес ZYNT кодирует ровно один параметр и сохраняет запрос целиком', () => {
  for (const query of ['А & Б #2 + C++ %20 ?', ' слова с пробелами ', 'x&admin=1#frag', '%26&%23']) {
    const url = new URL(appsSearchHref(query), 'https://zypo.cc');
    assert.equal(url.pathname, '/apps');
    assert.equal(url.hash, '');
    assert.deepEqual([...url.searchParams], [['q', query]]);
  }
  assert.equal(appsSearchHref(''), '/apps');
  assert.equal(appsSearchHref(null), '/apps');
});

test('запрос про погоду: только без города', () => {
  for (const q of ['погода', ' Погода ', 'прогноз погоды', 'weather', 'погода сегодня', 'Weather  now']) assert.equal(isWeatherQuery(q), true, q);
  for (const q of ['погода в москве', 'weather in paris', 'погодаблог', 'погода ' + 'x'.repeat(30), '']) assert.equal(isWeatherQuery(q), false, q);
});
