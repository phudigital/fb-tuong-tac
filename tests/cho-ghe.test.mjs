import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  nhapHang, dangCho, capNhatSauGhe, thuHong, chonBinhLuan, maBinhLuanTuLink, docLuc, docHang, ghiHang, layBinhLuanApi, batApi, LAN_THU_TOI_DA,
} from '../src/lib/cho-ghe.mjs';

const NOW = new Date('2026-12-20T16:00:00Z');
const giay = (iso) => Math.floor(new Date(iso).getTime() / 1000);
const bl = (id, luc, them = {}) => ({
  id, link: `https://www.facebook.com/1/posts/2?comment_id=${id.split('_')[1]}`, noi_dung: `bình luận ${id}`, caption: 'Gà nướng', luc: giay(luc), nguoi: '', ...them,
});

test('maBinhLuanTuLink: ưu tiên reply_comment_id', () => {
  assert.equal(maBinhLuanTuLink('https://www.facebook.com/x/posts/1?comment_id=5&reply_comment_id=9'), '9');
  assert.equal(maBinhLuanTuLink('https://www.facebook.com/x/posts/1?comment_id=5'), '5');
  assert.equal(maBinhLuanTuLink('không phải link'), null);
});

test('docLuc: giây unix, mili giây, ISO', () => {
  assert.equal(docLuc(1766246400).toISOString(), '2025-12-20T16:00:00.000Z');
  assert.equal(docLuc(1766246400000).toISOString(), '2025-12-20T16:00:00.000Z');
  assert.equal(docLuc('2026-12-20T16:00:00Z').toISOString(), '2026-12-20T16:00:00.000Z');
  assert.equal(docLuc(null), null);
});

test('nhapHang: chỉ thêm bình luận mới trong soNgay ngày, bỏ bình luận của chính Trang, không nhập trùng', () => {
  const hang = {};
  const moi = nhapHang(hang, [
    bl('p_1', '2026-12-20T10:00:00Z'),
    bl('p_2', '2026-12-01T10:00:00Z'), // quá 7 ngày
    bl('p_3', '2026-12-20T11:00:00Z', { nguoi: 'Giỏi Việc Bếp' }),
    { id: 'p_4', link: '' }, // thiếu link
  ], { soNgay: 7, tenTrang: 'Giỏi Việc Bếp', now: NOW });
  assert.equal(moi, 1);
  assert.deepEqual(Object.keys(hang), ['p_1']);
  assert.equal(hang.p_1.trangThai, 'cho');
  hang.p_1.profile = 'https://www.facebook.com/a';
  assert.equal(nhapHang(hang, [bl('p_1', '2026-12-20T10:00:00Z')], { now: NOW }), 0);
  assert.equal(hang.p_1.profile, 'https://www.facebook.com/a', 'dòng cũ giữ nguyên');
});

test('nhapHang: dòng chờ quá 2×soNgay ngày thì bỏ; dòng xong quá 30 ngày thì xoá', () => {
  const hang = {
    a: { id: 'a', trangThai: 'cho', luc: '2026-12-01T00:00:00Z', them: '2026-12-01T00:00:00Z' },
    b: { id: 'b', trangThai: 'xong', them: '2026-11-01T00:00:00Z', xongLuc: '2026-11-10T00:00:00Z' },
    c: { id: 'c', trangThai: 'xong', them: '2026-12-15T00:00:00Z', xongLuc: '2026-12-16T00:00:00Z' },
  };
  nhapHang(hang, [], { soNgay: 7, now: NOW });
  assert.equal(hang.a.trangThai, 'bo');
  assert.equal(hang.b, undefined);
  assert.equal(hang.c.trangThai, 'xong');
});

test('dangCho: chỉ dòng chờ, cũ trước', () => {
  const hang = {
    x: { id: 'x', trangThai: 'cho', luc: '2026-12-20T12:00:00Z' },
    y: { id: 'y', trangThai: 'cho', luc: '2026-12-19T12:00:00Z' },
    z: { id: 'z', trangThai: 'xong', luc: '2026-12-18T12:00:00Z' },
  };
  assert.deepEqual(dangCho(hang).map((x) => x.id), ['y', 'x']);
});

test('capNhatSauGhe: đã ghé (sổ bộ máy / sổ chung) → xong; ghé hỏng → tăng lần thử; chưa đến lượt → vẫn chờ', () => {
  const mk = (id, profile, them = {}) => ({ id, trangThai: 'cho', profile, ten: id, noiDung: 'ngon quá', luc: '2026-12-20T10:00:00Z', lanThu: 0, ...them });
  const hang = {
    a: mk('a', 'https://www.facebook.com/a'),
    b: mk('b', 'https://www.facebook.com/b'),
    c: mk('c', 'https://www.facebook.com/c'),
    d: mk('d', 'https://www.facebook.com/d'),
    e: mk('e', null),
    f: mk('f', 'https://www.facebook.com/f', { ten: 'Giỏi Việc Bếp' }),
    g: mk('g', 'https://www.facebook.com/g', { noiDung: 'inbox zalo nhé' }),
  };
  const so = [{ trang: 'gvb', loai: 'ghe', khoa: 'https://www.facebook.com/a', ts: '2026-12-20T15:00:00Z' }];
  const ngoai = new Map([['https://www.facebook.com/b', { trangThai: 'da-ghe', luc: new Date('2026-12-19T00:00:00Z') }]]);
  const r = capNhatSauGhe(hang, {
    ma: 'gvb', soNgay: 14, so, ngoai, tenTrang: 'Giỏi Việc Bếp', now: NOW,
    daChon: new Set(['https://www.facebook.com/c']),
    laTuNe: (x) => /zalo/.test(x.noiDung),
  });
  assert.equal(hang.a.trangThai, 'xong');
  assert.equal(hang.b.trangThai, 'xong');
  assert.equal(hang.c.trangThai, 'cho');
  assert.equal(hang.c.lanThu, 1);
  assert.equal(hang.d.trangThai, 'cho');
  assert.equal(hang.d.lanThu, 0);
  assert.equal(hang.e.trangThai, 'cho');
  assert.equal(hang.f.trangThai, 'bo');
  assert.equal(hang.g.trangThai, 'bo');
  assert.deepEqual(r, { xong: 2, bo: 2 });
});

test('thuHong: đủ số lần thì bỏ kèm lý do', () => {
  const x = { trangThai: 'cho', lanThu: 0 };
  for (let i = 0; i < LAN_THU_TOI_DA - 1; i++) thuHong(x, 'không thấy', NOW);
  assert.equal(x.trangThai, 'cho');
  thuHong(x, 'không thấy', NOW);
  assert.equal(x.trangThai, 'bo');
  assert.match(x.ghiChu, /không thấy \(3 lần\)/);
});

test('chonBinhLuan: theo mã comment_id trước, không thì nội dung trùng duy nhất', () => {
  const ds = [
    { ten: 'A', link: 'https://www.facebook.com/a?comment_id=1', noiDung: 'Ngon quá', ma: ['1'] },
    { ten: 'B', link: 'https://www.facebook.com/b', noiDung: 'Ngon  quá', ma: ['2'] },
    { ten: 'C', link: 'https://www.facebook.com/c', noiDung: 'Thèm', ma: [] },
  ];
  assert.equal(chonBinhLuan(ds, { ma: '2', noiDung: 'x' }).ten, 'B');
  assert.equal(chonBinhLuan(ds, { ma: '9', noiDung: 'thèm' }).ten, 'C');
  assert.equal(chonBinhLuan(ds, { ma: '9', noiDung: 'ngon quá' }), null, 'hai bình luận trùng chữ → không đoán');
  assert.equal(chonBinhLuan(ds, { ma: null, noiDung: '' }), null);
});

test('docHang / ghiHang: ghi rồi đọc lại', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'xkfb-cho-'));
  assert.deepEqual(docHang('gvb', tmp), {});
  ghiHang('gvb', { a: { id: 'a' } }, tmp);
  assert.deepEqual(docHang('gvb', tmp), { a: { id: 'a' } });
});

test('layBinhLuanApi: gọi đúng URL + khoá, báo lỗi API', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'xkfb-api-'));
  const khoaFile = path.join(tmp, 'admin.key');
  fs.writeFileSync(khoaFile, 'bi-mat\n');
  const cfg = { mxhApi: { url: 'https://mxh.example/', khoaFile } };
  assert.equal(batApi(cfg), true);
  assert.equal(batApi({}), false);
  let goi;
  const fetchFn = async (url, opt) => {
    goi = { url, opt };
    return { ok: true, status: 200, text: async () => JSON.stringify({ binh_luan: [{ id: 'p_1' }], tong: 1 }) };
  };
  const ds = await layBinhLuanApi(cfg, { ma: 'fb-trang-4', maApi: 'fb-pdl' }, { soBai: 40, fetchFn });
  assert.deepEqual(ds, [{ id: 'p_1' }]);
  assert.equal(goi.url, 'https://mxh.example/api/binh-luan/quet?tk=fb-pdl&so_bai=25&tat_ca=1');
  assert.equal(goi.opt.headers.Authorization, 'Bearer bi-mat');
  const hong = async () => ({ ok: false, status: 400, text: async () => JSON.stringify({ loi: 'không có tài khoản' }) });
  await assert.rejects(layBinhLuanApi(cfg, { ma: 'x' }, { fetchFn: hong }), /API 400: không có tài khoản/);
});
