// Nguồn "bảng tin": lướt bảng tin của Trang → AI chấm → thả cảm xúc + bình luận trong hạn mức (hành vi 0.2.0).
import fs from 'node:fs';
import path from 'node:path';
import { ngauNhien, nguNgauNhien, DATA, ngayVN, ghi } from '../lib/chung.mjs';
import { cuonChuot } from '../lib/trinh-duyet.mjs';
import { luotBangTin, locBai, khoaBai, thaCamXuc, binhLuan, veDauBangTin, docNhanOSoan, coTenTrang, conTrenTrang, layLinkBai, xemVideo, moTaXemVideo } from '../lib/bang-tin.mjs';
import { chamBai } from '../lib/cham-bai.mjs';
import { daXuLy, cauGanDay } from '../lib/so-ghi.mjs';

const CONG_CU = { chamBai, thaCamXuc, binhLuan, docNhanOSoan, veDauBangTin, cuonChuot, conTrenTrang, layLinkBai, xemVideo, ngu: nguNgauNhien };

/** Tương tác với danh sách bài đang hiện trên trang (bảng tin hoặc nhóm). Dùng chung cho nguồn nhóm.
 *  ngCanh.chiBinhLuan: chỉ bình luận (không thả cảm xúc), số bài theo hạn bình luận.
 *  kiemNhan: trước mỗi bài mở ô bình luận đọc nhãn "Bình luận dưới tên …" (không gõ); không phải tên Trang → bỏ bài
 *  (feed nhóm trộn nhóm Trang đã vào với nhóm chỉ tài khoản cá nhân vào). */
export async function tuongTacBai(phien, tatCa, { ngCanh, diemToiThieu = 6, diemBinhLuan = 0, nhanDem = 'bảng tin', kiemNhan = false } = {}) {
  const { cfg, trang, page, thu, so, han, tom } = phien;
  const { chamBai, thaCamXuc, binhLuan, docNhanOSoan, veDauBangTin, cuonChuot, conTrenTrang, layLinkBai, xemVideo, ngu: nguNgauNhien } = { ...CONG_CU, ...(phien.cc || {}) };
  // Bài chưa có link (mốc giờ chưa được rê chuột) → lấy link trước khi ghi sổ, để app mở được bài. Khoá chống trùng giữ nguyên.
  // Bài có video → ở lại xem (≤ 3 phút xem hết, dài hơn xem một đoạn) trước khi tương tác. Hỏng thì bỏ qua, không tính lỗi.
  const xem = async (b, id, khoa) => {
    const kq = await Promise.resolve().then(() => xemVideo(page, id, { khoa })).catch(() => null);
    if (kq) phien.ghi(`${moTaXemVideo(kq)} — ${b.tacGia}`);
  };
  const boSungLink = async (b, id) => {
    if (!b.link && !thu) b.link = (await Promise.resolve().then(() => layLinkBai(page, id)).catch(() => null)) || null;
  };
  const chiBL = Boolean(ngCanh?.chiBinhLuan);
  const ma = trang.ma;
  let ungVien = locBai(tatCa, (k) => daXuLy(ma, k, so));
  // Facebook chỉ giữ khoảng 18 bài quanh chỗ đang xem: bài ở đầu bảng tin bị gỡ hẳn khi cuộn xa, cuộn lên không hiện lại.
  // Chỉ chấm bài còn trên trang (không đọc được → giữ nguyên), để khỏi chọn bài không thể quay lại tương tác.
  const con = await conTrenTrang(page, ungVien.map((b) => b.id));
  if (con) {
    const truoc = ungVien.length;
    ungVien = ungVien.filter((b) => con.has(b.id));
    if (ungVien.length < truoc) phien.ghi(`${truoc - ungVien.length} bài đã trôi khỏi trang (Facebook gỡ khi cuộn xa) — không chấm`);
  }
  phien.ghi(`${nhanDem}: ${tatCa.length} bài, ${ungVien.length} bài hợp lệ để chấm`);
  if (!ungVien.length) return;

  const cham = await chamBai(cfg.ai, trang, ungVien.slice(0, 20), cauGanDay(ma, 8, so), ngCanh);
  const theoId = new Map(ungVien.map((b) => [b.id, b]));
  const chon = cham.filter((c) => c.nen && c.diem >= diemToiThieu).sort((a, b) => b.diem - a.diem);
  phien.ghi(`AI chọn ${chon.length}/${cham.length} bài`);
  if (thu) luuBanThu(phien, cham, theoId);

  // Bài không chọn → ghi bỏ qua để lượt sau không chấm lại
  for (const c of cham.filter((c) => !chon.includes(c))) {
    const b = theoId.get(c.id);
    phien.ghiSo({ loai: 'bo_qua', khoa: khoaBai(b), tacGia: b.tacGia, ghiChu: c.lyDo });
  }

  // Chọn theo điểm (giới hạn cảm xúc / bình luận còn lại), rồi làm theo thứ tự trên trang:
  // về đầu trang và cuộn dần xuống, vì Facebook gỡ bài ở xa khỏi trang.
  const lam = chiBL
    ? chon.filter((c) => c.binhLuan && c.diem >= diemBinhLuan).slice(0, thu ? 4 : Math.max(0, han.binhLuan))
    : chon.slice(0, thu ? 4 : Math.max(0, han.camXuc));
  const duocBL = new Set(
    lam.filter((c) => c.binhLuan && c.diem >= diemBinhLuan).slice(0, thu ? 99 : Math.max(0, han.binhLuan)).map((c) => c.id),
  );
  lam.sort((x, y) => theoId.get(x.id).thuTu - theoId.get(y.id).thuTu);
  if (lam.length) await veDauBangTin(page);
  let daThu = 0;
  for (const c of lam) {
    const baiDau = daThu++ === 0;
    const b = theoId.get(c.id);
    const khoa = khoaBai(b);
    const muonBL = duocBL.has(c.id);
    try {
      if (kiemNhan) {
        const nhan = await docNhanOSoan(page, c.id, { khoa });
        if (!nhan) {
          // Chưa đọc được nhãn (ô soạn mở chậm / không có nút bình luận): bỏ lượt này, không ghi sổ → lượt sau thử lại.
          phien.ghi(`bỏ bài ${b.tacGia}${b.nhom ? ` (${b.nhom})` : ''} lượt này: không mở được ô bình luận để kiểm tên Trang`);
          continue;
        }
        if (!coTenTrang(nhan, trang.ten)) {
          const ly = `không bình luận được dưới tên Trang (ô soạn: "${String(nhan).slice(0, 60)}")`;
          phien.ghi(`bỏ bài ${b.tacGia}${b.nhom ? ` (${b.nhom})` : ''}: ${ly}`);
          phien.ghiSo({ loai: 'bo_qua', khoa, tacGia: b.tacGia, ghiChu: ly.slice(0, 200) });
          continue;
        }
      }
      if (chiBL) {
        if (!thu) {
          await cuonChuot(page, ngauNhien(1, 3));
          await xem(b, c.id, khoa);
        }
      } else if (thu) {
        phien.ghi(`${await thaCamXuc(page, c.id, c.camXuc, { thu, khoa })} — ${b.tacGia}`);
      } else {
        await cuonChuot(page, ngauNhien(1, 3)); // lướt qua lại một chút trước khi dừng ở bài
        await xem(b, c.id, khoa);
        const cx = await thaCamXuc(page, c.id, c.camXuc, { khoa });
        await boSungLink(b, c.id);
        phien.ghiSo({ loai: 'cam_xuc', khoa, tacGia: b.tacGia, camXuc: cx, link: b.link, noiDungBai: b.noiDung.slice(0, 200) });
        tom.camXuc++;
        phien.ghi(`${cx} — ${b.tacGia}: ${b.noiDung.slice(0, 60).replace(/\n/g, ' ')}`);
        await nguNgauNhien(3000, 8000);
      }
      if (muonBL) {
        await binhLuan(page, c.id, c.binhLuan, trang.ten, { thu, khoa });
        await boSungLink(b, c.id);
        phien.ghiSo({ loai: 'binh_luan', khoa, tacGia: b.tacGia, link: b.link, noiDung: c.binhLuan, noiDungBai: b.noiDung.slice(0, 200) });
        if (!thu) tom.binhLuan++;
        phien.ghi(`bình luận ${b.tacGia}: "${c.binhLuan}"${thu ? ' (gõ thử rồi xoá)' : ''}`);
      }
      if (thu) tom.duKien.push({ tacGia: b.tacGia, link: b.link, camXuc: chiBL ? null : c.camXuc, binhLuan: muonBL ? c.binhLuan : null });
    } catch (e) {
      if (/BI_CHAN|SAI_DANH_TINH/.test(e.message)) throw e;
      tom.loi++;
      phien.ghi(`lỗi ở bài ${b.tacGia}: ${e.message}`);
      phien.ghiSo({ loai: 'loi', khoa, tacGia: b.tacGia, ghiChu: e.message.slice(0, 200) });
      // Bài đầu (gần đầu trang nhất) đã không tìm lại được thì các bài sau cũng vậy — đỡ ~1 phút mỗi bài.
      if (baiDau && /bài không còn trên bảng tin/.test(e.message)) {
        phien.ghi('dừng lượt sớm: không tìm lại được bài đầu tiên');
        break;
      }
    }
    // nghỉ giữa hai bài như người đọc tiếp
    if (thu) await nguNgauNhien(3000, 6000);
    else await nguNgauNhien(muonBL ? 40_000 : 8_000, muonBL ? 110_000 : 25_000);
  }
}

export async function chay(phien) {
  const tatCa = await luotBangTin(phien.page, { cuon: phien.nguon.moiLuot?.cuon ?? 10 });
  await tuongTacBai(phien, tatCa);
}

function luuBanThu(phien, cham, theoId) {
  const p = path.join(DATA, 'thu', `${ngayVN()}-${phien.trang.ma}-${phien.nguon.id}-${Date.now()}.json`);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, JSON.stringify(cham.map((c) => ({ ...c, bai: theoId.get(c.id) })), null, 2));
  phien.ghi(`kết quả chấm lưu ở ${p}`);
}
