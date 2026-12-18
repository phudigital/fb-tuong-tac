// Lịch theo nhịp: 06:00–18:00 chạy để kịp chỉ tiêu ngày, nguồn nào chậm hơn kỳ vọng thì chạy; buổi tối chỉ bù phần còn thiếu.
// Hàm thuần (giờ, sổ ghi, trạng thái truyền vào) để kiểm thử được; lich.mjs gọi chonViec / sauLuot mỗi vòng.
import fs from 'node:fs';
import path from 'node:path';
import { DATA, ngauNhien, phutVN, doiPhut, ngayVN, trongGioHoatDong } from './chung.mjs';
import { demHomNay, dangTamDung } from './so-ghi.mjs';
import { dsNguon, hanMuc, conViec, tranNgay, LOAI_NGUON } from './nguon.mjs';

export const MAC_DINH_NHIP = {
  bat: true,
  batDau: '06:00',
  ketThuc: '18:00',
  xongTruoc: 60, // phút: kỳ vọng đạt đủ chỉ tiêu trước giờ kết thúc bao lâu (chừa chỗ bù)
  nghi: [40, 90], // phút nghỉ của một nguồn sau lượt có tương tác (ban ngày)
  nghiToi: [60, 120], // như trên, buổi tối
  nghiSauRong: [30, 45], // sau lượt 0 tương tác
  nghiBoQua: 10, // sau lượt bị bỏ qua (Trang bận, ngoài giờ…)
  nghiChung: [5, 10], // giữa hai lượt bất kỳ
  rongToiDa: 4, // số lượt rỗng liền thì dừng nguồn hết hôm nay
};

const LOAI_SO = { camXuc: 'cam_xuc', binhLuan: 'binh_luan', ghe: 'ghe' };
const TEN = { camXuc: 'cảm xúc', binhLuan: 'bình luận', ghe: 'ghé' };
const TEP = () => path.join(DATA, 'lich-nhip.json');
const khoa = (trang, nguon) => `${trang.ma}|${nguon.id}`;
const sau = (now, phut) => new Date(now.getTime() + phut * 60_000).toISOString();

export function cauHinhNhip(cfg) {
  return { ...MAC_DINH_NHIP, ...(cfg?.lichNhip || {}) };
}

export function nhipTrangThai(cfg) {
  const nh = cauHinhNhip(cfg);
  if (nh.bat === false) return null;
  return `Chạy theo nhịp ${nh.batDau}–${nh.ketThuc}, tối chỉ bù phần thiếu`;
}

/** Loại việc chính dùng để đo tiến độ của nguồn (giống conViec). */
export function loaiChinh(nguon) {
  const tt = nguon.chiBinhLuan ? 'binhLuan' : 'camXuc';
  switch (nguon.loai) {
    case 'bang-tin': return ['camXuc'];
    case 'bai-minh': return ['ghe'];
    case 'nhom-feed': return [tt];
    case 'nhom':
      if (nguon.cheDo === 'ghe') return ['ghe'];
      if (nguon.cheDo === 'ca-hai') return [tt, 'ghe'];
      return [tt];
    default: return [];
  }
}

function tiLeNgay(nh, now) {
  const dau = doiPhut(nh.batDau);
  const dich = doiPhut(nh.ketThuc) - nh.xongTruoc;
  return Math.min(1, Math.max(0, (phutVN(now) - dau) / Math.max(1, dich - dau)));
}

/** Tiến độ hôm nay của nguồn so với kỳ vọng ở thời điểm now. */
export function tienDo(trang, nguon, so, now, nh = cauHinhNhip({})) {
  const tran = tranNgay(trang);
  const f = tiLeNgay(nh, now);
  const ra = { chiTieu: {}, lam: {}, kyVong: {}, thieu: {}, tyLe: -Infinity };
  for (const k of loaiChinh(nguon)) {
    const ngay = nguon.moiNgay?.[k];
    const chiTieu = Math.max(0, Math.min(Number.isFinite(ngay) ? ngay : Infinity, tran[k] ?? 0));
    if (!chiTieu) continue;
    const lam = demHomNay(trang.ma, LOAI_SO[k], so, now, { nguon: nguon.id, tinhGhe: k === 'ghe' });
    ra.chiTieu[k] = chiTieu;
    ra.lam[k] = lam;
    ra.kyVong[k] = chiTieu * f;
    ra.thieu[k] = chiTieu * f - lam;
    ra.tyLe = Math.max(ra.tyLe, ra.thieu[k] / chiTieu);
  }
  ra.du = !Object.keys(ra.chiTieu).length || !conViec(nguon, hanMuc(trang, nguon, so, now));
  return ra;
}

/** Trạng thái nhịp của hôm nay (sang ngày mới: bỏ nghỉ / dừng / đếm rỗng, giữ lượt cuối để app hiển thị). */
export function moiNgay(st, now) {
  const hom = ngayVN(now);
  if (st.ngay === hom) return st;
  st.ngay = hom;
  st.chungSom = null;
  for (const s of Object.values(st.nguon || {})) {
    delete s.som;
    s.rong = 0;
    delete s.dung;
  }
  st.nguon ||= {};
  return st;
}

export function docNhip(now = new Date()) {
  let st;
  try {
    st = JSON.parse(fs.readFileSync(TEP(), 'utf8'));
    if (!st || typeof st !== 'object' || typeof st.nguon !== 'object' || !st.nguon) throw new Error('sai dạng');
  } catch {
    st = { ngay: ngayVN(now), chungSom: null, nguon: {} };
  }
  return moiNgay(st, now);
}

export function ghiNhip(st) {
  const tep = TEP();
  fs.mkdirSync(path.dirname(tep), { recursive: true });
  fs.writeFileSync(`${tep}.tam`, JSON.stringify(st, null, 1));
  fs.renameSync(`${tep}.tam`, tep);
}

const moTaThieu = (td) => {
  const [k, v] = Object.entries(td.thieu).sort((a, b) => b[1] / td.chiTieu[b[0]] - a[1] / td.chiTieu[a[0]])[0];
  return `${Math.max(1, Math.floor(v))} ${TEN[k]}`;
};
const moTaCon = (td) =>
  Object.keys(td.chiTieu)
    .filter((k) => td.lam[k] < td.chiTieu[k])
    .map((k) => `${td.chiTieu[k] - td.lam[k]} ${TEN[k]}`)
    .join(', ') || 'ít';

function buoi(nh, now) {
  const p = phutVN(now);
  if (p < doiPhut(nh.batDau)) return 'som';
  return p < doiPhut(nh.ketThuc) ? 'ngay' : 'toi';
}

/** Chọn một nguồn để chạy bây giờ, hoặc null. */
export function chonViec(cfg, now, st, so, { tamDung = dangTamDung } = {}) {
  const nh = cauHinhNhip(cfg);
  if (nh.bat === false || !trongGioHoatDong(cfg, now)) return null;
  moiNgay(st, now);
  const b = buoi(nh, now);
  if (b === 'som') return null;
  if (st.chungSom && new Date(st.chungSom) > now) return null;
  const ung = [];
  for (const trang of (cfg.trang || []).filter((t) => t.bat)) {
    if (tamDung(trang.ma)) continue;
    for (const nguon of dsNguon(trang).filter((n) => n.bat !== false && LOAI_NGUON.includes(n.loai))) {
      const s = st.nguon[khoa(trang, nguon)] || {};
      if (s.dung || (s.som && new Date(s.som) > now)) continue;
      const td = tienDo(trang, nguon, so, now, nh);
      if (td.du) continue;
      if (b === 'ngay' && !(td.tyLe > 0)) continue;
      ung.push({ trang, nguon, td });
    }
  }
  if (!ung.length) return null;
  ung.sort((x, y) => y.td.tyLe - x.td.tyLe);
  const { trang, nguon, td } = ung[0];
  return { trang, nguon, lyDo: b === 'ngay' ? `chậm ${moTaThieu(td)}` : `tối bù: còn ${moTaCon(td)}` };
}

/** Ghi kết quả một lượt vào trạng thái nhịp; trả về {dungHomNay} khi nguồn vừa bị dừng vì rỗng liền. */
export function sauLuot(st, cfg, trang, nguon, tom, now, { rd = ngauNhien } = {}) {
  const nh = cauHinhNhip(cfg);
  moiNgay(st, now);
  const k = khoa(trang, nguon);
  const s = (st.nguon[k] ||= { rong: 0 });
  const tong = (tom.camXuc || 0) + (tom.binhLuan || 0) + (tom.ghe || 0);
  s.lanCuoi = {
    ts: now.toISOString(), camXuc: tom.camXuc || 0, binhLuan: tom.binhLuan || 0, ghe: tom.ghe || 0, loi: tom.loi || 0,
    ...(tom.boQua ? { boQua: tom.boQua } : {}),
  };
  st.chungSom = sau(now, rd(nh.nghiChung[0], nh.nghiChung[1]));
  let vuaDung = false;
  if (tom.boQua) {
    s.som = sau(now, nh.nghiBoQua);
  } else if (tong === 0) {
    s.rong = (s.rong || 0) + 1;
    s.som = sau(now, rd(nh.nghiSauRong[0], nh.nghiSauRong[1]));
    if (s.rong >= nh.rongToiDa && !s.dung) {
      s.dung = true;
      vuaDung = true;
    }
  } else {
    s.rong = 0;
    const [a, z] = buoi(nh, now) === 'toi' ? nh.nghiToi : nh.nghi;
    s.som = sau(now, rd(a, z));
  }
  return { dungHomNay: vuaDung };
}

/** Lượt kế dự kiến của một nguồn (cho app): {luc: Date|null, lyDo}. */
export function luotKe(cfg, trang, nguon, st, so, now = new Date(), { tamDung = dangTamDung } = {}) {
  const nh = cauHinhNhip(cfg);
  if (!trang.bat || nguon.bat === false) return { luc: null, lyDo: 'tắt' };
  const s = (moiNgay(st, now).nguon[khoa(trang, nguon)]) || {};
  if (s.dung) return { luc: null, lyDo: `dừng hôm nay: ${s.rong || nh.rongToiDa} lượt liền không tương tác được` };
  const dung = tamDung(trang.ma);
  if (dung) return { luc: null, lyDo: `tạm dừng tới ${dung.den}` };
  const td = tienDo(trang, nguon, so, now, nh);
  if (td.du) return { luc: null, lyDo: 'đã đủ hôm nay' };
  const b = buoi(nh, now);
  const dau = doiPhut(nh.batDau);
  const span = doiPhut(nh.ketThuc) - nh.xongTruoc - dau;
  const homNay0 = new Date(now.getTime() - phutVN(now) * 60_000 - now.getUTCSeconds() * 1000 - now.getUTCMilliseconds());
  let nhip; // lúc nguồn bắt đầu chậm
  let lyDo;
  if (b === 'toi') {
    nhip = now;
    lyDo = `tối bù: còn ${moTaCon(td)}`;
  } else if (td.tyLe > 0) {
    nhip = now;
    lyDo = `đang chậm ${moTaThieu(td)}`;
  } else {
    const phut = Math.min(
      ...Object.keys(td.chiTieu)
        .filter((k) => td.lam[k] < td.chiTieu[k])
        .map((k) => dau + Math.ceil((td.lam[k] / td.chiTieu[k]) * span) + 1),
    );
    nhip = new Date(homNay0.getTime() + phut * 60_000);
    lyDo = 'đúng nhịp';
  }
  let luc = nhip;
  if (s.som && new Date(s.som) > luc) {
    luc = new Date(s.som);
    lyDo = s.rong ? 'bù sau lượt không tương tác' : s.lanCuoi?.boQua ? 'thử lại sau lượt bị bỏ qua' : 'nghỉ giữa lượt';
  }
  if (luc < now) luc = now;
  return { luc, lyDo };
}
