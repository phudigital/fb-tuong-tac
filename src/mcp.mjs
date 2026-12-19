// Máy chủ MCP (stdio) cho Xây Kênh Facebook: phần mềm ngoài (Claude, Codex, Antigravity…) xem tình trạng, nhật ký,
// hoạt động và thao tác giống người dùng qua đúng bộ máy này, trong các rào an toàn của nó.
//   node src/mcp.mjs        (env XKFB_DATA = thư mục dữ liệu của app)
// Hành động mặc định là CHẠY THỬ. Làm thật cần: bật "Cho phép MCP làm thật" trong app + xac_nhan: true,
// trong giờ hoạt động, Trang không tạm dừng, còn hạn mức nguồn "mcp" và trần ngày của Trang.
import fs from 'node:fs';
import path from 'node:path';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { DATA, docCauHinh, layTrang, ghi, baoZalo } from './lib/chung.mjs';
import { docSo, ghiSo, tamDung, dangTamDung, chuanHoaNguoi } from './lib/so-ghi.mjs';
import { layNguon, hanMuc, khongGheLai } from './lib/nguon.mjs';
import { dangBan, giuKhoa, nhaKhoa } from './lib/khoa-chay.mjs';
import { moTrinhDuyet, kiemBiChan } from './lib/trinh-duyet.mjs';
import { moBai, luotBangTin, khoaBai, thaCamXuc, binhLuan, docNhanOSoan } from './lib/bang-tin.mjs';
import { kiemCau } from './lib/cham-bai.mjs';
import { gheMot, chonNguoi } from './lib/ghe.mjs';
import { kiemNgoai } from './lib/so-ghe-ngoai.mjs';
import { nhanNhatKy } from './lib/phien.mjs';
import { trangThai } from './dieu-khien.mjs';
import { kiemQuyenMCP, nguonMCP, cauHinhChe, locNhatKy, locHoatDong, tuChoiCamXucMCP } from './lib/mcp-cong-cu.mjs';
import { taoViec, docViec } from './lib/viec.mjs';

// stdout là kênh JSON-RPC: mọi console.log (ghi nhật ký) phải sang stderr.
console.log = (...a) => console.error(...a);

const PKG = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf-8'));
const CAM_XUC = ['Thích', 'Yêu thích', 'Thương thương'];

// ---- tiện ích trả kết quả ----
const chu = (x) => ({ content: [{ type: 'text', text: typeof x === 'string' ? x : JSON.stringify(x, null, 2) }] });
const loi = (msg) => ({ content: [{ type: 'text', text: msg }], isError: true });
const boc = (fn) => async (args, extra) => {
  try {
    return await fn(args, extra);
  } catch (e) {
    return loi(String(e?.message || e));
  }
};

/** Báo tiến độ (nếu máy khách gửi progressToken) để việc dài không bị ngắt vì chờ lâu. */
const baoTien = (extra) => {
  const tok = extra?._meta?.progressToken;
  let n = 0;
  return (msg) => {
    if (tok === undefined) return;
    extra.sendNotification({ method: 'notifications/progress', params: { progressToken: tok, progress: ++n, message: msg } }).catch(() => {});
  };
};

/** Chỉ nhận link https facebook.com; đưa về www.facebook.com. */
function linkFacebook(url) {
  let u;
  try {
    u = new URL(String(url));
  } catch {
    throw new Error(`link không hợp lệ: ${url}`);
  }
  if (u.protocol !== 'https:' || !['www.facebook.com', 'facebook.com', 'web.facebook.com', 'm.facebook.com'].includes(u.hostname)) {
    throw new Error('chỉ nhận link https://www.facebook.com/…');
  }
  u.hostname = 'www.facebook.com';
  return u.toString();
}

/** Mở Chrome bằng hồ sơ của Trang, giữ khoá suốt lúc làm; bận → DANG_BAN. Bị chặn / sai danh tính xử lý như lượt thường. */
async function voiChrome(cfg, trang, viec, { thu }, fn) {
  const ma = trang.ma;
  const ban = dangBan(ma);
  if (ban) throw new Error(`DANG_BAN: ${ban.ma} ${ban.viec} từ ${ban.tu}`);
  if (!giuKhoa(ma, `mcp ${viec}`)) {
    const d = dangBan(ma);
    throw new Error(`DANG_BAN: ${d?.ma} ${d?.viec} từ ${d?.tu}`);
  }
  let ctx, page;
  try {
    ({ ctx, page } = await moTrinhDuyet(ma, { headless: cfg.headless !== false }));
  } catch (e) {
    nhaKhoa(ma);
    throw e;
  }
  try {
    return await fn(page);
  } catch (e) {
    if (/BI_CHAN|SAI_DANH_TINH/.test(e.message)) {
      const gio = /BI_CHAN/.test(e.message) ? 24 : 12;
      if (!thu) tamDung(ma, gio, e.message);
      await baoZalo(cfg, `${trang.ten} (qua MCP): ${e.message}. ${thu ? 'Đang chạy thử.' : `Đã tạm dừng Trang này ${gio} giờ.`}`, {
        tieuDe: 'Facebook: dừng tương tác', muc: 'warn', khoa: `xkfb-${ma}-chan`,
      });
    }
    throw e;
  } finally {
    await ctx.close().catch(() => {});
    nhaKhoa(ma);
  }
}

const docNhatKy = () => {
  const p = path.join(DATA, 'chay.log');
  if (!fs.existsSync(p)) return [];
  const kt = fs.statSync(p).size;
  const doc = Math.min(kt, 4 * 1024 * 1024);
  const fd = fs.openSync(p, 'r');
  const buf = Buffer.alloc(doc);
  fs.readSync(fd, buf, 0, doc, kt - doc);
  fs.closeSync(fd);
  const dong = buf.toString('utf-8').split('\n');
  if (doc < kt) dong.shift(); // dòng đầu có thể bị cắt dở
  return dong.filter(Boolean);
};

const ttBai = (b) => ({ tacGia: b.tacGia, noiDung: b.noiDung, link: b.link, nhanGio: b.nhanGio, soCamXuc: b.soCamXuc, soBinhLuan: b.soBinhLuan, daThaCamXuc: b.daThaCamXuc, nhom: b.nhom });

// ---- máy chủ ----
const may = new McpServer({ name: 'xay-kenh-facebook', version: PKG.version });
const DOC = { readOnlyHint: true, openWorldHint: false };
const LAM = { readOnlyHint: false, destructiveHint: true, openWorldHint: true };
const maTrang = z.string().describe('mã Trang, vd. "fb-sooi" (xem trang_thai)');
const xacNhan = z.boolean().default(false).describe('true = làm thật (cần bật quyền trong app). Bỏ trống = chạy thử, không đăng gì');

may.registerTool(
  'trang_thai',
  {
    title: 'Tình trạng',
    description: 'Tình trạng mọi Trang: hôm nay đã làm bao nhiêu / trần ngày, từng nguồn (bảng tin, nhóm, bài của Trang), lịch kế tiếp, tạm dừng, đang chạy, quyền MCP và hạn mức MCP còn lại.',
    annotations: DOC,
  },
  boc(async () => {
    const tt = trangThai();
    const cfg = docCauHinh();
    const so = docSo();
    const m = nguonMCP(cfg);
    tt.mcp = {
      choPhepLamThat: !!cfg.mcp?.choPhepLamThat,
      moiNgay: m.moiNgay,
      conLaiHomNay: Object.fromEntries(cfg.trang.map((t) => {
        const h = hanMuc(t, m, so);
        return [t.ma, { camXuc: h.camXuc, binhLuan: h.binhLuan, ghe: h.ghe }];
      })),
    };
    return chu(tt);
  }),
);

may.registerTool(
  'nhat_ky',
  {
    title: 'Nhật ký',
    description: 'Các dòng nhật ký chạy gần nhất (mới nhất ở cuối). Dạng "[giờ UTC] [mã Trang][nguồn][thử] nội dung".',
    inputSchema: {
      so_dong: z.number().int().min(1).max(500).default(100),
      trang: z.string().optional().describe('chỉ dòng của Trang này'),
      loai: z.enum(['binh_luan', 'cam_xuc', 'ghe', 'loi', 'thu', 'mcp', 'he_thong']).optional(),
      tim: z.string().optional().describe('chứa chữ này (không phân biệt hoa thường)'),
    },
    annotations: DOC,
  },
  boc(async ({ so_dong, trang, loai, tim }) => {
    const ra = locNhatKy(docNhatKy(), { soDong: so_dong, trang, loai, tim });
    return chu(ra.length ? ra.join('\n') : '(không có dòng nào khớp)');
  }),
);

may.registerTool(
  'hoat_dong',
  {
    title: 'Hoạt động',
    description: 'Sổ ghi hành động (mới nhất trước): loai cam_xuc / binh_luan / ghe / bo_qua / loi; nguon = id nguồn ("mcp" là việc làm qua MCP).',
    inputSchema: {
      trang: z.string().optional(),
      nguon: z.string().optional().describe('vd. bang-tin, bai-minh, nhom-123, mcp'),
      loai: z.enum(['cam_xuc', 'binh_luan', 'ghe', 'bo_qua', 'loi', 'tham_gia_nhom']).optional(),
      tu_ngay: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe('YYYY-MM-DD, giờ Việt Nam'),
      gioi_han: z.number().int().min(1).max(500).default(100),
    },
    annotations: DOC,
  },
  boc(async ({ trang, nguon, loai, tu_ngay, gioi_han }) =>
    chu(locHoatDong(docSo(), { trang, nguon, loai, tuNgay: tu_ngay, gioiHan: gioi_han }))),
);

may.registerTool(
  'cau_hinh',
  {
    title: 'Cấu hình',
    description: 'Cấu hình hiện tại (khoá AI đã che). Chỉ đọc — sửa cấu hình làm trong app.',
    annotations: DOC,
  },
  boc(async () => chu(cauHinhChe(docCauHinh()))),
);

may.registerTool(
  'xem_trang_web',
  {
    title: 'Xem trang Facebook',
    description: 'Mở một trang facebook.com bằng hồ sơ Chrome của Trang (như người dùng đang xem), đọc các bài thấy được và chữ trên trang; tuỳ chọn chụp màn hình. Không bấm gì. Trang đang bận → DANG_BAN.',
    inputSchema: {
      trang: maTrang,
      url: z.string().describe('link https://www.facebook.com/…'),
      chup_anh: z.boolean().default(false),
    },
    annotations: { readOnlyHint: true, openWorldHint: true },
  },
  boc(async ({ trang: ma, url, chup_anh }, extra) => {
    const cfg = docCauHinh();
    const trang = layTrang(cfg, ma);
    const link = linkFacebook(url);
    const tien = baoTien(extra);
    ghi(`${nhanNhatKy(ma, 'mcp', { nhan: 'mcp' })} xem ${link.split('?')[0]}`);
    tien('đang mở Chrome');
    return await voiChrome(cfg, trang, 'xem trang', { thu: true }, async (page) => {
      const bai = await luotBangTin(page, { url: link, cuon: 3 });
      tien(`đọc được ${bai.length} bài`);
      const tieuDe = await page.title().catch(() => '');
      const chuTrang = (await page.evaluate(() => document.body?.innerText || '').catch(() => '')).slice(0, 6000);
      const ra = chu({ url: page.url(), tieuDe, tamDung: dangTamDung(ma), bai: bai.map(ttBai), chuTrang });
      if (chup_anh) {
        const anh = await page.screenshot({ type: 'jpeg', quality: 60 });
        ra.content.push({ type: 'image', data: anh.toString('base64'), mimeType: 'image/jpeg' });
      }
      return ra;
    });
  }),
);

may.registerTool(
  'chay_luot',
  {
    title: 'Chạy một lượt',
    description: 'Như nút Chạy thử / Chạy ngay trong app: chạy một nguồn (hoặc mọi nguồn đang bật) của Trang, chạy nền 10–30 phút. Trả ngay ma_viec; xem tiến độ bằng ket_qua_viec. Chạy thật cần thu=false + xac_nhan=true + quyền trong app; việc làm tính vào hạn mức của chính nguồn đó.',
    inputSchema: {
      trang: maTrang,
      nguon: z.string().optional().describe('id nguồn, vd. bang-tin, nhom-123, bai-minh; bỏ trống = mọi nguồn đang bật'),
      thu: z.boolean().default(true).describe('true = chạy thử (đọc, AI chấm, gõ thử rồi xoá; không thả, không đăng)'),
      xac_nhan: xacNhan,
    },
    annotations: LAM,
  },
  boc(async ({ trang: ma, nguon, thu, xac_nhan }) => {
    const cfg = docCauHinh();
    const trang = layTrang(cfg, ma);
    if (nguon) layNguon(trang, nguon);
    let chayThu = true;
    let ghiChu = '';
    if (!thu) {
      const q = kiemQuyenMCP(cfg, trang, { xacNhan: xac_nhan, loai: 'luot' }, docSo());
      if (q.tuChoi) return loi(q.tuChoi);
      chayThu = !q.lamThat;
      if (chayThu) ghiChu = 'Chưa có xac_nhan: true nên chỉ chạy thử.';
    }
    const ban = dangBan(ma);
    if (ban) return loi(`DANG_BAN: ${ban.ma} ${ban.viec} từ ${ban.tu}`);
    const maViec = taoViec(ma, nguon, { thu: chayThu });
    ghi(`${nhanNhatKy(ma, nguon || 'moi-nguon', { nhan: 'mcp', thu: chayThu })} bắt đầu lượt nền ${maViec}`);
    return chu({ ma_viec: maViec, thu: chayThu, ghiChu: ghiChu || undefined, goiY: 'gọi ket_qua_viec sau vài phút' });
  }),
);

may.registerTool(
  'ket_qua_viec',
  {
    title: 'Kết quả việc nền',
    description: 'Trạng thái việc chay_luot: dang-chay / xong / hong, kèm tóm tắt số cảm xúc, bình luận, ghé, lỗi và câu dự kiến (khi chạy thử).',
    inputSchema: { ma_viec: z.string() },
    annotations: DOC,
  },
  boc(async ({ ma_viec }) => {
    const v = docViec(ma_viec);
    return v ? chu(v) : loi(`không có việc "${ma_viec}"`);
  }),
);

may.registerTool(
  'tha_cam_xuc',
  {
    title: 'Thả cảm xúc',
    description: 'Mở bài theo link và thả cảm xúc dưới tên Trang. Chạy thử: chỉ rê chuột mở thanh cảm xúc để kiểm. Mất khoảng 1 phút.',
    inputSchema: {
      trang: maTrang,
      url_bai: z.string().describe('link bài https://www.facebook.com/…'),
      cam_xuc: z.enum(CAM_XUC).default('Thích'),
      xac_nhan: xacNhan,
    },
    annotations: LAM,
  },
  boc(async ({ trang: ma, url_bai, cam_xuc, xac_nhan }, extra) => {
    const cfg = docCauHinh();
    const trang = layTrang(cfg, ma);
    const link = linkFacebook(url_bai);
    const so = docSo();
    const q = kiemQuyenMCP(cfg, trang, { xacNhan: xac_nhan, loai: 'camXuc' }, so);
    if (q.tuChoi) return loi(q.tuChoi);
    const thu = !q.lamThat;
    const tag = nhanNhatKy(ma, 'mcp', { nhan: 'mcp', thu });
    const tien = baoTien(extra);
    tien('đang mở bài');
    return await voiChrome(cfg, trang, 'thả cảm xúc', { thu }, async (page) => {
      const b = await moBai(page, link);
      const khoa = khoaBai(b);
      if (!thu && so.some((d) => d.trang === ma && d.khoa === khoa && d.loai === 'cam_xuc')) return loi('Trang đã thả cảm xúc bài này rồi (theo sổ ghi)');
      tien(`đã mở bài của ${b.tacGia} — kiểm danh nghĩa Trang`);
      const tuChoi = tuChoiCamXucMCP(await docNhanOSoan(page, b.id, { khoa }), trang.ten);
      if (tuChoi) return loi(tuChoi);
      const kq = await thaCamXuc(page, b.id, cam_xuc, { thu, khoa });
      if (!thu && kq !== 'đã có') {
        ghiSo({ trang: ma, nguon: 'mcp', loai: 'cam_xuc', khoa, tacGia: b.tacGia, camXuc: kq, link: b.link || link, noiDungBai: (b.noiDung || '').slice(0, 200) });
      }
      ghi(`${tag} ${thu ? kq : `${kq} — ${b.tacGia}`}`);
      return chu({ thu, ketQua: kq, bai: ttBai(b) });
    });
  }),
);

may.registerTool(
  'binh_luan',
  {
    title: 'Bình luận',
    description: 'Mở bài theo link và bình luận dưới tên Trang. Câu phải qua bộ kiểm (8–200 ký tự, không link / số điện thoại / email / hashtag / mời nhắn tin). Luôn kiểm ô soạn ghi "dưới tên <Trang>" trước khi gõ và kiểm chữ trước khi đăng. Chạy thử: gõ thử rồi xoá. Mất 1–2 phút.',
    inputSchema: {
      trang: maTrang,
      url_bai: z.string().describe('link bài https://www.facebook.com/…'),
      cau: z.string().describe('câu bình luận, tiếng Việt tự nhiên'),
      xac_nhan: xacNhan,
    },
    annotations: LAM,
  },
  boc(async ({ trang: ma, url_bai, cau, xac_nhan }, extra) => {
    const cfg = docCauHinh();
    const trang = layTrang(cfg, ma);
    const link = linkFacebook(url_bai);
    const cauGon = String(cau).replace(/\s+/g, ' ').trim();
    const sai = kiemCau(cauGon);
    if (sai) return loi(`Câu không đạt: ${sai}`);
    const so = docSo();
    const q = kiemQuyenMCP(cfg, trang, { xacNhan: xac_nhan, loai: 'binhLuan' }, so);
    if (q.tuChoi) return loi(q.tuChoi);
    const thu = !q.lamThat;
    const tag = nhanNhatKy(ma, 'mcp', { nhan: 'mcp', thu });
    const tien = baoTien(extra);
    tien('đang mở bài');
    return await voiChrome(cfg, trang, 'bình luận', { thu }, async (page) => {
      const b = await moBai(page, link);
      const khoa = khoaBai(b);
      if (so.some((d) => d.trang === ma && d.khoa === khoa && d.loai === 'binh_luan')) return loi('Trang đã bình luận bài này rồi (theo sổ ghi)');
      tien(`đã mở bài của ${b.tacGia}, đang gõ`);
      await binhLuan(page, b.id, cauGon, trang.ten, { thu, khoa });
      if (!thu) ghiSo({ trang: ma, nguon: 'mcp', loai: 'binh_luan', khoa, tacGia: b.tacGia, link: b.link || link, noiDung: cauGon, noiDungBai: (b.noiDung || '').slice(0, 200) });
      ghi(`${tag} bình luận ${b.tacGia}: "${cauGon}"${thu ? ' (gõ thử rồi xoá)' : ''}`);
      return chu({ thu, cau: cauGon, ketQua: thu ? 'đã gõ thử dưới tên Trang rồi xoá, chưa đăng' : 'đã đăng', bai: ttBai(b) });
    });
  }),
);

may.registerTool(
  'ghe_nguoi',
  {
    title: 'Ghé trang một người',
    description: 'Vào trang cá nhân một người, đọc vài bài gần đây, AI chọn một bài để thả cảm xúc và có thể bình luận dưới tên Trang. Mỗi người tối đa một lần trong N ngày (tính chung mọi nguồn và sổ ghé chung). Chạy thử: trả bài + câu AI định viết, gõ thử rồi xoá. Mất 1–3 phút.',
    inputSchema: {
      trang: maTrang,
      url_nguoi: z.string().describe('link trang cá nhân https://www.facebook.com/…'),
      ten: z.string().optional().describe('tên hiển thị (nếu biết)'),
      xac_nhan: xacNhan,
    },
    annotations: LAM,
  },
  boc(async ({ trang: ma, url_nguoi, ten, xac_nhan }, extra) => {
    const cfg = docCauHinh();
    const trang = layTrang(cfg, ma);
    const link = chuanHoaNguoi(linkFacebook(url_nguoi));
    const so = docSo();
    const q = kiemQuyenMCP(cfg, trang, { xacNhan: xac_nhan, loai: 'ghe' }, so);
    if (q.tuChoi) return loi(q.tuChoi);
    const thu = !q.lamThat;
    const nguoi = { link, ten: ten || link, tu: 'mcp' };
    const ngoai = await kiemNgoai(cfg, [link]);
    if (!chonNguoi([nguoi], { ma, tenTrang: trang.ten, soNgay: khongGheLai(trang), toiDa: 1, so, ngoai, xao: false }).length) {
      return loi(`Không ghé: người này đã được ghé / bỏ qua trong ${khongGheLai(trang)} ngày gần đây, hoặc là chính Trang`);
    }
    const nguon = { ...nguonMCP(cfg), tuNe: [] };
    const h = hanMuc(trang, nguon, so);
    const tag = nhanNhatKy(ma, 'mcp', { nhan: 'mcp', thu });
    const nhat = [];
    const tom = { camXuc: 0, binhLuan: 0, ghe: 0, loi: 0, duKien: [] };
    const tien = baoTien(extra);
    tien('đang mở trang người này');
    return await voiChrome(cfg, trang, 'ghé người', { thu }, async (page) => {
      const phien = {
        cfg, trang, nguon, page, thu, tag, so, tom,
        // hạn mức MCP: trần còn lại = min(hạn mcp, trần ngày) cho từng loại
        han: { ...h, tran: { camXuc: h.camXuc, binhLuan: h.binhLuan, ghe: h.ghe } },
        ghi: (msg) => {
          nhat.push(msg);
          tien(msg);
          ghi(`${tag} ${msg}`);
        },
        ghiSo: (muc) => {
          if (!thu) ghiSo({ trang: ma, nguon: 'mcp', ...muc });
        },
      };
      const kq = await gheMot(phien, nguoi);
      return chu({ thu, ketQua: kq, duKien: tom.duKien, daLam: thu ? undefined : { camXuc: tom.camXuc, binhLuan: tom.binhLuan, ghe: tom.ghe }, nhatKy: nhat });
    });
  }),
);

may.registerTool(
  'tam_dung',
  {
    title: 'Tạm dừng Trang',
    description: 'Tạm dừng mọi việc thật của Trang trong số giờ cho trước (lịch, app, MCP đều dừng). Không rút ngắn được tạm dừng đang có; gỡ tạm dừng chỉ làm trong app.',
    inputSchema: {
      trang: maTrang,
      gio: z.number().min(0.5).max(168).describe('số giờ'),
      ly_do: z.string().max(200).optional(),
    },
    annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
  },
  boc(async ({ trang: ma, gio, ly_do }) => {
    const cfg = docCauHinh();
    layTrang(cfg, ma);
    const cu = dangTamDung(ma);
    const den = new Date(Date.now() + gio * 3600_000);
    if (cu && new Date(cu.den) >= den) return chu({ daTamDung: cu, ghiChu: 'đang tạm dừng lâu hơn, giữ nguyên' });
    const lyDo = `tạm dừng qua MCP${ly_do ? `: ${ly_do}` : ''}`;
    tamDung(ma, gio, lyDo);
    ghi(`${nhanNhatKy(ma, 'mcp', { nhan: 'mcp' })} ${lyDo} (${gio} giờ)`);
    return chu({ daTamDung: dangTamDung(ma) });
  }),
);

await may.connect(new StdioServerTransport());
