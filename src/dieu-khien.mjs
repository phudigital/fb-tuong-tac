// Lệnh điều khiển cho app thanh menu (và dùng tay được):
//   node src/dieu-khien.mjs trang-thai            JSON tình trạng mọi Trang
//   node src/dieu-khien.mjs tam-dung <ma> <giờ>   tạm dừng Trang (vd. 24)
//   node src/dieu-khien.mjs bo-tam-dung <ma>
//   node src/dieu-khien.mjs bat <ma> | tat <ma>   bật / tắt Trang trong lịch (ghi vào data/config.json)
//   node src/dieu-khien.mjs thu-ai                gọi thử AI bằng khoá trong cấu hình
//   node src/dieu-khien.mjs kiem-dang-nhap [ma]   kiểm đăng nhập (Chrome ẩn, chỉ đọc), in JSON [{ma,ten,kq,chiTiet}]
//   node src/dieu-khien.mjs mood                  JSON {mood, trang}: mọi mood (có sẵn đã sửa kèm goc) và mood từng Trang
//   node src/dieu-khien.mjs mood <ma>|--tat-ca <maMood>|khong [--xem]   gắn / bỏ mood, in JSON kết quả từng Trang (--xem: không ghi)
//   node src/dieu-khien.mjs don-rac               dọn rác ngay (nhật ký, tệp tạm, cache Chrome vượt ngân sách, Chrome mồ côi), in JSON {truoc,sau,chiTiet,tomTat,canhBao}
//   node src/dieu-khien.mjs tang-truong [--cap-nhat]   JSON số người theo dõi theo ngày (--cap-nhat: lấy số mới trước)
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { DATA, docCauHinh, layTrang, phutVN, doiPhut, ngayVN, ghiCauHinh } from './lib/chung.mjs';
import { docSo, demHomNay, dangTamDung, tamDung, boTamDung } from './lib/so-ghi.mjs';
import { dangChay } from './lib/khoa-chay.mjs';
import { goiAI } from './lib/cham-bai.mjs';
import { dsNguon, tranNgay } from './lib/nguon.mjs';
import { docDangNhap, tinhDangNhap, kiemDangNhap } from './lib/dang-nhap-tt.mjs';
import { donRac, ghiKetQua } from './lib/don-rac.mjs';
import { donChromeMoCoi } from './lib/rac-chrome.mjs';
import { dsMood, MOOD, MOOD_SAN } from './lib/mood.mjs';
import { doiMood, ghiDoiMood } from './lib/mood-doi.mjs';
import { docTangTruong, capNhatTangTruong } from './lib/tang-truong.mjs';
import { cauHinhNhip, nhipTrangThai, docNhip, luotKe } from './lib/lich-nhip.mjs';

function mocKeTiep(lich, bay = phutVN()) {
  const ds = (lich || []).map((m) => [m, doiPhut(m)]).sort((a, b) => a[1] - b[1]);
  if (!ds.length) return null;
  const x = ds.find(([, p]) => p > bay);
  return x ? `hôm nay ${x[0]}` : `mai ${ds[0][0]}`;
}

const gioVN = (d) => new Date(d.getTime() + 7 * 3600_000).toISOString().slice(11, 16);

/** Lượt kế theo nhịp → {keTiep: "10:40" | "ngay bây giờ" | "mai …" | null, lyDoKeTiep}. */
function keTiepNhip(cfg, t, n, st, so, now) {
  const k = luotKe(cfg, t, n, st, so, now);
  if (!k.luc) return { keTiep: null, lyDoKeTiep: k.lyDo };
  let chu = k.luc.getTime() - now.getTime() < 90_000 ? 'ngay bây giờ' : gioVN(k.luc);
  if (ngayVN(k.luc) !== ngayVN(now)) chu = `mai ${gioVN(k.luc)}`;
  return { keTiep: chu, lyDoKeTiep: k.lyDo };
}

const LOI_CANH_BAO = /^(TRANG_CHUA_VAO_NHOM|SO_NGOAI)/;

/** Tình trạng một nguồn hôm nay (cho app). */
function trangThaiNguon(t, n, so, loiHom, nhip) {
  const dem = (loai) => demHomNay(t.ma, loai, so, new Date(), { nguon: n.id });
  return {
    id: n.id,
    loai: n.loai,
    ten: n.ten || n.id,
    bat: n.bat !== false,
    ...(n.loai === 'nhom' ? { cheDo: n.cheDo } : {}),
    lich: n.lich || [],
    keTiep: t.bat && n.bat !== false ? mocKeTiep(n.lich) : null,
    ...(nhip ? keTiepNhip(nhip.cfg, t, n, nhip.st, so, nhip.now) : {}),
    luotVua: nhip?.st.nguon[`${t.ma}|${n.id}`]?.lanCuoi ?? null,
    homNay: { camXuc: dem('cam_xuc'), binhLuan: dem('binh_luan'), ghe: dem('ghe') },
    toiDa: { ...(n.moiNgay || {}) },
    canhBao: loiHom.filter((x) => (x.nguon ?? 'bang-tin') === n.id && LOI_CANH_BAO.test(x.ghiChu || '')).at(-1)?.ghiChu ?? null,
  };
}

const TEN_LOAI = { 'bang-tin': 'Bảng tin', 'bai-minh': 'Người bình luận bài Trang', 'nhom-feed': 'Feed nhóm', 'keu-goi-cheo': 'Kêu gọi chéo' };
const tenNgan = (n) => TEN_LOAI[n.loai] ?? n.ten;

/** Trang: lượt kế sớm nhất trong các nguồn, lượt vừa mới nhất (kèm tên nguồn). */
function gopNhip(t, ds) {
  const bat = ds.filter((n) => n.bat);
  const giaTri = (k) => (k === 'ngay bây giờ' ? '00:00' : k.startsWith('mai') ? `9${k}` : k);
  const coLuc = bat.filter((n) => n.keTiep).sort((a, b) => giaTri(a.keTiep).localeCompare(giaTri(b.keTiep)));
  let keTiep = null;
  let lyDoKeTiep = null;
  if (!t.bat) lyDoKeTiep = 'Trang đang tắt';
  else if (coLuc.length) ({ keTiep, lyDoKeTiep } = { keTiep: coLuc[0].keTiep, lyDoKeTiep: `${tenNgan(coLuc[0])}: ${coLuc[0].lyDoKeTiep}` });
  else if (bat.length && bat.every((n) => n.lyDoKeTiep === 'đã đủ hôm nay')) lyDoKeTiep = 'đã đủ hôm nay';
  else lyDoKeTiep = bat.map((n) => n.lyDoKeTiep).find(Boolean) ?? 'không có nguồn đang bật';
  const vua = ds.filter((n) => n.luotVua).sort((a, b) => b.luotVua.ts.localeCompare(a.luotVua.ts))[0];
  return { keTiep, lyDoKeTiep, luotVua: vua ? { ...vua.luotVua, nguon: vua.id, tenNguon: tenNgan(vua) } : null };
}

/** Đổi thứ tự Trang trong cấu hình theo danh sách mã (từ app kéo thả). */
export function sapXepTrang(cfg, dsMa) {
  const viTri = new Map(dsMa.map((m, i) => [m, i]));
  const cu = cfg.trang.map((t, i) => [t, i]);
  cu.sort(([a, i], [b, j]) => (viTri.get(a.ma) ?? 1e6 + i) - (viTri.get(b.ma) ?? 1e6 + j));
  cfg.trang = cu.map(([t]) => t);
  return cfg;
}

/**
 * Lệnh mood. [] → { mood, trang }. [<ma Trang> | '--tat-ca', <ma mood> | 'khong', '--xem'?] → kết quả doiMood từng Trang.
 * Kiểm mọi Trang trên bản sao trước; lỗi thì không ghi gì. --xem: không ghi cấu hình, tệp trạng thái hay nhật ký.
 */
export function lenhMood(thamSo = []) {
  // Cấu hình chưa có mảng trang: coi như không có Trang nào.
  const dsTrang = (cfg) => (Array.isArray(cfg.trang) ? cfg.trang : []);
  if (!thamSo.length) {
    const cfg = docCauHinh();
    return {
      mood: dsMood(cfg).map((m) => (m.daSua ? { ...m, goc: MOOD_SAN.find((x) => x.ma === m.ma) } : m)),
      trang: dsTrang(cfg).map((t) => ({ ma: t.ma, ten: t.ten, mood: t.mood || null, chinhRieng: t[MOOD]?.chinhRieng ?? 0 })),
    };
  }
  const xem = thamSo.includes('--xem');
  const [dich, maMood] = thamSo.filter((x) => x !== '--xem');
  if (!dich || !maMood) throw new Error('dùng: mood [<mã Trang> | --tat-ca] <mã mood | khong> [--xem]');
  const dsMa = (cfg) => (dich === '--tat-ca' ? dsTrang(cfg).map((t) => t.ma) : [dich]);
  const tho = JSON.parse(fs.readFileSync(path.join(DATA, 'config.json'), 'utf-8'));
  const ban = structuredClone(tho);
  ban.trang = dsTrang(ban); // bản sao: Trang lạ thì layTrang báo "Không có Trang", không vỡ TypeError
  const kq = dsMa(ban).map((ma) => doiMood(ban, ma, maMood));
  if (xem || !kq.length) return kq; // không có Trang nào để đổi: không ghi gì
  ghiDoiMood(docCauHinh()); // lần đầu: ghi mood hiện tại làm mốc để dòng nhật ký dưới đây có "trước"
  let ra;
  ghiCauHinh((cfg) => {
    const moi = structuredClone(cfg);
    ra = dsMa(moi).map((ma) => doiMood(moi, ma, maMood));
    cfg.trang = moi.trang;
  });
  ghiDoiMood(docCauHinh());
  return ra;
}

export function trangThai() {
  const cfg = docCauHinh();
  const so = docSo();
  const hom = ngayVN();
  const dangNhap = docDangNhap();
  const now = new Date();
  const nhip = cauHinhNhip(cfg).bat !== false ? { cfg, st: docNhip(now), now } : null;
  const ganNhat = (t) => so.filter((x) => x.trang === t.ma && (x.loai === 'cam_xuc' || x.loai === 'binh_luan')).at(-1);
  return {
    gioHoatDong: `${cfg.gioHoatDong?.batDau ?? '06:30'}–${cfg.gioHoatDong?.ketThuc ?? '22:00'}`,
    coCuaSo: cfg.headless === false,
    nhip: nhipTrangThai(cfg),
    trang: cfg.trang.map((t) => {
      const loiHom = so.filter((x) => x.trang === t.ma && x.loai === 'loi' && ngayVN(new Date(x.ts)) === hom);
      const nguon = dsNguon(t);
      const tran = tranNgay(t);
      // Trần thật của Trang; Trang kiểu cũ còn bị hạn ngày của bảng tin ngầm chặn.
      const btCu = Array.isArray(t.nguon) ? null : nguon.find((n) => n.id === 'bang-tin');
      const toiDa = (k) => (btCu && Number.isFinite(btCu.moiNgay?.[k]) ? Math.min(tran[k], btCu.moiNgay[k]) : tran[k]);
      const lichGop = [...new Set(nguon.filter((n) => n.bat !== false).flatMap((n) => n.lich || []))].sort();
      const dsNguonTT = nguon.map((n) => trangThaiNguon(t, n, so, loiHom, nhip));
      return {
        ma: t.ma,
        ten: t.ten,
        bat: !!t.bat,
        camXuc: demHomNay(t.ma, 'cam_xuc', so),
        mood: t[MOOD] ? { ...t[MOOD] } : null,
        camXucToiDa: toiDa('camXuc'),
        binhLuan: demHomNay(t.ma, 'binh_luan', so),
        binhLuanToiDa: toiDa('binhLuan'),
        loi: loiHom.length,
        loiCuoi: loiHom.at(-1)?.ghiChu ?? null,
        lich: lichGop,
        keTiep: t.bat ? mocKeTiep(lichGop) : null,
        ...(nhip ? gopNhip(t, dsNguonTT) : {}),
        tranNgay: {
          binhLuan: [demHomNay(t.ma, 'binh_luan', so), tran.binhLuan],
          camXuc: [demHomNay(t.ma, 'cam_xuc', so), tran.camXuc],
          ghe: [demHomNay(t.ma, 'ghe', so), tran.ghe],
        },
        nguon: dsNguonTT,
        tamDung: dangTamDung(t.ma),
        dangChay: dangChay(t.ma),
        coHoSo: fs.existsSync(path.join(DATA, 'ho-so', t.ma, 'Default', 'Cookies')),
        dangNhap: tinhDangNhap({ coHoSo: fs.existsSync(path.join(DATA, 'ho-so', t.ma, 'Default', 'Cookies')), banGhi: dangNhap[t.ma] }),
        ganNhat: ganNhat(t) ? { ts: ganNhat(t).ts, loai: ganNhat(t).loai, tacGia: ganNhat(t).tacGia } : null,
        binhLuanGanDay: so
          .filter((x) => x.trang === t.ma && x.loai === 'binh_luan')
          .slice(-5)
          .reverse()
          .map((x) => ({ ts: x.ts, tacGia: x.tacGia, noiDung: x.noiDung, link: x.link ?? null })),
      };
    }),
  };
}

// Chỉ chạy lệnh khi là tệp chính (test nạp trangThai mà không chạy CLI).
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [lenh, ma, thamSo] = process.argv.slice(2);
  switch (lenh) {
    case 'trang-thai':
      console.log(JSON.stringify(trangThai()));
      break;
    case 'mood':
      console.log(JSON.stringify(lenhMood(process.argv.slice(3))));
      break;
    case 'tang-truong':
      console.log(JSON.stringify(ma === '--cap-nhat' ? await capNhatTangTruong(docCauHinh()) : docTangTruong()));
      break;
    case 'tam-dung':
      layTrang(docCauHinh(), ma);
      tamDung(ma, Number(thamSo) || 24, 'tạm dừng tay từ app');
      console.log(`Đã tạm dừng ${ma} ${Number(thamSo) || 24} giờ`);
      break;
    case 'bo-tam-dung':
      boTamDung(ma);
      console.log(`Đã bỏ tạm dừng ${ma}`);
      break;
    case 'cua-so':
      if (ma !== 'bat' && ma !== 'tat') throw new Error('dùng: cua-so bat|tat');
      ghiCauHinh((cfg) => (cfg.headless = ma === 'tat'));
      console.log(ma === 'bat' ? 'Đã bật chạy có cửa sổ Chrome (từ lượt sau)' : 'Đã chuyển về chạy Chrome ẩn (từ lượt sau)');
      break;
    case 'sap-xep': {
      const ds = process.argv.slice(3);
      ghiCauHinh((cfg) => sapXepTrang(cfg, ds));
      console.log(`Đã sắp lại thứ tự Trang: ${ds.join(', ')}`);
      break;
    }
    case 'bat':
    case 'tat':
      ghiCauHinh((cfg) => (layTrang(cfg, ma).bat = lenh === 'bat'));
      console.log(`${ma}: ${lenh === 'bat' ? 'đã bật' : 'đã tắt'} trong lịch`);
      break;
    case 'thu-ai': {
      const t0 = Date.now();
      try {
        const tl = await goiAI(docCauHinh().ai, 'Trả lời đúng một chữ: OK');
        console.log(`AI trả lời sau ${((Date.now() - t0) / 1000).toFixed(1)} giây: ${String(tl).trim().slice(0, 80)}`);
      } catch (e) {
        console.error(`AI lỗi: ${e.message}`);
        process.exit(1);
      }
      break;
    }
    case 'don-rac': {
      // Dừng Chrome mồ côi trước: nó còn giữ khoá hồ sơ thì cache của Trang đó không dọn được.
      const moCoi = await donChromeMoCoi();
      const kq = donRac();
      kq.chiTiet.unshift(...moCoi.map((x) => `dừng Chrome mồ côi ${x.ma} (pid ${x.pid})`));
      ghiKetQua(kq, 'dọn tay');
      console.log(JSON.stringify(kq));
      break;
    }
    case 'kiem-dang-nhap': {
      const cfg = docCauHinh();
      const ds = ma ? [layTrang(cfg, ma)] : cfg.trang;
      const ra = [];
      for (const t of ds) ra.push({ ma: t.ma, ten: t.ten, ...(await kiemDangNhap(cfg, t)) });
      console.log(JSON.stringify(ra));
      break;
    }
    default:
      console.error('Lệnh: trang-thai | mood [<ma>|--tat-ca <maMood>|khong [--xem]] | kiem-dang-nhap [ma] | don-rac | tang-truong [--cap-nhat] | tam-dung <ma> <giờ> | bo-tam-dung <ma> | bat <ma> | tat <ma> | thu-ai');
      process.exit(1);
  }
}
