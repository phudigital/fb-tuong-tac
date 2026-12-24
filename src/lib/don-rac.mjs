// Dọn rác phần mềm sinh ra: cắt nhật ký / sổ ghi theo ngày, xoá tệp tạm cũ và tệp ghi dở, cắt log dịch vụ,
// cache web Chrome cũ hoặc vượt ngân sách (kể cả phần Chrome để ở ~/Library/Caches), mục xkfb-* cũ trong thư mục tạm hệ thống.
// Ổ thấp thì xoá sạch cache web (donKhiOThap). Chrome mất cha: rac-chrome.mjs.
// Không đụng: config.json, đăng nhập trong ho-so/ (chỉ xoá đúng thư mục cache), hồ sơ của Trang đã gỡ (chỉ báo),
// bất cứ gì của hồ sơ đang mở Chrome, tam-dung.json, lich-da-chay.json, dang-nhap.json, firefox-tu-lay.json, mood-hien.json,
// tang-truong.json (tự cắt sau 6 tháng),
// khoá đang chạy, hàng đợi sổ ghé, rác không phải của phần mềm này.
import fs from 'node:fs';
import path from 'node:path';
import { DATA, ghi, docCauHinh, baoZalo } from './chung.mjs';
import { khongGheLai } from './nguon.mjs';
import os from 'node:os';
import { donCacheWeb, nganSachTrang, dungLuong, kichThuocCacheWeb, hoSoMoCoi, donChromeMoCoi } from './rac-chrome.mjs';

// tamDoGio: tệp ghi dở (*.tmp, *.tam) của một lần ghi-rồi-đổi-tên bị ngắt; tamHeThongGio: mục xkfb-* trong thư mục tạm hệ thống.
export const GIU = { nhatKyNgay: 30, soGhiNgay: 60, tamNgay: 14, loiNgay: 7, logByte: 1_048_576, tamDoGio: 1, tamHeThongGio: 24 };
// Ổ hẹp: dưới `hepByte` thì ngân sách cache web còn một nửa. Ổ thấp: dưới `thapByte` thì xoá sạch cache web Chrome
// (mỗi mức tối đa `moiGio` giờ một lần); dọn xong vẫn dưới `baoByte` thì báo người.
export const O_DIA = { hepByte: 10 * 2 ** 30, thapByte: 5 * 2 ** 30, baoByte: 2 * 2 ** 30, moiGio: 1 };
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

/** Byte các mục xkfb-* trong thư mục tạm hệ thống. */
function kichThuocTamHeThong(tmp) {
  try {
    return fs.readdirSync(tmp).filter((t) => t.startsWith('xkfb-')).reduce((s, t) => s + dungLuong(path.join(tmp, t)), 0);
  } catch {
    return 0;
  }
}

/**
 * Dọn một lần. Trả { truoc, sau, chiTiet, tomTat, canhBao }.
 *  - truoc / sau: byte của thư mục dữ liệu (không tính ho-so/) + cache web Chrome + mục xkfb-* trong thư mục tạm.
 *  - tomTat: ba dòng "loại: trước → sau"; canhBao: thứ cần người quyết (hồ sơ của Trang đã gỡ).
 */
export function donRac({ now = new Date(), data = DATA, home = os.homedir(), tmp = os.tmpdir(), dangMo } = {}) {
  const BO_QUA = new Set(['ho-so']);
  const doLuong = () => [kichThuoc(data, BO_QUA), kichThuocCacheWeb({ data, home }), kichThuocTamHeThong(tmp)];
  const dauKy = doLuong();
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

  const nTamDo = donTamDo({ data, now });
  if (nTamDo) chiTiet.push(`xoá ${nTamDo} tệp ghi dở (*.tmp, *.tam)`);
  const dsMa = dsMaCauHinh(data);
  chiTiet.push(...donCacheWeb({ data, home, dsMa, dangMo, now: +now, nganSach: nganSachHienTai({ data }) }).chiTiet);
  const tam = donTamHeThong({ tmp, now });
  if (tam.n) chiTiet.push(`thư mục tạm hệ thống: xoá ${tam.n} mục xkfb-* cũ`);

  const cuoiKy = doLuong();
  const mb = (n) => (n / 1048576).toFixed(1);
  const tomTat = ['Nhật ký và tệp tạm', 'Cache Chrome', 'Thư mục tạm hệ thống'].map((ten, i) => `${ten}: ${mb(dauKy[i])} MB → ${mb(cuoiKy[i])} MB`);
  const canhBao = hoSoMoCoi({ data, dsMa }).map((x) => `Hồ sơ của Trang đã gỡ: ${x.ma} (${Math.round(x.byte / 1048576)} MB) — xoá tay nếu không dùng nữa`);
  const tong = (ds) => ds.reduce((a, b) => a + b, 0);
  return { truoc: tong(dauKy), sau: tong(cuoiKy), chiTiet, tomTat, canhBao };
}

const TEP_TAM_DO = /\.(tmp|tam)$/;

/** Xoá tệp ghi dở (*.tmp, *.tam) cũ hơn GIU.tamDoGio giờ ở gốc dữ liệu và các thư mục con cấp một (trừ ho-so). Trả số tệp. */
export function donTamDo({ data = DATA, now = new Date() } = {}) {
  const moc = now - GIU.tamDoGio * 3600_000;
  let con = [];
  try {
    con = fs.readdirSync(data, { withFileTypes: true }).filter((e) => e.isDirectory() && e.name !== 'ho-so').map((e) => e.name);
  } catch {}
  let n = 0;
  for (const thuMuc of ['', ...con]) {
    for (const ten of dsTep(path.join(data, thuMuc)).filter((t) => TEP_TAM_DO.test(t))) {
      const p = path.join(data, thuMuc, ten);
      try {
        if (fs.statSync(p).mtimeMs < moc) (fs.rmSync(p, { force: true }), n++);
      } catch {}
    }
  }
  return n;
}

/** Xoá mục `xkfb-*` (của phần mềm này: cập nhật, lấy cookie Firefox, đóng gói, kiểm thử) cũ hơn GIU.tamHeThongGio giờ trong thư mục tạm hệ thống. */
export function donTamHeThong({ tmp = os.tmpdir(), now = new Date() } = {}) {
  const moc = now - GIU.tamHeThongGio * 3600_000;
  const kq = { n: 0, byte: 0 };
  let ds = [];
  try {
    ds = fs.readdirSync(tmp).filter((t) => t.startsWith('xkfb-'));
  } catch {}
  for (const ten of ds) {
    const p = path.join(tmp, ten);
    try {
      if (!(fs.lstatSync(p).mtimeMs < moc)) continue;
      const byte = dungLuong(p);
      fs.rmSync(p, { recursive: true, force: true });
      kq.n++;
      kq.byte += byte;
    } catch {}
  }
  return kq;
}

// Mốc các lần dọn: { luc: lần dọn hằng ngày, apLuc: lần dọn vì ổ thấp, hepLuc: lần tỉa vì ổ hẹp }.
const tepDau = (data) => path.join(data, '.don-rac.json');
function docDau(data) {
  let o = {};
  try {
    const doc = JSON.parse(fs.readFileSync(tepDau(data), 'utf8'));
    if (doc && typeof doc === 'object') o = doc;
  } catch {}
  return { ...o, ...DAU_NHO.get(data) };
}
// Ghi mốc không bao giờ ném lỗi: ổ đầy không ghi được thì nhớ tạm trong bộ nhớ (tiến trình dịch vụ sống lâu),
// để việc dọn vẫn chạy và vẫn giãn đúng nhịp thay vì lỗi / lặp lại mỗi vòng. Ghi qua tệp tạm rồi đổi tên: không làm hỏng mốc cũ.
const DAU_NHO = new Map();
function ghiDau(data, them) {
  const moi = { ...docDau(data), ...them };
  const tam = `${tepDau(data)}.${process.pid}.tmp`;
  try {
    fs.writeFileSync(tam, JSON.stringify(moi));
    fs.renameSync(tam, tepDau(data));
    DAU_NHO.delete(data);
  } catch {
    try {
      fs.rmSync(tam, { force: true });
    } catch {}
    DAU_NHO.set(data, moi);
  }
}

/** Byte còn trống của ổ chứa thư mục. */
export function oTrong(dir = DATA) {
  const s = fs.statfsSync(dir);
  return Number(s.bavail) * Number(s.bsize);
}

/** Mã các Trang trong cấu hình; không đọc được → null (không biết — đừng coi Trang nào là đã gỡ). */
export function dsMaCauHinh(data = DATA) {
  try {
    const { trang } = JSON.parse(fs.readFileSync(path.join(data, 'config.json'), 'utf8'));
    return Array.isArray(trang) ? trang.map((t) => t?.ma).filter((m) => typeof m === 'string' && m) : null;
  } catch {
    return null;
  }
}

/** Byte cache web cho phép mỗi Trang lúc này: theo số Trang trong cấu hình (không đọc được thì đếm hồ sơ) và ổ còn trống. Không ném lỗi. */
export function nganSachHienTai({ data = DATA, oTrong: doO = oTrong } = {}) {
  let hep = false;
  try {
    hep = doO(data) < O_DIA.hepByte;
  } catch {}
  let so = dsMaCauHinh(data)?.length;
  if (!so) {
    try {
      so = fs.readdirSync(path.join(data, 'ho-so'), { withFileTypes: true }).filter((e) => e.isDirectory()).length;
    } catch {}
  }
  return nganSachTrang(so || 1, { hep });
}

/**
 * Ổ thấp (< O_DIA.thapByte): xoá sạch cache web Chrome của mọi Trang không mở Chrome, tối đa mỗi giờ một lần.
 * Ổ hẹp (< O_DIA.hepByte): chỉ tỉa cache theo ngân sách một nửa, tối đa mỗi giờ một lần.
 * Trả null khi ổ còn đủ / vừa dọn / không đo được ổ / mọi Trang đang mở Chrome (vòng sau thử lại) / ổ hẹp mà không có gì để tỉa.
 * Ngược lại { truoc, sau, byte, canBao } — canBao: dọn xong ổ vẫn dưới O_DIA.baoByte.
 */
export function donKhiOThap({ now = new Date(), data = DATA, home, oTrong: doO = oTrong, dangMo } = {}) {
  let truoc;
  try {
    truoc = doO(data);
  } catch {
    return null;
  }
  if (!(truoc < O_DIA.hepByte)) return null;
  const thap = truoc < O_DIA.thapByte;
  const cach = now - Date.parse(docDau(data)[thap ? 'apLuc' : 'hepLuc']);
  if (cach >= 0 && cach < O_DIA.moiGio * 3600_000) return null;
  const kq = donCacheWeb({ data, home, dsMa: dsMaCauHinh(data), sach: thap, now: +now, nganSach: nganSachHienTai({ data, oTrong: () => truoc }), dangMo });
  if (!thap) {
    ghiDau(data, { hepLuc: now.toISOString() });
    if (!kq.byte) return null;
  } else {
    if (!kq.byte && kq.boQua) return null;
    ghiDau(data, { apLuc: now.toISOString() });
  }
  let sau = truoc;
  try {
    sau = doO(data);
  } catch {}
  const gb = (n) => (n / 2 ** 30).toFixed(1);
  if (kq.byte) ghi(`[don-rac] ổ ${thap ? 'thấp' : 'hẹp'}: còn ${gb(truoc)} GB → xoá ${Math.round(kq.byte / 1048576)} MB cache Chrome → còn ${gb(sau)} GB`);
  return { truoc, sau, byte: kq.byte, canBao: sau < O_DIA.baoByte };
}

/** Ghi một dòng [don-rac] tóm tắt kết quả vào nhật ký. */
export function ghiKetQua(kq, nguon = 'tự động') {
  const mb = (n) => (n / 1048576).toFixed(1);
  const canhBao = kq.canhBao?.length ? ` | ${kq.canhBao.join('; ')}` : '';
  const tomTat = kq.tomTat?.length ? ` — ${kq.tomTat.join('; ')}` : '';
  ghi(`[don-rac] ${nguon}: ${mb(kq.truoc)} MB → ${mb(kq.sau)} MB${tomTat}${kq.chiTiet.length ? ` (${kq.chiTiet.join('; ')})` : ' (không có gì để dọn)'}${canhBao}`);
}

/** Dọn tự động, tối đa mỗi 24 giờ một lần (dịch vụ lịch gọi mỗi vòng). Trả kết quả hoặc null nếu chưa tới hạn. */
export function donRacMoiNgay({ now = new Date(), ...noi } = {}) {
  try {
    const luc = Date.parse(docDau(DATA).luc);
    if (now - luc >= 0 && now - luc < NGAY) return null;
  } catch {}
  ghiDau(DATA, { luc: now.toISOString() });
  const kq = donRac({ now, ...noi });
  ghiKetQua(kq);
  return kq;
}

const NHO = { lucChrome: NaN }; // lần gần nhất kiểm Chrome mồ côi (trong bộ nhớ của dịch vụ lịch)
const CHROME_MO_COI_PHUT = 10;

/**
 * Việc dọn của một vòng lịch: dọn hằng ngày, dọn khi ổ thấp (vẫn dưới O_DIA.baoByte thì báo Zalo), mỗi 10 phút dừng Chrome mồ côi.
 * Từng phần tự nuốt lỗi — không bao giờ ném ra vòng lịch.
 */
export async function donDep({ now = new Date(), docCfg = docCauHinh, moiNgay = donRacMoiNgay, oThap = donKhiOThap, chrome = donChromeMoCoi, bao = baoZalo, nho = NHO } = {}) {
  const thu = async (ten, viec) => {
    try {
      await viec();
    } catch (e) {
      ghi(`[don-rac] lỗi ${ten}: ${e.message}`);
    }
  };
  await thu('dọn hằng ngày', () => moiNgay({ now }));
  await thu('dọn khi ổ thấp', async () => {
    const kq = oThap({ now });
    if (!kq?.canBao) return;
    let cfg;
    try {
      cfg = docCfg();
    } catch {}
    await bao(cfg, `Ổ đĩa chỉ còn ${(kq.sau / 2 ** 30).toFixed(1)} GB sau khi đã dọn cache của Xây Kênh Facebook — cần dọn máy.`, { muc: 'warn', khoa: 'xkfb-o-day' });
  });
  await thu('dừng Chrome mồ côi', async () => {
    const cach = now - nho.lucChrome;
    if (cach >= 0 && cach < CHROME_MO_COI_PHUT * 60_000) return;
    nho.lucChrome = +now;
    for (const x of await chrome()) ghi(`[don-rac] dừng Chrome mồ côi ${x.ma} (pid ${x.pid})`);
  });
}
