// Bài trên bảng tin thường chưa có link (Facebook chỉ điền href cho mốc giờ khi rê chuột tới):
// sau khi tương tác, bộ máy phải lấy link (layLinkBai) để sổ ghi có link mở được từ app.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.XKFB_DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'xkfb-linkbai-'));
const { tuongTacBai } = await import('../src/nguon/bang-tin.mjs');
const { gheMot } = await import('../src/lib/ghe.mjs');
const { linkTuHref } = await import('../src/lib/bang-tin.mjs');

const LINK = 'https://www.facebook.com/an/posts/123';

function phienBangTin(layLinkBai) {
  const so = [];
  const phien = {
    cfg: { ai: {} }, trang: { ma: 'fb-a', ten: 'Trang A' }, page: {}, thu: false, so: [], han: { camXuc: 5, binhLuan: 5, ghe: 0 },
    tom: { camXuc: 0, binhLuan: 0, ghe: 0, loi: 0, duKien: [] },
    ghi: () => {}, ghiSo: (m) => so.push(m),
    cc: {
      chamBai: async () => [{ id: 'a', nen: true, diem: 9, lyDo: '', camXuc: 'Thích', binhLuan: 'Câu vui cho bài a nè', loiCau: null }],
      thaCamXuc: async () => 'Thích', binhLuan: async () => {},
      veDauBangTin: async () => {}, cuonChuot: async () => {}, ngu: async () => {}, conTrenTrang: async () => null,
      layLinkBai,
    },
  };
  return { phien, so };
}
const baiKhongLink = () => ({ id: 'a', thuTu: 1, tacGia: 'An', noiDung: 'Chuyện vui', coNutThich: true, link: null });

test('tuongTacBai: bài chưa có link → lấy link sau khi tương tác, dòng cảm xúc và bình luận đều có link; khoá vẫn như cũ', async () => {
  const { phien, so } = phienBangTin(async () => LINK);
  await tuongTacBai(phien, [baiKhongLink()], { ngCanh: {}, diemToiThieu: 6, diemBinhLuan: 8 });
  const tt = so.filter((d) => d.loai === 'cam_xuc' || d.loai === 'binh_luan');
  assert.equal(tt.length, 2, JSON.stringify(so));
  for (const d of tt) {
    assert.equal(d.link, LINK);
    assert.equal(d.khoa, 'An|Chuyện vui'); // khoá chống trùng không đổi
  }
});

test('tuongTacBai: lấy link hỏng (ném lỗi) → vẫn ghi sổ bình thường, không tính lỗi', async () => {
  const { phien, so } = phienBangTin(async () => { throw new Error('mất bài'); });
  await tuongTacBai(phien, [baiKhongLink()], { ngCanh: {}, diemToiThieu: 6, diemBinhLuan: 8 });
  assert.equal(so.filter((d) => d.loai === 'cam_xuc' || d.loai === 'binh_luan').length, 2);
  assert.equal(phien.tom.loi, 0);
});

test('tuongTacBai: bài đã có link → không gọi lấy link', async () => {
  let goi = 0;
  const { phien, so } = phienBangTin(async () => (goi++, 'x'));
  await tuongTacBai(phien, [{ ...baiKhongLink(), link: LINK }], { ngCanh: {}, diemToiThieu: 6, diemBinhLuan: 8 });
  assert.equal(goi, 0);
  assert.ok(so.filter((d) => d.loai === 'cam_xuc').every((d) => d.link === LINK));
});

test('gheMot: bài trên trang người được ghé chưa có link → dòng cam_xuc / binh_luan / ghe có link', async () => {
  const so = [];
  const BAI = { id: 'xk1', link: null, tacGia: 'An', noiDung: 'Cảnh quê đẹp', coNutThich: true, daThaCamXuc: false, tuoiNgay: 1 };
  const phien = {
    cfg: { ai: {}, soGheNgoai: null, zalo: false },
    trang: { ma: 'fb-a', ten: 'Trang A' }, nguon: { id: 'bai-minh', loai: 'bai-minh' },
    page: { url: () => 'https://www.facebook.com/an' },
    thu: false, so: [], han: { tran: { ghe: 5, camXuc: 5, binhLuan: 5 } },
    tom: { camXuc: 0, binhLuan: 0, ghe: 0, loi: 0, duKien: [] },
    ghi: () => {}, ghiSo: (m) => so.push(m),
    cc: {
      luotBangTin: async () => [BAI], kiemBiChan: async () => null,
      goiAI: async () => JSON.stringify([{ id: 'xk1', cam_xuc: 'Thích', binh_luan: 'Cảnh quê đẹp quá nè, nhớ nhà ghê' }]),
      thaCamXuc: async () => 'Thích', binhLuan: async () => {}, ngu: async () => {},
      layLinkBai: async () => LINK,
    },
  };
  assert.equal(await gheMot(phien, { ten: 'An', link: 'https://www.facebook.com/an' }), 'ghe');
  for (const loai of ['cam_xuc', 'binh_luan', 'ghe']) assert.equal(so.find((d) => d.loai === loai)?.link, LINK, loai);
});

test('linkTuHref: chỉ nhận link bài thật, rút gọn ổn định; "#" / link trang cá nhân / bình luận → null', () => {
  assert.equal(linkTuHref('https://www.facebook.com/an/posts/pfbid0abc?__cft__[0]=x&__tn__=R'), 'https://www.facebook.com/an/posts/pfbid0abc');
  assert.equal(linkTuHref('https://www.facebook.com/photo/?fbid=99&set=a.1&__cft__=x'), 'https://www.facebook.com/photo/?fbid=99');
  assert.equal(linkTuHref('https://www.facebook.com/groups/1/posts/2/?__cft__=x'), 'https://www.facebook.com/groups/1/posts/2/');
  assert.equal(linkTuHref('https://www.facebook.com/#'), null);
  assert.equal(linkTuHref('#'), null);
  assert.equal(linkTuHref('https://www.facebook.com/an'), null);
  assert.equal(linkTuHref('https://www.facebook.com/an/posts/1?comment_id=5'), null);
  assert.equal(linkTuHref(''), null);
});
