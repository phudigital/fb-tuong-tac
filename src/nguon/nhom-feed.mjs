// Nguồn "Feed nhóm": lướt facebook.com/groups/feed (bài mới của mọi nhóm đã tham gia), thả cảm xúc + bình luận dưới tên Trang.
// Feed trộn nhóm Trang đã vào với nhóm chỉ tài khoản cá nhân vào → kiểm nhãn ô soạn từng bài trước khi làm gì (kiemNhan).
import { nguNgauNhien } from '../lib/chung.mjs';
import { kiemBiChan } from '../lib/trinh-duyet.mjs';
import { luotBangTin } from '../lib/bang-tin.mjs';
import { coTuNe } from '../lib/ghe.mjs';
import { tuongTacBai } from './bang-tin.mjs';

export const URL_FEED_NHOM = 'https://www.facebook.com/groups/feed/';

/** Nội dung có chữ thật không (feed hay trả "Tên — <chuỗi mã>" cho bài chỉ có ảnh). */
export function chuThat(noiDung) {
  const s = String(noiDung || '').trim();
  if ([...s].length < 15) return false;
  return !/^\S{1,20} — [A-Za-z0-9]{15,}$/.test(s);
}

/** Lọc bài feed nhóm (thuần): chỉ bài trong nhóm, không quảng cáo, đủ mới, có chữ thật, không từ né; tối đa moiNhomLuot bài mỗi nhóm. */
export function locBaiFeed(bai, nguon) {
  const toiDa = nguon.baiToiDaNgay ?? 3;
  const moiNhom = nguon.moiNhomLuot ?? 2;
  const tuNe = nguon.tuNe || [];
  const dem = new Map();
  return bai.filter((b) => {
    if (!b.laNhom || b.quangCao) return false;
    if (b.tuoiNgay != null && b.tuoiNgay > toiDa) return false;
    if (!chuThat(b.noiDung) || coTuNe(b.noiDung, tuNe) || coTuNe(b.tacGia, tuNe)) return false;
    const k = b.nhom || '?';
    const n = dem.get(k) || 0;
    if (n >= moiNhom) return false;
    dem.set(k, n + 1);
    return true;
  });
}

export async function chay(phien) {
  const { nguon, page } = phien;
  await page.goto(URL_FEED_NHOM, { waitUntil: 'domcontentloaded' });
  await nguNgauNhien(3000, 6000);
  const chan = await kiemBiChan(page);
  if (chan) throw new Error(`BI_CHAN ${chan}`);
  const tatCa = await luotBangTin(page, { url: null, cuon: nguon.moiLuot?.cuon ?? 8 });
  const bai = locBaiFeed(tatCa, nguon);
  phien.ghi(`feed nhóm: đọc ${tatCa.length} bài, ${bai.length} bài qua lọc (${new Set(bai.map((b) => b.nhom)).size} nhóm)`);
  await tuongTacBai(phien, bai, {
    ngCanh: {
      feedNhom: true, tenNhom: 'các nhóm Trang đã tham gia',
      chuDe: nguon.chuDeUuTien, giongVan: nguon.giongVan,
      chiBinhLuan: Boolean(nguon.chiBinhLuan), kichBan: nguon.kichBan || [], quyTac: nguon.quyTac || '',
    },
    diemToiThieu: nguon.diemToiThieu ?? 5,
    diemBinhLuan: nguon.diemBinhLuan ?? 5,
    nhanDem: 'feed nhóm',
    kiemNhan: true,
  });
}
