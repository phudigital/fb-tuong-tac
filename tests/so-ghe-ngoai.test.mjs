import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { docKetQuaKiem, kiemNgoai, ghiNgoai, ghiBuNgoai } from '../src/lib/so-ghe-ngoai.mjs';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'xkfb-ngoai-'));
const viet = (ten, py) => {
  const p = path.join(tmp, ten);
  fs.writeFileSync(p, py);
  return p;
};
// Script giả cùng giao diện dòng lệnh với engagement_log.py
const scriptDung = viet('dung.py', `
import sys, json, os
a = sys.argv[1:]
if a[0] == 'check':
    i = a.index('--profile')
    for p in a[i+1:]:
        if 'da-ghe' in p: print(f"PROFILE {p}: ĐÃ GHÉ 2026-12-12 09:30 (bài: x) → KHÔNG bình luận lại")
        elif 'bo-qua' in p: print(f"PROFILE {p}: ĐÃ BỎ QUA (trang bán hàng)")
        else: print(f"PROFILE {p}: CHƯA GHÉ")
elif a[0] == 'add':
    with open(os.path.join(os.path.dirname(__file__), 'da-ghi.jsonl'), 'a') as f: f.write(json.dumps(a, ensure_ascii=False) + "\\n")
    print("Đã ghi")
`);
const scriptLoi = viet('loi.py', 'import sys\nsys.exit(1)\n');
const scriptCham = viet('cham.py', 'import time\ntime.sleep(30)\n');
const scriptThieu = viet('thieu.py', 'print("PROFILE https://www.facebook.com/a: CHƯA GHÉ")\n');
const cfgVoi = (script) => ({ soGheNgoai: { script, log: path.join(tmp, 'log.md') } });

test('docKetQuaKiem: đọc ba loại dòng, giờ VN', () => {
  const m = docKetQuaKiem([
    'PROFILE https://www.facebook.com/a: ĐÃ GHÉ 2026-12-10 22:44 (bài: abc) → KHÔNG bình luận lại',
    'PROFILE https://www.facebook.com/profile.php?id=123: ĐÃ BỎ QUA (khoá trang)',
    'PROFILE https://www.facebook.com/c: CHƯA GHÉ',
    'dòng lạ',
  ].join('\n'));
  assert.equal(m.size, 3);
  assert.equal(m.get('https://www.facebook.com/a').trangThai, 'da-ghe');
  assert.equal(m.get('https://www.facebook.com/a').luc.toISOString(), '2026-12-10T15:44:00.000Z');
  assert.equal(m.get('https://www.facebook.com/profile.php?id=123').trangThai, 'bo-qua');
  assert.equal(m.get('https://www.facebook.com/c').trangThai, 'chua');
  assert.equal(m.get('https://www.facebook.com/c').luc, null);
});

test('kiemNgoai: chưa cấu hình → null', async () => {
  assert.equal(await kiemNgoai({}, ['https://www.facebook.com/a']), null);
  assert.equal(await kiemNgoai({ soGheNgoai: { script: '', log: '' } }, ['https://www.facebook.com/a']), null);
});

test('kiemNgoai: script đúng → Map theo link chuẩn hoá', async () => {
  const m = await kiemNgoai(cfgVoi(scriptDung), ['https://m.facebook.com/da-ghe/?x=1', 'https://www.facebook.com/bo-qua', 'https://www.facebook.com/moi']);
  assert.equal(m.get('https://www.facebook.com/da-ghe').trangThai, 'da-ghe');
  assert.equal(m.get('https://www.facebook.com/bo-qua').trangThai, 'bo-qua');
  assert.equal(m.get('https://www.facebook.com/moi').trangThai, 'chua');
});

test('kiemNgoai: script lỗi / thiếu dòng / quá giờ → ném SO_NGOAI', async () => {
  await assert.rejects(kiemNgoai(cfgVoi(scriptLoi), ['https://www.facebook.com/a']), /SO_NGOAI/);
  await assert.rejects(kiemNgoai(cfgVoi(scriptThieu), ['https://www.facebook.com/a', 'https://www.facebook.com/b']), /SO_NGOAI/);
  await assert.rejects(kiemNgoai(cfgVoi(scriptCham), ['https://www.facebook.com/a'], { timeoutMs: 300 }), /SO_NGOAI/);
  await assert.rejects(kiemNgoai(cfgVoi(path.join(tmp, 'khong-co.py')), ['https://www.facebook.com/a']), /SO_NGOAI/);
});

test('ghiNgoai: lỗi thì vào hàng đợi, ghiBuNgoai ghi lại khi script chạy được', async () => {
  const hangDoi = path.join(tmp, 'cho-ghi.jsonl');
  const muc = { loai: 'GHE', tenTrang: 'Số Ơi', nguoi: 'Bin Hùng', profile: 'https://m.facebook.com/bin.hung/', camXuc: 'Thích', bai: 'https://www.facebook.com/p/1', noiDung: 'Hay quá' };
  await ghiNgoai(cfgVoi(scriptLoi), muc, { hangDoi });
  assert.equal(fs.readFileSync(hangDoi, 'utf-8').trim().split('\n').length, 1);
  assert.equal(await ghiBuNgoai(cfgVoi(scriptLoi), { hangDoi }), 1);
  assert.equal(await ghiBuNgoai(cfgVoi(scriptDung), { hangDoi }), 0);
  const daGhi = fs.readFileSync(path.join(tmp, 'da-ghi.jsonl'), 'utf-8').trim().split('\n').map((d) => JSON.parse(d));
  const a = daGhi.at(-1);
  assert.deepEqual(a.slice(0, 3), ['add', '--log', path.join(tmp, 'log.md')]);
  assert.equal(a[a.indexOf('--loai') + 1], 'GHE');
  assert.equal(a[a.indexOf('--trang') + 1], 'Số Ơi');
  assert.equal(a[a.indexOf('--profile') + 1], 'https://www.facebook.com/bin.hung');
  assert.equal(a[a.indexOf('--noi-dung') + 1], 'Hay quá');
  assert.equal(fs.existsSync(hangDoi) ? fs.readFileSync(hangDoi, 'utf-8').trim() : '', '');
});

test('ghiNgoai: chưa cấu hình thì không làm gì', async () => {
  const hangDoi = path.join(tmp, 'khong.jsonl');
  await ghiNgoai({}, { loai: 'GHE', tenTrang: 'A', nguoi: 'B', profile: 'https://www.facebook.com/b' }, { hangDoi });
  assert.equal(fs.existsSync(hangDoi), false);
});

test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
