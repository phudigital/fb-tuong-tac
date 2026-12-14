// Sổ ghé ngoài: dùng chung nhật ký ghé người với công cụ khác (script dòng lệnh có lệnh `check` và `add`).
// Cấu hình: cfg.soGheNgoai = { script: "<đường dẫn .py>", log: "<đường dẫn nhật ký>" } — trống là tắt.
// Đường dẫn chỉ nằm trong cấu hình của người dùng, không nằm trong mã.
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { DATA } from './chung.mjs';
import { chuanHoaNguoi } from './so-ghi.mjs';

const HANG_DOI = path.join(DATA, 'so-ghe-cho-ghi.jsonl');
const HET_GIO = 20_000;

const batNgoai = (cfg) => Boolean(cfg?.soGheNgoai?.script && cfg?.soGheNgoai?.log);

function chayScript(cfg, thamSo, timeoutMs = HET_GIO) {
  return new Promise((ok, hong) => {
    execFile('python3', ['-I', cfg.soGheNgoai.script, ...thamSo], { timeout: timeoutMs, encoding: 'utf-8' }, (loi, stdout, stderr) => {
      if (loi) {
        const lyDo = loi.killed ? `quá ${Math.round(timeoutMs / 1000)} giây` : (stderr || loi.message).trim().split('\n').pop();
        return hong(new Error(`SO_NGOAI ${lyDo}`.slice(0, 300)));
      }
      ok(stdout);
    });
  });
}

/** Đọc kết quả `check`: Map<link chuẩn hoá, {trangThai: 'da-ghe'|'bo-qua'|'chua', luc: Date|null}>. Giờ in ra là giờ VN. */
export function docKetQuaKiem(stdout) {
  const m = new Map();
  for (const dong of String(stdout).split('\n')) {
    const x = dong.match(/^PROFILE (\S+): (ĐÃ GHÉ (\d{4}-\d{2}-\d{2}) (\d{2}:\d{2})|ĐÃ BỎ QUA|CHƯA GHÉ)/);
    if (!x) continue;
    const khoa = chuanHoaNguoi(x[1]);
    if (x[3]) m.set(khoa, { trangThai: 'da-ghe', luc: new Date(`${x[3]}T${x[4]}:00+07:00`) });
    else if (x[2] === 'ĐÃ BỎ QUA') m.set(khoa, { trangThai: 'bo-qua', luc: null });
    else m.set(khoa, { trangThai: 'chua', luc: null });
  }
  return m;
}

/** Hỏi sổ ngoài về các link. null khi chưa cấu hình. Lỗi / quá giờ / thiếu dòng → ném Error('SO_NGOAI …'). */
export async function kiemNgoai(cfg, urls, { timeoutMs = HET_GIO } = {}) {
  if (!batNgoai(cfg)) return null;
  const ds = [...new Set(urls.map(chuanHoaNguoi).filter(Boolean))];
  if (!ds.length) return new Map();
  const m = docKetQuaKiem(await chayScript(cfg, ['check', '--log', cfg.soGheNgoai.log, '--profile', ...ds], timeoutMs));
  const thieu = ds.filter((u) => !m.has(u));
  if (thieu.length) throw new Error(`SO_NGOAI không có kết quả cho ${thieu.length} người (${thieu[0]})`);
  return m;
}

function thamSoGhi(cfg, muc) {
  const ts = ['add', '--log', cfg.soGheNgoai.log, '--loai', muc.loai, '--trang', muc.tenTrang, '--nguoi', muc.nguoi || '', '--profile', chuanHoaNguoi(muc.profile)];
  const them = { '--cam-xuc': muc.camXuc, '--bai': muc.bai, '--noi-dung': muc.noiDung, '--ghi-chu': muc.ghiChu };
  for (const [co, v] of Object.entries(them)) if (v) ts.push(co, String(v));
  return ts;
}

/** Ghi một dòng GHE / BOQUA vào sổ ngoài. Lỗi → nối vào hàng đợi để ghi bù, không ném. */
export async function ghiNgoai(cfg, muc, { hangDoi = HANG_DOI, timeoutMs = HET_GIO } = {}) {
  if (!batNgoai(cfg)) return;
  try {
    await chayScript(cfg, thamSoGhi(cfg, muc), timeoutMs);
  } catch (e) {
    fs.mkdirSync(path.dirname(hangDoi), { recursive: true });
    fs.appendFileSync(hangDoi, JSON.stringify({ ...muc, loiLuc: new Date().toISOString(), loi: e.message }) + '\n');
  }
}

/** Ghi bù hàng đợi. Trả số dòng còn kẹt. */
export async function ghiBuNgoai(cfg, { hangDoi = HANG_DOI, timeoutMs = HET_GIO } = {}) {
  if (!fs.existsSync(hangDoi)) return 0;
  const ds = fs.readFileSync(hangDoi, 'utf-8').split('\n').filter(Boolean).map((d) => {
    try {
      return JSON.parse(d);
    } catch {
      return null;
    }
  }).filter(Boolean);
  if (!batNgoai(cfg)) return ds.length;
  const con = [];
  for (const muc of ds) {
    try {
      await chayScript(cfg, thamSoGhi(cfg, muc), timeoutMs);
    } catch {
      con.push(muc);
    }
  }
  fs.writeFileSync(hangDoi, con.map((m) => JSON.stringify(m) + '\n').join(''));
  return con.length;
}
