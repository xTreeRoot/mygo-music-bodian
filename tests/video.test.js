import test from 'node:test';
import assert from 'node:assert/strict';
import { api, loadPlugin, ok } from './harness.js';

const mv = { mid: 93157, lowUrl: 'http://bd-bj.kuwo.cn/low.mp4?key=%2F', highUrl: 'https://bd-bj.kuwo.cn/high.mp4?key=%2F' };

test('linked song MV uses the verified endpoint and leaves audio resolution separate', async () => {
  const { mod, calls } = await loadPlugin({ handler: api({
    'service/mv/info': url => { assert.equal(url.searchParams.get('musicId'), '93157'); return ok({ mv }); },
    'play/music/v2/audioUrl': ok({ audioUrl: 'https://bd-er.kuwo.cn/song.mp3', format: 'mp3', bitrate: 128 }),
  }) });
  const movie = await mod.video({ id: '93157' });
  assert.equal(movie.url, mv.highUrl); assert.equal(movie.type, 'mp4');
  assert.equal((await mod.video({ id: '93157', quality: 'standard' })).url, 'https://bd-bj.kuwo.cn/low.mp4?key=%2F');
  assert.equal((await mod.stream({ id: '93157', quality: 'standard' })).type, 'mp3');
  await mod.video({ id: '93157' });
  assert.equal(calls.filter(c => c.url.pathname.endsWith('/mv/info')).length, 3);
});

test('absent MV, wrong identity and unsafe media URLs are rejected', async () => {
  for (const reply of [{ code: 20048 }, ok({}), ok({ mv: { ...mv, mid: 2 } }),
    ...['file:///movie.mp4', 'https://outside.test/movie.mp4', 'https://name@bd-bj.kuwo.cn/movie.mp4', 'https://bd-bj.kuwo.cn:8443/movie.mp4', 'https://bd-bj.kuwo.cn/movie.mp4\n'].map(url => ok({ mv: { ...mv, lowUrl: url, highUrl: url } }))]) {
    const { mod } = await loadPlugin({ handler: api({ 'service/mv/info': reply }) });
    await assert.rejects(mod.video({ id: '93157' }), { code: 'unavailable' });
  }
});

test('invalid IDs do not fetch and a failed request can resolve again', async () => {
  let fail = true;
  const { mod, calls } = await loadPlugin({ handler: () => {
    if (fail) throw Error('offline');
    return ok({ mv });
  } });
  await assert.rejects(mod.video({ id: '../93157' }), { code: 'unavailable' });
  assert.equal(calls.length, 0);
  await assert.rejects(mod.video({ id: '93157' }));
  fail = false;
  assert.equal((await mod.video({ id: '93157' })).url, mv.highUrl);
});
