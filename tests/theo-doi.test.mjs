// Theo dõi lại: người ghé (nguồn bài của Trang) đang theo dõi Trang → Trang bấm "Theo dõi" trên trang cá nhân của họ.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.XKFB_DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'xkfb-theodoi-'));
const { gheMot } = await import('../src/lib/ghe.mjs');
const { dsTheoDoiTrang } = await import('../src/lib/theo-doi.mjs');

const bai = (id, tuoiNgay) => ({ id, link: `https://www.facebook.com/an/posts/${id}`, noiDung: `Chuyện nhà ${id}`, coNutThich: true, daThaCamXuc: false, tuoiNgay });
const AN = { ten: 'An', link: 'https://www.facebook.com/an' };

function taoPhien({ dsBai = [bai('p1', 2)], traLoiAI = [{ id: 'p1', cam_xuc: 'Thích', binh_luan: 'Mâm cơm nhà mình nhìn ngon ghê á' }], theoDoi = new Set([AN.link]), ketQuaTheoDoi = 'theo-doi', thu = false, nguon = {}, urlThat = AN.link } = {}) {
  const goi = [];
  const so = [];
  const nhatKy = [];
  const phien = {
    cfg: { ai: {}, soGheNgoai: null, zalo: false },
    trang: { ma: 'fb-a', ten: 'Trang A', url: 'https://www.facebook.com/tranga' },
    nguon: { id: 'bai-minh', loai: 'bai-minh', baiTrongNgay: 15, soBaiMoiNguoi: [1, 1], theoDoiLai: true, ...nguon },
    page: { url: () => urlThat },
    thu, so: [], han: { tran: { ghe: 5, camXuc: 5, binhLuan: 5 } },
    tom: { camXuc: 0, binhLuan: 0, ghe: 0, loi: 0, duKien: [] },
    nguoiTheoDoi: theoDoi,
    ghi: (s) => nhatKy.push(s),
    ghiSo: (m) => so.push(m),
    cc: {
      luotBangTin: async () => dsBai,
      kiemBiChan: async () => null,
      goiAI: async () => JSON.stringify(traLoiAI),
      thaCamXuc: async (_p, id, cx) => (goi.push(`cx:${id}`), cx),
      binhLuan: async (_p, id) => goi.push(`bl:${id}`),
      layLinkBai: async () => null,
      xemVideo: async () => null,
      ngu: async () => {},
      theoDoiNguoi: async () => {
        goi.push('theo-doi');
        if (ketQuaTheoDoi instanceof Error) throw ketQuaTheoDoi;
        return ketQuaTheoDoi;
      },
    },
  };
  return { phien, goi, so, nhatKy };
}

test('người đang theo dõi Trang → tương tác xong thì theo dõi lại, ghi sổ + nhật ký', async () => {
  const t = taoPhien();
  assert.equal(await gheMot(t.phien, AN), 'ghe');
  assert.deepEqual(t.goi, ['cx:p1', 'bl:p1', 'theo-doi']);
  const d = t.so.find((x) => x.loai === 'theo_doi');
  assert.equal(d?.khoa, AN.link);
  assert.equal(d?.tacGia, 'An');
  assert.ok(t.nhatKy.includes('theo dõi lại An'), t.nhatKy.join('\n'));
});

test('người chưa theo dõi Trang → chỉ tương tác, không ghi theo dõi, không báo gì', async () => {
  const t = taoPhien({ theoDoi: new Set(['https://www.facebook.com/khac']), ketQuaTheoDoi: 'chua-theo-trang' });
  await gheMot(t.phien, AN);
  assert.ok(!t.nhatKy.some((s) => /theo dõi/.test(s)), t.nhatKy.join('\n'));
  assert.ok(!t.so.some((x) => x.loai === 'theo_doi'));
});

test('khớp theo link thật sau khi mở (profile.php → link tên)', async () => {
  const t = taoPhien({ theoDoi: new Set(['https://www.facebook.com/an.ten']), urlThat: 'https://www.facebook.com/an.ten' });
  await gheMot(t.phien, { ten: 'An', link: 'https://www.facebook.com/profile.php?id=42' });
  assert.ok(t.goi.includes('theo-doi'));
});

test('không có bài mới trong 15 ngày → không tương tác nhưng vẫn theo dõi lại', async () => {
  const t = taoPhien({ dsBai: [bai('p1', 40)] });
  assert.equal(await gheMot(t.phien, AN), 'bo-qua');
  assert.deepEqual(t.goi, ['theo-doi']);
});

test('không có nút / bấm hỏng → không ghi theo_doi, không tính lỗi, lượt vẫn ghé', async () => {
  for (const kq of ['khong-co-nut', new Error('nút biến mất')]) {
    const t = taoPhien({ ketQuaTheoDoi: kq });
    assert.equal(await gheMot(t.phien, AN), 'ghe');
    assert.ok(!t.so.some((x) => x.loai === 'theo_doi'));
    assert.equal(t.phien.tom.loi, 0);
  }
});

test('chạy thử / tắt theoDoiLai → không bấm; không đọc được danh sách → chỉ dựa vào nhãn nút', async () => {
  const a = taoPhien({ thu: true });
  await gheMot(a.phien, AN);
  assert.ok(!a.goi.includes('theo-doi'));
  assert.ok(a.nhatKy.some((s) => /sẽ theo dõi lại An/.test(s)), a.nhatKy.join('\n'));
  const b = taoPhien({ nguon: { theoDoiLai: false } });
  await gheMot(b.phien, AN);
  assert.ok(!b.goi.includes('theo-doi'));
  const c = taoPhien({ theoDoi: null });
  c.phien.cc.theoDoiNguoi = async (_p, o) => (assert.equal(o.biet, false), 'chua-theo-trang');
  await gheMot(c.phien, AN);
  assert.ok(!c.so.some((x) => x.loai === 'theo_doi'));
});

test('dsTheoDoiTrang: đọc một lần mỗi ngày (lưu tệp), bỏ link của chính Trang; đọc hỏng → null', async () => {
  let lan = 0;
  const trang = { ma: 'fb-x', ten: 'X', url: 'https://www.facebook.com/tranga' };
  const nhatKy = [];
  const phien = { trang, page: {}, ghi: (s) => nhatKy.push(s) };
  const cc = { docNguoiTheoDoi: async () => (lan++, ['https://www.facebook.com/an/', 'https://www.facebook.com/tranga', 'https://www.facebook.com/binh']) };
  const hom = new Date('2026-12-19T03:00:00Z');
  const s1 = await dsTheoDoiTrang(phien, { cc, now: hom });
  assert.deepEqual([...s1].sort(), ['https://www.facebook.com/an', 'https://www.facebook.com/binh']);
  await dsTheoDoiTrang(phien, { cc, now: new Date('2026-12-19T09:00:00Z') });
  assert.equal(lan, 1);
  await dsTheoDoiTrang(phien, { cc, now: new Date('2026-12-20T03:00:00Z') });
  assert.equal(lan, 2);
  const hong = await dsTheoDoiTrang({ ...phien, trang: { ...trang, ma: 'fb-y' } }, { cc: { docNguoiTheoDoi: async () => { throw new Error('mạng'); } }, now: hom });
  assert.equal(hong, null);
  assert.ok(nhatKy.some((s) => /không đọc được danh sách người theo dõi/.test(s)));
});

test('theoDoiBu: người đã ghé (nguồn bài của Trang) đang theo dõi Trang mà chưa theo dõi lại → mở trang + bấm, tối đa N người', async () => {
  const { theoDoiBu } = await import('../src/lib/theo-doi.mjs');
  const L = (x) => `https://www.facebook.com/${x}`;
  const so = [
    { ts: '2026-12-10T01:00:00Z', trang: 'fb-c', nguon: 'bai-minh', loai: 'ghe', khoa: L('an'), tacGia: 'An' },
    { ts: '2026-12-10T01:00:00Z', trang: 'fb-c', nguon: 'bai-minh', loai: 'ghe', khoa: L('profile.php?id=7'), khoaKhac: L('binh'), tacGia: 'Bình' },
    { ts: '2026-12-10T01:00:00Z', trang: 'fb-c', nguon: 'bai-minh', loai: 'ghe', khoa: L('chi'), tacGia: 'Chi' },
    { ts: '2026-12-11T01:00:00Z', trang: 'fb-c', nguon: 'bai-minh', loai: 'theo_doi', khoa: L('chi'), tacGia: 'Chi' },
    { ts: '2026-12-10T01:00:00Z', trang: 'fb-c', nguon: 'bang-tin', loai: 'ghe', khoa: L('dung'), tacGia: 'Dũng' },
    { ts: '2026-12-10T01:00:00Z', trang: 'fb-b', nguon: 'bai-minh', loai: 'ghe', khoa: L('em'), tacGia: 'Em' },
    { ts: '2026-12-10T01:00:00Z', trang: 'fb-c', nguon: 'bai-minh', loai: 'ghe', khoa: L('giang'), tacGia: 'Giang' },
    { ts: '2026-12-12T01:00:00Z', trang: 'fb-c', nguon: 'bai-minh', loai: 'ghe', khoa: L('an'), tacGia: 'An' },
  ];
  const moi = [];
  const goi = [];
  const nhatKy = [];
  const phien = {
    trang: { ma: 'fb-c' }, nguon: { id: 'bai-minh', theoDoiBu: 2 }, thu: false,
    nguoiTheoDoi: new Set([L('an'), L('binh'), L('chi'), L('dung'), L('em')]),
    page: { goto: async (u) => goi.push(`mo:${u}`) },
    ghi: (s) => nhatKy.push(s), ghiSo: (m) => moi.push(m),
  };
  const cc = { theoDoiNguoi: async () => (goi.push('bam'), 'theo-doi'), kiemBiChan: async () => null, ngu: async () => {} };
  const n = await theoDoiBu(phien, { cc, so });
  assert.equal(n, 2);
  assert.deepEqual(goi, [`mo:${L('an')}`, 'bam', `mo:${L('profile.php?id=7')}`, 'bam']);
  assert.deepEqual(moi.map((m) => [m.loai, m.tacGia]), [['theo_doi', 'An'], ['theo_doi', 'Bình']]);
  assert.ok(nhatKy.some((s) => /theo dõi lại An/.test(s)));
});

test('theoDoiBu: đã theo dõi sẵn → ghi theo_doi (để lần sau khỏi mở lại); thử / không có danh sách → không làm gì; bị chặn → dừng', async () => {
  const { theoDoiBu } = await import('../src/lib/theo-doi.mjs');
  const so = [{ ts: '2026-12-10T01:00:00Z', trang: 'fb-c', nguon: 'bai-minh', loai: 'ghe', khoa: 'https://www.facebook.com/an', tacGia: 'An' },
    { ts: '2026-12-10T01:00:00Z', trang: 'fb-c', nguon: 'bai-minh', loai: 'ghe', khoa: 'https://www.facebook.com/binh', tacGia: 'Bình' }];
  const tao = (extra = {}) => {
    const moi = [];
    const phien = { trang: { ma: 'fb-c' }, nguon: { id: 'bai-minh' }, thu: false, nguoiTheoDoi: new Set(['https://www.facebook.com/an', 'https://www.facebook.com/binh']), page: { goto: async () => {} }, ghi: () => {}, ghiSo: (m) => moi.push(m), ...extra };
    return { phien, moi };
  };
  const a = tao();
  await theoDoiBu(a.phien, { so, cc: { theoDoiNguoi: async () => 'da-theo-doi', kiemBiChan: async () => null, ngu: async () => {} } });
  assert.equal(a.moi.length, 2);
  assert.match(a.moi[0].ghiChu, /từ trước/);
  for (const extra of [{ thu: true }, { nguoiTheoDoi: null }]) {
    const b = tao(extra);
    assert.equal(await theoDoiBu(b.phien, { so, cc: { theoDoiNguoi: async () => assert.fail('không được bấm'), kiemBiChan: async () => null, ngu: async () => {} } }), 0);
  }
  const c = tao();
  await assert.rejects(() => theoDoiBu(c.phien, { so, cc: { theoDoiNguoi: async () => 'theo-doi', kiemBiChan: async () => 'checkpoint', ngu: async () => {} } }), /checkpoint/);
});

test('ghé: đã theo dõi sẵn → ghi theo_doi; không có nút → ghi chờ 14 ngày; theoDoiBu bỏ người vừa xét trong lượt và người chờ', async () => {
  const { theoDoiBu } = await import('../src/lib/theo-doi.mjs');
  const a = taoPhien({ ketQuaTheoDoi: 'da-theo-doi' });
  await gheMot(a.phien, AN);
  assert.equal(a.so.find((x) => x.loai === 'theo_doi')?.ghiChu, 'đã theo dõi từ trước');
  const L = (x) => `https://www.facebook.com/${x}`;
  const b = taoPhien({ ketQuaTheoDoi: 'khong-co-nut', theoDoi: new Set([AN.link, L('binh'), L('chi')]) });
  await gheMot(b.phien, AN);
  const so = ['an', 'binh', 'chi'].map((x) => ({ ts: '2026-12-10T01:00:00Z', trang: 'fb-a', nguon: 'bai-minh', loai: 'ghe', khoa: L(x), tacGia: x }));
  const mo = [];
  b.phien.page.goto = async (u) => mo.push(u);
  b.phien.nguoiTheoDoi = new Set([AN.link, L('binh'), L('chi')]);
  b.phien.daXetTheoDoi = new Set([L('binh')]);
  const cc = { theoDoiNguoi: async () => 'khong-co-nut', kiemBiChan: async () => null, ngu: async () => {} };
  await theoDoiBu(b.phien, { cc, so });
  assert.deepEqual(mo, [L('chi')], 'An đang chờ 14 ngày (không có nút), Bình vừa xét trong lượt');
  mo.length = 0;
  b.phien.daXetTheoDoi = new Set();
  await theoDoiBu(b.phien, { cc, so });
  assert.deepEqual(mo, [L('binh')], 'Chi vừa không có nút → chờ; Bình được mở');
});

/** Trang cá nhân giả: các nút ở đầu trang theo nhãn; bấm nút nào thì nhãn đổi thành `sauBam`. */
function trangCaNhan(nhan, { sauBam = 'Đang theo dõi', y = 580 } = {}) {
  const tt = { nhan: [...nhan], bam: [] };
  const page = {
    keyboard: { press: async () => {} },
    mouse: { move: async () => {} },
    evaluate: async () => 0,
    url: () => 'https://www.facebook.com/an',
    screenshot: async () => Buffer.from(''),
    locator: (sel) => {
      const ten = sel.match(/aria-label="([^"]+)"/)[1];
      const l = {
        first: () => l,
        count: async () => (tt.nhan.includes(ten) ? 1 : 0),
        boundingBox: async () => ({ x: 10, y, width: 120, height: 36 }),
        click: async () => { tt.bam.push(ten); tt.nhan = [sauBam]; },
      };
      return l;
    },
  };
  return { page, tt };
}
const nhanh = { ngu: async () => {} };

test('theoDoiNguoi: nút "Theo dõi lại" → bấm, kể cả khi người đó không có trong danh sách', async () => {
  const { theoDoiNguoi } = await import('../src/lib/theo-doi.mjs');
  for (const biet of [true, false]) {
    const { page, tt } = trangCaNhan(['Theo dõi lại']);
    assert.equal(await theoDoiNguoi(page, { biet, ...nhanh }), 'theo-doi');
    assert.deepEqual(tt.bam, ['Theo dõi lại']);
  }
});

test('theoDoiNguoi: nút "Theo dõi" chỉ bấm khi biết người đó đang theo dõi Trang', async () => {
  const { theoDoiNguoi } = await import('../src/lib/theo-doi.mjs');
  const a = trangCaNhan(['Theo dõi']);
  assert.equal(await theoDoiNguoi(a.page, { biet: true, ...nhanh }), 'theo-doi');
  const b = trangCaNhan(['Theo dõi']);
  assert.equal(await theoDoiNguoi(b.page, { biet: false, ...nhanh }), 'chua-theo-trang');
  assert.deepEqual(b.tt.bam, []);
});

test('theoDoiNguoi: đã theo dõi / không có nút / nút ngoài đầu trang / bấm mà nhãn không đổi', async () => {
  const { theoDoiNguoi } = await import('../src/lib/theo-doi.mjs');
  const kq = async (nhan, o) => {
    const { page, tt } = trangCaNhan(nhan, o);
    return [await theoDoiNguoi(page, { biet: true, ...nhanh }), tt.bam.length];
  };
  assert.deepEqual(await kq(['Đang theo dõi']), ['da-theo-doi', 0]);
  assert.deepEqual(await kq([]), ['khong-co-nut', 0]);
  assert.deepEqual(await kq(['Theo dõi lại'], { y: 2500 }), ['khong-co-nut', 0]);
  assert.deepEqual(await kq(['Theo dõi lại'], { sauBam: 'Theo dõi lại' }), ['khong-ro', 1]);
});

test('ghé từ nguồn nhóm: người có nút "Theo dõi lại" cũng được theo dõi lại', async () => {
  const { dsNguon } = await import('../src/lib/nguon.mjs');
  const nhom = dsNguon({ ma: 'fb-a', nguon: [{ id: 'nhom-1', loai: 'nhom', url: 'https://www.facebook.com/groups/1', cheDo: 'ghe' }] })[0];
  assert.equal(nhom.theoDoiLai, true);
  const t = taoPhien({ theoDoi: null, nguon: nhom });
  assert.equal(await gheMot(t.phien, AN), 'ghe');
  assert.equal(t.so.find((x) => x.loai === 'theo_doi')?.khoa, AN.link);
});

test('theoDoiBu: xét người đã ghé từ mọi nguồn của Trang; dấu chờ kiểu cũ (chuỗi) không còn chặn', async () => {
  const { theoDoiBu, ghiChoTheoDoi } = await import('../src/lib/theo-doi.mjs');
  const L = (x) => `https://www.facebook.com/${x}`;
  const thuMuc = path.join(process.env.XKFB_DATA, 'theo-doi');
  fs.mkdirSync(thuMuc, { recursive: true });
  fs.writeFileSync(path.join(thuMuc, 'fb-m-cho.json'), JSON.stringify({ [L('an')]: new Date().toISOString() }));
  const so = ['an', 'binh'].map((x, i) => ({ ts: '2026-12-10T01:00:00Z', trang: 'fb-m', nguon: ['bai-minh', 'nhom-1'][i], loai: 'ghe', khoa: L(x), tacGia: x }));
  const mo = [];
  const phien = { trang: { ma: 'fb-m' }, nguon: { id: 'bai-minh' }, thu: false, nguoiTheoDoi: new Set([L('an'), L('binh')]), page: { goto: async (u) => mo.push(u) }, ghi: () => {}, ghiSo: () => {} };
  const cc = { theoDoiNguoi: async (_p, o) => (assert.equal(o.biet, true), 'theo-doi'), kiemBiChan: async () => null, ngu: async () => {} };
  await theoDoiBu(phien, { cc, so });
  assert.deepEqual(mo, [L('an'), L('binh')]);
  ghiChoTheoDoi('fb-m', [L('an')]);
  mo.length = 0;
  await theoDoiBu(phien, { cc, so });
  assert.deepEqual(mo, [L('binh')], 'dấu chờ mới vẫn hoãn 14 ngày');
});

test('dsTheoDoiTrang: đọc hụt (ít hơn nửa lần trước) → giữ danh sách cũ, lượt sau đọc lại; quá 3 ngày thì nhận số mới', async () => {
  const { dsTheoDoiDaLuu } = await import('../src/lib/theo-doi.mjs');
  const L = (x) => `https://www.facebook.com/${x}`;
  let ds = ['a', 'b', 'c', 'd', 'e'].map(L);
  let lan = 0;
  const phien = { trang: { ma: 'fb-h', url: L('tranga') }, page: {}, ghi: () => {} };
  const cc = { docNguoiTheoDoi: async () => (lan++, ds) };
  const luc = (n) => ({ cc, now: new Date(`2026-12-${n}T03:00:00Z`) });
  assert.equal(dsTheoDoiDaLuu('fb-h'), null);
  await dsTheoDoiTrang(phien, luc(10));
  ds = [L('moi')];
  assert.equal((await dsTheoDoiTrang(phien, luc(11))).size, 6, 'cũ + mới');
  assert.equal(dsTheoDoiDaLuu('fb-h').size, 5);
  await dsTheoDoiTrang(phien, luc(11));
  assert.equal(lan, 3, 'chưa coi là đã đọc hôm nay');
  assert.equal((await dsTheoDoiTrang(phien, luc(14))).size, 1);
});
