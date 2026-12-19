// Nguồn "người bình luận bài của Trang": đọc vài bài gần nhất của chính Trang, gom người đã bình luận
// (trong chiNguoiTrongNgay ngày), rồi ghé trang cá nhân của họ bằng khối ghé dùng chung.
import { luotBangTin, khoaBai, dungBai } from '../lib/bang-tin.mjs';
import { docNguoiBinhLuan } from '../lib/binh-luan.mjs';
import { gheNhieu } from '../lib/ghe.mjs';
import { dsTheoDoiTrang, theoDoiBu } from '../lib/theo-doi.mjs';
import { nguNgauNhien } from '../lib/chung.mjs';

export async function chay(phien) {
  const { trang, nguon, page } = phien;
  if (!trang.url) throw new Error(`Trang ${trang.ma} chưa có "url" (link Fanpage) trong cấu hình — nguồn "${nguon.id}" cần link này`);
  const tatCa = await luotBangTin(page, { url: trang.url, cuon: Math.min(12, Math.ceil(nguon.soBai / 2) + 2) });
  const bai = tatCa.filter((b) => b.soBinhLuan > 0).sort((a, b) => a.thuTu - b.thuTu).slice(0, nguon.soBai);
  phien.ghi(`đọc ${tatCa.length} bài của Trang, ${bai.length} bài có bình luận`);
  const ds = [];
  for (const b of bai) {
    const loc = await dungBai(page, b.id, khoaBai(b));
    if (!loc) continue;
    const nguoi = await docNguoiBinhLuan(page, loc).catch((e) => {
      phien.ghi(`không đọc được bình luận bài ${b.link || b.id}: ${e.message}`);
      return [];
    });
    const hop = nguoi.filter((n) => n.tuoiNgay == null || n.tuoiNgay <= nguon.chiNguoiTrongNgay);
    phien.ghi(`bài ${(b.noiDung || '').replace(/\s+/g, ' ').slice(0, 40)}…: ${nguoi.length} bình luận, ${hop.length} người trong ${nguon.chiNguoiTrongNgay} ngày`);
    for (const n of hop) ds.push({ ten: n.ten, link: n.link, tu: `bài của Trang ${b.link || ''}`.trim(), binhLuanCuaHo: n.noiDung });
    await nguNgauNhien(1500, 3500);
  }
  // Theo dõi lại người đã theo dõi Trang: đọc danh sách người theo dõi (mỗi ngày một lần) trước khi ghé.
  if (nguon.theoDoiLai) phien.nguoiTheoDoi = await dsTheoDoiTrang(phien);
  await gheNhieu(phien, ds);
  // Người đã ghé từ trước khi có tính năng này: theo dõi bù vài người mỗi lượt.
  if (nguon.theoDoiLai) await theoDoiBu(phien);
}
