import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Me } from '@wimble/shared';
import { beforeAll, describe, expect, it } from 'vitest';
import { admin, call, file as listen, person, upload, useApp } from './helpers.ts';

useApp();

const work = mkdtempSync(join(tmpdir(), 'wimble-ses-test-'));
const kept = () => { try { return readdirSync(join(process.env.UPLOAD_DIR!, 'tanitim')); } catch { return []; } };
/** Konuşma yerine titreyen bir ses. */
function sound(name: string, seconds: number, codec: string[], volume = 0.3) {
  const path = join(work, name);
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', `sine=f=220:d=${seconds},tremolo=f=4:d=0.7,volume=${volume}`, '-metadata', 'title=gizli-konum', ...codec, path]);
  return readFileSync(path);
}
const probe = (data: Buffer) => {
  const path = join(work, 'gelen.m4a');
  writeFileSync(path, data);
  return JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', path], { encoding: 'utf8' }));
};
let phone: Buffer;
beforeAll(() => { phone = sound('telefon.m4a', 6, ['-c:a', 'aac', '-ac', '2']); });

const add = (token: string, data: Buffer) => upload('/me/intro', data, {}, token) as Promise<{ status: number; body: Me & { error?: string } }>;

describe('sesli tanıtım', () => {
  it.each([
    ['telefon', 'a.m4a', ['-c:a', 'aac']],
    ['Chrome', 'a.webm', ['-c:a', 'libopus']],
    ['Firefox', 'a.ogg', ['-c:a', 'libopus']],
  ])('%s kaydını her yerde çalan tek biçime çevirir', async (_, name, codec) => {
    const { token } = await person('Ada');
    const { status, body } = await add(token, sound(name, 7, codec));
    expect(status).toBe(200);
    expect(body.voiceIntro!.seconds).toBe(7);
    const got = await listen(body.voiceIntro!.url);
    expect(got.headers['content-type']).toBe('audio/mp4');
    const { streams, format } = probe(got.data);
    expect(streams).toHaveLength(1);
    expect(streams[0]).toMatchObject({ codec_name: 'aac', channels: 1 });
    expect(JSON.stringify(format)).not.toContain('gizli-konum');
  });

  it('başkaları profilde görür, silince herkesten ve diskten gider', async () => {
    const [ada, can] = [await person('Ada'), await person('Can', { gender: 'man' })];
    const before = kept().length;
    const { body } = await add(ada.token, phone);
    const seen = (await call('GET', '/discover', can.token)).body[0];
    expect(seen.voiceIntro).toEqual(body.voiceIntro);
    expect(kept()).toHaveLength(before + 1);
    const { body: after } = await call('DELETE', '/me/intro', ada.token);
    expect(after.voiceIntro).toBeNull();
    expect((await call('GET', '/discover', can.token)).body[0].voiceIntro).toBeNull();
    expect((await listen(body.voiceIntro!.url)).status).toBe(404);
    expect(kept()).toHaveLength(before);
  });

  it('yenisi eskisinin yerine geçer, hesap silinince dosya da silinir', async () => {
    const { token } = await person('Ada');
    const before = kept().length;
    const first = (await add(token, phone)).body.voiceIntro!;
    const second = (await add(token, phone)).body.voiceIntro!;
    expect(second.url).not.toBe(first.url);
    expect(kept()).toHaveLength(before + 1);
    await call('DELETE', '/me', token);
    expect(kept()).toHaveLength(before);
  });

  it('en fazla 20 saniyesini alır', async () => {
    const { token } = await person('Ada');
    const { body } = await add(token, sound('uzun.m4a', 45, ['-c:a', 'aac']));
    expect(body.voiceIntro!.seconds).toBe(20);
    expect(Number(probe((await listen(body.voiceIntro!.url)).data).format.duration)).toBeLessThan(20.3);
  });

  it('kısa, sessiz ve bozuk kaydı almaz, eldeki kayda dokunmaz', async () => {
    const { token } = await person('Ada');
    const mine = (await add(token, phone)).body.voiceIntro;
    const before = kept().length;
    const playlist = Buffer.from('#EXTM3U\n#EXT-X-MEDIA-SEQUENCE:0\n#EXTINF:10.0,\nhttp://127.0.0.1:9/gizli\n#EXT-X-ENDLIST\n');
    for (const [data, error] of [
      [sound('kisa.m4a', 1.5, ['-c:a', 'aac']), /kısa oldu/],
      [sound('sessiz.m4a', 6, ['-c:a', 'aac'], 0.0001), /sesini duyamadık/],
      [phone.subarray(0, 200), /açılamadı/],
      [playlist, /açılamadı/],
      [Buffer.from('x'), /açılamadı/],
    ] as const) {
      const { status, body } = await add(token, data);
      expect(status).toBe(400);
      expect(body.error).toMatch(error);
    }
    expect((await call('GET', '/me', token)).body.voiceIntro).toEqual(mine);
    expect(kept()).toHaveLength(before);
  });

  it('parça parça istenince yalnızca o parçayı verir', async () => {
    const { token } = await person('Ada');
    const { url } = (await add(token, phone)).body.voiceIntro!;
    const whole = await listen(url);
    const size = whole.data.length;
    const head = await listen(url, { range: 'bytes=0-1' });
    expect([head.status, head.headers['content-range'], head.data.length]).toEqual([206, `bytes 0-1/${size}`, 2]);
    const rest = await listen(url, { range: 'bytes=100-' });
    expect(rest.data.equals(whole.data.subarray(100))).toBe(true);
    const tail = await listen(url, { range: 'bytes=-50' });
    expect(tail.data.equals(whole.data.subarray(-50))).toBe(true);
    expect((await listen(url, { range: `bytes=${size}-` })).status).toBe(416);
    expect((await listen('/tanitim/..%2Fa.m4a')).status).toBe(404);
  });

  it('şikâyeti inceleyen kişi kaydı dinleyebilir', async () => {
    const [ada, can] = [await person('Ada'), await person('Can', { gender: 'man' })];
    const { url } = (await add(ada.token, phone)).body.voiceIntro!;
    await call('POST', '/reports', can.token, { userId: ada.id, reason: 'harassment' });
    expect((await admin('isler')).body.reports[0].intro).toBe(url);
  });
});
