// Mở cửa sổ Chrome (có giao diện) với hồ sơ của một Trang để người dùng tự đăng nhập Facebook
// và chuyển sang danh nghĩa Trang. Đóng cửa sổ là xong — cookie nằm trong data/ho-so/<ma>/.
//   npm run dang-nhap -- fb-sooi
import { docCauHinh, layTrang } from './lib/chung.mjs';
import { moTrinhDuyet } from './lib/trinh-duyet.mjs';
import { giuKhoa, nhaKhoa, dangChay } from './lib/khoa-chay.mjs';

const ma = process.argv[2];
if (!ma) {
  console.error('Cần mã Trang: npm run dang-nhap -- fb-sooi   (hoặc fb-tap-hoa-nong-trang)');
  process.exit(1);
}
const trang = layTrang(docCauHinh(), ma);
if (!giuKhoa(ma, 'đăng nhập', { chiTrang: true })) {
  console.error(`Trang đang có lượt khác chạy (${dangChay(ma)?.viec}). Chờ lượt đó xong rồi mở lại.`);
  process.exit(2);
}
process.on('exit', () => nhaKhoa(ma));
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => ctx?.close().catch(() => {}).finally(() => process.exit(0)));
const { ctx, page } = await moTrinhDuyet(ma, { headless: false });
await page.goto('https://www.facebook.com/');
console.log(`
Cửa sổ Chrome cho "${trang.ten}" đã mở.
 1. Đăng nhập Facebook bằng tài khoản quản trị Trang (bạn tự gõ mật khẩu / mã 2 lớp).
 2. Bấm ảnh đại diện góc phải trên → chọn "${trang.ten}" để chuyển sang danh nghĩa Trang.
 3. Kiểm: mở một bài bất kỳ, ô bình luận phải ghi "Bình luận dưới tên ${trang.ten}".
 4. Đóng cửa sổ Chrome là xong.
`);
await new Promise((r) => ctx.on('close', r));
console.log('Đã lưu phiên đăng nhập.');
nhaKhoa(ma);
