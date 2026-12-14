// gheMot với Chrome / AI giả (phien.cc): ghé dở dang vẫn ghi sổ ghé; cùng người hai dạng link chỉ ghé một lần.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.XKFB_DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'xkfb-ghemot-'));
const { gheMot } = await import('../src/lib/ghe.mjs');
const { daGhe } = await import('../src/lib/so-ghi.mjs');
const { tuChoiCamXucMCP } = await import('../src/lib/mcp-cong-cu.mjs');

const BAI = { id: 'xk1', link: 'https://www.facebook.com/an/posts/1', noiDung: 'Cảnh quê đẹp', coNutThichx: true, coNutThich: true, daThaCamXuc: false, tuoiNgay: 1 };

function taoPhien({ urlSauKhiMo, binhLuanNem, so = [] }) {
  const ghiSo = [];
  const phien = {
    cfg: { ai: {}, soGheNgoai: null, zalo: false },
    trang: { ma: 'fb-a', ten: 'Trang A' },
    nguon: { id: 'bai-minh', loai: 'bai-minh' },
    page: { url: () => urlSauKhiMo },
    thu: false, so, han: { tran: { ghe: 5, camXuc: 5, binhLuan: 5 } },
    tom: { camXuc: 0, binhLuan: 0, ghe: 0, loi: 0, duKien: [] },
    ghi: () => {},
    ghiSo: (m) => ghiSo.push({ trang: 'fb-a', nguon: 'bai-minh', ts: new Date().toISOString(), ...m }),
    cc: {
      luotBangTin: async () => [BAI],
      kiemBiChan: async () => null,
      goiAI: async () => JSON.stringify([{ id: 'xk1', cam_xuc: 'Thích', binh_luan: 'Cảnh quê đẹp quá nè, nhớ nhà ghê' }]),
      thaCamXuc: async () => 'Thích',
      binhLuan: async () => {
        if (binhLuanNem) throw new Error(binhLuanNem);
      },
      ngu: async () => {},
    },
  };
  return { phien, ghiSo };
}

test('gheMot: đã thả cảm xúc rồi bình luận hỏng → vẫn ghi dòng ghe (không ghé lại người này)', async () => {
  const { phien, ghiSo } = taoPhien({ urlSauKhiMo: 'https://www.facebook.com/an', binhLuanNem: 'chữ trong ô không khớp' });
  const kq = await gheMot(phien, { ten: 'An', link: 'https://www.facebook.com/an' });
  assert.equal(kq, 'loi');
  const ghe = ghiSo.filter((d) => d.loai === 'ghe');
  assert.equal(ghe.length, 1, JSON.stringify(ghiSo));
  assert.ok(daGhe('fb-a', 'https://www.facebook.com/an', 14, ghiSo));
});

test('gheMot: SAI_DANH_TINH sau khi đã thả cảm xúc → ghi dòng ghe rồi mới ném lên', async () => {
  const { phien, ghiSo } = taoPhien({ urlSauKhiMo: 'https://www.facebook.com/an', binhLuanNem: 'SAI_DANH_TINH ô ghi "Ai đó"' });
  await assert.rejects(gheMot(phien, { ten: 'An', link: 'https://www.facebook.com/an' }), /SAI_DANH_TINH/);
  assert.equal(ghiSo.filter((d) => d.loai === 'ghe').length, 1);
});

test('gheMot: lỗi trước khi làm gì công khai → không ghi dòng ghe', async () => {
  const { phien, ghiSo } = taoPhien({ urlSauKhiMo: 'https://www.facebook.com/an' });
  phien.cc.thaCamXuc = async () => {
    throw new Error('không thấy nút Thích');
  };
  await gheMot(phien, { ten: 'An', link: 'https://www.facebook.com/an' });
  assert.equal(ghiSo.filter((d) => d.loai === 'ghe').length, 0);
});

test('gheMot: link profile.php chuyển sang link tên → ghi cả hai khoá; lần sau gặp dạng nào cũng biết đã ghé', async () => {
  const { phien, ghiSo } = taoPhien({ urlSauKhiMo: 'https://www.facebook.com/an.nguyen?__tn__=x' });
  assert.equal(await gheMot(phien, { ten: 'An', link: 'https://www.facebook.com/profile.php?id=123' }), 'ghe');
  assert.ok(daGhe('fb-a', 'https://www.facebook.com/profile.php?id=123', 14, ghiSo));
  assert.ok(daGhe('fb-a', 'https://www.facebook.com/an.nguyen', 14, ghiSo));
});

test('gheMot: mở ra link tên đã ghé trong sổ (dưới dạng khác) → bỏ qua, không thả / không bình luận', async () => {
  const so = [{ trang: 'fb-a', loai: 'ghe', khoa: 'https://www.facebook.com/an.nguyen', ts: new Date().toISOString() }];
  const { phien, ghiSo } = taoPhien({ urlSauKhiMo: 'https://www.facebook.com/an.nguyen', so });
  let tha = 0;
  phien.cc.thaCamXuc = async () => {
    tha++;
    return 'Thích';
  };
  assert.equal(await gheMot(phien, { ten: 'An', link: 'https://www.facebook.com/profile.php?id=123' }), 'bo-qua');
  assert.equal(tha, 0);
  assert.ok(daGhe('fb-a', 'https://www.facebook.com/profile.php?id=123', 14, ghiSo), 'ghi bỏ qua cho khoá cũ');
});

test('tuChoiCamXucMCP: ô bình luận không ghi dưới tên Trang → từ chối thả cảm xúc', () => {
  assert.equal(tuChoiCamXucMCP('Bình luận dưới tên Trang A', 'Trang A'), null);
  assert.match(tuChoiCamXucMCP('Bình luận dưới tên Nguyễn Văn B', 'Trang A'), /dưới tên/);
  assert.match(tuChoiCamXucMCP('', 'Trang A'), /dưới tên/);
});
