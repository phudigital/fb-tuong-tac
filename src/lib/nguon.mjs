// Nguồn tương tác của một Trang: bảng tin, nhóm, người bình luận bài của Trang.
// Đọc cấu hình, điền mặc định an toàn, kiểm hợp lệ, tính hạn mức ba tầng.
import { docSo, demHomNay } from './so-ghi.mjs';

export const LOAI_NGUON = ['bang-tin', 'nhom', 'bai-minh', 'nhom-feed', 'keu-goi-cheo'];
export const CHE_DO_NHOM = ['tuong-tac', 'ghe', 'ca-hai'];

const MAC_DINH_TRAN = { binhLuan: 15, camXuc: 40, ghe: 10 };
const MAC_DINH = {
  'bang-tin': () => ({
    moiLuot: { cuon: 10, binhLuan: 3, camXuc: 6 },
    moiNgay: { binhLuan: 8, camXuc: 20 },
  }),
  nhom: () => ({
    ten: '', cheDo: 'tuong-tac', sapXep: 'moi',
    moiLuot: { cuon: 8, binhLuan: 2, camXuc: 5, ghe: 2 },
    moiNgay: { binhLuan: 4, camXuc: 10, ghe: 4 },
    diemToiThieu: 6, diemBinhLuan: 8,
    chuDeUuTien: [], giongVan: '', tuNe: [],
    chiBinhLuan: false, tuongTacCheo: false, kichBan: [], quyTac: '',
    baiToiDaNgay: 3,
    gheTuBai: { soBai: 4, nguoiMoiBai: 5 },
    baiTrongNgay: 30, soBaiMoiNguoi: [1, 1],
    theoDoiLai: true, // người được ghé đang theo dõi Trang → Trang theo dõi lại
  }),
  'nhom-feed': () => ({
    ten: 'Feed nhóm',
    moiLuot: { cuon: 8, binhLuan: 3, camXuc: 5 },
    moiNgay: { binhLuan: 8, camXuc: 15 },
    diemToiThieu: 5, diemBinhLuan: 5,
    baiToiDaNgay: 3, moiNhomLuot: 2,
    chuDeUuTien: [], giongVan: '', tuNe: [],
    chiBinhLuan: false, kichBan: [], quyTac: '',
  }),
  'bai-minh': () => ({
    soBai: 10,
    moiLuot: { ghe: 4 }, moiNgay: { ghe: 8 },
    chiNguoiTrongNgay: 7,
    baiTrongNgay: 15, // chỉ tương tác bài đăng trong 15 ngày; không có bài mới thì bỏ qua người đó
    soBaiMoiNguoi: [1, 3], // tương tác ngẫu nhiên 1–3 bài mỗi người
    theoDoiLai: true, // người đã theo dõi Trang → Trang theo dõi lại
  }),
};

const laObj = (x) => x && typeof x === 'object' && !Array.isArray(x);

function dien(macDinh, giaTri) {
  const ra = { ...macDinh };
  for (const [k, v] of Object.entries(giaTri || {})) {
    if (v === undefined || v === null) continue;
    ra[k] = laObj(macDinh[k]) && laObj(v) ? { ...macDinh[k], ...v } : v;
  }
  return ra;
}

export function tranNgay(trang) {
  return { ...MAC_DINH_TRAN, ...(trang?.tranNgay || {}) };
}

export function khongGheLai(trang) {
  const n = Number(trang?.khongGheLaiTrongNgay);
  return Number.isFinite(n) && n >= 0 ? n : 14;
}

/** Khối cấu hình chung "Kêu gọi tương tác chéo" (cfg.keuGoiCheo), gắn vào từng Trang lúc đọc cấu hình. */
export const CHEO = Symbol.for('xkfb.keuGoiCheo');
export const TI_LE_TRAN_CHEO = 0.65;
const MAC_DINH_CHEO = () => ({
  bat: true, nhom: [], kho: [], noiDung: 'tron', tiLeAI: 30,
  moiNgay: 15, moiLuot: 2, moiNhomNgay: 5, khongLapNgay: 2, boTrang: [],
  lich: ['08:30', '11:30', '15:00', '19:30'], // chỉ dùng khi tắt nhịp (chạy theo mốc giờ)
});

export function cauHinhCheo(kc) {
  const md = MAC_DINH_CHEO();
  const c = dien(MAC_DINH_CHEO(), laObj(kc) ? kc : {});
  // Sửa tay JSON sai kiểu không được làm vỡ mọi nguồn hay bỏ mất trần: mảng sai → [], số sai → mặc định.
  for (const k of ['nhom', 'kho', 'boTrang']) c[k] = Array.isArray(c[k]) ? c[k].filter((x) => typeof x === 'string') : [];
  for (const k of ['tiLeAI', 'moiNgay', 'moiLuot', 'moiNhomNgay', 'khongLapNgay']) {
    const n = Number(c[k]);
    c[k] = c[k] !== null && c[k] !== '' && Number.isFinite(n) && n >= 0 ? n : md[k];
  }
  if (!['tron', 'kho', 'ai'].includes(c.noiDung)) c.noiDung = md.noiDung;
  c.lich = Array.isArray(c.lich) ? c.lich.filter((m) => typeof m === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(m)) : md.lich;
  return c;
}

/** Nguồn ảo của một Trang; null khi module tắt, Trang bị loại, hoặc chưa có nhóm.
 *  Hạn ngày = min(moiNgay, 65% trần bình luận/ngày của Trang). */
export function nguonCheo(kc, trang) {
  if (!laObj(kc)) return null;
  const c = cauHinhCheo(kc);
  if (c.bat === false || !c.nhom.some((u) => idNhom(u)) || c.boTrang.includes(trang?.ma)) return null;
  const tran = Math.floor(TI_LE_TRAN_CHEO * tranNgay(trang).binhLuan);
  return {
    ...c, id: 'keu-goi-cheo', loai: 'keu-goi-cheo', ten: 'Kêu gọi tương tác chéo', bat: true, lich: c.lich, chung: true,
    moiLuot: { binhLuan: c.moiLuot }, moiNgay: { binhLuan: Math.max(0, Math.min(c.moiNgay, tran)) },
    moiNgayCaiDat: c.moiNgay,
  };
}

export function dsNguon(trang) {
  const cheo = nguonCheo(trang?.[CHEO], trang);
  return cheo ? [...dsNguonRieng(trang), cheo] : dsNguonRieng(trang);
}

function dsNguonRieng(trang) {
  if (!Array.isArray(trang?.nguon)) {
    return [dien({ id: 'bang-tin', loai: 'bang-tin', bat: true, lich: [], ...MAC_DINH['bang-tin']() }, {
      lich: trang?.lich, moiLuot: trang?.moiLuot, moiNgay: trang?.moiNgay,
    })];
  }
  return trang.nguon.map((n) => {
    const md = MAC_DINH[n?.loai] ? MAC_DINH[n.loai]() : {};
    return dien({ bat: true, lich: [], ...md }, n);
  });
}

export function layNguon(trang, id) {
  const n = dsNguon(trang).find((x) => x.id === id);
  if (!n) throw new Error(`Không có nguồn "${id}" trong Trang ${trang?.ma ?? ''}`.trim());
  return n;
}

export function idNhom(url) {
  const m = String(url || '').match(/^https?:\/\/(?:www\.|m\.|web\.)?facebook\.com\/groups\/([A-Za-z0-9._-]+)/i);
  return m ? m[1] : null;
}

const MOC = /^([01]\d|2[0-3]):[0-5]\d$/;

export function kiemTrang(trang) {
  const loi = [];
  const canhBao = [];
  const ds = dsNguon(trang);
  const daCo = new Set();
  for (const n of ds) {
    const ten = `Nguồn "${n.id}"`;
    if (typeof n.id !== 'string' || !/^[a-z0-9-]+$/.test(n.id)) loi.push(`${ten}: id chỉ gồm chữ thường không dấu, số, gạch nối.`);
    if (daCo.has(n.id)) loi.push(`${ten}: id bị trùng.`);
    daCo.add(n.id);
    if (!LOAI_NGUON.includes(n.loai)) loi.push(`${ten}: loại "${n.loai}" không hỗ trợ.`);
    if (n.loai === 'nhom') {
      if (!idNhom(n.url)) loi.push(`${ten}: link nhóm phải dạng https://www.facebook.com/groups/<số hoặc tên>.`);
      if (!CHE_DO_NHOM.includes(n.cheDo)) loi.push(`${ten}: chế độ "${n.cheDo}" không hỗ trợ.`);
      if (!Array.isArray(n.kichBan) || n.kichBan.some((x) => typeof x !== 'string')) loi.push(`${ten}: kichBan phải là danh sách câu mẫu.`);
      else if (n.kichBan.some((x) => x.length > 300)) loi.push(`${ten}: mỗi câu mẫu trong kichBan tối đa 300 ký tự.`);
      if (typeof n.quyTac !== 'string') loi.push(`${ten}: quyTac phải là chữ.`);
      else if (n.quyTac.length > 1500) loi.push(`${ten}: quyTac tối đa 1500 ký tự.`);
      if (typeof n.chiBinhLuan !== 'boolean') loi.push(`${ten}: chiBinhLuan phải là true / false.`);
      if (typeof n.tuongTacCheo !== 'boolean') loi.push(`${ten}: tuongTacCheo phải là true / false.`);
      if (n.chiBinhLuan && n.cheDo === 'ghe') canhBao.push(`${ten}: "chỉ bình luận" không có tác dụng ở chế độ chỉ ghé.`);
    }
    if (n.loai === 'nhom-feed') {
      if (!Array.isArray(n.kichBan) || n.kichBan.some((x) => typeof x !== 'string')) loi.push(`${ten}: kichBan phải là danh sách câu mẫu.`);
      if (typeof n.quyTac !== 'string') loi.push(`${ten}: quyTac phải là chữ.`);
      if (typeof n.chiBinhLuan !== 'boolean') loi.push(`${ten}: chiBinhLuan phải là true / false.`);
      if (!(Number.isInteger(n.moiNhomLuot) && n.moiNhomLuot >= 1)) loi.push(`${ten}: moiNhomLuot phải là số nguyên ≥ 1.`);
    }
    for (const m of n.lich || []) if (!MOC.test(m)) loi.push(`${ten}: mốc giờ "${m}" phải dạng HH:MM.`);
    for (const nhom of ['moiLuot', 'moiNgay']) {
      for (const [k, v] of Object.entries(n[nhom] || {})) {
        if (!(Number.isFinite(v) && v >= 0)) loi.push(`${ten}: ${nhom}.${k} phải là số ≥ 0.`);
      }
    }
  }
  const tran = tranNgay(trang);
  for (const [k, v] of Object.entries(tran)) {
    if (!(Number.isFinite(v) && v >= 0)) loi.push(`Trần mỗi ngày ${k} phải là số ≥ 0.`);
  }
  const tongBL = ds.filter((n) => n.bat !== false).reduce((s, n) => s + (n.moiNgay?.binhLuan || 0), 0);
  if (tongBL > tran.binhLuan) canhBao.push(`Tổng bình luận/ngày của các nguồn (${tongBL}) lớn hơn trần của Trang (${tran.binhLuan}); trần sẽ chặn trước.`);
  if (tran.binhLuan > 20) canhBao.push(`Trần ${tran.binhLuan} bình luận/ngày khá cao; nên giữ ≤ 20 để Trang an toàn.`);
  return { loi, canhBao };
}

const LOAI_SO = { camXuc: 'cam_xuc', binhLuan: 'binh_luan', ghe: 'ghe' };

/**
 * Hạn mức còn lại cho một lượt của nguồn = min(moiLuot, moiNgay − đã làm hôm nay ở nguồn, tranNgay − đã làm hôm nay ở mọi nguồn).
 * Cảm xúc / bình luận làm khi ghé người (ghe:true) không trừ hạn của nguồn nhưng trừ trần Trang.
 * Trường không có ở nguồn → chỉ áp trần. Kèm `tran`: phần trần Trang còn lại (dùng khi ghé người).
 */
export function hanMuc(trang, nguon, dong = docSo(), now = new Date()) {
  const tran = tranNgay(trang);
  const ra = { tran: {} };
  for (const [k, loai] of Object.entries(LOAI_SO)) {
    const conTran = Math.max(0, tran[k] - demHomNay(trang.ma, loai, dong, now));
    ra.tran[k] = conTran;
    const gioiHan = [conTran];
    const luot = nguon?.moiLuot?.[k];
    const ngay = nguon?.moiNgay?.[k];
    if (Number.isFinite(luot)) gioiHan.push(luot);
    if (Number.isFinite(ngay)) {
      gioiHan.push(ngay - demHomNay(trang.ma, loai, dong, now, { nguon: nguon.id, tinhGhe: k === 'ghe' }));
    }
    ra[k] = Math.max(0, Math.min(...gioiHan));
  }
  return ra;
}

/** Nguồn còn việc để làm với hạn mức này không (để khỏi mở Chrome vô ích). */
export function conViec(nguon, han) {
  if (nguon.loai === 'bang-tin') return han.camXuc > 0;
  if (nguon.loai === 'bai-minh') return han.ghe > 0;
  if (nguon.loai === 'keu-goi-cheo') return han.binhLuan > 0;
  if (nguon.loai === 'nhom-feed') return (nguon.chiBinhLuan ? han.binhLuan : han.camXuc) > 0;
  if (nguon.loai === 'nhom') {
    const tuongTac = nguon.cheDo !== 'ghe' && (nguon.chiBinhLuan ? han.binhLuan : han.camXuc) > 0;
    const ghe = nguon.cheDo !== 'tuong-tac' && han.ghe > 0;
    return tuongTac || ghe;
  }
  return false;
}
