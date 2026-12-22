// Lấy đăng nhập hàng loạt: chọn Trang, lần lượt từng Trang, Trang bận dồn xuống cuối, dừng giữa chừng an toàn.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'xkfb-loat-'));
process.env.XKFB_DATA = path.join(TMP, 'data');
after(() => fs.rmSync(TMP, { recursive: true, force: true }));
const { chonTrang, layHangLoat } = await import('../src/lib/dang-nhap-loat.mjs');

const T = (ma) => ({ ma, ten: ma.toUpperCase() });
const cfg = { trang: ['a', 'b', 'c', 'd'].map(T) };
const BAN = 'Trang đang có lượt khác chạy (theo lịch) — thử lại sau';
/** Đồng hồ giả: ngu() chỉ cộng giờ. */
const dongHo = () => {
  let t = 0;
  return { now: () => t, ngu: async (ms) => { t += ms; } };
};

test('chonTrang: --tat-ca là mọi Trang; --can-lay chỉ Trang hỏng / chưa đăng nhập', () => {
  const tinhTrang = { a: 'tot', b: 'loi', c: 'chua', d: 'chua-kiem' };
  assert.deepEqual(chonTrang(cfg, ['--tat-ca']).map((t) => t.ma), ['a', 'b', 'c', 'd']);
  assert.deepEqual(chonTrang(cfg, ['--can-lay'], { tinhTrang: (t) => tinhTrang[t.ma] }).map((t) => t.ma), ['b', 'c']);
});

test('chonTrang: mã trùng chỉ tính một lần; một mã sai thì báo ngay, chưa đụng Trang nào', () => {
  assert.deepEqual(chonTrang(cfg, ['c', 'a', 'c', '--json']).map((t) => t.ma), ['c', 'a']);
  assert.throws(() => chonTrang(cfg, ['a', 'khong-co']), /khong-co/);
});

test('layHangLoat: lần lượt từng Trang, một Trang hỏng không chặn Trang sau', async () => {
  let dangMo = 0;
  const lay = async (_, t) => {
    assert.equal(++dangMo, 1);
    await new Promise((r) => setImmediate(r));
    dangMo--;
    if (t.ma === 'b') throw new Error('Facebook mở /login');
    return { url: `https://www.facebook.com/${t.ma}?x=1` };
  };
  const su = [];
  const kq = await layHangLoat(cfg, cfg.trang, { lay, bao: (x) => su.push(`${x.su}:${x.ma}`), ...dongHo() });
  assert.deepEqual(kq.map((x) => [x.ma, x.ok]), [['a', true], ['b', false], ['c', true], ['d', true]]);
  assert.equal(kq[0].url, 'https://www.facebook.com/a');
  assert.match(kq[1].loi, /login/);
  assert.deepEqual(su.slice(0, 4), ['dang-lay:a', 'xong:a', 'dang-lay:b', 'xong:b']);
});

test('layHangLoat: Trang bận không giữ chân Trang khác — dồn xuống cuối rồi thử lại', async () => {
  const thu = [];
  const lay = async (_, t) => {
    thu.push(t.ma);
    if (t.ma === 'a' && thu.filter((x) => x === 'a').length < 3) throw new Error(BAN);
    return { url: 'https://www.facebook.com/x' };
  };
  const su = [];
  const kq = await layHangLoat(cfg, cfg.trang, { lay, bao: (x) => su.push(`${x.su}:${x.ma}`), ...dongHo() });
  assert.deepEqual(thu, ['a', 'b', 'c', 'd', 'a', 'a']);
  assert.ok(su.includes('ban:a'));
  assert.ok(kq.every((x) => x.ok));
  assert.deepEqual(kq.map((x) => x.ma), ['a', 'b', 'c', 'd']); // giữ thứ tự đã chọn
});

test('layHangLoat: bận mãi thì thôi sau 15 phút, báo lý do', async () => {
  const dh = dongHo();
  const kq = await layHangLoat(cfg, [T('a')], { lay: async () => { throw new Error(BAN); }, ...dh });
  assert.equal(kq[0].ok, false);
  assert.match(kq[0].loi, /lượt khác chạy/);
  assert.ok(dh.now() >= 15 * 60_000 && dh.now() < 17 * 60_000);
});

test('layHangLoat: dừng giữa chừng — Trang đang lấy làm cho xong, Trang còn lại không đụng', async () => {
  let dung = false;
  const thu = [];
  const lay = async (_, t) => { thu.push(t.ma); if (t.ma === 'b') dung = true; return { url: 'https://www.facebook.com/x' }; };
  const kq = await layHangLoat(cfg, cfg.trang, { lay, dung: () => dung, ...dongHo() });
  assert.deepEqual(thu, ['a', 'b']);
  assert.deepEqual(kq.map((x) => [x.ma, x.ok, !!x.huy]), [['a', true, false], ['b', true, false], ['c', false, true], ['d', false, true]]);
});

test('layHangLoat: dừng trong lúc chờ Trang bận thì thoát ngay, không chờ hết 15 phút', async () => {
  const dh = dongHo();
  const kq = await layHangLoat(cfg, [T('a')], { lay: async () => { throw new Error(BAN); }, dung: () => dh.now() > 0, ...dh });
  assert.equal(kq[0].huy, true);
  assert.ok(dh.now() <= 1000);
});

test('layHangLoat: lấy được mà Trang vẫn tạm dừng thì kèm hạn tạm dừng', async () => {
  const kq = await layHangLoat(cfg, [T('a')], {
    lay: async () => ({ url: 'https://www.facebook.com/a' }), tamDung: () => ({ den: '2026-12-23T02:00:00.000Z', lyDo: 'x' }), ...dongHo(),
  });
  assert.equal(kq[0].tamDung, '2026-12-23T02:00:00.000Z');
});
