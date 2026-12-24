// Sổ chờ ghé: mỗi bình luận trên bài của Trang (lấy qua Graph API của Worker mxh) được ghi vào sổ và chỉ đánh dấu
// xong khi người bình luận đã được ghé (hoặc chủ ý bỏ qua). Lượt nào lỡ (hết hạn mức, lỗi, mất bài trên bảng tin)
// thì lượt sau ghé bù — không sót người.
// API không trả tên / trang cá nhân của người bình luận (Facebook ẩn với app), nên mở link bình luận bằng trình duyệt
// để đọc tên + link trang cá nhân (chỉ đọc, không bấm gì).
// Cấu hình: cfg.mxhApi = { url: "https://…", khoaFile: "~/.config/…/admin.key" } — trống là tắt (dùng cách đọc bảng tin cũ).
// Mã tài khoản trên Worker: trang.maApi (mặc định = trang.ma).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DATA, ngu, ngauNhien, nguNgauNhien } from './chung.mjs';
import { chuanHoaNguoi, daGhe } from './so-ghi.mjs';
import { kiemBiChan } from './trinh-duyet.mjs';

const THU_MUC = () => path.join(DATA, 'cho-ghe');
const NGAY = 86400_000;
export const LAN_THU_TOI_DA = 3; // tìm người / ghé hỏng ngần ấy lần thì thôi (ghi "bo" kèm lý do)
const GIU_NGAY = 30; // dòng đã xong / đã bỏ giữ 30 ngày để không nhập lại

export const batApi = (cfg) => Boolean(cfg?.mxhApi?.url && cfg?.mxhApi?.khoaFile);

export const moRong = (p) => String(p || '').replace(/^~(?=\/|$)/, os.homedir());

// ---- Sổ (thuần + đọc/ghi file) ----
export function docHang(ma, thuMuc = THU_MUC()) {
  try {
    return JSON.parse(fs.readFileSync(path.join(thuMuc, `${ma}.json`), 'utf-8'));
  } catch {
    return {};
  }
}

export function ghiHang(ma, hang, thuMuc = THU_MUC()) {
  fs.mkdirSync(thuMuc, { recursive: true });
  const f = path.join(thuMuc, `${ma}.json`);
  fs.writeFileSync(`${f}.tmp`, JSON.stringify(hang, null, 1));
  fs.renameSync(`${f}.tmp`, f);
}

/** Mã bình luận đích trong link (phản hồi → reply_comment_id, không thì comment_id). */
export function maBinhLuanTuLink(link) {
  try {
    const u = new URL(link);
    return u.searchParams.get('reply_comment_id') || u.searchParams.get('comment_id') || null;
  } catch {
    return null;
  }
}

/** Giờ của Worker (giây unix) / mili giây / chuỗi ISO → Date, không hiểu → null. */
export function docLuc(x) {
  if (x == null || x === '') return null;
  if (typeof x === 'number') return new Date(x < 1e12 ? x * 1000 : x);
  const d = new Date(x);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Thêm bình luận mới từ API vào sổ (thuần, sửa tại chỗ). Chỉ lấy bình luận trong soNgay ngày, có id + link,
 *  không phải của chính Trang. Dọn dòng xong / bỏ quá GIU_NGAY ngày. Trả số dòng mới. */
export function nhapHang(hang, binhLuan, { soNgay = 7, tenTrang = '', now = new Date() } = {}) {
  const tenT = String(tenTrang).normalize('NFC').trim().toLowerCase();
  let moi = 0;
  for (const c of binhLuan || []) {
    if (!c?.id || !c?.link || hang[c.id]) continue;
    const luc = docLuc(c.luc);
    if (luc && now - luc > soNgay * NGAY) continue;
    if (tenT && String(c.nguoi || '').normalize('NFC').trim().toLowerCase() === tenT) continue;
    hang[c.id] = {
      id: c.id,
      link: c.link,
      noiDung: String(c.noi_dung || '').slice(0, 300),
      caption: String(c.caption || '').replace(/\s+/g, ' ').slice(0, 120),
      luc: luc ? luc.toISOString() : null,
      them: now.toISOString(),
      trangThai: 'cho',
      ten: String(c.nguoi || '').trim() || null,
      profile: null,
      lanThu: 0,
    };
    moi++;
  }
  for (const [id, x] of Object.entries(hang)) {
    if (x.trangThai !== 'cho' && now - new Date(x.xongLuc || x.them) > GIU_NGAY * NGAY) delete hang[id];
    else if (x.trangThai === 'cho' && now - new Date(x.luc || x.them) > 2 * soNgay * NGAY) danhDau(x, 'bo', `chờ quá ${2 * soNgay} ngày`, now);
  }
  return moi;
}

/** Dòng đang chờ, cũ trước (để không dòng nào bị đẩy mãi về sau). */
export function dangCho(hang) {
  return Object.values(hang)
    .filter((x) => x.trangThai === 'cho')
    .sort((a, b) => String(a.luc || a.them).localeCompare(String(b.luc || b.them)));
}

const danhDau = (x, trangThai, ghiChu, now) => Object.assign(x, { trangThai, ghiChu, xongLuc: now.toISOString() });

/** Một lần thử tìm người hỏng: tăng lanThu, quá LAN_THU_TOI_DA thì bỏ. */
export function thuHong(x, lyDo, now = new Date()) {
  x.lanThu = (x.lanThu || 0) + 1;
  x.ghiChu = lyDo;
  if (x.lanThu >= LAN_THU_TOI_DA) danhDau(x, 'bo', `${lyDo} (${x.lanThu} lần)`, now);
}

/**
 * Sau lượt ghé: dòng chờ nào có người đã được ghé / bỏ qua (sổ của bộ máy trong soNgay ngày, hoặc sổ ghé ngoài),
 * là chính Trang, hay có từ né → xong / bỏ. Người đã được chọn ghé mà vẫn chưa xong (ghé lỗi) → tăng lanThu.
 * Thuần, sửa tại chỗ; trả { xong, bo }.
 */
export function capNhatSauGhe(hang, { ma, soNgay, so = [], ngoai = null, daChon = new Set(), laTuNe = () => false, tenTrang = '', now = new Date() }) {
  const tenT = String(tenTrang).normalize('NFC').trim().toLowerCase();
  let xong = 0;
  let bo = 0;
  for (const x of dangCho(hang)) {
    if (!x.profile) continue;
    const link = chuanHoaNguoi(x.profile);
    const ng = ngoai?.get(link);
    if (String(x.ten || '').normalize('NFC').trim().toLowerCase() === tenT) {
      danhDau(x, 'bo', 'bình luận của chính Trang', now);
      bo++;
    } else if (daGhe(ma, link, soNgay, so, now)) {
      danhDau(x, 'xong', null, now);
      xong++;
    } else if (ng?.trangThai === 'bo-qua' || (ng?.trangThai === 'da-ghe' && (!ng.luc || now - ng.luc < soNgay * NGAY))) {
      danhDau(x, 'xong', 'sổ ghé chung đã có', now);
      xong++;
    } else if (laTuNe(x)) {
      danhDau(x, 'bo', 'có từ né', now);
      bo++;
    } else if (daChon.has(link)) {
      thuHong(x, 'ghé chưa xong', now);
      if (x.trangThai === 'bo') bo++;
    }
  }
  return { xong, bo };
}

// ---- API Worker ----
/** Bình luận các bài gần nhất của Trang (cả bình luận đã được Trang trả lời). Ném lỗi nếu API hỏng. */
export async function layBinhLuanApi(cfg, trang, { soBai = 10, fetchFn = fetch } = {}) {
  const khoa = fs.readFileSync(moRong(cfg.mxhApi.khoaFile), 'utf-8').trim();
  const tk = trang.maApi || trang.ma;
  const url = `${String(cfg.mxhApi.url).replace(/\/+$/, '')}/api/binh-luan/quet?tk=${encodeURIComponent(tk)}&so_bai=${Math.min(25, soBai)}&tat_ca=1`;
  const r = await fetchFn(url, { headers: { Authorization: `Bearer ${khoa}`, 'user-agent': 'xay-kenh-facebook' }, signal: AbortSignal.timeout(60_000) });
  const chu = await r.text();
  let kq;
  try {
    kq = JSON.parse(chu);
  } catch {
    throw new Error(`API ${r.status}: ${chu.slice(0, 200)}`);
  }
  if (!r.ok || kq.loi) throw new Error(`API ${r.status}: ${kq.loi || chu.slice(0, 200)}`);
  return kq.binh_luan || [];
}

// ---- Tìm người bình luận trên trình duyệt ----
/** Chạy trong trình duyệt: mọi bình luận / phản hồi đang hiện → {ten, link, noiDung, ma: [mã bình luận của chính nó]}. Chỉ đọc.
 *  Nhãn: "Bình luận dưới tên X vào …" / "Phản hồi bình luận của Y dưới tên X vào …". Link giờ mang mã số bình luận
 *  (phản hồi: reply_comment_id — không lấy comment_id của bình luận cha). Link tên = trang cá nhân, có comment_id dạng mã hoá. */
function docBinhLuanTrenTrang() {
  const kq = [];
  const laLinkBai = (h) => /\/(posts|videos|photos|reel|permalink\.php|story\.php)/.test(h) || /[?&](reply_)?comment_id=\d+(&|$)/.test(h);
  for (const el of document.querySelectorAll('[role="article"]')) {
    const nhan = el.getAttribute('aria-label') || '';
    if (!/^(Bình luận|Phản hồi)/.test(nhan)) continue;
    const cua = [...el.querySelectorAll('a[href]')].filter((a) => a.closest('[role="article"]') === el);
    const ma = [];
    for (const a of cua) {
      try {
        const u = new URL(a.href);
        const m = u.searchParams.get('reply_comment_id') || u.searchParams.get('comment_id');
        if (m && /^\d+$/.test(m)) ma.push(m);
      } catch {}
    }
    const aTen = cua.find((a) => {
      const t = (a.innerText || '').trim().split('\n')[0];
      return t && nhan.includes(t) && !laLinkBai(a.href);
    });
    const chu = [...el.querySelectorAll('div[dir="auto"]')].filter((d) => d.closest('[role="article"]') === el);
    const vungChu = chu.find((d) => /text-align/.test(d.getAttribute('style') || '')) || chu.pop();
    kq.push({ nhan, ten: (aTen?.innerText || '').trim().split('\n')[0], link: aTen?.href || '', noiDung: (vungChu?.innerText || '').trim().slice(0, 300), ma });
  }
  return kq;
}

const gonChu = (s) => String(s || '').normalize('NFC').replace(/\s+/g, ' ').trim().toLowerCase();

/** Chọn bình luận khớp (thuần): trùng mã comment_id trước; không thì trùng nội dung (chỉ khi đúng một bình luận khớp). */
export function chonBinhLuan(ds, { ma, noiDung }) {
  const theoMa = ma ? ds.find((x) => x.ma?.includes(ma) && x.link) : null;
  if (theoMa) return theoMa;
  const nd = gonChu(noiDung);
  if (!nd) return null;
  const trung = ds.filter((x) => x.link && gonChu(x.noiDung) === nd);
  return trung.length === 1 ? trung[0] : null;
}

/** Mở link bình luận, đọc tên + link trang cá nhân người viết. Trả {ten, profile} hoặc ném lỗi (có lý do). */
export async function timNguoiBinhLuan(page, muc) {
  await page.goto(muc.link, { waitUntil: 'domcontentloaded' });
  await nguNgauNhien(3000, 5500);
  const chan = await kiemBiChan(page);
  if (chan) throw new Error(`BI_CHAN ${chan}`);
  const ma = maBinhLuanTuLink(muc.link);
  for (let lan = 0; lan < 4; lan++) {
    const ds = await page.evaluate(docBinhLuanTrenTrang).catch(() => []);
    const x = chonBinhLuan(ds, { ma, noiDung: muc.noiDung });
    if (x) {
      const profile = chuanHoaNguoi(x.link);
      if (!profile) break;
      return { ten: x.ten || null, profile };
    }
    await page.mouse.wheel(0, ngauNhien(400, 700));
    await ngu(ngauNhien(1200, 2200));
  }
  throw new Error('không thấy bình luận trên trang (bị xoá / ẩn / chưa tải)');
}
