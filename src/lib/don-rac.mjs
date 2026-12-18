// Dọn rác phần mềm sinh ra trong thư mục dữ liệu: cắt nhật ký / sổ ghi theo ngày, xoá tệp tạm cũ, cắt log dịch vụ.
// Không đụng: config.json, ho-so/ (cache Chrome có cơ chế riêng), tam-dung.json, lich-da-chay.json, dang-nhap.json,
// firefox-tu-lay.json, khoá đang chạy, hàng đợi sổ ghé, thư mục tạm của Playwright trong $TMPDIR.
import fs from 'node:fs';
import path from 'node:path';
import { DATA, ghi } from './chung.mjs';
import { khongGheLai } from './nguon.mjs';

export const GIU = { nhatKyNgay: 30, soGhiNgay: 60, tamNgay: 14, loiNgay: 7, logByte: 1_048_576 };
const NGAY = 86400_000;
const LOG_DICH_VU = /-(out|err)\.log$/;
const TEP_NGAY_NHIP = /^(\d{4}-\d{2}-\d{2}).*\.json$/;

/** Nhật ký "[ISO] …": bỏ dòng cũ hơn mốc; dòng không có thời gian đi theo dòng trước nó (đầu tệp thì giữ). */
export function locNhatKy(text, mocISO) {
  let giu = true;
  return text
    .split('\n')
    .filter((d, i, ds) => {
      if (i === ds.length - 1 && d === '') return true;
      const m = d.match(/^\[(\d{4}-\d{2}-\d{2}T[^\]]+)\]/);
      if (m) giu = !(m[1] < mocISO);
      return giu;
    })
    .join('\n');
}

/** Sổ ghi JSONL: bỏ dòng có ts cũ hơn mốc; dòng hỏng / không có ts thì giữ. */
export function locSoGhi(text, mocISO) {
  return text
    .split('\n')
    .filter((d, i, ds) => {
      if (i === ds.length - 1 && d === '') return true;
      if (!d.trim()) return false;
      try {
        const ts = JSON.parse(d)?.ts;
        return !(typeof ts === 'string' && ts < mocISO);
      } catch {
        return true;
      }
    })
    .join('\n');
}

/** Giữ tối đa `byte` byte cuối, bắt đầu từ đầu một dòng. */
export function catDuoi(text, byte) {
  const b = Buffer.from(text);
  if (b.length <= byte) return text;
  const duoi = b.subarray(b.length - byte);
  return duoi.subarray(duoi.indexOf(10) + 1).toString();
}

/** Lọc một tệp đang có thể được ghi thêm: ghi tệp tạm, chỉ đổi tên khi kích thước gốc không đổi (đổi thì làm lại, tối đa 3 lần). Trả số byte bớt. */
export function catTep(tep, loc) {
  for (let lan = 0; lan < 3; lan++) {
    let truoc;
    try {
      truoc = fs.statSync(tep).size;
    } catch {
      return 0;
    }
    const cu = fs.readFileSync(tep, 'utf8');
    const moi = loc(cu);
    if (moi === cu) {
      if (fs.statSync(tep).size === truoc) return 0;
      continue;
    }
    const tam = `${tep}.don-${process.pid}.tmp`;
    fs.writeFileSync(tam, moi);
    if (fs.statSync(tep).size !== truoc) {
      fs.rmSync(tam, { force: true });
      continue;
    }
    fs.renameSync(tam, tep);
    return truoc - Buffer.byteLength(moi);
  }
  return 0;
}

/** Cắt log dịch vụ TẠI CHỖ (giữ nguyên tệp): launchd / tiến trình đang chạy giữ tệp mở để ghi tiếp, nếu thay tệp
 *  bằng tệp mới thì chúng ghi vào tệp đã bị gỡ (vô hình, vẫn chiếm ổ). Trả số byte bớt. */
export function catTaiCho(tep, byte) {
  for (let lan = 0; lan < 3; lan++) {
    let co;
    try {
      co = fs.statSync(tep).size;
    } catch {
      return 0;
    }
    if (co <= byte) return 0;
    const fd = fs.openSync(tep, 'r+');
    try {
      const buf = Buffer.alloc(byte);
      fs.readSync(fd, buf, 0, byte, co - byte);
      const duoi = buf.subarray(buf.indexOf(10) + 1);
      if (fs.fstatSync(fd).size !== co) continue; // vừa có dòng mới — đọc lại
      fs.writeSync(fd, duoi, 0, duoi.length, 0);
      fs.ftruncateSync(fd, duoi.length);
      return co - duoi.length;
    } finally {
      fs.closeSync(fd);
    }
  }
  return 0;
}

/** Số ngày giữ sổ ghi: tối thiểu GIU.soGhiNgay, và đủ cho "không ghé lại trong N ngày" dài nhất của các Trang. */
function ngayGiuSoGhi(data) {
  try {
    const cfg = JSON.parse(fs.readFileSync(path.join(data, 'config.json'), 'utf8'));
    return Math.max(GIU.soGhiNgay, ...(cfg.trang || []).map((t) => khongGheLai(t) + 1));
  } catch {
    return GIU.soGhiNgay;
  }
}

function kichThuoc(dir, boQua = new Set()) {
  let tong = 0;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (boQua.has(e.name)) continue;
    const p = path.join(dir, e.name);
    try {
      if (e.isDirectory()) tong += kichThuoc(p);
      else if (e.isFile()) tong += fs.statSync(p).size;
    } catch {}
  }
  return tong;
}

const dsTep = (dir) => {
  try {
    return fs.readdirSync(dir, { withFileTypes: true }).filter((e) => e.isFile()).map((e) => e.name);
  } catch {
    return [];
  }
};
const kb = (n) => `${Math.round(n / 1024)} KB`;

/** Dọn một lần. Trả { truoc, sau, chiTiet } (byte, không tính ho-so/). */
export function donRac({ now = new Date(), data = DATA } = {}) {
  const BO_QUA = new Set(['ho-so']);
  const truoc = kichThuoc(data, BO_QUA);
  const chiTiet = [];
  const moc = (ngay) => new Date(now - ngay * NGAY);

  const cat = (rel, loc) => {
    const n = catTep(path.join(data, rel), loc);
    if (n > 0) chiTiet.push(`${rel}: bớt ${kb(n)}`);
  };
  cat('chay.log', (t) => locNhatKy(t, moc(GIU.nhatKyNgay).toISOString()));
  cat('so-ghi.jsonl', (t) => locSoGhi(t, moc(ngayGiuSoGhi(data)).toISOString()));

  const xoaCu = (thuMuc, ngay) => {
    let n = 0;
    for (const ten of dsTep(path.join(data, thuMuc))) {
      const p = path.join(data, thuMuc, ten);
      if (fs.statSync(p).mtime < moc(ngay)) (fs.rmSync(p, { force: true }), n++);
    }
    if (n) chiTiet.push(`${thuMuc}/: xoá ${n} tệp cũ hơn ${ngay} ngày`);
  };
  xoaCu('thu', GIU.tamNgay);
  xoaCu('viec', GIU.tamNgay);
  xoaCu('loi', GIU.loiNgay);

  const mocNhip = moc(GIU.tamNgay).toISOString().slice(0, 10);
  let nNhip = 0;
  for (const ten of dsTep(path.join(data, 'nhip'))) {
    const m = ten.match(TEP_NGAY_NHIP);
    if (m && m[1] < mocNhip) (fs.rmSync(path.join(data, 'nhip', ten), { force: true }), nNhip++);
  }
  if (nNhip) chiTiet.push(`nhip/: xoá ${nNhip} tệp ngày cũ`);

  for (const thuMuc of ['', 'nhip']) {
    for (const ten of dsTep(path.join(data, thuMuc)).filter((t) => LOG_DICH_VU.test(t))) {
      const rel = path.join(thuMuc, ten);
      const n = catTaiCho(path.join(data, rel), GIU.logByte);
      if (n > 0) chiTiet.push(`${rel}: bớt ${kb(n)}`);
    }
  }
  return { truoc, sau: kichThuoc(data, BO_QUA), chiTiet };
}

const DAU = () => path.join(DATA, '.don-rac.json');

/** Ghi một dòng [don-rac] tóm tắt kết quả vào nhật ký. */
export function ghiKetQua(kq, nguon = 'tự động') {
  const mb = (n) => (n / 1048576).toFixed(1);
  ghi(`[don-rac] ${nguon}: ${mb(kq.truoc)} MB → ${mb(kq.sau)} MB${kq.chiTiet.length ? ` (${kq.chiTiet.join('; ')})` : ' (không có gì để dọn)'}`);
}

/** Dọn tự động, tối đa mỗi 24 giờ một lần (dịch vụ lịch gọi mỗi vòng). Trả kết quả hoặc null nếu chưa tới hạn. */
export function donRacMoiNgay({ now = new Date() } = {}) {
  try {
    const luc = Date.parse(JSON.parse(fs.readFileSync(DAU(), 'utf8')).luc);
    if (now - luc >= 0 && now - luc < NGAY) return null;
  } catch {}
  fs.writeFileSync(DAU(), JSON.stringify({ luc: now.toISOString() }));
  const kq = donRac({ now });
  ghiKetQua(kq);
  return kq;
}
