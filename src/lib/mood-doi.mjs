// Đổi mood của một Trang: tính con số thật trước / sau, ghi số thật vào Trang (cấu hình thô), nhãn từng ô,
// và nhật ký đổi mood (so mã mood từng Trang với data/mood-hien.json).
import fs from 'node:fs';
import path from 'node:path';
import { DATA, ghi as ghiChung, layTrang } from './chung.mjs';
import { apMood, timMood, O_MOOD, MOOD, TRAN_MOOD, docO, ghiO } from './mood.mjs';
import { dsNguon, tranNgay } from './nguon.mjs';

/** Mọi ô mood quản của một Trang đã tính, kèm con số thật (đã điền mặc định). Bỏ nguồn ảo kêu gọi chéo. */
export function soMood(trang) {
  const ra = {};
  const tran = tranNgay(trang);
  for (const k of Object.keys(TRAN_MOOD)) ra[`tranNgay.${k}`] = tran[k];
  for (const n of dsNguon(trang)) {
    if (n.loai === 'keu-goi-cheo' || !O_MOOD[n.loai] || typeof n.id !== 'string') continue;
    for (const o of O_MOOD[n.loai]) ra[`nguon.${n.id}.${o}`] = docO(n, o);
  }
  return ra;
}

const TEN_NGUON = { 'bang-tin': 'Bảng tin', 'nhom-feed': 'Feed nhóm', 'bai-minh': 'Người bình luận bài Trang' };
const TEN_O = {
  moiLuot: 'mỗi lượt', moiNgay: 'mỗi ngày', cuon: 'cuộn', binhLuan: 'bình luận', camXuc: 'cảm xúc', ghe: 'ghé',
  diemToiThieu: 'điểm chọn bài', diemBinhLuan: 'điểm bình luận',
};

/** Nhãn đọc được của một ô: "Trần ngày · bình luận", "Nhóm nhom-1 · mỗi ngày · ghé". */
export function nhanO(duong, trang) {
  const p = duong.split('.');
  if (p[0] === 'tranNgay') return ['Trần ngày', ...p.slice(1).map((k) => TEN_O[k] ?? k)].join(' · ');
  const id = p[1];
  const n = dsNguon(trang).find((x) => x.id === id);
  const ten = n?.loai === 'nhom' ? `Nhóm ${n.ten || id}` : TEN_NGUON[n?.loai] ?? id;
  return [ten, ...p.slice(2).map((k) => TEN_O[k] ?? k)].join(' · ');
}

// Trang đã tính (apMood trên bản sao) — không đụng cấu hình thô.
const daTinh = (cfgTho, maTrang) => layTrang(apMood(structuredClone(cfgTho)), maTrang);

// Ghi một ô vào Trang thô. Trang kiểu cũ: nguon.bang-tin.<ô> nằm ngay trên Trang.
function ghiOTrang(trang, duong, v) {
  if (duong.startsWith('tranNgay.')) return ghiO(trang, duong, v);
  const [, id, ...con] = duong.split('.');
  const o = con.join('.');
  if (!Array.isArray(trang.nguon)) return ghiO(trang, o, v);
  const n = trang.nguon.find((x) => x && typeof x === 'object' && x.id === id);
  if (n) ghiO(n, o, v);
}

/**
 * Gắn mood (hoặc 'khong' = bỏ mood) cho một Trang trong cấu hình THÔ, ghi luôn con số thật vào các ô của Trang.
 * Kiểm trước, sửa sau: mood / Trang lạ thì ném lỗi, không sửa gì.
 */
export function doiMood(cfgTho, maTrang, maMood) {
  const t = layTrang(cfgTho, maTrang);
  if (maMood !== 'khong' && !timMood(cfgTho, maMood)) throw new Error(`Không có mood "${maMood}"`);
  const tTruoc = daTinh(cfgTho, maTrang);
  const truocSo = soMood(tTruoc);
  let sauSo = truocSo;
  let sau = null;
  if (maMood === 'khong') {
    delete t.mood;
    delete t.chinhRieng;
  } else {
    t.mood = maMood;
    const tSau = daTinh(cfgTho, maTrang);
    sauSo = soMood(tSau);
    sau = tSau[MOOD].ten;
  }
  for (const [o, v] of Object.entries(sauSo)) if (v !== undefined) ghiOTrang(t, o, v);
  const thayDoi = Object.keys(sauSo)
    .filter((o) => truocSo[o] !== sauSo[o])
    .map((o) => ({ o, nhan: nhanO(o, t), truoc: truocSo[o], sau: sauSo[o] }));
  const giu = (Array.isArray(t.chinhRieng) ? t.chinhRieng : [])
    .filter((o) => typeof o === 'string' && o in sauSo)
    .map((o) => ({ o, nhan: nhanO(o, t) }));
  return { ma: t.ma, ten: t.ten, truoc: tTruoc[MOOD]?.ten ?? null, sau, thayDoi, giu };
}

/**
 * So mood từng Trang (cấu hình đã tính) với tệp trạng thái, ghi một dòng nhật ký cho mỗi Trang đổi mood,
 * cập nhật tệp. Lần đầu (chưa có tệp / tệp hỏng) không ghi dòng nào. Trả số dòng đã ghi.
 */
export function ghiDoiMood(cfg, { tep = path.join(DATA, 'mood-hien.json'), ghi = ghiChung } = {}) {
  let cu = null;
  try {
    const x = JSON.parse(fs.readFileSync(tep, 'utf8'));
    if (x && typeof x === 'object' && !Array.isArray(x)) cu = x;
  } catch {}
  const dsTrang = (Array.isArray(cfg?.trang) ? cfg.trang : []).filter((t) => typeof t?.ma === 'string');
  const hien = {};
  for (const t of dsTrang) if (t[MOOD]) hien[t.ma] = { ma: t[MOOD].ma, ten: t[MOOD].ten };
  let n = 0;
  if (cu) {
    for (const ma of new Set(dsTrang.map((t) => t.ma))) {
      const a = cu[ma] && typeof cu[ma] === 'object' ? cu[ma] : null;
      const b = hien[ma] ?? null;
      if ((a?.ma ?? null) === (b?.ma ?? null)) continue;
      ghi(`[${ma}] mood: ${a?.ten ?? 'không'} → ${b?.ten ?? 'không'}`);
      n++;
    }
  }
  const moi = JSON.stringify(hien);
  if (!cu || JSON.stringify(cu) !== moi) {
    fs.mkdirSync(path.dirname(tep), { recursive: true });
    fs.writeFileSync(tep + '.tmp', moi + '\n');
    fs.renameSync(tep + '.tmp', tep);
  }
  return n;
}
