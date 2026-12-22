// Lấy đăng nhập Facebook từ Firefox thật trên máy (Firefox lưu cookie không mã hoá trong cookies.sqlite).
// Chỉ đọc cookie *.facebook.com của một ngăn chứa (mặc định: ngăn thường), không đọc gì khác, không gửi đi đâu.
// Đổi danh nghĩa sang Trang bằng cookie i_user = mã Trang (lấy từ hồ sơ cũ, cấu hình, hoặc HTML trang).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DATA, ghi, ghiCauHinh, layTrang, baoZalo } from './chung.mjs';
import { tamDung } from './so-ghi.mjs';

export const FIREFOX_GOC = path.join(os.homedir(), 'Library', 'Application Support', 'Firefox');

/** Hồ sơ Firefox mặc định (đường dẫn tuyệt đối) theo profiles.ini, hoặc null. */
export function timHoSoFirefox(goc = FIREFOX_GOC) {
  let ini;
  try {
    ini = fs.readFileSync(path.join(goc, 'profiles.ini'), 'utf8');
  } catch {
    return null;
  }
  const muc = [];
  let cur = null;
  for (const dong of ini.split(/\r?\n/)) {
    const h = dong.match(/^\[(.+)\]$/);
    if (h) muc.push((cur = { ten: h[1] }));
    else if (cur && dong.includes('=')) {
      const i = dong.indexOf('=');
      cur[dong.slice(0, i).trim()] = dong.slice(i + 1).trim();
    }
  }
  const tuyet = (p, rel = '1') => (rel === '1' ? path.join(goc, p) : p);
  const ung = [
    ...muc.filter((m) => m.ten.startsWith('Install') && m.Default).map((m) => tuyet(m.Default)),
    ...muc.filter((m) => m.ten.startsWith('Profile') && m.Default === '1').map((m) => tuyet(m.Path, m.IsRelative)),
    ...muc.filter((m) => m.ten.startsWith('Profile') && m.Path).map((m) => tuyet(m.Path, m.IsRelative)),
  ];
  return ung.find((p) => fs.existsSync(path.join(p, 'cookies.sqlite'))) ?? null;
}

const boDau = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase().trim();

/** originAttributes của ngăn chứa theo tên ('' hoặc "mặc định" = ngăn thường). */
export function maNgan(hoSo, ten) {
  if (!ten || ['mac dinh', 'default', ''].includes(boDau(ten))) return '';
  let ds = [];
  try {
    ds = JSON.parse(fs.readFileSync(path.join(hoSo, 'containers.json'), 'utf8')).identities || [];
  } catch {}
  const n = ds.find((x) => x.public !== false && boDau(x.name || x.l10nId || '') === boDau(ten));
  if (!n) throw new Error(`Không thấy ngăn chứa Firefox "${ten}"`);
  return `^userContextId=${n.userContextId}`;
}

async function moSqlite() {
  // node:sqlite còn "experimental" ở Node 22: tắt đúng cảnh báo đó, không đụng cảnh báo khác.
  const goc = process.emitWarning;
  process.emitWarning = (w, ...a) => (/SQLite/i.test(String(w?.message ?? w)) ? undefined : goc.call(process, w, ...a));
  try {
    return (await import('node:sqlite')).DatabaseSync;
  } finally {
    process.emitWarning = goc;
  }
}
const DatabaseSync = await moSqlite();

/**
 * Cookie *.facebook.com của một ngăn. Firefox đang mở vẫn đọc được: chép cookies.sqlite (+ -wal) ra thư mục
 * tạm quyền 700, đọc, xoá ngay. Trả hàng thô của moz_cookies.
 */
export function docCookieFirefox(hoSo, { ngan = '' } = {}) {
  const tam = fs.mkdtempSync(path.join(os.tmpdir(), 'xkfb-ffck-'));
  try {
    fs.chmodSync(tam, 0o700);
    for (const f of ['cookies.sqlite', 'cookies.sqlite-wal']) {
      if (fs.existsSync(path.join(hoSo, f))) fs.copyFileSync(path.join(hoSo, f), path.join(tam, f));
    }
    const db = new DatabaseSync(path.join(tam, 'cookies.sqlite'));
    try {
      return db
        .prepare(
          `select name, value, host, path, expiry, isSecure, isHttpOnly, sameSite from moz_cookies
           where (host = 'facebook.com' or host like '%.facebook.com') and originAttributes = ?`,
        )
        .all(ngan);
    } finally {
      db.close();
    }
  } finally {
    fs.rmSync(tam, { recursive: true, force: true });
  }
}

export const coDangNhap = (ds) => ['c_user', 'xs'].every((n) => ds.some((c) => c.name === n && c.value));

const SAME_SITE = { 0: 'None', 1: 'Lax', 2: 'Strict' };
/** Hàng moz_cookies → cookie Playwright. Bỏ i_user (danh nghĩa đặt riêng theo Trang) và cookie đã hết hạn. */
export function sangPlaywright(ds, now = Date.now()) {
  return ds
    .map((c) => {
      const e = Number(c.expiry);
      return {
        name: c.name, value: c.value, domain: c.host, path: c.path || '/',
        expires: Math.floor(e > 1e11 ? e / 1000 : e),
        secure: !!c.isSecure, httpOnly: !!c.isHttpOnly, sameSite: SAME_SITE[c.sameSite] ?? 'Lax',
      };
    })
    .filter((c) => c.name !== 'i_user' && c.expires * 1000 > now);
}

const duongDan = (u) => {
  const x = new URL(u, 'https://www.facebook.com');
  const p = x.pathname.replace(/\/+$/, '').toLowerCase();
  return p === '/profile.php' ? `${p}?id=${x.searchParams.get('id')}` : p;
};
/** Địa chỉ /me sau khi chuyển danh nghĩa có đúng là Trang không. */
export function khopTrang(urlMe, urlTrang) {
  const a = duongDan(urlMe);
  if (/^\/(login|checkpoint)/.test(a) || a === '' ) return false;
  return a === duongDan(urlTrang);
}

/** Lỗi lượt chạy do bị đẩy ra trang đăng nhập (hết phiên) — không phải checkpoint / bị chặn. */
export const laHetPhien = (msg) => /BI_CHAN/.test(msg) && /facebook\.com\/login/.test(msg) && !/checkpoint/.test(msg);

const SAU_GIO_TU_LAY = 6;
export function duocTuLay(lanCuoi, ma, cfg, now = Date.now()) {
  if (cfg.firefox?.tuLay === false) return false;
  return !(lanCuoi[ma] && now - lanCuoi[ma] < SAU_GIO_TU_LAY * 3600e3);
}

/** Mã Trang trong HTML trang (đo trên trang thật: profile_owner.id; dự phòng additional_profile_id). */
export function timMaTrangTrongHtml(html) {
  const m = html.match(/"profile_owner":\{"id":"(\d+)"/) || html.match(/"additional_profile_id":"(\d+)"/);
  return m ? m[1] : null;
}

const TEP_TU_LAY = () => path.join(DATA, 'firefox-tu-lay.json');
export function docLanTuLay() {
  try {
    return JSON.parse(fs.readFileSync(TEP_TU_LAY(), 'utf8'));
  } catch {
    return {};
  }
}
export function ghiLanTuLay(ma, now = Date.now()) {
  fs.mkdirSync(DATA, { recursive: true });
  fs.writeFileSync(TEP_TU_LAY(), JSON.stringify({ ...docLanTuLay(), [ma]: now }));
}

/**
 * Nạp đăng nhập Facebook từ Firefox vào hồ sơ Chrome của Trang rồi chuyển sang danh nghĩa Trang.
 * Kiểm bằng /me; sai thì trả lại cookie cũ. Trả { url, idTrang }. Ném lỗi có lý do dễ đọc.
 * tuTinHieu: nơi gọi tự xử lý tín hiệu dừng (xem moTrinhDuyet).
 */
export async function layDangNhapFirefox(cfg, trang, { hoSo, tuTinHieu = false } = {}) {
  const { moTrinhDuyet } = await import('./trinh-duyet.mjs');
  const { giuKhoa, nhaKhoa, dangChay } = await import('./khoa-chay.mjs');
  const ma = trang.ma;
  const hs = hoSo || cfg.firefox?.hoSo || timHoSoFirefox();
  if (!hs) throw new Error('Không tìm thấy hồ sơ Firefox trên máy');
  const ngan = maNgan(hs, cfg.firefox?.ngan);
  const ds = docCookieFirefox(hs, { ngan });
  if (!coDangNhap(ds)) throw new Error(`Firefox (ngăn ${cfg.firefox?.ngan || 'mặc định'}) chưa đăng nhập Facebook`);

  if (!giuKhoa(ma, 'lấy đăng nhập từ Firefox', { chiTrang: true })) throw new Error(`Trang đang có lượt khác chạy (${dangChay(ma)?.viec}) — thử lại sau`);
  let ctx;
  try {
    let page;
    ({ ctx, page } = await moTrinhDuyet(ma, { headless: true, tuTinHieu }));
    const laFb = /(^|\.)facebook\.com$/;
    const cu = (await ctx.cookies()).filter((c) => laFb.test(c.domain.replace(/^\./, '')));
    let idTrang = trang.idTrang || cu.find((c) => c.name === 'i_user')?.value || null;
    const nap = async (ck) => {
      await ctx.clearCookies({ domain: /facebook\.com$/ });
      await ctx.addCookies(ck);
    };
    const moi = sangPlaywright(ds);
    try {
      await nap(moi);
      if (!idTrang && trang.url) {
        await page.goto(trang.url, { waitUntil: 'domcontentloaded', timeout: 45_000 });
        await page.waitForTimeout(2500);
        idTrang = timMaTrangTrongHtml(await page.content());
      }
      if (!idTrang) throw new Error('Chưa biết mã Trang: cần link Trang trong cấu hình, hoặc chuyển sang Trang một lần bằng "Đăng nhập lại…"');
      const cUser = moi.find((c) => c.name === 'c_user');
      await ctx.addCookies([{ ...cUser, name: 'i_user', value: idTrang }]);
      await page.goto('https://www.facebook.com/me', { waitUntil: 'domcontentloaded', timeout: 45_000 });
      await page.waitForTimeout(2500);
      const url = page.url();
      const dung = trang.url ? khopTrang(url, trang.url) : !/\/(login|checkpoint)/.test(new URL(url).pathname);
      if (!dung) throw new Error(`Sau khi chuyển, Facebook mở ${url.split('?')[0]} — không phải ${trang.url || 'Trang'}`);
      if (trang.idTrang !== idTrang) ghiCauHinh((c) => (layTrang(c, ma).idTrang = idTrang));
      ghi(`[firefox] ${ma}: đã lấy đăng nhập từ Firefox (ngăn ${cfg.firefox?.ngan || 'mặc định'}) → ${url.split('?')[0]}`);
      (await import('./dang-nhap-tt.mjs')).ghiDangNhap(ma, 'tot', '', 'Firefox');
      return { url, idTrang };
    } catch (e) {
      await nap(cu).catch(() => {}); // trả lại phiên cũ của hồ sơ
      ghi(`[firefox] ${ma}: không lấy được đăng nhập từ Firefox: ${e.message} — giữ phiên cũ`);
      throw e;
    }
  } finally {
    await ctx?.close().catch(() => {});
    nhaKhoa(ma);
  }
}

/**
 * Tự lấy lại đăng nhập khi lượt chạy bị đẩy ra trang đăng nhập. Mỗi Trang tối đa mỗi 6 giờ một lần
 * (tránh vòng lặp khi Firefox cũng hết phiên). Không ném lỗi: trả { daThu, ok, loi? }.
 */
export async function tuLayLai(cfg, trang, { lay = layDangNhapFirefox, now = Date.now() } = {}) {
  if (!duocTuLay(docLanTuLay(), trang.ma, cfg, now)) return { daThu: false, ok: false };
  ghiLanTuLay(trang.ma, now);
  try {
    await lay(cfg, trang);
    return { daThu: true, ok: true };
  } catch (e) {
    return { daThu: true, ok: false, loi: e.message };
  }
}

/**
 * Lượt chạy bị đẩy ra trang đăng nhập: thử lấy lại từ Firefox. Được thì Trang chạy tiếp ở lượt sau
 * (báo Zalo mức info). Không được thì tạm dừng Trang 24 giờ và báo Zalo cách xử lý.
 */
export async function xuLyHetPhien(cfg, trang, msg, { tuLay = tuLayLai } = {}) {
  const kq = await tuLay(cfg, trang);
  if (kq.ok) {
    const noiDung = `${trang.ten}: phiên Facebook hết hạn — đã tự lấy lại đăng nhập từ Firefox, lượt sau chạy tiếp.`;
    ghi(`[firefox] ${noiDung}`);
    await baoZalo(cfg, noiDung, { tieuDe: 'Facebook: tự đăng nhập lại', muc: 'info', khoa: `xkfb-${trang.ma}-firefox` });
    return { ok: true, noiDung };
  }
  tamDung(trang.ma, 24, msg);
  const vi = kq.daThu ? `không lấy lại được từ Firefox (${kq.loi})` : `đã thử lấy từ Firefox trong ${SAU_GIO_TU_LAY} giờ qua`;
  const noiDung = `${trang.ten}: phiên Facebook hết hạn, ${vi}. Đã tạm dừng Trang này 24 giờ. ` +
    'Đăng nhập Facebook trong Firefox rồi bấm “Lấy đăng nhập từ Firefox” trên app (hoặc “Đăng nhập lại…”), sau đó bỏ tạm dừng.';
  ghi(`[firefox] ${noiDung}`);
  await baoZalo(cfg, noiDung, { tieuDe: 'Facebook: dừng tương tác', muc: 'warn', khoa: `xkfb-${trang.ma}-chan` });
  return { ok: false, noiDung };
}
