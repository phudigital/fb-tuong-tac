// Sổ ghi hành động: data/so-ghi.jsonl, mỗi dòng một hành động (append-only, không cần thư viện DB).
// Dùng để: không tương tác trùng bài, đếm hạn mức theo ngày (giờ VN), ghi trạng thái tạm dừng từng Trang.
import fs from 'node:fs';
import path from 'node:path';
import { DATA, ngayVN } from './chung.mjs';

const SO = path.join(DATA, 'so-ghi.jsonl');
const DUNG = path.join(DATA, 'tam-dung.json');

export function docSo(file = SO) {
  if (!fs.existsSync(file)) return [];
  return fs
    .readFileSync(file, 'utf-8')
    .split('\n')
    .filter(Boolean)
    .map((d) => {
      try {
        return JSON.parse(d);
      } catch {
        return null;
      }
    })
    .filter(Boolean);
}

/** loai: cam_xuc | binh_luan | ghe | bo_qua | loi; nguon: id nguồn (thiếu = bang-tin), ghe:true khi làm lúc ghé người */
export function ghiSo(muc, file = SO) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.appendFileSync(file, JSON.stringify({ ts: new Date().toISOString(), ...muc }) + '\n');
}

export function daXuLy(trang, khoaBai, dong = docSo()) {
  return dong.some((d) => d.trang === trang && d.khoa === khoaBai && d.loai !== 'loi');
}

/** Nguồn của một dòng sổ: dòng cũ (trước 0.3.0) không có trường nguon là của bảng tin. */
export function nguonCua(d) {
  return d?.nguon ?? 'bang-tin';
}

/** Đếm hành động hôm nay (giờ VN). nguon: chỉ đếm nguồn đó; tinhGhe:false bỏ các dòng làm khi ghé người. */
export function demHomNay(trang, loai, dong = docSo(), now = new Date(), { nguon, tinhGhe = true } = {}) {
  const hom = ngayVN(now);
  return dong.filter(
    (d) =>
      d.trang === trang &&
      d.loai === loai &&
      (nguon === undefined || nguonCua(d) === nguon) &&
      (tinhGhe || !d.ghe) &&
      ngayVN(new Date(d.ts)) === hom,
  ).length;
}

/** Chuẩn hoá link trang cá nhân — giống norm_profile của script sổ ghé ngoài, để hai bên cùng một khoá. */
export function chuanHoaNguoi(url) {
  let u = String(url || '').trim();
  if (!u) return '';
  const m = u.match(/profile\.php\?id=(\d+)/);
  if (m) return 'https://www.facebook.com/profile.php?id=' + m[1];
  const g = u.match(/\/groups\/[^/]+\/user\/(\d+)/); // người trong nhóm → trang cá nhân
  if (g) return 'https://www.facebook.com/profile.php?id=' + g[1];
  if (u.startsWith('/')) u = 'https://www.facebook.com' + u;
  u = u.replace(/[?#].*$/, '').replace(/\/+$/, '');
  return u.replace(/^https?:\/\/(m\.|web\.)?facebook\.com/, 'https://www.facebook.com');
}

/** Trang đã ghé (hoặc đã chủ ý bỏ qua) người này trong soNgay ngày qua chưa (theo sổ của chính bộ máy). */
export function daGhe(trang, khoaNguoi, soNgay, dong = docSo(), now = new Date()) {
  const khoa = chuanHoaNguoi(khoaNguoi);
  const tu = now.getTime() - soNgay * 86400_000;
  return dong.some(
    (d) =>
      d.trang === trang &&
      (d.loai === 'ghe' || (d.loai === 'bo_qua' && d.laNguoi)) &&
      (d.khoa === khoa || d.khoaKhac === khoa) &&
      new Date(d.ts).getTime() >= tu,
  );
}

/** Vài câu bình luận gần đây của Trang — gửi cho AI để tránh lặp khuôn. */
export function cauGanDay(trang, n = 8, dong = docSo()) {
  return dong.filter((d) => d.trang === trang && d.loai === 'binh_luan' && d.noiDung).slice(-n).map((d) => d.noiDung);
}

// ---- Tạm dừng (bị Facebook chặn / hết phiên đăng nhập) ----
function docDung() {
  try {
    return JSON.parse(fs.readFileSync(DUNG, 'utf-8'));
  } catch {
    return {};
  }
}
export function tamDung(trang, gio, lyDo) {
  const d = docDung();
  d[trang] = { den: new Date(Date.now() + gio * 3600_000).toISOString(), lyDo };
  fs.mkdirSync(DATA, { recursive: true });
  fs.writeFileSync(DUNG, JSON.stringify(d, null, 2));
}
export function dangTamDung(trang) {
  const x = docDung()[trang];
  return x && new Date(x.den) > new Date() ? x : null;
}
export function boTamDung(trang) {
  const d = docDung();
  delete d[trang];
  fs.writeFileSync(DUNG, JSON.stringify(d, null, 2));
}
