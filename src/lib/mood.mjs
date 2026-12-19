// Mood: gói con số cường độ đặt tên sẵn, dùng chung giữa các Trang.
// Mood có sẵn nằm ở src/mood-san.json (app macOS đọc chung tệp này); mục trong cfg.mood trùng mã thì thay hẳn.
// apMood() tính con số thật cho từng Trang có mood, ngay lúc đọc cấu hình. Không import chung.mjs / nguon.mjs.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

/** Trần ngày lấy từ mood không được vượt mức này (ô chỉnh riêng không bị chặn). */
export const TRAN_MOOD = Object.freeze({ binhLuan: 40, camXuc: 100, ghe: 30 });

/** Các ô mood quản, theo loại nguồn. */
export const O_MOOD = Object.freeze({
  'bang-tin': ['moiLuot.cuon', 'moiLuot.binhLuan', 'moiLuot.camXuc', 'moiNgay.binhLuan', 'moiNgay.camXuc'],
  nhom: ['moiLuot.cuon', 'moiLuot.binhLuan', 'moiLuot.camXuc', 'moiLuot.ghe',
    'moiNgay.binhLuan', 'moiNgay.camXuc', 'moiNgay.ghe', 'diemToiThieu', 'diemBinhLuan'],
  'nhom-feed': ['moiLuot.cuon', 'moiLuot.binhLuan', 'moiLuot.camXuc', 'moiNgay.binhLuan', 'moiNgay.camXuc',
    'diemToiThieu', 'diemBinhLuan'],
  'bai-minh': ['moiLuot.ghe', 'moiNgay.ghe'],
});

/** Khoá gắn vào từng Trang có mood sau apMood(): { ma, ten, mat, chinhRieng }. */
export const MOOD = Symbol.for('xkfb.mood');

const laObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const laSo = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0;

/** Mã để dành cho lệnh `mood <Trang> khong` (bỏ mood): không mood nào được mang mã này. */
export const MA_BO_MOOD = 'khong';

function dongBang(x) {
  if (x && typeof x === 'object') for (const v of Object.values(x)) dongBang(v);
  return Object.freeze(x);
}

export const MOOD_SAN = dongBang(JSON.parse(fs.readFileSync(fileURLToPath(new URL('../mood-san.json', import.meta.url)), 'utf8')));

export function docO(obj, duong) {
  let x = obj;
  for (const k of duong.split('.')) {
    if (!laObj(x)) return undefined;
    x = x[k];
  }
  return x;
}

export function ghiO(obj, duong, v) {
  const ks = duong.split('.');
  let x = obj;
  for (const k of ks.slice(0, -1)) {
    if (!laObj(x[k])) x[k] = {};
    x = x[k];
  }
  x[ks.at(-1)] = v;
}

// Mục hợp lệ trong cfg.mood: đối tượng có `ma` là chuỗi khác rỗng và khác "khong"; trùng mã thì lấy mục đầu.
function moodTuTao(cfg) {
  if (!Array.isArray(cfg?.mood)) return [];
  const ra = [];
  for (const m of cfg.mood) {
    if (!laObj(m) || typeof m.ma !== 'string' || m.ma === '' || m.ma === MA_BO_MOOD || ra.some((x) => x.ma === m.ma)) continue;
    ra.push({ ...m, ten: typeof m.ten === 'string' && m.ten !== '' ? m.ten : m.ma });
  }
  return ra;
}

/** Mọi mood: có sẵn trước (theo thứ tự tệp, bản sửa trong cfg.mood thay chỗ), tự tạo sau. */
export function dsMood(cfg) {
  const tuTao = moodTuTao(cfg);
  const ra = MOOD_SAN.map((m) => {
    const sua = tuTao.find((x) => x.ma === m.ma);
    return { ...(sua || m), san: true, daSua: !!sua };
  });
  for (const m of tuTao) if (!MOOD_SAN.some((x) => x.ma === m.ma)) ra.push({ ...m, san: false, daSua: false });
  return ra;
}

export function timMood(cfg, ma) {
  return moodTuTao(cfg).find((m) => m.ma === ma) || MOOD_SAN.find((m) => m.ma === ma) || null;
}

/** Kiểm một mood trước khi lưu. Trả các dòng lỗi; rỗng = hợp lệ. */
export function kiemMood(m) {
  if (!laObj(m)) return ['Mood phải là một đối tượng'];
  const loi = [];
  if (typeof m.ma !== 'string' || !/^[a-z0-9-]+$/.test(m.ma)) {
    loi.push('Mã mood chỉ gồm chữ thường không dấu, số và gạch nối');
  } else if (m.ma === MA_BO_MOOD) {
    loi.push('Mã mood "khong" để dành cho lệnh bỏ mood, hãy đặt mã khác');
  }
  if (typeof m.ten !== 'string' || m.ten.trim() === '') loi.push('Tên mood không được để trống');
  for (const [k, tran] of Object.entries(TRAN_MOOD)) {
    const v = docO(m.tranNgay, k);
    if (v === undefined) continue;
    if (!laSo(v)) loi.push(`Trần ngày ${k} phải là số ≥ 0`);
    else if (v > tran) loi.push(`Trần ngày ${k} không được quá ${tran}`);
  }
  for (const [loai, cacO] of Object.entries(O_MOOD)) {
    for (const o of cacO) {
      const v = docO(m.nguon?.[loai], o);
      if (v !== undefined && !laSo(v)) loi.push(`Nguồn ${loai}, ô ${o} phải là số ≥ 0`);
    }
  }
  return loi;
}

// Các nguồn mood quản của một Trang. Trang kiểu cũ (không có mảng nguon): bảng tin ngầm nằm ngay trên Trang.
function nguonCuaTrang(trang) {
  if (!Array.isArray(trang.nguon)) return [{ id: 'bang-tin', loai: 'bang-tin', khoi: trang }];
  return trang.nguon.filter((n) => laObj(n) && O_MOOD[n.loai]).map((n) => ({ id: n.id, loai: n.loai, khoi: n }));
}

/**
 * Tính con số thật cho mọi Trang có mood (sửa thẳng cfg). Dữ liệu sai dạng chỉ bị bỏ qua, không ném lỗi.
 * Số lấy từ mood dùng phần nguyên (như app); số riêng và ô chỉnh riêng của Trang giữ nguyên như viết.
 */
export function apMood(cfg) {
  if (!Array.isArray(cfg?.trang)) return cfg;
  for (const trang of cfg.trang) {
    if (!laObj(trang) || typeof trang.mood !== 'string' || trang.mood === '') continue;
    const dsNguon = nguonCuaTrang(trang);
    // Chỉ tính ô chỉnh riêng trỏ đúng một ô mood quản của nguồn đang có.
    const coThe = new Set(Object.keys(TRAN_MOOD).map((k) => `tranNgay.${k}`));
    for (const n of dsNguon) {
      if (typeof n.id === 'string') for (const o of O_MOOD[n.loai]) coThe.add(`nguon.${n.id}.${o}`);
    }
    const rieng = new Set(Array.isArray(trang.chinhRieng) ? trang.chinhRieng.filter((p) => coThe.has(p)) : []);
    const m = timMood(cfg, trang.mood);
    trang[MOOD] = { ma: trang.mood, ten: m ? m.ten : trang.mood, mat: !m, chinhRieng: rieng.size };
    if (!m) continue; // mood không còn: giữ nguyên số của Trang
    for (const [k, tran] of Object.entries(TRAN_MOOD)) {
      const v = docO(m.tranNgay, k);
      if (!rieng.has(`tranNgay.${k}`) && laSo(v)) ghiO(trang, `tranNgay.${k}`, Math.min(Math.floor(v), tran));
    }
    for (const n of dsNguon) {
      for (const o of O_MOOD[n.loai]) {
        const v = docO(laObj(m.nguon) ? m.nguon[n.loai] : undefined, o);
        if (!rieng.has(`nguon.${n.id}.${o}`) && laSo(v)) ghiO(n.khoi, o, Math.floor(v));
      }
    }
  }
  return cfg;
}
