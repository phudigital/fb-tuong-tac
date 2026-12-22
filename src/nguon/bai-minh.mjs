// Nguồn "người bình luận bài của Trang": gom người đã bình luận (trong chiNguoiTrongNgay ngày), rồi ghé trang cá nhân
// của họ bằng khối ghé dùng chung.
// Có API Worker (cfg.mxhApi) → lấy bình luận qua Graph API vào sổ chờ ghé (lib/cho-ghe.mjs): mỗi bình luận chỉ xong khi
// người viết đã được ghé, lượt lỡ thì lượt sau ghé bù. API hỏng / chưa cấu hình → đọc bảng tin của Trang như cũ.
import { luotBangTin, khoaBai, dungBai } from '../lib/bang-tin.mjs';
import { docNguoiBinhLuan } from '../lib/binh-luan.mjs';
import { gheNhieu, coTuNe } from '../lib/ghe.mjs';
import { dsTheoDoiTrang, theoDoiBu } from '../lib/theo-doi.mjs';
import { nguNgauNhien } from '../lib/chung.mjs';
import { ghiDauVet } from '../lib/dau-vet.mjs';
import { docSo } from '../lib/so-ghi.mjs';
import { khongGheLai } from '../lib/nguon.mjs';
import { batApi, layBinhLuanApi, docHang, ghiHang, nhapHang, dangCho, capNhatSauGhe, thuHong, timNguoiBinhLuan } from '../lib/cho-ghe.mjs';

export async function chay(phien) {
  const { cfg, trang, nguon, thu } = phien;
  let hang = null;
  let ds = [];
  if (batApi(cfg) && nguon.quaApi !== false) {
    try {
      hang = docHang(trang.ma);
      nhapHang(hang, await layBinhLuanApi(cfg, trang, { soBai: nguon.soBai }), { soNgay: nguon.chiNguoiTrongNgay, tenTrang: trang.ten });
    } catch (e) {
      hang = null;
      phien.ghi(`không lấy được bình luận qua API (${e.message}) — đọc bảng tin của Trang như cũ`);
    }
  }
  if (hang) ds = await gomTuSoCho(phien, hang);
  else ds = await gomTuBangTin(phien);
  // Theo dõi lại người đã theo dõi Trang: đọc danh sách người theo dõi (mỗi ngày một lần) trước khi ghé.
  if (nguon.theoDoiLai) phien.nguoiTheoDoi = await dsTheoDoiTrang(phien);
  const kq = await gheNhieu(phien, ds);
  if (hang && !thu) {
    const { xong, bo } = capNhatSauGhe(hang, { ...thamSoCapNhat(phien), so: docSo(), ngoai: kq.ngoai, daChon: kq.daChon });
    ghiHang(trang.ma, hang);
    phien.ghi(`sổ chờ ghé: xong thêm ${xong}, bỏ ${bo}, còn chờ ${dangCho(hang).length}`);
  }
  // Người đã ghé (từ mọi nguồn) mà nay đang theo dõi Trang: theo dõi bù vài người mỗi lượt.
  if (nguon.theoDoiLai) await theoDoiBu(phien);
}

const thamSoCapNhat = ({ trang, nguon }) => ({
  ma: trang.ma,
  tenTrang: trang.ten,
  soNgay: khongGheLai(trang),
  laTuNe: (x) => coTuNe(x.ten, nguon.tuNe || []) || coTuNe(x.noiDung, nguon.tuNe || []),
});

/** Sổ chờ ghé: tìm tên + trang cá nhân cho các bình luận chưa rõ người (cũ trước, tối đa timMoiLuot), đánh dấu xong
 *  những người đã được ghé từ trước, trả danh sách người còn chờ để ghé. */
async function gomTuSoCho(phien, hang) {
  const { trang, nguon, page, thu } = phien;
  capNhatSauGhe(hang, { ...thamSoCapNhat(phien), so: phien.so });
  const cho = dangCho(hang);
  const chuaRo = cho.filter((x) => !x.profile);
  const soTim = Math.min(chuaRo.length, thu ? Number(process.env.XKFB_THU_TIM || 4) : nguon.timMoiLuot ?? 12);
  phien.ghi(`sổ chờ ghé: ${cho.length} bình luận chờ, ${chuaRo.length} chưa rõ người — lượt này tìm ${soTim}`);
  let timRa = 0;
  try {
    for (const x of chuaRo.slice(0, soTim)) {
      try {
        const r = await timNguoiBinhLuan(page, x);
        Object.assign(x, { ten: r.ten || x.ten, profile: r.profile, ghiChu: null });
        timRa++;
      } catch (e) {
        if (/BI_CHAN/.test(e.message)) throw e;
        thuHong(x, e.message.slice(0, 160));
        phien.ghi(`không tìm được người viết bình luận "${x.noiDung.slice(0, 40)}": ${e.message.slice(0, 160)}`);
      }
      await nguNgauNhien(2000, 5000);
    }
  } finally {
    if (!thu) ghiHang(trang.ma, hang); // giữ phần đã tìm được kể cả khi lượt hỏng giữa chừng
  }
  const { xong, bo } = capNhatSauGhe(hang, { ...thamSoCapNhat(phien), so: phien.so });
  const conCho = dangCho(hang).filter((x) => x.profile);
  phien.ghi(`sổ chờ ghé: tìm ra ${timRa} người viết; ${xong} người đã được ghé trước đó, bỏ ${bo}; ${conCho.length} người chờ ghé`);
  return conCho
    .filter((x) => x.profile)
    .map((x) => ({ ten: x.ten || 'người bình luận', link: x.profile, tu: `bài của Trang ${x.link}`, binhLuanCuaHo: x.noiDung }));
}

/** Cách cũ: đọc vài bài gần nhất trên bảng tin của Trang, mở bình luận từng bài để lấy người. */
async function gomTuBangTin(phien) {
  const { trang, nguon, page } = phien;
  if (!trang.url) throw new Error(`Trang ${trang.ma} chưa có "url" (link Fanpage) trong cấu hình — nguồn "${nguon.id}" cần link này`);
  const tatCa = await luotBangTin(page, { url: trang.url, cuon: Math.min(12, Math.ceil(nguon.soBai / 2) + 2) });
  const bai = tatCa.filter((b) => b.soBinhLuan > 0).sort((a, b) => a.thuTu - b.thuTu).slice(0, nguon.soBai);
  phien.ghi(`đọc ${tatCa.length} bài của Trang, ${bai.length} bài có bình luận`);
  const ds = [];
  for (const b of bai) {
    const loc = await dungBai(page, b.id, khoaBai(b));
    if (!loc) {
      const dv = await ghiDauVet(page, 'bài-mình: không tìm lại được bài của Trang', { them: { khoa: khoaBai(b) } });
      phien.ghi(`không tìm lại được bài ${(b.noiDung || '').replace(/\s+/g, ' ').slice(0, 40)}…${dv ? ` (dấu vết: ${dv})` : ''}`);
      continue;
    }
    const nguoi = await docNguoiBinhLuan(page, loc).catch((e) => {
      phien.ghi(`không đọc được bình luận bài ${b.link || b.id}: ${e.message}`);
      return [];
    });
    const hop = nguoi.filter((n) => n.tuoiNgay == null || n.tuoiNgay <= nguon.chiNguoiTrongNgay);
    phien.ghi(`bài ${(b.noiDung || '').replace(/\s+/g, ' ').slice(0, 40)}…: ${nguoi.length} bình luận, ${hop.length} người trong ${nguon.chiNguoiTrongNgay} ngày`);
    for (const n of hop) ds.push({ ten: n.ten, link: n.link, tu: `bài của Trang ${b.link || ''}`.trim(), binhLuanCuaHo: n.noiDung });
    await nguNgauNhien(1500, 3500);
  }
  return ds;
}
