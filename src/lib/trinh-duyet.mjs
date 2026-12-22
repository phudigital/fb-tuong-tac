// Mở Chrome có sẵn trên máy (không tải Chromium) với hồ sơ riêng cho từng Trang: data/ho-so/<ma>/.
// Mỗi hồ sơ đăng nhập Facebook 1 lần (npm run dang-nhap -- <ma>) và đã chuyển sang danh nghĩa Trang.
import path from 'node:path';
import fs from 'node:fs';
import { chromium } from 'playwright-core';
import { DATA, ngauNhien, ngu, ghi } from './chung.mjs';
import { dungLuong, chromeDangMo, tranKho } from './rac-chrome.mjs';
import { nganSachHienTai } from './don-rac.mjs';

export const thuMucHoSo = (ma) => path.join(DATA, 'ho-so', ma);

// Chỉ thư mục cache (tải lại được). Không đụng Cookies, Local Storage, IndexedDB, Sessions… để giữ đăng nhập.
const THU_MUC_CACHE = [
  'Default/Cache', 'Default/Code Cache', 'Default/GPUCache', 'Default/DawnWebGPUCache', 'Default/DawnGraphiteCache',
  'GraphiteDawnCache', 'GPUPersistentCache', 'GrShaderCache', 'ShaderCache',
];

/**
 * Dọn cache Chrome trong hồ sơ Trang, tối đa mỗi `moiGio` giờ một lần.
 * Bỏ qua khi Chrome đang mở hồ sơ (SingletonLock của tiến trình còn sống). Trả { daDon, byte }.
 * Cache web Chrome để ngoài hồ sơ (~/Library/Caches) do don-rac.mjs lo.
 */
export function donCacheHoSo(ma, { now = Date.now(), moiGio = 24 } = {}) {
  const dir = thuMucHoSo(ma);
  if (!fs.existsSync(dir)) return { daDon: false, byte: 0 };
  if (chromeDangMo(dir)) return { daDon: false, byte: 0 };
  const dau = path.join(dir, '.don-cache.json');
  try {
    const { luc } = JSON.parse(fs.readFileSync(dau, 'utf8'));
    if (now - luc < moiGio * 3600_000) return { daDon: false, byte: 0 };
  } catch {}
  let byte = 0;
  for (const r of THU_MUC_CACHE) {
    const p = path.join(dir, r);
    const n = dungLuong(p);
    if (!n && !fs.existsSync(p)) continue;
    fs.rmSync(p, { recursive: true, force: true });
    byte += n;
  }
  fs.writeFileSync(dau, JSON.stringify({ luc: now, byte }));
  return { daDon: true, byte };
}

/** tuTinHieu: nơi gọi tự xử lý SIGINT/SIGTERM. Mặc định Playwright đóng Chrome ngay khi nhận tín hiệu, kể cả giữa lúc thay cookie. */
export async function moTrinhDuyet(ma, { headless = true, tuTinHieu = false } = {}) {
  const dir = thuMucHoSo(ma);
  fs.mkdirSync(dir, { recursive: true });
  try {
    const { daDon, byte } = donCacheHoSo(ma);
    if (daDon && byte > 0) ghi(`[ho-so] ${ma}: dọn cache Chrome ${Math.round(byte / 1048576)} MB (giữ đăng nhập)`);
  } catch (e) {
    ghi(`[ho-so] ${ma}: không dọn được cache: ${e.message}`);
  }
  const ctx = await chromium.launchPersistentContext(dir, {
    channel: 'chrome',
    headless,
    handleSIGINT: !tuTinHieu,
    handleSIGTERM: !tuTinHieu,
    handleSIGHUP: !tuTinHieu,
    viewport: { width: 1280, height: 860 },
    locale: 'vi-VN',
    timezoneId: 'Asia/Ho_Chi_Minh',
    // --disk-cache-size: Chrome tự giữ từng kho cache web (Cache, Code Cache) dưới trần; trần hạ thì lần mở này nó tự bỏ phần cũ.
    args: ['--disable-blink-features=AutomationControlled', '--disable-notifications', `--disk-cache-size=${tranKho(nganSachHienTai())}`],
  });
  const page = ctx.pages()[0] || (await ctx.newPage());
  page.setDefaultTimeout(20_000);
  return { ctx, page };
}

// ---- Thao tác giống người ----
export async function cuonChuot(page, nac = 3) {
  for (let i = 0; i < nac; i++) {
    await page.mouse.wheel(0, ngauNhien(220, 520));
    await ngu(ngauNhien(350, 1100));
  }
}

export async function diChuotToi(page, locator) {
  const box = await locator.boundingBox();
  if (!box) return false;
  await page.mouse.move(box.x + box.width * (0.3 + Math.random() * 0.4), box.y + box.height * (0.3 + Math.random() * 0.4), {
    steps: ngauNhien(8, 20),
  });
  return true;
}

/** Gõ từng ký tự như người. Không bao giờ gõ xuống dòng / tab: trên Facebook Enter = đăng bình luận ngay. */
export async function goChu(page, chu) {
  for (const k of String(chu).replace(/[\r\n\t\u2028\u2029]/g, ' ')) {
    await page.keyboard.type(k, { delay: 0 });
    await ngu(ngauNhien(45, 170));
    if (Math.random() < 0.04) await ngu(ngauNhien(400, 1200)); // ngập ngừng như người thật
  }
}

// ---- Dấu hiệu Facebook chặn / hết phiên ----
const MAU_CHAN = [
  /bạn đang làm quá nhanh/i,
  /tạm thời bị chặn/i,
  /tính năng bị chặn/i,
  /có vẻ như bạn đã lạm dụng/i,
  /xác nhận danh tính/i,
  /you'?re temporarily blocked/i,
  /going too fast/i,
];

export async function kiemBiChan(page) {
  const url = page.url();
  if (/\/checkpoint\/|\/login|captcha/i.test(url)) return `URL ${url.split('?')[0]}`;
  const chu = await page.evaluate(() => document.body?.innerText?.slice(0, 20000) || '').catch(() => '');
  const m = MAU_CHAN.find((r) => r.test(chu));
  return m ? `trang báo: ${m.source}` : null;
}
