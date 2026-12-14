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

/** loai: cam_xuc | binh_luan | bo_qua | loi */
export function ghiSo(muc, file = SO) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.appendFileSync(file, JSON.stringify({ ts: new Date().toISOString(), ...muc }) + '\n');
}

export function daXuLy(trang, khoaBai, dong = docSo()) {
  return dong.some((d) => d.trang === trang && d.khoa === khoaBai && d.loai !== 'loi');
}

export function demHomNay(trang, loai, dong = docSo(), now = new Date()) {
  const hom = ngayVN(now);
  return dong.filter((d) => d.trang === trang && d.loai === loai && ngayVN(new Date(d.ts)) === hom).length;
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
