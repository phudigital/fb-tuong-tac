// Nguồn "nhóm": vào một nhóm Trang đã tham gia, rồi tuỳ chế độ:
//   tuong-tac — AI chấm bài trong nhóm (ngữ cảnh nhóm), thả cảm xúc + bình luận dưới tên Trang;
//   ghe       — lấy người bình luận ở các bài nhiều bình luận nhất, ghé trang cá nhân của họ;
//   ca-hai    — gom người trước, tương tác tại nhóm, rồi đi ghé.
import { ghiCauHinh, layTrang, nguNgauNhien } from '../lib/chung.mjs';
import { kiemBiChan } from '../lib/trinh-duyet.mjs';
import { luotBangTin, khoaBai, dungBai, docNhanOSoan, coTenTrang } from '../lib/bang-tin.mjs';
import { docNguoiBinhLuan } from '../lib/binh-luan.mjs';
import { gheNhieu, coTuNe } from '../lib/ghe.mjs';
import { dsTheoDoiDaLuu } from '../lib/theo-doi.mjs';
import { idNhom } from '../lib/nguon.mjs';
import { tuongTacBai } from './bang-tin.mjs';

export function urlNhom(nguon) {
  const id = idNhom(nguon.url);
  if (!id) throw new Error(`Nguồn "${nguon.id}": link nhóm không đúng dạng facebook.com/groups/…`);
  return nguon.sapXep === 'moi' ? `https://www.facebook.com/groups/${id}/?sorting_setting=CHRONOLOGICAL` : nguon.url;
}

/** Trang đã vào nhóm và bình luận được dưới tên Trang chưa (thuần). */
export function danhGiaVaoNhom({ coNutThamGia, nhanOSoan, tenTrang }) {
  if (coNutThamGia) return 'TRANG_CHUA_VAO_NHOM';
  if (!coTenTrang(nhanOSoan, tenTrang)) return 'TRANG_CHUA_VAO_NHOM';
  return 'ok';
}

/** Bỏ bài cũ hơn baiToiDaNgay (tuổi không rõ thì giữ) và bài có từ né ở nội dung hoặc tên tác giả. */
export function locBaiNhom(bai, nguon) {
  const toiDa = nguon.baiToiDaNgay ?? 3;
  const tuNe = nguon.tuNe || [];
  return bai.filter((b) => (b.tuoiNgay == null || b.tuoiNgay <= toiDa) && !coTuNe(b.noiDung, tuNe) && !coTuNe(b.tacGia, tuNe));
}

/**
 * Chạy trong trình duyệt: tên nhóm + nhãn các nút ở ĐẦU trang nhóm (trên bảng tin, ngoài bài viết / hộp thoại / cột phụ —
 * để thẻ "Tham gia nhóm" của nhóm khác được chia sẻ trong bài không bị tính). Chỉ đọc.
 * Gọi với { id, danhDau: true } thì gắn data-xkfb-tham-gia lên nút "Tham gia nhóm" ở đầu trang để bấm đúng nút đó.
 */
export function docDauNhom(arg) {
  const id = typeof arg === 'object' && arg ? arg.id : arg;
  const danhDau = typeof arg === 'object' && arg ? !!arg.danhDau : false;
  const h1 = [...document.querySelectorAll('h1')].map((x) => (x.innerText || '').trim()).find((t) => t && t !== 'Facebook' && !/^Thông báo|^Notifications/.test(t));
  const aTen = [...document.querySelectorAll(`a[href*="/groups/${id}"]`)].map((a) => (a.innerText || '').trim()).find((t) => t.length > 2 && t.length < 120);
  const bai = document.querySelector('[role="feed"], [role="article"]');
  const moc = bai ? bai.getBoundingClientRect().top + window.scrollY : Infinity;
  const nhan = (b) => (b.getAttribute('aria-label') || b.innerText || '').trim();
  const dau = [...document.querySelectorAll('[role="button"]')].filter((b) =>
    b.getClientRects().length && !b.closest('[role="article"], [role="feed"], [role="dialog"], [role="complementary"], [role="banner"]') &&
    b.getBoundingClientRect().top + window.scrollY < moc,
  );
  if (danhDau) {
    const n = dau.find((b) => /^(Tham gia nhóm|Join group)$/i.test(nhan(b)));
    if (n) n.setAttribute('data-xkfb-tham-gia', '1');
  }
  return { ten: h1 || aTen || '', nhanDau: dau.map(nhan).filter((t) => t && t.length < 40) };
}

const NUT_THAM_GIA = /^(Tham gia nhóm|Join group)$/i;
const NUT_DA_VAO = /^(Đã tham gia|Joined)$/i;
const NUT_CHO_DUYET = /^(Hủy yêu cầu|Huỷ yêu cầu|Cancel request|Đã gửi yêu cầu|Requested)$/i;
export { NUT_THAM_GIA, NUT_DA_VAO, NUT_CHO_DUYET };

/** Từ nhãn nút đầu trang (docDauNhom): Trang chưa vào (còn nút Tham gia) / đang chờ duyệt. Thuần. */
export function xetDauNhom(raw = {}) {
  const ds = Array.isArray(raw.nhanDau) ? raw.nhanDau : [];
  const daVao = ds.some((t) => NUT_DA_VAO.test(t));
  const choDuyet = !daVao && ds.some((t) => NUT_CHO_DUYET.test(t));
  return { ten: raw.ten || '', coNutThamGia: !daVao && !choDuyet && ds.some((t) => NUT_THAM_GIA.test(t)), choDuyet };
}

export async function chay(phien) {
  const { trang, nguon, page, thu, han } = phien;
  const id = idNhom(nguon.url);
  await page.goto(urlNhom(nguon), { waitUntil: 'domcontentloaded' });
  await nguNgauNhien(3000, 6000);
  const chan = await kiemBiChan(page);
  if (chan) throw new Error(`BI_CHAN ${chan}`);

  const dau = xetDauNhom(await page.evaluate(docDauNhom, id));
  const tenNhom = nguon.ten || dau.ten || `nhóm ${id}`;
  if (!nguon.ten && dau.ten) {
    nguon.ten = dau.ten;
    try {
      ghiCauHinh((cfg) => {
        const n = (layTrang(cfg, trang.ma).nguon || []).find((x) => x.id === nguon.id);
        if (n && !n.ten) n.ten = dau.ten;
      });
      phien.ghi(`đã lưu tên nhóm "${dau.ten}" vào cấu hình`);
    } catch (e) {
      phien.ghi(`không lưu được tên nhóm: ${e.message}`);
    }
  }

  const tatCa = await luotBangTin(page, { url: null, cuon: nguon.moiLuot?.cuon ?? 8 });
  phien.ghi(`${tenNhom}: đọc ${tatCa.length} bài`);

  // Kiểm vào nhóm: mở ô bình luận của bài đầu, đọc "Bình luận dưới tên …", đóng lại — không gõ chữ nào.
  const baiDau = tatCa.find((b) => !b.quangCao && b.coNutThich);
  const nhanOSoan = baiDau && !dau.coNutThamGia ? await docNhanOSoan(page, baiDau.id, { khoa: khoaBai(baiDau) }) : '';
  if (danhGiaVaoNhom({ coNutThamGia: dau.coNutThamGia, nhanOSoan, tenTrang: trang.ten }) !== 'ok') {
    const lyDo = dau.coNutThamGia ? 'còn nút "Tham gia nhóm"' : `ô bình luận ghi "${nhanOSoan.slice(0, 80) || '(không mở được)'}"`;
    phien.tom.loi++;
    phien.tom.chuaVaoNhom = true;
    phien.ghi(`TRANG_CHUA_VAO_NHOM ${tenNhom}: ${lyDo} — bỏ nguồn này, không gõ chữ nào`);
    phien.ghiSo({ loai: 'loi', khoa: `nhom:${id}`, ghiChu: `TRANG_CHUA_VAO_NHOM ${lyDo}`.slice(0, 200) });
    return;
  }

  // Gom người để ghé trước (bài vẫn còn trên trang), tương tác sau, ghé sau cùng (ghé rời khỏi nhóm).
  const ds = [];
  if (nguon.cheDo !== 'tuong-tac' && (thu || han.ghe > 0)) {
    const { soBai = 4, nguoiMoiBai = 5 } = nguon.gheTuBai || {};
    const bai = locBaiNhom(tatCa, nguon)
      .filter((b) => b.soBinhLuan > 0)
      .sort((a, b) => b.soBinhLuan - a.soBinhLuan)
      .slice(0, soBai);
    for (const b of bai) {
      const loc = await dungBai(page, b.id, khoaBai(b));
      if (!loc) continue;
      const nguoi = await docNguoiBinhLuan(page, loc).catch((e) => {
        phien.ghi(`không đọc được bình luận bài ${b.link || b.id}: ${e.message}`);
        return [];
      });
      const lay = nguoi.filter((n) => n.ten !== b.tacGia).slice(0, nguoiMoiBai);
      phien.ghi(`bài của ${b.tacGia} (${b.soBinhLuan} bình luận): lấy ${lay.length} người`);
      for (const n of lay) ds.push({ ten: n.ten, link: n.link, tu: `nhóm ${tenNhom}`, binhLuanCuaHo: n.noiDung });
      await nguNgauNhien(1500, 3500);
    }
  }

  if (nguon.cheDo !== 'ghe' && (thu || (nguon.chiBinhLuan ? han.binhLuan : han.camXuc) > 0)) {
    await tuongTacBai(phien, locBaiNhom(tatCa, nguon), {
      ngCanh: {
        tenNhom, chuDe: nguon.chuDeUuTien, giongVan: nguon.giongVan,
        chiBinhLuan: Boolean(nguon.chiBinhLuan), tuongTacCheo: Boolean(nguon.tuongTacCheo),
        kichBan: nguon.kichBan || [], quyTac: nguon.quyTac || '',
      },
      diemToiThieu: nguon.diemToiThieu ?? 6,
      diemBinhLuan: nguon.diemBinhLuan ?? 8,
      nhanDem: tenNhom,
    });
  }

  if (nguon.cheDo !== 'tuong-tac') {
    if (nguon.theoDoiLai) phien.nguoiTheoDoi = dsTheoDoiDaLuu(trang.ma); // danh sách nguồn bài của Trang đã đọc, không mở thêm trang
    await gheNhieu(phien, ds);
  }
}
