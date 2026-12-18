// Trạng thái đăng nhập từng Trang: bản ghi dang-nhap.json, tình trạng hiển thị, phân loại lỗi, kiểm tay.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'xkfb-dangnhap-'));
process.env.XKFB_DATA = DATA;
const { tinhDangNhap, docDangNhap, ghiDangNhap, phanLoaiLoi, kiemDangNhap } = await import('../src/lib/dang-nhap-tt.mjs');

const GIO = 3600_000;
const NOW = Date.parse('2026-12-18T10:00:00Z');
const ts = (gioTruoc) => new Date(NOW - gioTruoc * GIO).toISOString();

test('tinhDangNhap: chưa có Cookies → chua (dù bản ghi tốt)', () => {
  assert.equal(tinhDangNhap({ coHoSo: false, banGhi: { kq: 'tot', ts: ts(1) }, now: NOW }).tinhTrang, 'chua');
});

test('tinhDangNhap: bản ghi gần nhất không tốt → loi, kèm kq và chi tiết', () => {
  const r = tinhDangNhap({ coHoSo: true, banGhi: { kq: 'het-phien', ts: ts(2), chiTiet: 'bị đẩy ra trang đăng nhập' }, now: NOW });
  assert.equal(r.tinhTrang, 'loi');
  assert.equal(r.kq, 'het-phien');
  assert.equal(r.chiTiet, 'bị đẩy ra trang đăng nhập');
});

test('tinhDangNhap: tốt trong 48 giờ → tot; quá 48 giờ hoặc chưa có bản ghi → chua-kiem', () => {
  assert.equal(tinhDangNhap({ coHoSo: true, banGhi: { kq: 'tot', ts: ts(47) }, now: NOW }).tinhTrang, 'tot');
  assert.equal(tinhDangNhap({ coHoSo: true, banGhi: { kq: 'tot', ts: ts(49) }, now: NOW }).tinhTrang, 'chua-kiem');
  assert.equal(tinhDangNhap({ coHoSo: true, banGhi: null, now: NOW }).tinhTrang, 'chua-kiem');
});

test('docDangNhap: tệp hỏng → {} (app không mất tình trạng)', () => {
  fs.writeFileSync(path.join(DATA, 'dang-nhap.json'), '{hỏng');
  assert.deepEqual(docDangNhap(), {});
  ghiDangNhap('fb-a', 'tot', '', 'lượt chạy');
  const r = docDangNhap()['fb-a'];
  assert.equal(r.kq, 'tot');
  assert.equal(r.tu, 'lượt chạy');
  assert.ok(Date.parse(r.ts) > 0);
});

test('phanLoaiLoi: hết phiên / bị chặn / sai danh nghĩa / lỗi khác', () => {
  assert.equal(phanLoaiLoi('BI_CHAN URL https://www.facebook.com/login/'), 'het-phien');
  assert.equal(phanLoaiLoi('BI_CHAN URL https://www.facebook.com/checkpoint/123'), 'bi-chan');
  assert.equal(phanLoaiLoi('SAI_DANH_TINH ô bình luận ghi "Bình luận dưới tên An"'), 'sai-trang');
  assert.equal(phanLoaiLoi('bài không còn trên bảng tin'), null);
});

function moGia(url, dong = []) {
  return async () => ({
    ctx: { close: async () => dong.push('dong') },
    page: { goto: async () => {}, url: () => url, waitForTimeout: async () => {}, evaluate: async () => '' },
  });
}

test('kiemDangNhap: bị đẩy ra /login → het-phien, ghi bản ghi "kiểm tay", đóng Chrome', async () => {
  const dong = [];
  const r = await kiemDangNhap({}, { ma: 'fb-b', ten: 'B', url: 'https://www.facebook.com/trangb' }, { mo: moGia('https://www.facebook.com/login/?next=x', dong) });
  assert.equal(r.kq, 'het-phien');
  assert.equal(docDangNhap()['fb-b'].kq, 'het-phien');
  assert.equal(docDangNhap()['fb-b'].tu, 'kiểm tay');
  assert.deepEqual(dong, ['dong']);
});

test('kiemDangNhap: /me ra đúng Trang → tot; ra trang khác → sai-trang', async () => {
  const t = { ma: 'fb-c', ten: 'C', url: 'https://www.facebook.com/trangc' };
  assert.equal((await kiemDangNhap({}, t, { mo: moGia('https://www.facebook.com/trangc') })).kq, 'tot');
  assert.equal((await kiemDangNhap({}, t, { mo: moGia('https://www.facebook.com/nguoi.ca.nhan') })).kq, 'sai-trang');
});
