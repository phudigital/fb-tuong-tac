// Nguồn ảo "Kêu gọi tương tác chéo" (khối chung cfg.keuGoiCheo, áp cho mọi Trang):
// chọn nhóm ít câu nhất hôm nay → kiểm Trang đã vào nhóm → AI chọn bài kêu gọi giao lưu (và viết câu mới khi cần)
// → bình luận câu kêu gọi theo dõi chéo dưới tên Trang. Câu lấy từ kho hoặc AI, không lặp giữa các Trang trong N ngày.
import { ngauNhien, nguNgauNhien } from '../lib/chung.mjs';
import { cuonChuot, kiemBiChan } from '../lib/trinh-duyet.mjs';
import { luotBangTin, khoaBai, binhLuan, veDauBangTin, docNhanOSoan, conTrenTrang, layLinkBai, xemVideo, moTaXemVideo } from '../lib/bang-tin.mjs';
import { goiAI } from '../lib/cham-bai.mjs';
import { danhGiaVaoNhom, docDauNhom, xetDauNhom } from './nhom.mjs';
import {
  chonNhom, locBaiCheo, cauKhoTuoi, cauMoiTuoi, cauGanDayCheo, conLaiNhom, soCauAI, phanCau, taoPromptChonCheo, chuanHoaChonCheo,
  docChoVao, ghiChoVao, xoaChoVao, kiemTruocCheo,
} from '../lib/keu-goi-cheo.mjs';
import { thamGiaNhom } from './tham-gia-nhom.mjs';

export { kiemTruocCheo as kiemTruoc };

const NHOM_MOI_LUOT = 2; // thử tối đa 2 nhóm mỗi lượt

async function moNhom(page, id) {
  await page.goto(`https://www.facebook.com/groups/${id}/?sorting_setting=CHRONOLOGICAL`, { waitUntil: 'domcontentloaded' });
  await nguNgauNhien(3000, 6000);
  const chan = await kiemBiChan(page);
  if (chan) throw new Error(`BI_CHAN ${chan}`);
  return xetDauNhom(await page.evaluate(docDauNhom, id));
}

const CONG_CU = { moNhom, thamGiaNhom, luotBangTin, docNhanOSoan, conTrenTrang, goiAI, veDauBangTin, cuonChuot, xemVideo, binhLuan, layLinkBai, ngu: nguNgauNhien };

export async function chay(phien) {
  const { trang, nguon, thu, so, han } = phien;
  const cc = { ...CONG_CU, ...(phien.cc || {}) };
  const can = thu ? Math.min(2, nguon.moiLuot?.binhLuan ?? 2) : Math.max(0, han.binhLuan);
  if (can <= 0) return;
  const dsNhom = chonNhom(nguon, trang.ma, so, new Date(), docChoVao()).slice(0, NHOM_MOI_LUOT);
  if (!dsNhom.length) {
    phien.ghi('không còn nhóm nào để kêu gọi lúc này (nhóm đã đủ câu hôm nay, hoặc Trang chưa vào nhóm — 3 ngày sau thử lại)');
    return;
  }
  for (const id of dsNhom) {
    const conNhom = conLaiNhom(nguon, trang.ma, so, id);
    if ((await motNhom(phien, cc, id, Math.min(can, conNhom))) > 0) break;
  }
}

/** Trang chưa vào nhóm: bấm "Tham gia nhóm" (chạy thật). Không trả lời câu hỏi / nội quy thay người dùng. Trả 0. */
async function thamGia(phien, cc, nhomId, tenNhom) {
  const { trang, thu } = phien;
  if (thu) {
    phien.ghi(`${tenNhom}: Trang chưa vào nhóm — chạy thật sẽ bấm "Tham gia nhóm"`);
    return 0;
  }
  const { ketQua, chu = '' } = await cc.thamGiaNhom(phien.page, nhomId);
  if (ketQua === 'da-vao') {
    xoaChoVao(trang.ma, nhomId);
    phien.ghi(`${tenNhom}: đã tham gia nhóm — lượt sau bắt đầu kêu gọi ở đây`);
    phien.ghiSo({ loai: 'tham_gia_nhom', khoa: `nhom:${nhomId}`, nhom: nhomId, ghiChu: `đã tham gia ${tenNhom}`.slice(0, 200) });
    return 0;
  }
  ghiChoVao(trang.ma, nhomId);
  const lyDo = {
    'cho-duyet': 'đã bấm Tham gia nhóm, đang chờ quản trị viên duyệt — 3 ngày sau thử lại',
    'can-tra-loi': 'nhóm hỏi câu hỏi / bắt đồng ý nội quy khi tham gia — bộ máy không trả lời thay, cần bạn tự vào nhóm',
  }[ketQua] || `không bấm được Tham gia nhóm (${ketQua}${chu ? `: ${chu.slice(0, 80)}` : ''}) — 3 ngày sau thử lại`;
  phien.ghi(`TRANG_CHUA_VAO_NHOM ${tenNhom}: ${lyDo}`);
  phien.ghiSo({ loai: 'loi', khoa: `nhom:${nhomId}`, ghiChu: `TRANG_CHUA_VAO_NHOM ${tenNhom}: ${lyDo}`.slice(0, 200) });
  return 0;
}

/** Một nhóm: trả số câu đã bình luận (chạy thử: số câu gõ thử). */
async function motNhom(phien, cc, nhomId, can) {
  const { cfg, trang, nguon, page, thu, so, tom } = phien;
  const ma = trang.ma;
  const dau = await cc.moNhom(page, nhomId);
  const tenNhom = dau.ten || `nhóm ${nhomId}`;
  if (dau.choDuyet) {
    if (!phien.thu) ghiChoVao(phien.trang.ma, nhomId);
    phien.ghi(`${tenNhom}: Trang đã xin vào, đang chờ quản trị viên duyệt — 3 ngày sau xem lại`);
    return 0;
  }
  if (dau.coNutThamGia) return thamGia(phien, cc, nhomId, tenNhom);
  const tatCa = await cc.luotBangTin(page, { url: null, cuon: nguon.cuon ?? 8 });
  phien.ghi(`${tenNhom}: đọc ${tatCa.length} bài`);

  // Kiểm vào nhóm: mở ô bình luận bài đầu, đọc "Bình luận dưới tên …", đóng lại — không gõ chữ nào.
  const baiDau = tatCa.find((b) => !b.quangCao && b.coNutThich);
  const nhan = baiDau ? await cc.docNhanOSoan(page, baiDau.id, { khoa: khoaBai(baiDau) }) : '';
  if (!String(nhan || '').trim()) {
    // Không có bằng chứng rõ (bảng tin chưa tải, ô bình luận không mở được): chỉ bỏ lượt này, không khoá nhóm 3 ngày.
    phien.ghi(`${tenNhom}: ${baiDau ? 'không mở được ô bình luận' : 'chưa đọc được bài nào'} để kiểm đã vào nhóm — bỏ nhóm này ở lượt này`);
    return 0;
  }
  if (danhGiaVaoNhom({ coNutThamGia: false, nhanOSoan: nhan, tenTrang: trang.ten }) !== 'ok') {
    const lyDo = `ô bình luận ghi "${String(nhan).slice(0, 80)}"`;
    phien.ghi(`TRANG_CHUA_VAO_NHOM ${tenNhom}: ${lyDo} — bỏ nhóm này 3 ngày, không gõ chữ nào`);
    if (!thu) ghiChoVao(ma, nhomId);
    phien.ghiSo({ loai: 'loi', khoa: `nhom:${nhomId}`, ghiChu: `TRANG_CHUA_VAO_NHOM ${tenNhom}: ${lyDo}`.slice(0, 200) });
    return 0;
  }

  let ungVien = locBaiCheo(tatCa, ma, so);
  const con = await cc.conTrenTrang(page, ungVien.map((b) => b.id));
  if (con) ungVien = ungVien.filter((b) => con.has(b.id));
  ungVien = ungVien.slice(0, 20);
  phien.ghi(`${tenNhom}: ${ungVien.length} bài hợp lệ để xét`);
  if (!ungVien.length) return 0;

  // Câu: kho (chưa Trang nào dùng gần đây) + AI viết thêm theo cài đặt; kho cạn ở chế độ "chỉ kho" thì thôi.
  const n = Math.min(can, ungVien.length);
  const kho = cauKhoTuoi(nguon.kho, so, new Date(), nguon.khongLapNgay ?? 2);
  const soMoi = soCauAI(n, { noiDung: nguon.noiDung, tiLeAI: nguon.tiLeAI, soKho: kho.length });
  if (soMoi === 0 && !kho.length) {
    phien.ghi('kho đã hết câu chưa dùng gần đây (chế độ chỉ kho) — thêm câu vào kho hoặc bật AI viết thêm');
    return 0;
  }
  const mau = [...(nguon.kho || [])].sort(() => Math.random() - 0.5).slice(0, 12);
  const prompt = taoPromptChonCheo(trang, tenNhom, ungVien, { mau, soCauMoi: soMoi ? soMoi + 1 : 0, ganDay: cauGanDayCheo(so, 12) });
  let kq;
  try {
    kq = chuanHoaChonCheo(await cc.goiAI(cfg.ai, prompt), ungVien);
  } catch (e) {
    if (/BI_CHAN|SAI_DANH_TINH/.test(e.message)) throw e;
    if (phien.tom) phien.tom.loi++;
    phien.ghi(`${tenNhom}: AI trả kết quả hỏng (${e.message.slice(0, 120)}) — bỏ nhóm này ở lượt này`);
    return 0;
  }
  const theoId = new Map(ungVien.map((b) => [String(b.id), b]));
  phien.ghi(`AI chọn ${kq.chon.length}/${ungVien.length} bài${soMoi ? `, viết ${kq.cauMoi.length} câu mới` : ''}`);
  const loai = new Set(kq.loai);
  for (const b of ungVien.filter((b) => loai.has(String(b.id)))) {
    phien.ghiSo({ loai: 'bo_qua', khoa: khoaBai(b), tacGia: b.tacGia, ghiChu: 'không phải bài kêu gọi giao lưu' });
  }

  const cau = phanCau(Math.min(n, kq.chon.length), {
    kho, cauMoi: cauMoiTuoi(kq.cauMoi, so, new Date(), nguon.khongLapNgay ?? 2, trang.ten).slice(0, soMoi), noiDung: nguon.noiDung,
  });
  if (kq.chon.length && !cau.length) phien.ghi('không có câu nào dùng được (AI không viết được câu đạt yêu cầu)');
  const lam = cau.map((x, i) => ({ ...x, b: theoId.get(kq.chon[i].id), id: kq.chon[i].id })).sort((x, y) => (x.b.thuTu ?? 0) - (y.b.thuTu ?? 0));
  if (!lam.length) return 0;

  await cc.veDauBangTin(page);
  let dem = 0;
  let daThu = 0;
  for (const { cau: c, tu, b, id: bid } of lam) {
    const baiDauLuot = daThu++ === 0;
    const khoa = khoaBai(b);
    try {
      if (!thu) {
        await cc.cuonChuot(page, ngauNhien(1, 3));
        const xem = await Promise.resolve().then(() => cc.xemVideo(page, bid, { khoa })).catch(() => null);
        if (xem) phien.ghi(`${moTaXemVideo(xem)} — ${b.tacGia}`);
      }
      await cc.binhLuan(page, bid, c, trang.ten, { thu, khoa });
      if (!b.link && !thu) b.link = (await Promise.resolve().then(() => cc.layLinkBai(page, bid)).catch(() => null)) || null;
      phien.ghiSo({
        loai: 'binh_luan', khoa, tacGia: b.tacGia, link: b.link, noiDung: c, noiDungBai: (b.noiDung || '').slice(0, 200), nhom: nhomId, cau: tu,
      });
      dem++;
      if (thu) tom.duKien.push({ tacGia: b.tacGia, link: b.link, camXuc: null, binhLuan: c });
      else tom.binhLuan++;
      phien.ghi(`kêu gọi ở bài ${b.tacGia} (${tu === 'ai' ? 'AI viết' : 'từ kho'}): "${c}"${thu ? ' (gõ thử rồi xoá)' : ''}`);
    } catch (e) {
      if (/BI_CHAN|SAI_DANH_TINH/.test(e.message)) throw e;
      tom.loi++;
      phien.ghi(`lỗi ở bài ${b.tacGia}: ${e.message}`);
      phien.ghiSo({ loai: 'loi', khoa, tacGia: b.tacGia, ghiChu: e.message.slice(0, 200) });
      if (baiDauLuot && /bài không còn trên bảng tin/.test(e.message)) {
        phien.ghi('dừng nhóm này sớm: không tìm lại được bài đầu tiên');
        break;
      }
    }
    if (thu) await cc.ngu(3000, 6000);
    else await cc.ngu(40_000, 110_000);
  }
  return dem;
}
