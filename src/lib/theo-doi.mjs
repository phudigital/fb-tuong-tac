// Theo dõi lại người đã theo dõi Trang.
// Danh sách người theo dõi đọc từ trang "<link Trang>/followers" (Trang xem được danh sách của chính mình, mới nhất trước),
// mỗi ngày một lần, lưu ở DATA/theo-doi/<ma>.json. Bấm "Theo dõi" đi qua chuột thật; page.evaluate chỉ để ĐỌC.
// Người đang theo dõi Trang thì Facebook thường ghi nút là "Theo dõi lại" — tự nhãn đó là bằng chứng, không cần danh sách.
import fs from 'node:fs';
import path from 'node:path';
import { DATA, ngu, ngauNhien, ngayVN, nguNgauNhien } from './chung.mjs';
import { cuonChuot, diChuotToi, kiemBiChan } from './trinh-duyet.mjs';
import { chuanHoaNguoi, docSo } from './so-ghi.mjs';
import { ghiDauVet } from './dau-vet.mjs';

const THU_MUC = path.join(DATA, 'theo-doi');
const NUT_THEO_DOI = '[role="button"][aria-label="Theo dõi"]'; // nút ở đầu trang cá nhân (nút trong bài có tên người kèm theo)
const NUT_THEO_DOI_LAI = '[role="button"][aria-label="Theo dõi lại"]'; // chỉ hiện khi người đó đang theo dõi Trang
const NUT_DANG_THEO_DOI = '[role="button"][aria-label="Đang theo dõi"]';
const CHO_THU_LAI = 14; // ngày: trang không có nút Theo dõi thì 14 ngày sau mới thử lại
const tepCho = (ma) => path.join(THU_MUC, `${ma}-cho.json`);
/** { link: { luc } }. Bỏ dấu kiểu cũ (giá trị là chuỗi): ghi khi bộ máy chưa biết nút "Theo dõi lại" nên báo nhầm "không có nút". */
const docCho = (ma) => {
  try {
    const cho = JSON.parse(fs.readFileSync(tepCho(ma), 'utf8')) || {};
    return Object.fromEntries(Object.entries(cho).filter(([, v]) => v?.luc));
  } catch {
    return {};
  }
};
/** Ghi nhớ người không theo dõi lại được (không có nút / bấm không ăn) để không mở lại trong 14 ngày. */
export function ghiChoTheoDoi(ma, khoa, now = new Date()) {
  const cho = docCho(ma);
  for (const k of khoa.filter(Boolean)) cho[k] = { luc: now.toISOString() };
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

const tepDs = (ma) => path.join(THU_MUC, `${ma}.json`);
const docDaLuu = (ma) => {
  try {
    const x = JSON.parse(fs.readFileSync(tepDs(ma), 'utf8'));
    return Array.isArray(x?.ds) ? x : null;
  } catch {
    return null;
  }
};

/** Danh sách đã lưu lần gần nhất (ngày nào cũng được), không mở trang. Chưa có → null. Nguồn nhóm dùng cái này. */
export function dsTheoDoiDaLuu(ma) {
  const x = docDaLuu(ma);
  return x ? new Set(x.ds) : null;
}

const GIU_CU = 3; // ngày: đọc hụt thì giữ danh sách cũ tối đa chừng này

/** Tập link người theo dõi Trang hôm nay (đọc một lần mỗi ngày). Không đọc được → null (chỉ còn dựa vào nhãn nút).
 *  Đọc hụt (trang tải dở, ít hơn nửa lần trước) → dùng cả cũ lẫn mới, không coi là đã đọc hôm nay để lượt sau đọc lại. */
export async function dsTheoDoiTrang(phien, { cc = {}, now = new Date() } = {}) {
  const { trang } = phien;
  const doc = cc.docNguoiTheoDoi || docNguoiTheoDoi;
  const ngay = ngayVN(now);
  const chinh = chuanHoaNguoi(trang.url || '');
  const tap = (ds) => new Set(ds.map((x) => chuanHoaNguoi(x)).filter((x) => x && x !== chinh));
  const cu = docDaLuu(trang.ma);
  if (cu?.ngay === ngay) return tap(cu.ds);
  try {
    const ds = [...tap(await doc(phien.page, trang))];
    if (cu && ds.length < cu.ds.length / 2 && new Date(ngay) - new Date(cu.ngay) <= GIU_CU * 86400_000) {
      phien.ghi(`danh sách người theo dõi Trang đọc hụt (${ds.length}, lần trước ${cu.ds.length}) — dùng danh sách cũ, lượt sau đọc lại`);
      return new Set([...tap(cu.ds), ...ds]);
    }
    fs.mkdirSync(THU_MUC, { recursive: true });
    fs.writeFileSync(tepDs(trang.ma), JSON.stringify({ ngay, ds }));
    phien.ghi(`đọc danh sách người theo dõi Trang: ${ds.length} người`);
    return new Set(ds);
  } catch (e) {
    phien.ghi(`không đọc được danh sách người theo dõi Trang (${e.message}) — lượt này chỉ theo dõi lại người có nút "Theo dõi lại"`);
    return null;
  }
}

/**
 * Đang ở trang cá nhân: theo dõi lại bằng nút ở đầu trang.
 * "Theo dõi lại" → bấm (Facebook xác nhận họ đang theo dõi Trang). "Theo dõi" → chỉ bấm khi `biet` (có trong danh sách
 * người theo dõi Trang). Trả 'theo-doi' | 'da-theo-doi' | 'chua-theo-trang' | 'khong-co-nut' | 'khong-ro'.
 */
export async function theoDoiNguoi(page, { biet = false, ngu: cho = ngu } = {}) {
  await page.keyboard.press('Home').catch(() => {});
  await cho(ngauNhien(1500, 3000));
  const dauTrang = async (sel) => {
    const l = page.locator(sel).first();
    if ((await l.count()) === 0) return null;
    const b = await l.boundingBox().catch(() => null);
    return b && b.y + (await page.evaluate(() => window.scrollY)) < DAU_TRANG_Y ? l : null;
  };
  let nut = await dauTrang(NUT_THEO_DOI_LAI);
  if (!nut) {
    nut = await dauTrang(NUT_THEO_DOI);
    if (nut && !biet) return 'chua-theo-trang';
  }
  if (!nut) {
    if (await dauTrang(NUT_DANG_THEO_DOI)) return 'da-theo-doi';
    if (biet) await ghiDauVet(page, 'theo dõi lại: không thấy nút Theo dõi ở đầu trang cá nhân');
    return 'khong-co-nut';
  }
  if (!(await diChuotToi(page, nut))) return 'khong-co-nut';
  await cho(ngauNhien(400, 900));
  await nut.click();
  await cho(ngauNhien(2000, 3500));
  if (await dauTrang(NUT_DANG_THEO_DOI)) return 'theo-doi';
  return (await dauTrang(NUT_THEO_DOI_LAI)) || (await dauTrang(NUT_THEO_DOI)) ? 'khong-ro' : 'theo-doi';
}

/**
 * Theo dõi bù: người Trang đã ghé (từ mọi nguồn), nay đang theo dõi Trang mà sổ chưa có dòng theo_doi → mở trang cá nhân và bấm "Theo dõi". Tối đa nguon.theoDoiBu (3) người mỗi lượt.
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
  const dangCho = (k) => choThu[k] && new Date(choThu[k].luc).getTime() >= tu;
  const vuaXet = phien.daXetTheoDoi || new Set();
  const daTheo = new Set(cuaTrang.filter((d) => d.loai === 'theo_doi').flatMap((d) => [d.khoa, d.khoaKhac]).filter(Boolean));
  const thay = new Set();
  const can = [];
  for (const d of cuaTrang) {
    if (d.loai !== 'ghe') continue;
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
    const kq = await Promise.resolve().then(() => bam(page, { biet: true })).catch((e) => `lỗi: ${e.message}`);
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
