// Tăng trưởng người theo dõi: đọc Insights, khoảng ngày cần lấy, giữ số cũ khi lỗi, cắt 6 tháng, giãn lượt.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'xkfb-tangtruong-'));
process.env.XKFB_DATA = DATA;
const m = await import('../src/lib/tang-truong.mjs');
const TEP = path.join(DATA, 'tang-truong.json');
const KHOA = path.join(DATA, 'k.key');
fs.writeFileSync(KHOA, 'khoa-thu\n');
test.after(() => fs.rmSync(DATA, { recursive: true, force: true }));
test.beforeEach(() => fs.rmSync(TEP, { force: true }));

const now = new Date('2026-12-24T20:00:00Z'); // 12 giờ trưa 24/12 giờ Facebook
const cfg = { mxhApi: { url: 'https://may-chu.thu/', khoaFile: KHOA }, trang: [{ ma: 'a', ten: 'Trang A' }, { ma: 'b', ten: 'Trang B', maApi: 'fb-b' }] };
const TK = [
  { ma: 'x', kenh: 'facebook', ten: 'Trang A', nen_tang_id: '1' },
  { ma: 'fb-b', kenh: 'facebook', ten: 'Khác tên', nen_tang_id: '2' },
  { ma: 'th', kenh: 'threads', ten: 'Trang A', nen_tang_id: '3' },
];

/** API giả: mỗi ngày trong khoảng hỏi có tổng = 1000 + số ngày kể từ 2026-01-01, mới 3, bỏ 2. */
function apiGia({ hong = () => false } = {}) {
  const goi = [];
  const fetchFn = async (url, o) => {
    const u = new URL(url);
    goi.push({ u, o });
    const tra = (j, status = 200) => ({ ok: status < 400, status, json: async () => j });
    if (u.pathname === '/api/tai-khoan') return tra(TK);
    const id = u.pathname.split('/')[5];
    if (!u.pathname.endsWith('/insights')) return tra({ followers_count: 5000, id });
    const [tu, den] = ['since', 'until'].map((k) => Number(u.searchParams.get(k)) * 1000);
    if (hong(id, tu)) return tra({ error: { message: 'hỏng' } }, 400);
    const moc = [];
    for (let t = Date.parse('2026-01-01T08:00:00Z'); t <= den; t += 86400_000) if (t > tu) moc.push(t);
    const cot = (name, f) => ({ name, period: 'day', values: moc.map((t) => ({ value: f(t), end_time: new Date(t).toISOString().replace('.000Z', '+0000') })) });
    return tra({ data: [
      cot('page_follows', (t) => 1000 + Math.round((t - Date.parse('2026-01-01T08:00:00Z')) / 86400_000)),
      cot('page_daily_follows_unique', () => 3),
      cot('page_daily_unfollows_unique', () => 2),
    ] });
  };
  return { goi, fetchFn, hoi: () => goi.filter((x) => x.u.pathname.endsWith('/insights')) };
}

test('docInsights: end_time là 0 giờ hôm sau (cả giờ mùa hè lẫn mùa đông), bỏ ngày không có tổng', () => {
  const v = (name, ...ds) => ({ name, period: 'day', values: ds.map(([end_time, value]) => ({ end_time, value })) });
  const kq = m.docInsights({ data: [
    v('page_follows', ['2026-07-02T07:00:00+0000', 10], ['2026-12-25T08:00:00+0000', 20]),
    v('page_daily_follows_unique', ['2026-07-02T07:00:00+0000', 1], ['2026-12-26T08:00:00+0000', 9]),
  ] });
  assert.deepEqual(kq, { '2026-07-01': [10, 1, null], '2026-12-24': [20, null, null] });
});

test('locDongMa: bỏ ngày chưa tới và hai ngày cuối có tổng tụt giả; giữ ngày yên ắng thật', () => {
  const moi = { '2026-12-22': [90, 0, 0], '2026-12-23': [100, 5, 1], '2026-12-24': [90, 0, 0], '2026-12-25': [100, 0, 0] };
  assert.deepEqual(Object.keys(m.locDongMa(moi, { '2026-12-21': [80, 1, 0] }, '2026-12-24')), ['2026-12-22', '2026-12-23']);
  assert.deepEqual(m.locDongMa({ '2026-12-24': [100, 0, 0] }, { '2026-12-23': [100, 2, 0] }, '2026-12-24'), { '2026-12-24': [100, 0, 0] });
});

test('timTaiKhoan: maApi, rồi mã, rồi tên duy nhất; không đoán bừa', () => {
  assert.equal(m.timTaiKhoan({ ma: 'q', ten: 'Trang A' }, TK).nen_tang_id, '1');
  assert.equal(m.timTaiKhoan({ ma: 'q', ten: 'Trang A', maApi: 'fb-b' }, TK).nen_tang_id, '2');
  assert.equal(m.timTaiKhoan({ ma: 'q', ten: 'Trang A', maApi: 'khong-co' }, TK), null);
  assert.equal(m.timTaiKhoan({ ma: 'q', ten: 'Trang A' }, [...TK, { ma: 'y', kenh: 'facebook', ten: 'trang a', nen_tang_id: '9' }]), null);
});

test('lần đầu lấy đủ 6 tháng liền mạch, lần sau chỉ hỏi vài ngày cuối', async () => {
  const api = apiGia();
  const d = await m.capNhatTangTruong(cfg, { fetchFn: api.fetchFn, now });
  assert.equal(d.loi, null);
  const ngay = Object.keys(d.trang.a.ngay);
  assert.equal(ngay.length, m.GIU_NGAY + 1);
  assert.equal(ngay[0], m.congNgay('2026-12-24', -m.GIU_NGAY));
  assert.equal(ngay.at(-1), '2026-12-24');
  assert.deepEqual(d.trang.a.ngay['2026-12-24'], [5000, 3, 2]); // tổng hôm nay lấy từ số đang hiện trên Trang
  ngay.forEach((k, i) => i && assert.equal(k, m.congNgay(ngay[i - 1], 1)));
  for (const { u } of api.hoi()) assert.ok(u.searchParams.get('until') - u.searchParams.get('since') <= 90 * 86400);
  assert.equal(api.goi[0].o.headers.Authorization, 'Bearer khoa-thu');
  assert.ok(!fs.readFileSync(TEP, 'utf-8').includes('khoa-thu'));
  assert.ok(fs.statSync(TEP).size < 6000 * 2);

  const lan2 = apiGia();
  const d2 = await m.capNhatTangTruong(cfg, { fetchFn: lan2.fetchFn, now: new Date(+now + 86400_000) });
  assert.equal(lan2.hoi().length, 2); // mỗi Trang một lần hỏi
  assert.equal(Object.keys(d2.trang.a.ngay).at(-1), '2026-12-25');
  assert.equal(Object.keys(d2.trang.a.ngay).length, m.GIU_NGAY + 1); // ngày cũ nhất đã bị cắt
});

test('phần cũ hỏng: vẫn có số mới, lần sau lấy bù đúng phần thiếu', async () => {
  const moc = Date.parse('2026-10-01T00:00:00Z');
  const d = await m.capNhatTangTruong(cfg, { fetchFn: apiGia({ hong: (_, tu) => tu < moc }).fetchFn, now });
  assert.equal(d.trang.a.loi, null);
  assert.equal(Object.keys(d.trang.a.ngay)[0], '2026-10-01');
  const d2 = await m.capNhatTangTruong(cfg, { fetchFn: apiGia().fetchFn, now });
  assert.equal(Object.keys(d2.trang.a.ngay).length, m.GIU_NGAY + 1);
});

test('một Trang lỗi hoặc mất mạng: giữ nguyên số cũ và ghi lý do', async () => {
  await m.capNhatTangTruong(cfg, { fetchFn: apiGia().fetchFn, now });
  const cu = m.docTangTruong().trang;
  const d = await m.capNhatTangTruong(cfg, { fetchFn: apiGia({ hong: (id) => id === '1' }).fetchFn, now });
  assert.match(d.trang.a.loi, /API 400: hỏng/);
  assert.deepEqual(d.trang.a.ngay, cu.a.ngay);
  assert.equal(d.trang.b.loi, null);
  assert.equal(d.capNhat, d.thuLuc);

  const sau = new Date(+now + 3600_000);
  const mat = await m.capNhatTangTruong(cfg, { fetchFn: async () => { throw new Error('mất mạng'); }, now: sau });
  assert.equal(mat.loi, 'mất mạng');
  assert.equal(mat.capNhat, now.toISOString()); // vẫn là lần lấy được gần nhất
  assert.deepEqual(m.docTangTruong().trang.b.ngay, cu.b.ngay);
});

test('nghỉ quá lâu: lấy lại từ đầu, không để hổng giữa chừng', () => {
  const cu = { tu: '2026-01-01', ngay: { '2026-08-01': [1, 0, 0] } };
  const ds = m.khoangCanLay(cu, '2026-12-24');
  assert.equal(ds[0][1], '2026-12-24');
  assert.equal(ds.at(-1)[0], m.congNgay('2026-12-24', -m.GIU_NGAY));
});

test('denLuot: 6 giờ một lần, lỗi thì sau 1 giờ', () => {
  const luc = (gio) => new Date(+now - gio * 3600_000).toISOString();
  assert.equal(m.denLuot({}, now), true);
  assert.equal(m.denLuot({ thuLuc: luc(5), capNhat: luc(5) }, now), false);
  assert.equal(m.denLuot({ thuLuc: luc(6), capNhat: luc(6) }, now), true);
  assert.equal(m.denLuot({ thuLuc: luc(0.5), capNhat: luc(9) }, now), false);
  assert.equal(m.denLuot({ thuLuc: luc(1), capNhat: luc(9) }, now), true);
});

test('định kỳ: chưa cấu hình API thì im lặng; lỗi không ném ra vòng lịch', async () => {
  assert.equal(await m.tangTruongDinhKy({ trang: [] }, { now }), null);
  const d = await m.tangTruongDinhKy(cfg, { now, fetchFn: async () => { throw new Error('mất mạng'); } });
  assert.equal(d.loi, 'mất mạng');
  const api = apiGia();
  assert.equal(await m.tangTruongDinhKy(cfg, { now: new Date(+now + 60_000), fetchFn: api.fetchFn }), null);
  assert.equal(api.goi.length, 0);
});
