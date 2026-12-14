// Mở Chrome có sẵn trên máy (không tải Chromium) với hồ sơ riêng cho từng Trang: data/ho-so/<ma>/.
// Mỗi hồ sơ đăng nhập Facebook 1 lần (npm run dang-nhap -- <ma>) và đã chuyển sang danh nghĩa Trang.
import path from 'node:path';
import fs from 'node:fs';
import { chromium } from 'playwright-core';
import { DATA, ngauNhien, ngu } from './chung.mjs';

export const thuMucHoSo = (ma) => path.join(DATA, 'ho-so', ma);

export async function moTrinhDuyet(ma, { headless = true } = {}) {
  const dir = thuMucHoSo(ma);
  fs.mkdirSync(dir, { recursive: true });
  const ctx = await chromium.launchPersistentContext(dir, {
    channel: 'chrome',
    headless,
    viewport: { width: 1280, height: 860 },
    locale: 'vi-VN',
    timezoneId: 'Asia/Ho_Chi_Minh',
    args: ['--disable-blink-features=AutomationControlled', '--disable-notifications'],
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
