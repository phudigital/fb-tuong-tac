// Hàm dùng chung: cấu hình, nhật ký, giờ Việt Nam, ngủ ngẫu nhiên, báo Zalo.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { apMood } from './mood.mjs';

export const GOC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
// Thư mục dữ liệu (cấu hình, hồ sơ Chrome, sổ ghi, nhật ký). App macOS truyền XKFB_DATA =
// ~/Library/Application Support/Xay Kenh Facebook; chạy tay trong thư mục dự án thì dùng ./data.
export const DATA = process.env.XKFB_DATA || path.join(GOC, 'data');
const LOG = path.join(DATA, 'chay.log');
const ZALO = path.join(os.homedir(), '.claude/skills/pdl-zalo-notify/scripts/zalo_notify.py');

export function docCauHinh() {
  const p = path.join(DATA, 'config.json');
  if (!fs.existsSync(p)) throw new Error(`Thiếu ${p} — chép config.example.json sang data/config.json rồi điền khoá AI`);
  const cfg = JSON.parse(fs.readFileSync(p, 'utf-8'));
  // Mood: ghi đè con số của từng Trang theo mood (chỉ trong bộ nhớ, ghiCauHinh vẫn đọc tệp thô).
  apMood(cfg);
  // Module chung "Kêu gọi tương tác chéo": mỗi Trang mang theo khối này (khoá Symbol, không lọt vào JSON) để dsNguon thêm nguồn ảo.
  if (cfg.keuGoiCheo && Array.isArray(cfg.trang)) for (const t of cfg.trang) t[Symbol.for('xkfb.keuGoiCheo')] = cfg.keuGoiCheo;
  return cfg;
}

/** Sửa config.json an toàn (ghi tệp tạm rồi đổi tên, quyền 600). */
export function ghiCauHinh(sua) {
  const p = path.join(DATA, 'config.json');
  const cfg = JSON.parse(fs.readFileSync(p, 'utf-8'));
  sua(cfg);
  fs.writeFileSync(p + '.tmp', JSON.stringify(cfg, null, 2) + '\n', { mode: 0o600 });
  fs.renameSync(p + '.tmp', p);
}

export function layTrang(cfg, ma) {
  const t = cfg.trang.find((x) => x.ma === ma);
  if (!t) throw new Error(`Không có Trang "${ma}" trong data/config.json (có: ${cfg.trang.map((x) => x.ma).join(', ')})`);
  return t;
}

export function ghi(msg) {
  const dong = `[${new Date().toISOString()}] ${msg}`;
  console.log(dong);
  try {
    fs.mkdirSync(DATA, { recursive: true });
    fs.appendFileSync(LOG, dong + '\n');
  } catch {}
}

export const ngu = (ms) => new Promise((r) => setTimeout(r, ms));
export const ngauNhien = (a, b) => a + Math.floor(Math.random() * Math.max(1, b - a));
export const nguNgauNhien = (a, b) => ngu(ngauNhien(a, b));

// ---- Giờ Việt Nam (không phụ thuộc múi giờ máy) ----
const LECH = 7 * 3600_000;
export const ngayVN = (d = new Date()) => new Date(d.getTime() + LECH).toISOString().slice(0, 10);
export function phutVN(d = new Date()) {
  const x = new Date(d.getTime() + LECH);
  return x.getUTCHours() * 60 + x.getUTCMinutes();
}
export const doiPhut = (hhmm) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};
export function trongGioHoatDong(cfg, d = new Date()) {
  const g = cfg.gioHoatDong || { batDau: '06:30', ketThuc: '22:00' };
  const p = phutVN(d);
  return p >= doiPhut(g.batDau) && p < doiPhut(g.ketThuc);
}

// ---- Báo Zalo (không bao giờ làm chết tiến trình) ----
export function baoZalo(cfg, noiDung, { tieuDe = 'Tương tác Facebook', muc = 'info', khoa } = {}) {
  const zalo = cfg?.zaloScript || ZALO;
  if (cfg?.zalo === false || !fs.existsSync(zalo)) return Promise.resolve();
  const args = ['-I', zalo, 'send', noiDung, '--title', tieuDe, '--level', muc, '--source', 'xay-kenh-facebook'];
  if (khoa) args.push('--key', khoa, '--cooldown', '120');
  return new Promise((res) => {
    try {
      const p = spawn('python3', args, { stdio: 'ignore' });
      p.on('close', res);
      p.on('error', res);
    } catch {
      res();
    }
  });
}
