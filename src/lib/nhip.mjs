// Nhịp ghé người cho một ngày chạy kiểm (chay-nhip.mjs): mỗi giờ 5–10 người, cứ 20 người nghỉ 30 phút,
// lần nghỉ sau dài hơn lần trước 15 phút. Phần tính toán thuần, không đụng Chrome hay tệp.
import { dsNguon, idNhom } from './nguon.mjs';

const MOC = /^([01]\d|2[0-3]):[0-5]\d$/;

export const MAC_DINH_NHIP = {
  den: '22:00', moiGio: [5, 10], moiDot: 20, nghiDau: 30, nghiTang: 15,
  tran: { ghe: 50, binhLuan: 60, camXuc: 80 }, nhom: [], trang: null, thu: false, motLuot: false,
};

/** Số phút nghỉ của lần nghỉ thứ `lan` (1, 2, 3…). */
export function phutNghi(lan, { dau = 30, tang = 15 } = {}) {
  return dau + tang * (lan - 1);
}

/** Đã ghé `tong` người, đã nghỉ `daNghi` lần → số thứ tự lần nghỉ tới hạn (0 = chưa tới). */
export function lanNghiDenHan(tong, daNghi, moiDot = 20) {
  return Math.floor(tong / moiDot) > daNghi ? daNghi + 1 : 0;
}

/** Số người tối đa cho lượt kế: ≤ 3, không vượt mốc nghỉ kế tiếp, không vượt mức của giờ này. */
export function soNguoiLuot(tong, trongGio, mucGio, { moiDot = 20, toiDa = 3 } = {}) {
  return Math.max(0, Math.min(toiDa, moiDot - (tong % moiDot), mucGio - trongGio));
}

/** Chờ bao lâu sau một lượt đã ghé `k` người (giãn đều theo mức mỗi giờ), trừ thời gian lượt đã chạy; ít nhất 1 phút. */
export function choSauLuot(k, mucGio, msDaChay) {
  return Math.max(60_000, Math.round((k * 3_600_000) / mucGio) - msDaChay);
}

/** Việc kế tiếp theo vòng (sau `chiSo`), bỏ việc đang nguội (`nguoi[khoa]` > now) và việc của Trang đang bận
 *  (`ban`: tập mã Trang đang có lượt khác giữ khoá). Hết việc → null. */
export function chonViec(ds, { chiSo = -1, nguoi = {} }, now, ban = new Set()) {
  for (let i = 1; i <= ds.length; i++) {
    const j = (chiSo + i) % ds.length;
    if (ban.has(ds[j].split('|')[0])) continue;
    if (!((nguoi[ds[j]] || 0) > now)) return { khoa: ds[j], chiSo: j };
  }
  return null;
}

/** Bản sao Trang cho ngày chạy kiểm: thêm nguồn bai-minh + nhóm (chế độ ghé), nâng trần hôm nay. Không sửa `goc`. */
export function trangNhip(goc, { tran = {}, nhom = [] } = {}) {
  const coNguon = Array.isArray(goc.nguon);
  const ds = coNguon ? structuredClone(goc.nguon) : dsNguon(goc);
  const nang = (n) => {
    if (Number.isFinite(tran.ghe)) n.moiNgay = { ...(n.moiNgay || {}), ghe: tran.ghe };
  };
  const them = (n) => {
    const co = ds.find((x) => x.id === n.id);
    if (co) nang(co);
    else {
      nang(n);
      ds.push(n);
    }
  };
  // bai-minh đọc bài trên Fanpage nên cần trang.url; Trang chưa có link thì không tự thêm (nguồn đã cấu hình sẵn vẫn giữ).
  if (goc.url || ds.some((x) => x.id === 'bai-minh')) them({ id: 'bai-minh', loai: 'bai-minh', bat: true });
  for (const url of nhom) {
    const id = idNhom(url);
    if (id) them({ id: `nhom-${id.toLowerCase().replace(/[^a-z0-9-]/g, '-')}`, loai: 'nhom', bat: true, url, cheDo: 'ghe' });
  }
  return { ...structuredClone(goc), tranNgay: { ...(goc.tranNgay || {}), ...tran }, nguon: ds };
}

/** Đọc cờ dòng lệnh của chay-nhip.mjs. */
export function docThamSo(a) {
  const ra = structuredClone(MAC_DINH_NHIP);
  const lay = (co) => {
    const i = a.indexOf(co);
    return i >= 0 ? a[i + 1] : undefined;
  };
  const den = lay('--den');
  if (den !== undefined) {
    if (!MOC.test(den)) throw new Error('--den phải dạng HH:MM');
    ra.den = den;
  }
  const mg = lay('--moi-gio');
  if (mg !== undefined) {
    const m = mg.match(/^(\d+)-(\d+)$/);
    if (!m || +m[1] < 1 || +m[1] > +m[2]) throw new Error('--moi-gio phải dạng a-b, 1 ≤ a ≤ b');
    ra.moiGio = [+m[1], +m[2]];
  }
  for (const [co, k] of [['--moi-dot', 'moiDot'], ['--nghi-dau', 'nghiDau'], ['--nghi-tang', 'nghiTang']]) {
    const v = lay(co);
    if (v !== undefined) {
      if (!/^\d+$/.test(v) || (k === 'moiDot' && +v < 1)) throw new Error(`${co} phải là số nguyên dương`);
      ra[k] = +v;
    }
  }
  const tr = lay('--tran');
  if (tr !== undefined) {
    ra.tran = {};
    for (const cap of tr.split(',')) {
      const m = cap.trim().match(/^(ghe|binhLuan|camXuc)=(\d+)$/);
      if (!m) throw new Error('--tran dạng ghe=50,binhLuan=60,camXuc=80');
      ra.tran[m[1]] = +m[2];
    }
  }
  a.forEach((x, i) => {
    if (x === '--nhom' && a[i + 1]) ra.nhom.push(a[i + 1]);
  });
  const tg = lay('--trang');
  if (tg) ra.trang = tg.split(',').map((s) => s.trim()).filter(Boolean);
  ra.thu = a.includes('--thu');
  ra.motLuot = a.includes('--mot-luot');
  return ra;
}

/** Việc nào phải nguội sau lượt: Trang đủ hạn mức hôm nay / đang tạm dừng thì mọi việc của Trang đó
 *  (khỏi đốt từng lượt một cho từng nguồn), còn lại chỉ việc vừa chạy. */
export function viecCanNguoi(ds, khoa, tom) {
  if (!/hạn mức|tạm dừng/.test(tom?.boQua || '')) return [khoa];
  const ma = khoa.split('|')[0];
  return ds.filter((x) => x.split('|')[0] === ma);
}

/** Sau một lượt ghé: nguồn nghỉ bao nhiêu phút, và số lỗi liên tiếp mới. Trang chưa vào nhóm thì bỏ nguồn cả ngày, không tính lỗi. */
export function sauLuotNhip(tom, loiLienTiep) {
  let phut = 0;
  if (tom.boQua) {
    if (/hạn mức/.test(tom.boQua)) phut = 24 * 60;
    else if (/tạm dừng/.test(tom.boQua)) phut = 60;
    else if (/lượt khác/.test(tom.boQua)) phut = 5;
    else phut = 30;
  } else if (tom.chuaVaoNhom) phut = 24 * 60;
  else if (tom.ghe === 0) phut = 90; // nguồn này hiện không còn ai để ghé
  let loi = loiLienTiep;
  if (tom.ghe > 0) loi = 0;
  else if (tom.loi > 0 && !tom.chuaVaoNhom) loi++;
  return { phut, loiLienTiep: loi };
}
