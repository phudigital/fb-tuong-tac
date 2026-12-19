// Nạp trước mọi tệp kiểm thử (`node --import ./tests/don-tam.mjs --test …`): ghi lại thư mục tạm mà test tạo bằng
// fs.mkdtempSync rồi xoá khi tiến trình test thoát — bộ kiểm thử không để lại rác trong thư mục tạm hệ thống.
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';

const taoGoc = fs.mkdtempSync;
const daTao = [];
fs.mkdtempSync = (...thamSo) => {
  const p = taoGoc(...thamSo);
  daTao.push(p);
  return p;
};
syncBuiltinESMExports();

process.on('exit', () => {
  for (const p of daTao) {
    try {
      fs.rmSync(p, { recursive: true, force: true });
    } catch {}
  }
});
