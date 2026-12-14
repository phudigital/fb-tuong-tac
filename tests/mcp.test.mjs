// Rào an toàn MCP (kiemQuyenMCP), che khoá, sổ việc nền, lọc nhật ký / sổ ghi.
// DATA được đọc lúc nạp mô-đun → đặt XKFB_DATA tạm trước khi nạp.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'xkfb-mcp-'));
process.env.XKFB_DATA = TMP;
after(() => fs.rmSync(TMP, { recursive: true, force: true }));

const { kiemQuyenMCP, cheKhoa, cauHinhChe, nguonMCP, locNhatKy, locHoatDong } = await import('../src/lib/mcp-cong-cu.mjs');
const { docViec, ghiKetQuaViec, ghiViec } = await import('../src/lib/viec.mjs');
const { tamDung } = await import('../src/lib/so-ghi.mjs');
const { nhanNhatKy } = await import('../src/lib/phien.mjs');

// 10:00 giờ VN = 03:00 UTC (trong giờ 06:30–22:00); 23:30 giờ VN = 16:30 UTC (ngoài giờ)
const TRONG_GIO = new Date('2026-12-15T03:00:00Z');
const NGOAI_GIO = new Date('2026-12-15T16:30:00Z');
const cfgBat = { mcp: { choPhepLamThat: true, moiNgay: { binhLuan: 2, camXuc: 15, ghe: 3 } } };
const trang = (ma) => ({ ma, ten: 'Trang Thử', tranNgay: { binhLuan: 15, camXuc: 40, ghe: 10 } });

test('kiemQuyenMCP: không xác nhận → chạy thử, không từ chối', () => {
  assert.deepEqual(kiemQuyenMCP({}, trang('fb-a'), { xacNhan: false, loai: 'binhLuan' }, [], TRONG_GIO), { lamThat: false, tuChoi: null });
});

test('kiemQuyenMCP: xác nhận nhưng chưa bật quyền làm thật → từ chối, chỉ cách bật', () => {
  const r = kiemQuyenMCP({ mcp: { choPhepLamThat: false } }, trang('fb-a'), { xacNhan: true, loai: 'binhLuan' }, [], TRONG_GIO);
  assert.equal(r.lamThat, false);
  assert.equal(r.tuChoi, 'Chưa bật “Cho phép MCP làm thật” trong app (Cấu hình → Chung → MCP)');
  // thiếu hẳn khối mcp → mặc định tắt
  assert.ok(kiemQuyenMCP({}, trang('fb-a'), { xacNhan: true, loai: 'camXuc' }, [], TRONG_GIO).tuChoi);
});

test('kiemQuyenMCP: ngoài giờ hoạt động → từ chối', () => {
  const r = kiemQuyenMCP(cfgBat, trang('fb-a'), { xacNhan: true, loai: 'camXuc' }, [], NGOAI_GIO);
  assert.equal(r.lamThat, false);
  assert.match(r.tuChoi, /ngoài giờ hoạt động/i);
});

test('kiemQuyenMCP: Trang đang tạm dừng → từ chối kèm lý do', () => {
  tamDung('fb-dung', 5, 'BI_CHAN checkpoint');
  const r = kiemQuyenMCP(cfgBat, trang('fb-dung'), { xacNhan: true, loai: 'luot' }, [], TRONG_GIO);
  assert.equal(r.lamThat, false);
  assert.match(r.tuChoi, /tạm dừng/);
  assert.match(r.tuChoi, /BI_CHAN checkpoint/);
});

test('kiemQuyenMCP: hết hạn mức nguồn mcp → từ chối; loai luot không xét hạn mức mcp', () => {
  const ts = '2026-12-15T02:00:00Z';
  const so = [
    { ts, trang: 'fb-a', nguon: 'mcp', loai: 'binh_luan' },
    { ts, trang: 'fb-a', nguon: 'mcp', loai: 'binh_luan' },
  ];
  const r = kiemQuyenMCP(cfgBat, trang('fb-a'), { xacNhan: true, loai: 'binhLuan' }, so, TRONG_GIO);
  assert.equal(r.lamThat, false);
  assert.match(r.tuChoi, /hạn mức/);
  assert.deepEqual(kiemQuyenMCP(cfgBat, trang('fb-a'), { xacNhan: true, loai: 'luot' }, so, TRONG_GIO), { lamThat: true, tuChoi: null });
  // bình luận của nguồn khác không trừ hạn mcp
  const soKhac = so.map((d) => ({ ...d, nguon: 'bang-tin' }));
  assert.equal(kiemQuyenMCP(cfgBat, trang('fb-a'), { xacNhan: true, loai: 'binhLuan' }, soKhac, TRONG_GIO).lamThat, true);
});

test('kiemQuyenMCP: hết trần ngày của Trang cũng từ chối', () => {
  const ts = '2026-12-15T02:00:00Z';
  const so = Array.from({ length: 3 }, () => ({ ts, trang: 'fb-a', loai: 'ghe', nguon: 'nhom-1' }));
  const t = { ...trang('fb-a'), tranNgay: { binhLuan: 15, camXuc: 40, ghe: 3 } };
  assert.match(kiemQuyenMCP(cfgBat, t, { xacNhan: true, loai: 'ghe' }, so, TRONG_GIO).tuChoi, /hạn mức/);
});

test('kiemQuyenMCP: đủ điều kiện → làm thật', () => {
  assert.deepEqual(kiemQuyenMCP(cfgBat, trang('fb-a'), { xacNhan: true, loai: 'ghe' }, [], TRONG_GIO), { lamThat: true, tuChoi: null });
});

test('nguonMCP: mặc định 5 bình luận / 15 cảm xúc / 3 ghé', () => {
  assert.deepEqual(nguonMCP({}), { id: 'mcp', loai: 'mcp', moiNgay: { binhLuan: 5, camXuc: 15, ghe: 3 } });
  assert.deepEqual(nguonMCP(cfgBat).moiNgay, { binhLuan: 2, camXuc: 15, ghe: 3 });
});

test('cheKhoa và cauHinhChe không lộ khoá AI', () => {
  assert.equal(cheKhoa('sk-1234567890abcdef'), 'sk-…cdef');
  assert.equal(cheKhoa(''), '');
  assert.equal(cheKhoa('abc'), '…');
  const cfg = { ai: { provider: 'deepseek', apiKey: 'sk-bimat-0000-wxyz' }, trang: [] };
  const che = cauHinhChe(cfg);
  assert.equal(che.ai.apiKey, 'sk-…wxyz');
  assert.ok(!JSON.stringify(che).includes('bimat'));
  assert.equal(cfg.ai.apiKey, 'sk-bimat-0000-wxyz', 'không sửa cấu hình gốc');
});

test('nhãn nhật ký của MCP: [ma][mcp] khi làm trực tiếp, [ma][mcp→nguồn] khi chạy một nguồn', () => {
  assert.equal(nhanNhatKy('fb-a', 'mcp', { nhan: 'mcp' }), '[fb-a][mcp]');
  assert.equal(nhanNhatKy('fb-a', 'nhom-1', { nhan: 'mcp', thu: true }), '[fb-a][mcp→nhom-1][thử]');
});

test('sổ việc: ghiKetQuaViec rồi docViec trả kết quả; tiến trình chết mà chưa xong → hỏng', () => {
  ghiViec('viec-1', { trang: 'fb-a', nguon: 'nhom-1', thu: true, trangThai: 'dang-chay', pid: process.pid });
  assert.equal(docViec('viec-1').trangThai, 'dang-chay');
  ghiKetQuaViec('viec-1', { camXuc: 1, binhLuan: 0, ghe: 2, loi: 0, duKien: [{ nguoi: 'Ba Phải' }] });
  const v = docViec('viec-1');
  assert.equal(v.trangThai, 'xong');
  assert.equal(v.tom.ghe, 2);
  assert.equal(v.trang, 'fb-a');
  ghiViec('viec-2', { trang: 'fb-a', trangThai: 'dang-chay', pid: 999999 });
  assert.equal(docViec('viec-2').trangThai, 'hong');
  assert.equal(docViec('khong-co'), null);
  assert.equal(docViec('../config'), null, 'mã việc lạ không đọc ra ngoài thư mục việc');
});

test('locNhatKy: lọc theo Trang, loại, chữ; giới hạn số dòng cuối', () => {
  const dong = [
    '[2026-12-15T01:00:00Z] [lich] bắt đầu',
    '[2026-12-15T01:01:00Z] [fb-a][bang-tin] bình luận Ba Phải: "Hay quá"',
    '[2026-12-15T01:02:00Z] [fb-a][nhom-1][thử] ghé Ba Phải: Thích',
    '[2026-12-15T01:03:00Z] [fb-b] Thích — Tèo',
    '[2026-12-15T01:04:00Z] [fb-a][nhom-1] lượt hỏng: TRANG_CHUA_VAO_NHOM',
    '[2026-12-15T01:05:00Z] [fb-a][mcp] Thích — Tèo',
    '[2026-12-15T01:06:00Z] [fb-a][bang-tin] xong lượt: 1 cảm xúc, 0 bình luận, 0 ghé, 0 lỗi',
  ];
  assert.equal(locNhatKy(dong, { soDong: 2 }).length, 2);
  assert.equal(locNhatKy(dong, { trang: 'fb-a' }).length, 5);
  assert.deepEqual(locNhatKy(dong, { loai: 'binh_luan' }), [dong[1]]);
  assert.deepEqual(locNhatKy(dong, { loai: 'thu' }), [dong[2]]);
  assert.deepEqual(locNhatKy(dong, { loai: 'loi' }), [dong[4]]);
  assert.deepEqual(locNhatKy(dong, { loai: 'mcp' }), [dong[5]]);
  assert.deepEqual(locNhatKy(dong, { loai: 'he_thong' }), [dong[0]]);
  assert.deepEqual(locNhatKy(dong, { loai: 'cam_xuc' }), [dong[3]]);
  assert.deepEqual(locNhatKy(dong, { tim: 'tèo', trang: 'fb-b' }), [dong[3]]);
});

test('locHoatDong: lọc Trang / nguồn / loại / từ ngày, mới nhất trước, giới hạn', () => {
  const so = [
    { ts: '2026-12-13T05:00:00Z', trang: 'fb-a', loai: 'cam_xuc' },
    { ts: '2026-12-14T05:00:00Z', trang: 'fb-a', nguon: 'nhom-1', loai: 'ghe' },
    { ts: '2026-12-15T05:00:00Z', trang: 'fb-a', nguon: 'mcp', loai: 'binh_luan' },
    { ts: '2026-12-15T06:00:00Z', trang: 'fb-b', loai: 'cam_xuc' },
  ];
  assert.deepEqual(locHoatDong(so, { trang: 'fb-a', gioiHan: 2 }).map((d) => d.ts), [so[2].ts, so[1].ts]);
  assert.deepEqual(locHoatDong(so, { nguon: 'bang-tin' }).map((d) => d.trang), ['fb-b', 'fb-a']);
  assert.deepEqual(locHoatDong(so, { loai: 'ghe' }), [so[1]]);
  assert.equal(locHoatDong(so, { tuNgay: '2026-12-15' }).length, 2);
});

test('gonLinkBai: bỏ __cft__ / # , giữ fbid của link ảnh', async () => {
  const { gonLinkBai } = await import('../src/lib/bang-tin.mjs');
  assert.equal(gonLinkBai('https://www.facebook.com/trang-x/posts/pfbid0AB?__cft__[0]=zz&__tn__=%2CO#?dda'), 'https://www.facebook.com/trang-x/posts/pfbid0AB');
  assert.equal(gonLinkBai('https://www.facebook.com/photo/?fbid=123&set=a.9'), 'https://www.facebook.com/photo/?fbid=123');
});

test('chonBaiMoRa: ưu tiên bài trong hộp thoại, rồi bài trùng link; mơ hồ → null', async () => {
  const { chonBaiMoRa } = await import('../src/lib/bang-tin.mjs');
  const dich = 'https://www.facebook.com/trang-x/posts/pfbid0AB?__cft__=1';
  const chinh = { id: 'a', tacGia: 'Trang X', link: 'https://www.facebook.com/trang-x/posts/pfbid0AB' };
  const chiaSe = { id: 'b', tacGia: 'Người Khác', link: 'https://www.facebook.com/trang-x/posts/pfbid0AB' };
  const khac = { id: 'c', tacGia: 'Ai Đó', link: 'https://www.facebook.com/ai-do/posts/pfbid0ZZ' };
  assert.equal(chonBaiMoRa([chinh], [chiaSe, chinh, khac], dich).id, 'a', 'hộp thoại thắng bài chia sẻ trùng link ở bảng tin phía sau');
  assert.equal(chonBaiMoRa([], [khac, chinh], dich).id, 'a', 'không có hộp thoại → bài trùng link');
  assert.equal(chonBaiMoRa([], [khac], dich).id, 'c', 'chỉ một bài → lấy bài đó');
  assert.equal(chonBaiMoRa([], [khac, { ...khac, id: 'd' }], dich), null, 'nhiều bài, không bài nào trùng link → không đoán');
  assert.equal(chonBaiMoRa([], [], dich), null);
});
