// Đọc người bình luận dưới một bài (bài của Trang hoặc bài trong nhóm).
// page.evaluate chỉ để ĐỌC; mọi bấm (mở bình luận, "Xem thêm bình luận") đi qua chuột thật.
import { diChuotToi } from './trinh-duyet.mjs';
import { ngu, ngauNhien, nguNgauNhien } from './chung.mjs';

const NGAY = 86400_000;
const LECH_VN = 7 * 3600_000;
const ngayVN = (d) => Math.floor((d.getTime() + LECH_VN) / NGAY);

/** Nhãn thời gian của Facebook → số ngày tuổi (theo giờ VN). Không hiểu → null. */
export function tuoiTuNhan(nhan, now = new Date()) {
  const s = String(nhan || '').trim().toLowerCase().replace(/\s+trước$/, '');
  if (!s) return null;
  if (/^vừa xong$|^just now$/.test(s)) return 0;
  if (/^hôm qua\b|^yesterday\b/.test(s)) return 1;
  let m = s.match(/^(\d+)\s*(phút|giờ|ngày|tuần|tháng|năm|p|h|m|d|w|y)$/);
  if (m) {
    const n = Number(m[1]);
    const donVi = { phút: 0, p: 0, m: 0, giờ: 0, h: 0, ngày: 1, d: 1, tuần: 7, w: 7, tháng: 30, năm: 365, y: 365 }[m[2]];
    return n * donVi;
  }
  m = s.match(/^(\d{1,2})\s*tháng\s*(\d{1,2})(?:,?\s*(\d{4}))?/);
  if (m) {
    const hom = ngayVN(now);
    const namNay = new Date(now.getTime() + LECH_VN).getUTCFullYear();
    let nam = m[3] ? Number(m[3]) : namNay;
    let ngay = Math.floor(Date.UTC(nam, Number(m[2]) - 1, Number(m[1])) / NGAY);
    if (!m[3] && ngay > hom) ngay = Math.floor(Date.UTC(nam - 1, Number(m[2]) - 1, Number(m[1])) / NGAY);
    return Math.max(0, hom - ngay);
  }
  return null;
}

/** Nhãn aria của một bình luận cấp 1 → {ten, nhanGio}; không phải bình luận cấp 1 có giờ → null.
 *  Giao diện 12/2026: "Bình luận dưới tên <Tên> vào <15 giờ> trước"; phản hồi cấp 2 bắt đầu bằng "Phản hồi". */
export function tachNhanBinhLuan(nhan) {
  const m = String(nhan || '').match(
    /^Bình luận (?:dưới tên|của|bởi) (.+?)(?: vào)? (\d+\s*(?:phút|giờ|ngày|tuần|tháng|năm)|vừa xong|hôm qua|\d{1,2} tháng \d{1,2}(?:,? \d{4})?(?: lúc \d{1,2}:\d{2})?)(?: trước)?$/i,
  );
  return m ? { ten: m[1].trim(), nhanGio: m[2].trim() } : null;
}

/** Chạy trong trình duyệt: các bình luận trong vùng → {nhan, ten, link, noiDung}. Chỉ đọc. */
function docTrongVung(vung) {
  const kq = [];
  for (const el of vung.querySelectorAll('[role="article"][aria-label]')) {
    const nhan = el.getAttribute('aria-label') || '';
    if (!/^Bình luận /.test(nhan)) continue;
    const aTen = [...el.querySelectorAll('a[href]')].find((a) => (a.innerText || '').trim() && nhan.includes((a.innerText || '').trim().split('\n')[0]));
    const vungChu = el.querySelector('div[dir="auto"][style*="text-align"]') || [...el.querySelectorAll('div[dir="auto"]')].pop();
    kq.push({ nhan, ten: (aTen?.innerText || '').trim().split('\n')[0], link: aTen?.href || '', noiDung: (vungChu?.innerText || '').trim().slice(0, 300) });
  }
  return kq;
}

/**
 * Đọc người bình luận. baiLocator: locator của bài trên trang (sẽ bấm nút Bình luận để mở);
 * null: đọc ngay hộp thoại bài đang mở. Bấm "Xem thêm bình luận" tối đa 3 lần. Đóng hộp thoại khi xong.
 */
export async function docNguoiBinhLuan(page, baiLocator, { now = new Date() } = {}) {
  const hopThoaiTruoc = await page.locator('[role="dialog"]').count();
  if (baiLocator) {
    const nut = baiLocator.locator('[role="button"][aria-label^="Bình luận về bài viết"], [data-ad-rendering-role="comment_button"]').first();
    if ((await nut.count()) === 0) return [];
    await baiLocator.scrollIntoViewIfNeeded().catch(() => {});
    await diChuotToi(page, nut);
    await nguNgauNhien(500, 1200);
    await nut.click();
    await nguNgauNhien(2500, 4000);
  }
  const moHopThoai = (await page.locator('[role="dialog"]').count()) > hopThoaiTruoc || !baiLocator;
  const vung = moHopThoai ? page.locator('[role="dialog"]').last() : baiLocator;
  if (moHopThoai) {
    const hop = await vung.boundingBox().catch(() => null);
    if (hop) await page.mouse.move(hop.x + hop.width / 2, hop.y + hop.height * 0.6, { steps: ngauNhien(6, 14) });
    for (let i = 0; i < 3; i++) {
      await page.mouse.wheel(0, ngauNhien(400, 700));
      await ngu(ngauNhien(700, 1400));
    }
  }
  for (let lan = 0; lan < 3; lan++) {
    const them = vung.getByRole('button', { name: /^(Xem thêm bình luận|Xem các bình luận trước|View more comments)/ }).first();
    if ((await them.count()) === 0 || !(await them.isVisible().catch(() => false))) break;
    await diChuotToi(page, them);
    await nguNgauNhien(300, 900);
    await them.click().catch(() => {});
    await ngu(ngauNhien(1500, 2800));
  }
  const tho = await vung.evaluate(docTrongVung).catch(() => []);
  const kq = [];
  for (const x of tho) {
    const t = tachNhanBinhLuan(x.nhan);
    if (!t || !x.link) continue;
    kq.push({ ten: x.ten || t.ten, link: x.link, noiDung: x.noiDung, tuoiNgay: tuoiTuNhan(t.nhanGio, now) });
  }
  if (moHopThoai && baiLocator) {
    await page.keyboard.press('Escape');
    await ngu(ngauNhien(800, 1500));
  }
  return kq;
}
