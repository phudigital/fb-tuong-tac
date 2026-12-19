// Theo dõi lại người đã theo dõi Trang.
// Danh sách người theo dõi đọc từ trang "<link Trang>/followers" (Trang xem được danh sách của chính mình, mới nhất trước),
// mỗi ngày một lần, lưu ở DATA/theo-doi/<ma>.json. Bấm "Theo dõi" đi qua chuột thật; page.evaluate chỉ để ĐỌC.
import fs from 'node:fs';
import path from 'node:path';
import { DATA, ngu, ngauNhien, ngayVN, nguNgauNhien } from './chung.mjs';
import { cuonChuot, diChuotToi, kiemBiChan } from './trinh-duyet.mjs';
import { chuanHoaNguoi, docSo } from './so-ghi.mjs';

const THU_MUC = path.join(DATA, 'theo-doi');
const NUT_THEO_DOI = '[role="button"][aria-label="Theo dõi"]'; // nút ở đầu trang cá nhân (nút trong bài có tên người kèm theo)
const NUT_DANG_THEO_DOI = '[role="button"][aria-label="Đang theo dõi"]';
const CHO_THU_LAI = 14; // ngày: trang không có nút Theo dõi thì 14 ngày sau mới thử lại
const tepCho = (ma) => path.join(THU_MUC, `${ma}-cho.json`);
const docCho = (ma) => {
  try {
    return JSON.parse(fs.readFileSync(tepCho(ma), 'utf8')) || {};
  } catch {
    return {};
  }
};
/** Ghi nhớ người không theo dõi lại được (không có nút / bấm không ăn) để không mở lại trong 14 ngày. */
export function ghiChoTheoDoi(ma, khoa, now = new Date()) {
  const cho = docCho(ma);
  for (const k of khoa.filter(Boolean)) cho[k] = now.toISOString();
  fs.mkdirSync(THU_MUC, { recursive: true });
  fs.writeFileSync(tepCho(ma), JSON.stringify(cho));
}
const DAU_TRANG_Y = 1000; // px: nút nằm trong phần đầu trang cá nhân

const laLinkNguoiDon = (u) => /^https:\/\/www\.facebook\.com\/(profile\.php\?id=\d+|[A-Za-z0-9.]+)$/.test(u);

/** Đọc link những người theo dõi Trang (cuộn `cuon` lần, mỗi lần ~35 người). */
export async function docNguoiTheoDoi(page, trang, { cuon = 25 } = {}) {
  const goc = String(trang.url || '').replace(/\/+$/, '');
  await page.goto(`${goc}/followers`, { waitUntil: 'domcontentloaded' });
  await ngu(ngauNhien(4000, 6000));
  const thay = new Set();
  for (let i = 0; i < cuon; i++) {
    const ds = await page.evaluate(() => [...document.querySelectorAll('div[role="main"] a[href]')].map((a) => a.href)).catch(() => []);
    for (const h of ds) {
      const l = chuanHoaNguoi(h);
      if (l && laLinkNguoiDon(l)) thay.add(l);
    }
    await cuonChuot(page, ngauNhien(4, 7));
    await ngu(ngauNhien(800, 1800));
  }
  return [...thay];
}

/** Tập link người theo dõi Trang hôm nay (đọc một lần mỗi ngày). Không đọc được → null (bỏ phần theo dõi lại). */
export async function dsTheoDoiTrang(phien, { cc = {}, now = new Date() } = {}) {
  const { trang } = phien;
  const doc = cc.docNguoiTheoDoi || docNguoiTheoDoi;
  const tep = path.join(THU_MUC, `${trang.ma}.json`);
  const ngay = ngayVN(now);
  const chinh = chuanHoaNguoi(trang.url || '');
  const tap = (ds) => new Set(ds.map((x) => chuanHoaNguoi(x)).filter((x) => x && x !== chinh));
  try {
    const cu = JSON.parse(fs.readFileSync(tep, 'utf8'));
    if (cu?.ngay === ngay && Array.isArray(cu.ds)) return tap(cu.ds);
  } catch {}
  try {
    const ds = [...tap(await doc(phien.page, trang))];
    fs.mkdirSync(THU_MUC, { recursive: true });
    fs.writeFileSync(tep, JSON.stringify({ ngay, ds }));
    phien.ghi(`đọc danh sách người theo dõi Trang: ${ds.length} người`);
    return new Set(ds);
  } catch (e) {
    phien.ghi(`không đọc được danh sách người theo dõi Trang (${e.message}) — lượt này không theo dõi lại ai`);
    return null;
  }
}

/** Đang ở trang cá nhân: bấm "Theo dõi" ở đầu trang. Trả 'theo-doi' | 'da-theo-doi' | 'khong-co-nut' | 'khong-ro'. */
export async function theoDoiNguoi(page) {
  await page.keyboard.press('Home').catch(() => {});
  await ngu(ngauNhien(1500, 3000));
  const dauTrang = async (sel) => {
    const l = page.locator(sel).first();
    if ((await l.count()) === 0) return null;
    const b = await l.boundingBox().catch(() => null);
    return b && b.y + (await page.evaluate(() => window.scrollY)) < DAU_TRANG_Y ? l : null;
  };
  const nut = await dauTrang(NUT_THEO_DOI);
  if (!nut) return (await dauTrang(NUT_DANG_THEO_DOI)) ? 'da-theo-doi' : 'khong-co-nut';
  if (!(await diChuotToi(page, nut))) return 'khong-co-nut';
  await ngu(ngauNhien(400, 900));
  await nut.click();
  await ngu(ngauNhien(2000, 3500));
  if (await dauTrang(NUT_DANG_THEO_DOI)) return 'theo-doi';
  return (await dauTrang(NUT_THEO_DOI)) ? 'khong-ro' : 'theo-doi';
}

/**
 * Theo dõi bù: người đã được ghé từ nguồn này (bình luận bài của Trang) trước khi có tính năng theo dõi lại,
 * đang theo dõi Trang mà sổ chưa có dòng theo_doi → mở trang cá nhân và bấm "Theo dõi". Tối đa nguon.theoDoiBu (3) người mỗi lượt.
 * Đã theo dõi sẵn cũng ghi theo_doi để lần sau khỏi mở lại. Bị chặn thì ném lỗi BI_CHAN như khối ghé.
 */
export async function theoDoiBu(phien, { cc = {}, so = docSo() } = {}) {
  const { trang, nguon, page, thu } = phien;
  const ds = phien.nguoiTheoDoi;
  if (thu || !ds) return 0;
  const toiDa = nguon.theoDoiBu ?? 3;
  const bam = cc.theoDoiNguoi || theoDoiNguoi;
  const kiem = cc.kiemBiChan || kiemBiChan;
  const cho = cc.ngu || nguNgauNhien;
  const cuaTrang = so.filter((d) => d.trang === trang.ma);
  const choThu = docCho(trang.ma);
  const tu = Date.now() - CHO_THU_LAI * 86400_000;
  const dangCho = (k) => choThu[k] && new Date(choThu[k]).getTime() >= tu;
  const vuaXet = phien.daXetTheoDoi || new Set();
  const daTheo = new Set(cuaTrang.filter((d) => d.loai === 'theo_doi').flatMap((d) => [d.khoa, d.khoaKhac]).filter(Boolean));
  const thay = new Set();
  const can = [];
  for (const d of cuaTrang) {
    if (d.loai !== 'ghe' || d.nguon !== nguon.id) continue;
    const khoa = [d.khoa, d.khoaKhac].filter(Boolean);
    if (khoa.some((k) => thay.has(k) || daTheo.has(k) || vuaXet.has(k) || dangCho(k))) continue;
    khoa.forEach((k) => thay.add(k));
    if (khoa.some((k) => ds.has(k))) can.push(d);
  }
  let n = 0;
  for (const d of can.slice(0, toiDa)) {
    await page.goto(d.khoa, { waitUntil: 'domcontentloaded' });
    await cho(4000, 7000);
    const chan = await kiem(page);
    if (chan) throw new Error(`BI_CHAN ${chan}`);
    const kq = await Promise.resolve().then(() => bam(page)).catch((e) => `lỗi: ${e.message}`);
    const ghi = (ghiChu) => phien.ghiSo({ loai: 'theo_doi', khoa: d.khoa, khoaKhac: d.khoaKhac, tacGia: d.tacGia, ghiChu });
    if (kq === 'theo-doi') {
      ghi('người này đang theo dõi Trang (theo dõi bù)');
      phien.ghi(`theo dõi lại ${d.tacGia} (bù cho lần ghé trước)`);
      n++;
    } else if (kq === 'da-theo-doi') {
      ghi('đã theo dõi từ trước');
      phien.ghi(`đã theo dõi ${d.tacGia} từ trước`);
      n++;
    } else {
      ghiChoTheoDoi(trang.ma, [d.khoa, d.khoaKhac]);
      phien.ghi(`không theo dõi lại được ${d.tacGia}: ${kq === 'khong-co-nut' ? 'trang không có nút Theo dõi' : kq === 'khong-ro' ? 'bấm rồi nhưng nút không đổi' : kq} (thử lại sau ${CHO_THU_LAI} ngày)`);
    }
    await cho(8000, 20000);
  }
  if (can.length > toiDa) phien.ghi(`còn ${can.length - toiDa} người đang theo dõi Trang chờ theo dõi lại ở lượt sau`);
  return n;
}
