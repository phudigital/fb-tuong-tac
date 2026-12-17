// Chạy ghé người theo nhịp tới hết ngày (dùng để chạy kiểm trên Trang thật):
//   mỗi giờ 5–10 người, cứ 20 người nghỉ 30 phút, mỗi lần nghỉ sau dài hơn lần trước 15 phút, dừng lúc --den.
// Nguồn ghé: bai-minh (người bình luận bài của Trang) + các nhóm --nhom (chế độ ghé), thêm trong bộ nhớ, không sửa config.
// Trần hôm nay (--tran) cũng chỉ nâng trong bộ nhớ. Mọi rào an toàn của chayNguon giữ nguyên.
//   node src/chay-nhip.mjs [--den 22:00] [--moi-gio 5-10] [--moi-dot 20] [--nghi-dau 30] [--nghi-tang 15]
//        [--tran ghe=50,binhLuan=60,camXuc=80] [--nhom <link nhóm>]… [--trang fb-a,fb-b] [--thu] [--mot-luot]
import fs from 'node:fs';
import path from 'node:path';
import { DATA, docCauHinh, layTrang, ghi, ngu, ngayVN, phutVN, trongGioHoatDong, baoZalo } from './lib/chung.mjs';
import { layNguon } from './lib/nguon.mjs';
import { chayNguon } from './lib/phien.mjs';
import { dangBan } from './lib/khoa-chay.mjs';
import { docThamSo, trangNhip, phutNghi, lanNghiDenHan, soNguoiLuot, choSauLuot, chonViec, sauLuotNhip, viecCanNguoi } from './lib/nhip.mjs';

const ts = docThamSo(process.argv.slice(2));
const TAG = `[nhip]${ts.thu ? '[thử]' : ''}`;
const THU_MUC = path.join(DATA, 'nhip');
fs.mkdirSync(THU_MUC, { recursive: true });
const NGAY = ngayVN();
const TEP = path.join(THU_MUC, `${NGAY}${ts.thu ? '-thu' : ''}.json`);
const KHOA = path.join(THU_MUC, 'dang-chay.json');
const DEN = Date.parse(`${NGAY}T${ts.den}:00+07:00`);
const PHUT = 60_000;

// Một bộ nhịp một lúc.
try {
  const k = JSON.parse(fs.readFileSync(KHOA, 'utf8'));
  if (k.pid !== process.pid) {
    process.kill(k.pid, 0);
    ghi(`${TAG} đã có bộ nhịp đang chạy (pid ${k.pid}) — thoát`);
    process.exit(0);
  }
} catch {}
fs.writeFileSync(KHOA, JSON.stringify({ pid: process.pid, tu: new Date().toISOString(), den: ts.den }));
const nhaKhoaNhip = () => {
  try {
    if (JSON.parse(fs.readFileSync(KHOA, 'utf8')).pid === process.pid) fs.rmSync(KHOA);
  } catch {}
};
process.on('exit', nhaKhoaNhip);
for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => {
  ghi(`${TAG} nhận ${s} — dừng`);
  process.exit(0);
});

let st;
try {
  st = JSON.parse(fs.readFileSync(TEP, 'utf8'));
} catch {
  st = { tong: 0, daNghi: 0, nghiDen: 0, chiSo: -1, nguoi: {}, gio: {}, loiLienTiep: 0, luot: 0 };
}
const luu = () => {
  fs.writeFileSync(TEP + '.tmp', JSON.stringify(st, null, 1));
  fs.renameSync(TEP + '.tmp', TEP);
};

/** Ngủ tới mốc `den` (ms), từng phút một để Mac ngủ dậy vẫn đúng giờ; không quá giờ dừng. */
async function choDen(moc) {
  const het = Math.min(moc, DEN);
  while (Date.now() < het) await ngu(Math.min(PHUT, het - Date.now()));
}
const rung = (ms) => Math.round(ms * (0.8 + Math.random() * 0.4));
const ngauNhienDu = (a, b) => a + Math.floor(Math.random() * (b - a + 1));

function dsViec(cfg) {
  const ds = [];
  for (const t of cfg.trang) {
    if (ts.trang ? !ts.trang.includes(t.ma) : !t.bat) continue;
    for (const n of trangNhip(t, ts).nguon) {
      if (n.bat === false) continue;
      if (n.loai === 'bai-minh' || (n.loai === 'nhom' && n.cheDo !== 'tuong-tac')) ds.push(`${t.ma}|${n.id}`);
    }
  }
  return ds;
}

const cfg0 = docCauHinh();
if (!dsViec(cfg0).length) {
  ghi(`${TAG} không có Trang / nguồn ghé nào để chạy — thoát`);
  process.exit(1);
}
ghi(`${TAG} bắt đầu tới ${ts.den}: mỗi giờ ${ts.moiGio.join('–')} người, cứ ${ts.moiDot} người nghỉ ${ts.nghiDau} phút (+${ts.nghiTang} mỗi lần), việc: ${dsViec(cfg0).join(', ')}; đã ghé hôm nay ${st.tong}`);
if (!ts.thu && !ts.motLuot) {
  await baoZalo(cfg0, `Bắt đầu chạy nhịp tới ${ts.den}: ${ts.moiGio.join('–')} người/giờ, nghỉ sau mỗi ${ts.moiDot} người.`, { tieuDe: 'Facebook: chạy nhịp' });
}

while (Date.now() < DEN && ngayVN() === NGAY) {
  if (st.nghiDen > Date.now()) {
    await choDen(st.nghiDen);
    continue;
  }
  const cfg = docCauHinh();
  if (!ts.thu && !trongGioHoatDong(cfg)) {
    await choDen(Date.now() + 5 * PHUT);
    continue;
  }
  const gio = String(Math.floor(phutVN() / 60));
  const g = (st.gio[gio] ||= { muc: ngauNhienDu(ts.moiGio[0], ts.moiGio[1]), da: 0 });
  const k = soNguoiLuot(st.tong, g.da, g.muc, { moiDot: ts.moiDot });
  if (k === 0) {
    const sangGio = Date.parse(`${NGAY}T00:00:00+07:00`) + (Number(gio) + 1) * 3_600_000;
    ghi(`${TAG} giờ này đã đủ ${g.da}/${g.muc} người — chờ sang giờ`);
    luu();
    await choDen(sangGio + 60_000);
    continue;
  }
  const viec = dsViec(cfg);
  const ban = new Set(viec.map((x) => x.split('|')[0]).filter((ma) => dangBan(ma)));
  const chon = chonViec(viec, st, Date.now(), ban);
  if (!chon && ban.size && chonViec(viec, st, Date.now())) {
    // Còn việc, nhưng chỉ ở Trang đang bận / tài khoản đang bận (vd. bộ bình luận) — chờ ngắn rồi thử lại, không đốt lượt.
    await choDen(Date.now() + 2 * PHUT);
    continue;
  }
  if (!chon) {
    const som = Math.min(...Object.values(st.nguoi).filter((x) => x > Date.now()), Date.now() + 20 * PHUT);
    ghi(`${TAG} mọi nguồn đang nghỉ / hết người — chờ tới ${new Date(som).toISOString()}`);
    await choDen(som);
    continue;
  }
  st.chiSo = chon.chiSo;
  const [ma, id] = chon.khoa.split('|');
  const nguoi = (phut) => {
    st.nguoi[chon.khoa] = Date.now() + phut * PHUT;
  };
  const t0 = Date.now();
  let tom;
  try {
    const trang = trangNhip(layTrang(cfg, ma), ts);
    const nguon = layNguon(trang, id);
    nguon.moiLuot = { ...(nguon.moiLuot || {}), ghe: k };
    st.luot++;
    tom = await chayNguon(cfg, trang, nguon, { thu: ts.thu, nhan: 'nhip' });
  } catch (e) {
    st.loiLienTiep++;
    ghi(`${TAG} ${chon.khoa} hỏng: ${e.message}`);
    nguoi(15);
    if (st.loiLienTiep >= 3) {
      await baoZalo(cfg, `Chạy nhịp: ${st.loiLienTiep} lỗi liên tiếp, mới nhất ở ${chon.khoa}: ${e.message}`, {
        tieuDe: 'Facebook: chạy nhịp lỗi', muc: 'warn', khoa: 'xkfb-nhip-loi',
      });
    }
    luu();
    if (ts.motLuot) break;
    await choDen(Date.now() + 2 * PHUT);
    continue;
  }
  const dt = Date.now() - t0;
  const sau = sauLuotNhip(tom, st.loiLienTiep);
  if (sau.phut) for (const x of viecCanNguoi(viec, chon.khoa, tom)) st.nguoi[x] = Date.now() + sau.phut * PHUT;
  st.loiLienTiep = sau.loiLienTiep;
  st.tong += tom.ghe;
  g.da += tom.ghe;
  ghi(`${TAG} ${chon.khoa}: ghé ${tom.ghe}/${k} (${Math.round(dt / 1000)} giây) — hôm nay ${st.tong} người, giờ này ${g.da}/${g.muc}`);
  const lan = lanNghiDenHan(st.tong, st.daNghi, ts.moiDot);
  if (lan) {
    const p = phutNghi(lan, { dau: ts.nghiDau, tang: ts.nghiTang });
    st.daNghi = lan;
    st.nghiDen = Date.now() + p * PHUT;
    luu();
    ghi(`${TAG} đủ ${st.tong} người — nghỉ lần ${lan}: ${p} phút`);
    if (!ts.thu) await baoZalo(cfg, `Chạy nhịp: đã ghé ${st.tong} người, nghỉ ${p} phút (lần ${lan}).`, { tieuDe: 'Facebook: chạy nhịp' });
    if (ts.motLuot) break;
    continue;
  }
  luu();
  if (ts.motLuot) break;
  await choDen(Date.now() + (tom.ghe > 0 ? rung(choSauLuot(tom.ghe, g.muc, dt)) : 2 * PHUT));
}

ghi(`${TAG} kết thúc: ${st.tong} người qua ${st.luot} lượt, nghỉ ${st.daNghi} lần`);
if (!ts.thu && !ts.motLuot) {
  await baoZalo(docCauHinh(), `Chạy nhịp xong: đã ghé ${st.tong} người qua ${st.luot} lượt, nghỉ ${st.daNghi} lần.`, { tieuDe: 'Facebook: chạy nhịp', muc: 'done' });
}
process.exit(0);
