// Lấy đăng nhập Facebook từ Firefox thật trên máy vào hồ sơ Chrome của Trang (không cần gõ mật khẩu).
//   npm run lay-tu-firefox -- fb-sooi fb-trang-4   (một hoặc nhiều Trang)
//   npm run lay-tu-firefox -- --can-lay            (chỉ Trang hỏng hoặc chưa đăng nhập)
//   npm run lay-tu-firefox -- --tat-ca             (mọi Trang trong cấu hình)
//   … --json                                       (cho app: mỗi sự kiện một dòng JSON {su, ma, …})
// Firefox phải đang đăng nhập Facebook (ngăn chứa đặt ở cấu hình firefox.ngan, mặc định ngăn thường).
// Trang đang chạy lượt khác thì làm sau cùng, chờ tối đa 15 phút. Ctrl-C / SIGTERM: xong Trang đang lấy rồi mới dừng.
// In mỗi Trang một dòng; có Trang hỏng thì thoát mã 1.
import fs from 'node:fs';
import path from 'node:path';
import { DATA, docCauHinh } from './lib/chung.mjs';
import { layDangNhapFirefox } from './lib/firefox.mjs';
import { docDangNhap, tinhDangNhap } from './lib/dang-nhap-tt.mjs';
import { dangTamDung } from './lib/so-ghi.mjs';
import { chonTrang, layHangLoat } from './lib/dang-nhap-loat.mjs';

const thamSo = process.argv.slice(2);
const json = thamSo.includes('--json');
const cfg = docCauHinh();
const banGhi = docDangNhap();
const tinhTrang = (t) =>
  tinhDangNhap({ coHoSo: fs.existsSync(path.join(DATA, 'ho-so', t.ma, 'Default', 'Cookies')), banGhi: banGhi[t.ma] }).tinhTrang;

let ds;
try {
  ds = chonTrang(cfg, thamSo, { tinhTrang });
} catch (e) {
  console.error(e.message);
  process.exit(1);
}
if (!ds.length) {
  if (thamSo.includes('--can-lay')) {
    console.log('Không Trang nào cần lấy đăng nhập.');
    process.exit(0);
  }
  console.error('Cần mã Trang, --can-lay hoặc --tat-ca: npm run lay-tu-firefox -- fb-sooi');
  process.exit(1);
}

let dung = false;
for (const s of ['SIGTERM', 'SIGINT', 'SIGHUP']) process.on(s, () => (dung = true));
process.stdout.on('error', () => (dung = true)); // app thoát giữa chừng: xong Trang đang lấy rồi dừng
const lay = (c, t) => layDangNhapFirefox(c, t, { tuTinHieu: true });

const chu = (x) => {
  if (x.su === 'ban') return `… ${x.ten}: đang có lượt chạy, làm sau`;
  if (x.su !== 'xong') return null;
  if (!x.ok) return `✗ ${x.ten}: ${x.loi}`;
  return `✓ ${x.ten}: đã lấy đăng nhập → ${x.url}${x.tamDung ? ' (Trang vẫn đang tạm dừng)' : ''}`;
};
const daBao = new Set();
const bao = (x) => {
  if (json) return console.log(JSON.stringify(x));
  if (x.su === 'ban' && daBao.has(x.ma)) return; // mỗi 20 giây thử lại một lần: chỉ in lần đầu
  if (x.su === 'ban') daBao.add(x.ma);
  const s = chu(x);
  if (s) console.log(s);
};

const kq = await layHangLoat(cfg, ds, { lay, bao, dung: () => dung, tamDung: dangTamDung });
process.exit(kq.every((x) => x.ok) ? 0 : 1);
