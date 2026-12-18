// Đọc bảng tin Facebook và tương tác với từng bài ngay trên bảng tin (không mở trang khác).
// Mọi thao tác thay đổi trang (cuộn, rê chuột, bấm, gõ) đi qua chuột/bàn phím thật của Playwright;
// page.evaluate chỉ dùng để ĐỌC và gắn mã data-xk cho bài.
import { cuonChuot, diChuotToi, goChu, kiemBiChan } from './trinh-duyet.mjs';
import { ngu, ngauNhien, nguNgauNhien } from './chung.mjs';
import { tuoiTuNhan } from './binh-luan.mjs';
import { ghiDauVet } from './dau-vet.mjs';

/** Nhãn thời gian trên link bài ("3 ngày", "12 tháng 12 lúc 08:00") → số ngày tuổi, không hiểu → null. */
export const tuoiBaiTuNhan = (nhan, now = new Date()) => tuoiTuNhan(nhan, now);

/** Trong các nhãn ứng viên (nhãn ẩn của link giờ, chữ trên link bài), lấy nhãn đầu tiên hiểu được. */
export function chonNhanGio(ungVien, now = new Date()) {
  for (const t of ungVien || []) {
    const tuoi = tuoiBaiTuNhan(t, now);
    if (tuoi != null) return { nhanGio: t, tuoiNgay: tuoi };
  }
  return { nhanGio: '', tuoiNgay: null };
}

/** Chạy trong trình duyệt: tìm các bài trên bảng tin, gắn data-xk, trả thông tin bài.
 *  Giao diện 12/2026: mỗi bài nằm trong div[data-virtualized]; nút có data-ad-rendering-role
 *  (profile_name, story_message, like_button, comment_button, share_button); nhãn nút có tên tác giả
 *  ("Bày tỏ cảm xúc Thích về bài viết của X", "Bình luận về bài viết của X, 2 bình luận"). */
function docBaiTrongTrang({ chon = 'div[data-virtualized]', donLe = false } = {}) {
  const kq = [];
  // Rút gọn link bài thành dạng ổn định (bỏ __cft__, giữ mã bài) để làm khoá chống trùng.
  const gonLink = (h) => {
    try {
      const u = new URL(h);
      for (const k of ['story_fbid', 'fbid', 'v']) if (u.searchParams.get(k)) return `${u.origin}${u.pathname}?${k}=${u.searchParams.get(k)}`;
      return u.origin + u.pathname;
    } catch { return h; }
  };
  const soTu = (t) => {
    if (!t) return null;
    const m = t.replace(/\s/g, '').match(/([\d.,]+)(k|K|N|tr)?/);
    if (!m) return null;
    let n = parseFloat(m[1].replace(',', '.'));
    if (/k|K|N/.test(m[2] || '')) n *= 1000;
    if (/tr/.test(m[2] || '')) n *= 1e6;
    return Math.round(n);
  };
  const nhan = (el, re) => [...el.querySelectorAll('[aria-label]')].map((x) => x.getAttribute('aria-label')).find((l) => re.test(l)) || '';
  for (const el of document.querySelectorAll(chon)) {
    if (el.offsetHeight < 150) continue;
    if (!donLe && !el.querySelector('[data-ad-rendering-role="profile_name"]')) continue;
    const nutThich = el.querySelector('[data-ad-rendering-role="like_button"]')?.closest('[role="button"]');
    const nhanThich = nutThich?.getAttribute('aria-label') || '';
    const nhanBL = nhan(el, /^Bình luận về bài viết của /);
    const nhanHanhDong = nhan(el, /^Hành động đối với bài viết này của /);
    const tacGia =
      (nhanBL.match(/^Bình luận về bài viết của (.+?)(, [\d.,]+\s*\S* bình luận)?$/) || [])[1] ||
      nhanHanhDong.replace('Hành động đối với bài viết này của ', '') ||
      (el.querySelector('[data-ad-rendering-role="profile_name"]')?.innerText || '').split('\n')[0].trim();
    const tenDau = (el.querySelector('[data-ad-rendering-role="profile_name"]')?.innerText || '').split('\n')[0].replace(/ đã (thêm|cập nhật|chia sẻ).*$/, '').trim();
    const chu = el.innerText || '';
    const quangCao =
      !nhanHanhDong ||
      /Được tài trợ|Sponsored/.test(chu.slice(0, 500)) ||
      !!el.querySelector('a[href*="/ads/about"], [data-ad-rendering-role="cta"]');
    const msg = el.querySelector('[data-ad-rendering-role="story_message"]') || el.querySelector('[data-ad-preview="message"]');
    let noiDung = msg?.innerText?.trim() || '';
    if (!noiDung) {
      const tieuDe = el.querySelector('[data-ad-rendering-role="title"]')?.innerText || '';
      const moTa = el.querySelector('[data-ad-rendering-role="description"]')?.innerText || '';
      noiDung = [tieuDe, moTa].filter(Boolean).join(' — ');
    }
    const reLink = /\/posts\/|\/permalink|story_fbid=|\/videos\/|\/reel\/|fbid=|\/share\/p\//;
    const aBai = [...el.querySelectorAll('a[href]')].filter((a) => reLink.test(a.href) && !/comment_id=/.test(a.href));
    const link = aBai[0]?.href;
    // Giờ đăng: giao diện 12/2026 để trong nhãn ẩn của link (aria-labelledby → "11 phút, 11 phút trước …").
    const ungVienGio = [
      ...[...el.querySelectorAll('a[aria-labelledby]')].map((a) => (document.getElementById(a.getAttribute('aria-labelledby'))?.innerText || '').split(/[,\n]/)[0].trim()),
      ...aBai.map((a) => (a.innerText || '').trim()).filter((t) => t && t.length < 40),
    ].filter(Boolean);
    const tongCX = [...el.querySelectorAll('[aria-label]')]
      .map((x) => x.getAttribute('aria-label').match(/^(Thích|Yêu thích|Thương thương|Haha|Wow|Buồn|Phẫn nộ): ([\d.,]+)/))
      .filter(Boolean)
      .reduce((s, m) => s + (soTu(m[2]) || 0), 0);
    if (!el.dataset.xk) el.dataset.xk = 'xk' + Math.random().toString(36).slice(2, 9);
    kq.push({
      id: el.dataset.xk,
      tacGia: tacGia.trim(),
      laNhom: !!tenDau && !tenDau.startsWith(tacGia.trim()),
      nhom: tenDau && !tenDau.startsWith(tacGia.trim()) ? tenDau : null,
      noiDung: noiDung.slice(0, 1500),
      link: link ? gonLink(link) : null,
      coMedia: !!el.querySelector('img[src*="scontent"], video'),
      quangCao,
      coNutThich: /^Bày tỏ cảm xúc Thích về bài viết/.test(nhanThich),
      daThaCamXuc: !!nhanThich && !/^Bày tỏ cảm xúc Thích về bài viết/.test(nhanThich),
      nhanThich,
      soCamXuc: tongCX || null,
      ungVienGio,
      soBinhLuan: soTu((nhanBL.match(/, ([\d.,]+\s*\S*) bình luận$/) || [])[1]) ?? 0,
    });
  }
  return kq;
}

/** Khoá chống trùng: link bài nếu có, không thì tác giả + đầu nội dung. */
export function khoaBai(b) {
  if (b.link) return b.link;
  return `${b.tacGia}|${(b.noiDung || '').replace(/\s+/g, ' ').slice(0, 120)}`;
}

/** url = null: đọc ngay trang đang mở (không tải lại). Mỗi bài có thêm tuoiNgay (null nếu không đọc được giờ). */
export async function luotBangTin(page, { cuon = 10, url = 'https://www.facebook.com/' } = {}) {
  if (url) {
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await nguNgauNhien(3000, 6000);
  }
  const chan = await kiemBiChan(page);
  if (chan) throw new Error(`BI_CHAN ${chan}`);
  const theoId = new Map();
  for (let i = 0; i < cuon; i++) {
    await cuonChuot(page, ngauNhien(2, 5));
    await nguNgauNhien(1200, 3500); // dừng đọc
    for (const b of await page.evaluate(docBaiTrongTrang)) theoId.set(b.id, { ...b, thuTu: theoId.get(b.id)?.thuTu ?? theoId.size });
  }
  const now = new Date();
  return [...theoId.values()].map(({ ungVienGio, ...b }) => ({ ...b, ...chonNhanGio(ungVienGio, now) }));
}

/** Chạy trong trình duyệt, trang một bài không có div[data-virtualized] (permalink, trình xem ảnh /photo/?fbid=):
 *  leo từ nút Thích đầu tiên lên khối chứa tên tác giả, hoặc khung bên của trình xem ảnh (role=complementary),
 *  đánh dấu data-xk-don để docBaiTrongTrang đọc được. */
function danhDauBaiDon() {
  const nut = document.querySelector('[data-ad-rendering-role="like_button"]');
  let el = nut;
  while (el && el !== document.body) {
    if (el.offsetHeight >= 150 && (el.querySelector('[data-ad-rendering-role="profile_name"]') || el.getAttribute('role') === 'complementary')) break;
    el = el.parentElement;
  }
  if (!el || el === document.body) return false;
  el.setAttribute('data-xk-don', '1');
  return true;
}

/** Rút gọn link bài như trong trình duyệt (bỏ __cft__, #…; giữ story_fbid / fbid / v). */
export function gonLinkBai(h) {
  try {
    const u = new URL(h);
    for (const k of ['story_fbid', 'fbid', 'v']) if (u.searchParams.get(k)) return `${u.origin}${u.pathname}?${k}=${u.searchParams.get(k)}`;
    return u.origin + u.pathname;
  } catch {
    return h;
  }
}

const RE_LINK_BAI = /\/posts\/|\/permalink|story_fbid=|\/videos\/|\/reel\/|fbid=|\/share\/p\//;

/** href của một thẻ a → link bài đã rút gọn, hoặc null nếu không phải link bài (href "#", trang cá nhân, link bình luận). */
export function linkTuHref(h) {
  if (!h || !RE_LINK_BAI.test(h) || /comment_id=/.test(h)) return null;
  try {
    new URL(h);
  } catch {
    return null;
  }
  return gonLinkBai(h);
}

/** Lấy link bài đang có trên trang (bài data-xk=id). Facebook để href của mốc giờ là "#" cho tới khi chuột rê tới,
 *  nên bài đọc lúc lướt thường chưa có link: rê chuột qua mốc giờ (như người xem giờ đăng) rồi đọc lại.
 *  Không bấm gì. Không thấy → null; không bao giờ ném lỗi. */
export async function layLinkBai(page, id) {
  try {
    const bai = page.locator(`[data-xk="${id}"]`).first();
    if ((await bai.count()) === 0) return null;
    const doc = async () => (await bai.evaluate((el) => [...el.querySelectorAll('a[href]')].map((a) => a.href)).catch(() => [])).map(linkTuHref).find(Boolean) || null;
    let l = await doc();
    if (l) return l;
    const moc = bai.locator('a[aria-labelledby]');
    const n = Math.min(await moc.count().catch(() => 0), 3);
    for (let i = 0; i < n && !l; i++) {
      const a = moc.nth(i);
      await a.scrollIntoViewIfNeeded().catch(() => {});
      if (!(await a.isVisible().catch(() => false))) continue;
      if (!(await diChuotToi(page, a))) continue;
      await ngu(ngauNhien(500, 1000));
      l = await doc();
    }
    await page.mouse.move(ngauNhien(10, 40), ngauNhien(300, 500), { steps: 8 }).catch(() => {}); // rời chuột, khung giờ tự tắt
    return l;
  } catch {
    return null;
  }
}

// ---- Xem video trước khi tương tác ----
const XEM_HET_DUOI = 180; // giây: video ngắn hơn hoặc bằng thì xem hết
const DOAN_XEM = [15, 40]; // giây: video dài hơn / không rõ độ dài thì xem một đoạn

/** Số giây sẽ xem: video ≤ 3 phút → phần còn lại tới hết; dài hơn hoặc không rõ độ dài → một đoạn ngẫu nhiên 15–40 giây. */
export function thoiGianXem(thoiLuong, daChay = 0) {
  if (Number.isFinite(thoiLuong) && thoiLuong > 0 && thoiLuong <= XEM_HET_DUOI) return Math.max(0, Math.round(thoiLuong - (daChay || 0)));
  return ngauNhien(DOAN_XEM[0], DOAN_XEM[1]);
}

const mmss = (g) => `${Math.floor(g / 60)}:${String(Math.round(g) % 60).padStart(2, '0')}`;

/** Một dòng nhật ký cho kết quả xemVideo. */
export function moTaXemVideo({ thoiLuong, giay, het, phat }) {
  const dai = Number.isFinite(thoiLuong) && thoiLuong > 0 ? mmss(thoiLuong) : null;
  if (!phat) return `video ${dai ?? ''}${dai ? ' ' : ''}không tự phát — bỏ qua xem`;
  return `xem video ${mmss(het && dai ? thoiLuong : giay)}${dai ? `/${dai}` : ''} (${het ? 'hết' : 'một đoạn'})`;
}

/** Bài có video: đưa video vào giữa màn hình, để Facebook tự phát (không bấm, không bật tiếng) và ở lại xem
 *  theo thoiGianXem. Chỉ đọc trạng thái video (độ dài, đang ở giây nào) để biết khi nào xong.
 *  Video lặp lại (reel) hoặc kết thúc → coi là đã xem hết. Không tự phát / đứng hình ~10 giây → thôi xem.
 *  Không có video → null. Không bao giờ ném lỗi. */
export async function xemVideo(page, id, { khoa } = {}) {
  try {
    const bai = await dungBai(page, id, khoa);
    if (!bai) return null;
    const v = bai.locator('video').first();
    if ((await v.count()) === 0) return null;
    await v.scrollIntoViewIfNeeded().catch(() => {});
    const doc = () => v.evaluate((e) => ({ d: e.duration, t: e.currentTime, chay: !e.paused && !e.ended, ket: e.ended })).catch(() => null);
    let s = await doc();
    for (let i = 0; i < 12 && s && !(Number.isFinite(s.d) && s.d > 0); i++) {
      await ngu(500);
      s = await doc();
    }
    if (!s) return null;
    const thoiLuong = Number.isFinite(s.d) && s.d > 0 ? s.d : null;
    const muc = thoiGianXem(thoiLuong, s.t);
    const bd = Date.now();
    let truoc = s.t;
    let dungYen = 0;
    let phat = s.chay;
    let het = false;
    while ((Date.now() - bd) / 1000 < muc) {
      await ngu(Math.min(2000, Math.max(200, muc * 1000 - (Date.now() - bd))));
      const n = await doc();
      if (!n) break;
      if (n.ket || n.t < truoc - 1) { het = true; break; } // hết, hoặc reel quay lại từ đầu
      if (n.t > truoc + 0.2) { phat = true; dungYen = 0; } else if ((dungYen += 2) >= 10) break;
      truoc = n.t;
    }
    const giay = Math.round((Date.now() - bd) / 1000);
    if (!het && thoiLuong && thoiLuong <= XEM_HET_DUOI && phat && dungYen < 10 && giay >= muc - 1) het = true;
    return { thoiLuong, giay, het, phat };
  } catch {
    return null;
  }
}

/** Chọn bài vừa mở theo link: link bài mở thành hộp thoại phủ lên bảng tin (bảng tin phía sau có thể có bài chia sẻ
 *  lại cùng link), nên ưu tiên bài trong hộp thoại; không có thì bài trùng link; còn đúng một bài thì lấy; mơ hồ → null. */
export function chonBaiMoRa(trongHop, tatCa, url) {
  const dich = gonLinkBai(url);
  if (trongHop.length) return trongHop.find((b) => b.link === dich) || trongHop[0];
  return tatCa.find((b) => b.link === dich) || (tatCa.length === 1 ? tatCa[0] : null);
}

/** Mở một bài theo link (dùng cho MCP). Trả thông tin bài (có id data-xk để thaCamXuc / binhLuan dùng), hoặc ném lỗi. */
export async function moBai(page, url) {
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await nguNgauNhien(3000, 6000);
  const chan = await kiemBiChan(page);
  if (chan) throw new Error(`BI_CHAN ${chan}`);
  await cuonChuot(page, 1);
  await nguNgauNhien(800, 1600);
  const trongHop = await page.evaluate(docBaiTrongTrang, { chon: '[role="dialog"] div[data-virtualized]' });
  const tatCa = trongHop.length ? trongHop : await page.evaluate(docBaiTrongTrang);
  let b = chonBaiMoRa(trongHop, tatCa, url);
  if (!b && !tatCa.length && (await page.evaluate(danhDauBaiDon))) {
    b = (await page.evaluate(docBaiTrongTrang, { chon: '[data-xk-don]', donLe: true }))[0] || null; // trình xem ảnh
  }
  if (!b) throw new Error('không đọc được bài ở link này (bài bị xoá, riêng tư, không phải link bài, hoặc trang có nhiều bài mà không bài nào trùng link)');
  const { ungVienGio, ...ra } = b;
  return { ...ra, ...chonNhanGio(ungVienGio, new Date()), link: ra.link || gonLinkBai(url) };
}

/** Lọc bài có thể đưa cho AI chấm. */
export function locBai(bai, daXuLy) {
  const thay = new Set();
  return bai.filter((b) => {
    if (b.quangCao || !b.coNutThich || b.daThaCamXuc) return false;
    if (!b.tacGia || (!b.noiDung && !b.coMedia)) return false;
    const k = khoaBai(b);
    if (thay.has(k) || daXuLy(k)) return false;
    thay.add(k);
    return true;
  });
}

/** Tập id (data-xk) trong ids còn trên trang; null nếu không đọc được (để bên gọi giữ nguyên danh sách). */
export async function conTrenTrang(page, ids) {
  try {
    const co = await page.evaluate((ds) => ds.filter((id) => document.querySelector(`[data-xk="${id}"]`)), ids);
    return new Set(co);
  } catch {
    return null;
  }
}

/** Cuộn chuột ngược về đầu bảng tin (không tải lại trang, để giữ nguyên các bài đã chấm). */
export async function veDauBangTin(page) {
  for (let i = 0; i < 80; i++) {
    if ((await page.evaluate(() => window.scrollY)) < 300) break;
    await page.mouse.wheel(0, -ngauNhien(900, 1400));
    await ngu(ngauNhien(120, 300));
  }
  await nguNgauNhien(800, 1500);
}

/** Đưa bài vào giữa màn hình. Facebook gỡ các bài ở xa khỏi DOM (data-virtualized) và gắn lại khi
 *  cuộn tới, nên bài được xử lý theo thứ tự trên bảng tin: từ chỗ đang đứng cuộn dần xuống, mỗi bước
 *  đọc lại và nhận ra bài theo khoá (link, hoặc tác giả + đầu nội dung). */
export async function dungBai(page, id, khoa) {
  for (let lan = 0; lan < 60; lan++) {
    const bai = page.locator(`[data-xk="${id}"]`);
    if ((await bai.count()) > 0) {
      await bai.scrollIntoViewIfNeeded();
      await nguNgauNhien(800, 2000);
      return bai;
    }
    if (!khoa) return null;
    const lai = (await page.evaluate(docBaiTrongTrang)).find((x) => khoaBai(x) === khoa);
    if (lai) {
      id = lai.id;
      continue;
    }
    await page.mouse.wheel(0, ngauNhien(500, 800));
    await ngu(ngauNhien(500, 1000));
  }
  return null;
}

const NUT_THICH = '[role="button"][aria-label^="Bày tỏ cảm xúc Thích về bài viết"]';
const nhanNutThich = (bai) =>
  bai
    .locator('[data-ad-rendering-role="like_button"]')
    .first()
    .evaluate((e) => e.closest('[role="button"]')?.getAttribute('aria-label') || '')
    .catch(() => '');

/** Thả cảm xúc cho bài. thu=true: chỉ rê chuột mở thanh cảm xúc để kiểm, không bấm.
 *  Trả về cảm xúc đã thả ('đã có' nếu bài đã có cảm xúc của Trang), hoặc ném lỗi. */
export async function thaCamXuc(page, id, camXuc = 'Thích', { thu = false, khoa } = {}) {
  const bai = await dungBai(page, id, khoa);
  if (!bai) throw await loiMatBai(page, khoa);
  const nut = bai.locator(NUT_THICH).first();
  if ((await nut.count()) === 0) return 'đã có';
  await diChuotToi(page, nut);
  if (camXuc === 'Thích' && !thu) {
    await nguNgauNhien(400, 1200);
    await nut.click();
  } else {
    await nut.hover();
    await nguNgauNhien(1800, 2600);
    const chon = page.locator(`[role="button"][aria-label="${camXuc}"]`).last();
    const thay = (await chon.count()) > 0 && (await chon.isVisible().catch(() => false));
    if (thu) {
      await page.mouse.move(20, 400, { steps: 10 }); // rời chuột, thanh cảm xúc tự đóng
      return thay ? `thử: thấy nút ${camXuc}` : `thử: KHÔNG thấy nút ${camXuc}`;
    }
    if (!thay) {
      await nut.click(); // thanh cảm xúc không hiện → dùng Thích
      camXuc = 'Thích';
    } else {
      await diChuotToi(page, chon);
      await nguNgauNhien(200, 600);
      await chon.click();
    }
  }
  await nguNgauNhien(1500, 2500);
  const nhan = await nhanNutThich(bai);
  if (!nhan || /^Bày tỏ cảm xúc Thích về bài viết/.test(nhan)) throw new Error(`thả cảm xúc chưa ăn (nút: "${nhan}")`);
  return camXuc;
}

/** Tìm ô soạn bình luận đang mở (trong hộp thoại hoặc ngay trong bài) có ghi "dưới tên …". */
async function timOSoan(page, bai, { chiHopThoai = false } = {}) {
  const loc = '[contenteditable="true"][role="textbox"]';
  const hopThoai = page.locator('[role="dialog"]').last();
  for (const vung of chiHopThoai ? [hopThoai] : [hopThoai, bai]) {
    const o = vung.locator(loc);
    const n = await o.count().catch(() => 0);
    for (let i = n - 1; i >= 0; i--) {
      const x = o.nth(i);
      if (!(await x.isVisible().catch(() => false))) continue;
      const nhan = ((await x.getAttribute('aria-label')) || '') + ' ' + ((await x.getAttribute('aria-placeholder')) || '');
      const giu = await x.evaluate((e) => e.closest('form')?.innerText || '').catch(() => '');
      return { o: x, nhan: (nhan + ' ' + giu).trim() };
    }
  }
  return null;
}

/** Chờ ô soạn bình luận hiện sau khi bấm nút Bình luận (hộp thoại bài trên trang cá nhân có khi tải chậm).
 *  Nếu đã mở thêm hộp thoại (so với hopThoaiTruoc) thì chỉ tìm trong hộp thoại đó — ô của bài nằm phía sau
 *  bị hộp thoại che, bấm vào sẽ treo. Hết `lau` ms vẫn không thấy → null. */
export async function choOSoan(page, bai, hopThoaiTruoc = 0, { lau = 10000, buoc = 500, ngu: cho = ngu, gio = Date.now } = {}) {
  const het = gio() + lau;
  for (;;) {
    const moi = (await page.locator('[role="dialog"]').count().catch(() => 0)) > hopThoaiTruoc;
    const s = await timOSoan(page, bai, { chiHopThoai: moi });
    if (s || gio() >= het) return s;
    await cho(buoc);
  }
}

/** Mở ô bình luận của bài để đọc nhãn "Bình luận dưới tên …", rồi đóng (Escape). Không gõ chữ nào.
 *  Trả '' nếu bài không có nút Bình luận hoặc không mở được ô soạn. */
export async function docNhanOSoan(page, id, { khoa } = {}) {
  const bai = await dungBai(page, id, khoa);
  if (!bai) throw await loiMatBai(page, khoa); // như binhLuan / thaCamXuc: có dấu vết, dừng lượt sớm nếu là bài đầu
  const nutBL = bai.locator('[role="button"][aria-label^="Bình luận về bài viết"], [data-ad-rendering-role="comment_button"]').first();
  if ((await nutBL.count()) === 0) return '';
  const hopThoaiTruoc = await page.locator('[role="dialog"]').count();
  await diChuotToi(page, nutBL);
  await nguNgauNhien(500, 1200);
  await nutBL.click();
  await nguNgauNhien(2000, 3500);
  const s = await choOSoan(page, bai, hopThoaiTruoc);
  await page.keyboard.press('Escape');
  await ngu(ngauNhien(800, 1500));
  if ((await page.locator('[role="dialog"]').count()) > hopThoaiTruoc) {
    await page.keyboard.press('Escape');
    await ngu(ngauNhien(600, 1200));
  }
  return s?.nhan || '';
}

/** Bình luận dưới tên Trang. Kiểm đúng danh nghĩa Trang trước khi gõ, kiểm chữ trước khi Enter. */
/** Nhãn ô bình luận có tên Trang không. So ở dạng NFC: Facebook có lúc trả tên dạng tổ hợp (chữ + dấu rời). */
/** Lỗi "bài không còn trên bảng tin", kèm tên tệp dấu vết (ảnh + trạng thái trang) để điều tra. */
async function loiMatBai(page, khoa) {
  const dv = await ghiDauVet(page, 'bài không còn trên bảng tin', { them: { khoa: khoa ?? null } });
  return new Error(`bài không còn trên bảng tin${dv ? ` (dấu vết: ${dv})` : ''}`);
}

export function coTenTrang(nhan, tenTrang) {
  const ten = String(tenTrang || '').normalize('NFC').trim();
  return !!ten && String(nhan || '').normalize('NFC').includes(ten);
}

export async function binhLuan(page, id, cau, tenTrang, { thu = false, khoa } = {}) {
  const bai = await dungBai(page, id, khoa);
  if (!bai) throw await loiMatBai(page, khoa);
  const nutBL = bai.locator('[role="button"][aria-label^="Bình luận về bài viết"], [data-ad-rendering-role="comment_button"]').first();
  if ((await nutBL.count()) === 0) throw new Error('không thấy nút Bình luận');
  const hopThoaiTruoc = await page.locator('[role="dialog"]').count();
  await diChuotToi(page, nutBL);
  await nguNgauNhien(500, 1400);
  await nutBL.click();
  await nguNgauNhien(2000, 3500);

  const s = await choOSoan(page, bai, hopThoaiTruoc);
  if (!s) throw new Error('không mở được ô bình luận');
  if (!coTenTrang(s.nhan, tenTrang)) {
    await page.keyboard.press('Escape');
    throw new Error(`SAI_DANH_TINH ô bình luận ghi "${s.nhan.slice(0, 80)}", không phải "${tenTrang}"`);
  }
  await s.o.click();
  await nguNgauNhien(600, 1500);
  await goChu(page, cau);
  await nguNgauNhien(800, 1800);
  const daGo = (await s.o.innerText()).replace(/\s+/g, ' ').trim();
  if (daGo !== cau.replace(/\s+/g, ' ').trim()) {
    await page.keyboard.press('Meta+A');
    await page.keyboard.press('Delete');
    await page.keyboard.press('Escape');
    throw new Error(`chữ trong ô không khớp: "${daGo.slice(0, 80)}"`);
  }
  if (thu) {
    await page.keyboard.press('Meta+A');
    await page.keyboard.press('Delete');
    await page.keyboard.press('Escape');
    return 'thu';
  }
  await page.keyboard.press('Enter');
  await nguNgauNhien(3000, 5000);
  const chan = await kiemBiChan(page);
  if (chan) throw new Error(`BI_CHAN ${chan}`);
  const conChu = (await s.o.innerText().catch(() => '')).trim();
  if (conChu) throw new Error('ô bình luận vẫn còn chữ — có thể chưa đăng');
  await nguNgauNhien(1000, 2500);
  // đóng hộp thoại bài (nếu có) để quay về bảng tin
  if ((await page.locator('[role="dialog"]').count()) > 0) {
    await page.keyboard.press('Escape');
    await ngu(ngauNhien(800, 1600));
  }
  return 'ok';
}
