// Một lượt tương tác cho một Trang: lướt bảng tin → AI chấm → thả cảm xúc + bình luận trong hạn mức.
import fs from 'node:fs';
import path from 'node:path';
import { ghi, ngauNhien, nguNgauNhien, trongGioHoatDong, baoZalo, DATA, ngayVN } from './lib/chung.mjs';
import { moTrinhDuyet, cuonChuot } from './lib/trinh-duyet.mjs';
import { luotBangTin, locBai, khoaBai, thaCamXuc, binhLuan, veDauBangTin } from './lib/bang-tin.mjs';
import { chamBai } from './lib/cham-bai.mjs';
import { giuKhoa, nhaKhoa, dangChay } from './lib/khoa-chay.mjs';
import { docSo, ghiSo, daXuLy, demHomNay, cauGanDay, tamDung, dangTamDung } from './lib/so-ghi.mjs';

/**
 * @param {object} cfg  data/config.json
 * @param {object} trang  một phần tử cfg.trang
 * @param {{thu?: boolean, coGiaoDien?: boolean, boQuaGio?: boolean}} tuyChon
 *   thu: chạy thử — lướt + AI chấm, gõ thử câu vào ô rồi xoá, KHÔNG thả cảm xúc, KHÔNG đăng.
 */
export async function chayLuot(cfg, trang, { thu = false, coGiaoDien = false, boQuaGio = false } = {}) {
  const ma = trang.ma;
  const tag = `[${ma}]${thu ? '[thử]' : ''}`;
  if (!thu && !boQuaGio && !trongGioHoatDong(cfg)) return ghi(`${tag} ngoài giờ hoạt động — bỏ lượt`);
  const dung = dangTamDung(ma);
  if (dung && !thu) return ghi(`${tag} đang tạm dừng tới ${dung.den} (${dung.lyDo}) — bỏ lượt`);

  const so = docSo();
  const conBL = Math.min(trang.moiLuot?.binhLuan ?? 3, (trang.moiNgay?.binhLuan ?? 8) - demHomNay(ma, 'binh_luan', so));
  const conCX = Math.min(trang.moiLuot?.camXuc ?? 6, (trang.moiNgay?.camXuc ?? 20) - demHomNay(ma, 'cam_xuc', so));
  if (!thu && conCX <= 0) return ghi(`${tag} đã đủ hạn mức cảm xúc hôm nay — bỏ lượt`);

  if (!giuKhoa(ma, thu ? 'chạy thử' : 'chạy thật')) {
    const d = dangChay(ma);
    return ghi(`${tag} Trang đang có lượt khác chạy (${d?.viec}, từ ${d?.tu}) — bỏ lượt`);
  }
  let ctx, page;
  try {
    ({ ctx, page } = await moTrinhDuyet(ma, { headless: coGiaoDien ? false : cfg.headless !== false }));
  } catch (e) {
    nhaKhoa(ma);
    throw e;
  }
  const tom = { camXuc: 0, binhLuan: 0, loi: 0 };
  try {
    const tatCa = await luotBangTin(page, { cuon: trang.moiLuot?.cuon ?? 10 });
    const ungVien = locBai(tatCa, (k) => daXuLy(ma, k, so));
    ghi(`${tag} bảng tin: ${tatCa.length} bài, ${ungVien.length} bài hợp lệ để chấm`);
    if (!ungVien.length) return tom;

    const cham = await chamBai(cfg.ai, trang, ungVien.slice(0, 20), cauGanDay(ma, 8, so));
    const theoId = new Map(ungVien.map((b) => [b.id, b]));
    const chon = cham.filter((c) => c.nen && c.diem >= 6).sort((a, b) => b.diem - a.diem);
    ghi(`${tag} AI chọn ${chon.length}/${cham.length} bài`);
    if (thu) luuBanThu(ma, cham, theoId);

    // Bài không chọn → ghi bỏ qua để lượt sau không chấm lại
    if (!thu) for (const c of cham.filter((c) => !chon.includes(c))) {
      const b = theoId.get(c.id);
      ghiSo({ trang: ma, loai: 'bo_qua', khoa: khoaBai(b), tacGia: b.tacGia, ghiChu: c.lyDo });
    }

    // Chọn theo điểm (giới hạn cảm xúc / bình luận còn lại), rồi làm theo thứ tự trên bảng tin:
    // về đầu bảng tin và cuộn dần xuống, vì Facebook gỡ bài ở xa khỏi trang.
    const lam = chon.slice(0, thu ? 4 : Math.max(0, conCX));
    const duocBL = new Set(lam.filter((c) => c.binhLuan).slice(0, thu ? 99 : Math.max(0, conBL)).map((c) => c.id));
    lam.sort((x, y) => theoId.get(x.id).thuTu - theoId.get(y.id).thuTu);
    if (lam.length) await veDauBangTin(page);
    let daBL = 0;
    for (const c of lam) {
      const b = theoId.get(c.id);
      const khoa = khoaBai(b);
      const muonBL = duocBL.has(c.id);
      try {
        if (thu) {
          ghi(`${tag} ${await thaCamXuc(page, c.id, c.camXuc, { thu, khoa })} — ${b.tacGia}`);
        } else {
          await cuonChuot(page, ngauNhien(1, 3)); // lướt qua lại một chút trước khi dừng ở bài
          const cx = await thaCamXuc(page, c.id, c.camXuc, { khoa });
          ghiSo({ trang: ma, loai: 'cam_xuc', khoa, tacGia: b.tacGia, camXuc: cx, link: b.link, noiDungBai: b.noiDung.slice(0, 200) });
          tom.camXuc++;
          ghi(`${tag} ${cx} — ${b.tacGia}: ${b.noiDung.slice(0, 60).replace(/\n/g, ' ')}`);
          await nguNgauNhien(3000, 8000);
        }
        if (muonBL) {
          await binhLuan(page, c.id, c.binhLuan, trang.ten, { thu, khoa });
          if (!thu) {
            ghiSo({ trang: ma, loai: 'binh_luan', khoa, tacGia: b.tacGia, link: b.link, noiDung: c.binhLuan, noiDungBai: b.noiDung.slice(0, 200) });
            tom.binhLuan++;
          }
          daBL++;
          ghi(`${tag} bình luận ${b.tacGia}: "${c.binhLuan}"${thu ? ' (gõ thử rồi xoá)' : ''}`);
        }
      } catch (e) {
        tom.loi++;
        ghi(`${tag} lỗi ở bài ${b.tacGia}: ${e.message}`);
        if (/BI_CHAN|SAI_DANH_TINH/.test(e.message)) {
          if (!thu) tamDung(ma, /BI_CHAN/.test(e.message) ? 24 : 12, e.message);
          await baoZalo(cfg, `${trang.ten}: ${e.message}. Đã tạm dừng tương tác Trang này.`, { tieuDe: 'Facebook: dừng tương tác', muc: 'warn', khoa: `xkfb-${ma}-chan` });
          break;
        }
        if (!thu) ghiSo({ trang: ma, loai: 'loi', khoa, tacGia: b.tacGia, ghiChu: e.message.slice(0, 200) });
      }
      // nghỉ giữa hai bài như người đọc tiếp
      if (thu) await nguNgauNhien(3000, 6000);
      else await nguNgauNhien(muonBL ? 40_000 : 8_000, muonBL ? 110_000 : 25_000);
    }
  } catch (e) {
    tom.loi++;
    ghi(`${tag} lượt hỏng: ${e.message}`);
    if (/BI_CHAN/.test(e.message)) {
      if (!thu) tamDung(ma, 24, e.message);
      await baoZalo(cfg, `${trang.ten}: ${e.message}. Có thể cần đăng nhập lại: npm run dang-nhap -- ${ma}`, { tieuDe: 'Facebook: cần xử lý', muc: 'warn', khoa: `xkfb-${ma}-chan` });
    }
  } finally {
    await ctx.close().catch(() => {});
    nhaKhoa(ma);
  }
  ghi(`${tag} xong lượt: ${tom.camXuc} cảm xúc, ${tom.binhLuan} bình luận, ${tom.loi} lỗi`);
  return tom;
}

function luuBanThu(ma, cham, theoId) {
  const p = path.join(DATA, 'thu', `${ngayVN()}-${ma}-${Date.now()}.json`);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  const ds = cham.map((c) => ({ ...c, bai: theoId.get(c.id) }));
  fs.writeFileSync(p, JSON.stringify(ds, null, 2));
  ghi(`[${ma}][thử] kết quả chấm lưu ở ${p}`);
}
