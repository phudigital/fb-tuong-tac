// Xem nhanh: hôm nay mỗi Trang đã thả bao nhiêu cảm xúc / bình luận, tạm dừng không, 5 bình luận gần nhất.
import { docCauHinh } from './lib/chung.mjs';
import { docSo, demHomNay, dangTamDung } from './lib/so-ghi.mjs';

const cfg = docCauHinh();
const so = docSo();
for (const t of cfg.trang) {
  const d = dangTamDung(t.ma);
  console.log(`\n${t.ten} (${t.ma}) ${t.bat ? '' : '[TẮT]'}${d ? ` [TẠM DỪNG tới ${d.den}: ${d.lyDo}]` : ''}`);
  console.log(`  hôm nay: ${demHomNay(t.ma, 'cam_xuc', so)}/${t.moiNgay?.camXuc} cảm xúc, ${demHomNay(t.ma, 'binh_luan', so)}/${t.moiNgay?.binhLuan} bình luận, ${demHomNay(t.ma, 'loi', so)} lỗi`);
  console.log(`  lịch: ${(t.lich || []).join(', ')}`);
  for (const x of so.filter((x) => x.trang === t.ma && x.loai === 'binh_luan').slice(-5))
    console.log(`  · ${x.ts.slice(0, 16)} ${x.tacGia}: "${x.noiDung}" ${x.link || ''}`);
}
