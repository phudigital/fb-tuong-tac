// Chạy bình luận tương tác chéo trong các nhóm theo nhịp tới hết ngày: mỗi Trang a–b bình luận / giờ (mặc định 3–5),
// tối đa 2 câu mỗi lượt, xoay vòng giữa các Trang và các nhóm. Nhóm (--nhom) thêm trong bộ nhớ ở chế độ
// chỉ bình luận + tương tác chéo, không sửa config. Mọi rào an toàn của chayNguon giữ nguyên
// (kiểm "bình luận dưới tên Trang", kiemCau, BI_CHAN / SAI_DANH_TINH → tạm dừng Trang).
//   node src/chay-binh-luan.mjs --nhom <link nhóm>… [--trang fb-a,fb-b] [--den 22:00] [--moi-gio 3-5]
//        [--tran binhLuan=100] [--thu] [--mot-luot]
import fs from 'node:fs';
import path from 'node:path';
import { DATA, docCauHinh, layTrang, ghi, ngu, ngayVN, phutVN, trongGioHoatDong, baoZalo } from './lib/chung.mjs';
import { layNguon } from './lib/nguon.mjs';
import { chayNguon } from './lib/phien.mjs';
import { dangBan } from './lib/khoa-chay.mjs';
import { docThamSoBL, trangBinhLuan, dsViecBL, oGio, soBinhLuanLuot, chonViecBL, phutNguoiSauLuot, choSauLuotBL, loiLienTiepSau } from './lib/nhip-binh-luan.mjs';

const ts = docThamSoBL(process.argv.slice(2));
const TAG = `[binh-luan]${ts.thu ? '[thử]' : ''}`;
const THU_MUC = path.join(DATA, 'nhip');
fs.mkdirSync(THU_MUC, { recursive: true });
const NGAY = ngayVN();
const TEP = path.join(THU_MUC, `${NGAY}-binh-luan${ts.thu ? '-thu' : ''}.json`);
const KHOA = path.join(THU_MUC, 'dang-chay-binh-luan.json');
const DEN = Date.parse(`${NGAY}T${ts.den}:00+07:00`);
const PHUT = 60_000;

if (!ts.nhom.length) {
  console.error('Cần ít nhất một --nhom <link nhóm>');
  process.exit(1);
}
try {
  const k = JSON.parse(fs.readFileSync(KHOA, 'utf8'));
  if (k.pid !== process.pid) {
    process.kill(k.pid, 0);
    ghi(`${TAG} đã có bộ bình luận đang chạy (pid ${k.pid}) — thoát`);
    process.exit(0);
  }
} catch {}
fs.writeFileSync(KHOA, JSON.stringify({ pid: process.pid, tu: new Date().toISOString(), den: ts.den }));
process.on('exit', () => {
  try {
    if (JSON.parse(fs.readFileSync(KHOA, 'utf8')).pid === process.pid) fs.rmSync(KHOA);
  } catch {}
});
for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => {
  ghi(`${TAG} nhận ${s} — dừng`);
  process.exit(0);
});

let st;
try {
  st = JSON.parse(fs.readFileSync(TEP, 'utf8'));
} catch {
  st = { tong: 0, theoTrang: {}, chiSo: -1, nguoi: {}, gio: {}, loiLienTiep: 0, luot: 0 };
}
const luu = () => {
  fs.writeFileSync(TEP + '.tmp', JSON.stringify(st, null, 1));
  fs.renameSync(TEP + '.tmp', TEP);
};
async function choDen(moc) {
  const het = Math.min(moc, DEN);
  while (Date.now() < het) await ngu(Math.min(PHUT, het - Date.now()));
}
const rung = (ms) => Math.round(ms * (0.8 + Math.random() * 0.4));
const boc = () => ts.moiGio[0] + Math.floor(Math.random() * (ts.moiGio[1] - ts.moiGio[0] + 1));

const cfg0 = docCauHinh();
if (!dsViecBL(cfg0, ts).length) {
  ghi(`${TAG} không có Trang nào để chạy — thoát`);
  process.exit(1);
}
ghi(`${TAG} bắt đầu tới ${ts.den}: mỗi Trang ${ts.moiGio.join('–')} bình luận/giờ, việc: ${dsViecBL(cfg0, ts).join(', ')}; đã bình luận hôm nay ${st.tong}`);

while (Date.now() < DEN && ngayVN() === NGAY) {
  const cfg = docCauHinh();
  if (!ts.thu && !trongGioHoatDong(cfg)) {
    await choDen(Date.now() + 5 * PHUT);
    continue;
  }
  const gio = String(Math.floor(phutVN() / 60));
  const ds = dsViecBL(cfg, ts);
  if (ds.length && ds.every((x) => dangBan(x.split('|')[0]))) {
    // Mọi Trang đều đang bận / tài khoản đang có lượt khác (vd. bộ chạy nhịp) — chờ ngắn, không đốt lượt.
    await choDen(Date.now() + PHUT);
    continue;
  }
  const conCho = (ma) => soBinhLuanLuot(oGio(st, gio, ma, boc), ts.toiDaLuot) > 0;
  const chon = chonViecBL(ds, st, Date.now(), conCho);
  if (!chon) {
    const sangGio = Date.parse(`${NGAY}T00:00:00+07:00`) + (Number(gio) + 1) * 3_600_000 + PHUT;
    const som = Math.min(sangGio, ...Object.values(st.nguoi).filter((x) => x > Date.now()));
    ghi(`${TAG} các Trang đã đủ mức giờ này hoặc mọi nhóm đang nghỉ — chờ tới ${new Date(som).toISOString()}`);
    luu();
    await choDen(som);
    continue;
  }
  st.chiSo = chon.chiSo;
  const [ma, id] = chon.khoa.split('|');
  const o = oGio(st, gio, ma, boc);
  const k = soBinhLuanLuot(o, ts.toiDaLuot);
  const t0 = Date.now();
  let tom;
  try {
    const trang = trangBinhLuan(layTrang(cfg, ma), ts);
    const nguon = layNguon(trang, id);
    nguon.moiLuot = { ...(nguon.moiLuot || {}), binhLuan: k };
    st.luot++;
    tom = await chayNguon(cfg, trang, nguon, { thu: ts.thu, nhan: 'binh-luan' });
  } catch (e) {
    st.loiLienTiep++;
    ghi(`${TAG} ${chon.khoa} hỏng: ${e.message}`);
    st.nguoi[chon.khoa] = Date.now() + 15 * PHUT;
    if (st.loiLienTiep >= 3) {
      await baoZalo(cfg, `Bình luận nhóm: ${st.loiLienTiep} lỗi liên tiếp, mới nhất ở ${chon.khoa}: ${e.message}`, {
        tieuDe: 'Facebook: bình luận nhóm lỗi', muc: 'warn', khoa: 'xkfb-binh-luan-loi',
      });
    }
    luu();
    if (ts.motLuot) break;
    await choDen(Date.now() + 2 * PHUT);
    continue;
  }
  const dt = Date.now() - t0;
  const p = phutNguoiSauLuot(tom);
  if (p) st.nguoi[chon.khoa] = Date.now() + p * PHUT;
  st.loiLienTiep = loiLienTiepSau(st.loiLienTiep, tom);
  const n = ts.thu ? 0 : tom.binhLuan || 0;
  o.da += n;
  st.tong += n;
  st.theoTrang[ma] = (st.theoTrang[ma] || 0) + n;
  ghi(`${TAG} ${chon.khoa}: ${tom.binhLuan || 0}/${k} bình luận (${Math.round(dt / 1000)} giây)${tom.chuaVaoNhom ? ' — Trang chưa vào nhóm, bỏ hôm nay' : ''} — ${ma} giờ này ${o.da}/${o.muc}, hôm nay tổng ${st.tong}`);
  luu();
  if (ts.motLuot) break;
  const tongMuc = [...new Set(ds.map((x) => x.split('|')[0]))].reduce((s, m) => s + oGio(st, gio, m, boc).muc, 0);
  await choDen(Date.now() + (n > 0 ? rung(choSauLuotBL(n, tongMuc, dt)) : p === 5 ? PHUT : 30_000));
}

ghi(`${TAG} kết thúc: ${st.tong} bình luận qua ${st.luot} lượt (${Object.entries(st.theoTrang).map(([m, s]) => `${m} ${s}`).join(', ') || 'chưa có'})`);
if (!ts.thu && !ts.motLuot) {
  await baoZalo(docCauHinh(), `Bình luận nhóm xong: ${st.tong} bình luận qua ${st.luot} lượt.`, { tieuDe: 'Facebook: bình luận nhóm', muc: 'done' });
}
process.exit(0);
