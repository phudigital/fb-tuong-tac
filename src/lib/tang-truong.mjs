// Tăng trưởng người theo dõi: mỗi Trang mỗi ngày một dòng [tổng, mới, bỏ], lấy từ Insights qua Worker mxh (chỉ đọc).
// Lần đầu lấy lùi đủ 6 tháng, các lần sau chỉ lấy lại vài ngày cuối. Tệp DATA/tang-truong.json tự cắt dòng quá GIU_NGAY
// ngày (6 Trang × 6 tháng khoảng 30 KB) nên bộ dọn rác không cần đụng tới.
//   { v, capNhat, thuLuc, loi, trang: { <mã>: { id, tu, loi, ngay: { "2026-12-24": [1200, 8, 3] } } } }
// Ngày là ngày của Facebook (giờ Thái Bình Dương, chốt khoảng 14–15 giờ hôm sau giờ Việt Nam) — khớp với Meta Business Suite.
// Cấu hình: cfg.mxhApi (như cho-ghe.mjs). Trang ↔ tài khoản trên Worker: maApi, rồi ma, rồi trùng tên (khi chỉ có một).
import fs from 'node:fs';
import path from 'node:path';
import { DATA, docCauHinh, ghi } from './chung.mjs';
import { batApi, moRong } from './cho-ghe.mjs';

const TEP = () => path.join(DATA, 'tang-truong.json');
const NGAY = 86400_000;
export const GIU_NGAY = 184; // 6 tháng + vài ngày làm mốc so sánh
const CUA_SO = 85; // Insights nhận tối đa 90 ngày một lần hỏi
const LAY_LAI = 3; // số vài ngày cuối còn được Facebook chỉnh → lấy lại
const NGHI = { xong: 6 * 3600_000, loi: 3600_000 }; // dịch vụ nền: 6 giờ một lần, lỗi thì 1 giờ sau thử lại
const SO_DO = 'page_follows,page_daily_follows_unique,page_daily_unfollows_unique';

const DINH_DANG = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' });
/** Ngày theo Facebook của một thời điểm. */
export const ngayFB = (d = new Date()) => DINH_DANG.format(d);
export const congNgay = (ngay, n) => new Date(Date.parse(`${ngay}T00:00:00Z`) + n * NGAY).toISOString().slice(0, 10);

export function docTangTruong() {
  try {
    const d = JSON.parse(fs.readFileSync(TEP(), 'utf-8'));
    if (d && typeof d.trang === 'object' && d.trang) return d;
  } catch {
    // chưa có tệp / tệp hỏng: lấy lại từ đầu, số cũ vẫn còn trên Facebook
  }
  return { v: 1, capNhat: null, thuLuc: null, loi: null, trang: {} };
}

function ghiTep(d) {
  const f = TEP();
  const tam = `${f}.${process.pid}.tmp`; // app và dịch vụ nền có thể ghi cùng lúc
  fs.writeFileSync(tam, JSON.stringify(d));
  fs.renameSync(tam, f);
}

const chuan = (s) => String(s || '').normalize('NFC').trim().toLowerCase();

/** Tài khoản Facebook trên Worker ứng với Trang, không chắc thì null. */
export function timTaiKhoan(trang, ds) {
  const fb = (ds || []).filter((x) => x?.kenh === 'facebook' && x.nen_tang_id);
  if (trang.maApi) return fb.find((x) => x.ma === trang.maApi) ?? null;
  const dung = fb.find((x) => x.ma === trang.ma);
  if (dung) return dung;
  const cungTen = fb.filter((x) => chuan(x.ten) === chuan(trang.ten));
  return cungTen.length === 1 ? cungTen[0] : null;
}

/** Trả lời Insights → { ngày: [tổng, mới, bỏ] }. Mỗi số ghi ở end_time = 0 giờ hôm sau, nên lùi nửa ngày để ra đúng ngày. */
export function docInsights(j) {
  const ra = {};
  const cot = { page_follows: 0, page_daily_follows_unique: 1, page_daily_unfollows_unique: 2 };
  for (const m of j?.data || []) {
    const i = cot[m.name];
    if (i === undefined || m.period !== 'day') continue;
    for (const x of m.values || []) {
      const t = Date.parse(String(x.end_time).replace(/\+0000$/, 'Z'));
      if (!Number.isFinite(t) || !Number.isFinite(x.value)) continue;
      (ra[ngayFB(new Date(t - NGAY / 2))] ??= [null, null, null])[i] = x.value;
    }
  }
  for (const k of Object.keys(ra)) if (ra[k][0] === null) delete ra[k]; // không có tổng thì không vẽ được
  return ra;
}

/** Các khoảng ngày cần hỏi [từ, đến], mới trước: vài ngày cuối, rồi phần cũ còn thiếu cho đủ 6 tháng. */
export function khoangCanLay(tr, hom) {
  const dau = congNgay(hom, -GIU_NGAY);
  const cuoi = Object.keys(tr?.ngay || {}).sort().at(-1);
  const lienMach = tr?.tu && cuoi && cuoi >= congNgay(hom, -CUA_SO + LAY_LAI);
  const ds = [];
  let den = hom;
  if (lienMach) {
    ds.push([congNgay(cuoi, -LAY_LAI), hom]);
    den = congNgay(tr.tu, -1);
  }
  while (den >= dau) {
    const tu = [dau, congNgay(den, -CUA_SO + 1)].sort().at(-1);
    ds.push([tu, den]);
    den = congNgay(tu, -1);
  }
  return ds;
}

/**
 * Facebook trả sẵn dòng "ma" cho ngày chưa có số: mới 0, bỏ 0 nhưng tổng lùi về số cũ → vẽ ra cú tụt giả.
 * Bỏ ngày chưa tới, và hai ngày cuối nếu tổng đổi mà không ai theo dõi / bỏ theo dõi. Thuần, trả bản đã lọc.
 */
export function locDongMa(moi, cu, hom) {
  const ra = {};
  for (const k of Object.keys(moi).sort()) {
    if (k > hom) continue;
    const truoc = congNgay(k, -1);
    const [tong, m, b] = moi[k];
    const tongTruoc = (ra[truoc] ?? cu[truoc])?.[0];
    if (k >= congNgay(hom, -1) && m === 0 && b === 0 && tongTruoc !== undefined && tong !== tongTruoc) continue;
    ra[k] = moi[k];
  }
  return ra;
}

const catCu = (ngay, dau) => Object.fromEntries(Object.entries(ngay).filter(([k]) => k >= dau).sort(([a], [b]) => (a < b ? -1 : 1)));

async function layTrangFB(tr, hom, goi) {
  for (const [i, [tu, den]] of khoangCanLay(tr, hom).entries()) {
    const giay = (ngay) => Date.parse(`${ngay}T12:00:00Z`) / 1000;
    let moi;
    try {
      // Số của ngày D nằm ở end_time 7–8 giờ UTC ngày D+1 → hỏi từ trưa D đến trưa D+1 (UTC).
      moi = docInsights(await goi(`/api/dash/facebook/graph/${tr.id}/insights?metric=${SO_DO}&period=day&since=${giay(tu)}&until=${giay(congNgay(den, 1))}`));
      if (i === 0 && !Object.keys(moi).length) throw new Error('Facebook không trả số theo dõi');
    } catch (e) {
      if (i === 0) throw e;
      return; // phần cũ hỏng: số mới vẫn dùng được, lần sau lấy tiếp từ tr.tu
    }
    Object.assign(tr.ngay, locDongMa(moi, tr.ngay, hom));
    if (!tr.tu || tu < tr.tu) tr.tu = tu;
    if (i > 0) continue;
    try {
      // Tổng của hôm nay: số đang hiện trên Trang, chắc hơn Insights khi ngày chưa chốt.
      const { followers_count: tong } = await goi(`/api/dash/facebook/graph/${tr.id}?fields=followers_count`);
      if (Number.isFinite(tong)) tr.ngay[hom] = [tong, tr.ngay[hom]?.[1] ?? null, tr.ngay[hom]?.[2] ?? null];
    } catch {
      // không có thì dùng số của Insights
    }
  }
}

/** Lấy số mới cho mọi Trang rồi ghi tệp. Trang nào lỗi thì giữ số cũ kèm lý do; lỗi chung (mạng, khoá) cũng không mất số cũ. */
export async function capNhatTangTruong(cfg, { fetchFn = fetch, now = new Date() } = {}) {
  const d = docTangTruong();
  d.thuLuc = now.toISOString();
  d.loi = null;
  const hom = ngayFB(now);
  try {
    if (!batApi(cfg)) throw new Error('chưa cấu hình mxhApi (địa chỉ + tệp khoá của Worker)');
    const khoa = fs.readFileSync(moRong(cfg.mxhApi.khoaFile), 'utf-8').trim();
    const goi = async (duong) => {
      const r = await fetchFn(String(cfg.mxhApi.url).replace(/\/+$/, '') + duong, {
        headers: { Authorization: `Bearer ${khoa}`, 'user-agent': 'xay-kenh-facebook' },
        signal: AbortSignal.timeout(30_000),
      });
      const j = await r.json().catch(() => null);
      if (!r.ok || j?.error) throw new Error(`API ${r.status}: ${String(j?.error?.message ?? j?.error ?? j?.loi ?? 'không đọc được').slice(0, 160)}`);
      return j;
    };
    const taiKhoan = await goi('/api/tai-khoan');
    await Promise.all((cfg.trang || []).map(async (t) => {
      const cu = d.trang[t.ma];
      const tk = timTaiKhoan(t, Array.isArray(taiKhoan) ? taiKhoan : taiKhoan?.tai_khoan);
      if (!tk) {
        d.trang[t.ma] = { id: null, tu: null, ngay: {}, ...cu, loi: 'chưa nối với Worker (kiểm maApi)' };
        return;
      }
      const tr = cu?.id === tk.nen_tang_id ? { ...cu, ngay: { ...cu.ngay } } : { id: tk.nen_tang_id, tu: null, ngay: {} };
      try {
        await layTrangFB(tr, hom, goi);
        tr.loi = null;
      } catch (e) {
        tr.loi = e.message;
      }
      d.trang[t.ma] = tr;
    }));
    const ds = (cfg.trang || []).map((t) => d.trang[t.ma]);
    if (ds.some((x) => !x.loi)) d.capNhat = d.thuLuc;
    else if (ds.length) d.loi = ds[0].loi;
  } catch (e) {
    d.loi = e.message;
  }
  const dau = congNgay(hom, -GIU_NGAY);
  for (const [ma, tr] of Object.entries(d.trang)) {
    tr.ngay = catCu(tr.ngay || {}, dau);
    if (!Object.keys(tr.ngay).length && !(cfg.trang || []).some((t) => t.ma === ma)) delete d.trang[ma]; // Trang đã gỡ, hết số
  }
  ghiTep(d);
  return d;
}

/** Đã tới lúc dịch vụ nền lấy số chưa. */
export function denLuot(d, now = new Date()) {
  if (!d.thuLuc) return true;
  const qua = now - new Date(d.thuLuc);
  return !(qua >= 0) || qua >= (d.capNhat === d.thuLuc ? NGHI.xong : NGHI.loi);
}

let lanThu = 0; // trong bộ nhớ: ghi tệp hỏng (ổ đầy) thì vẫn không gọi API mỗi phút
/** Gọi mỗi vòng của lich.mjs: tự giãn 6 giờ, không ném lỗi. */
export async function tangTruongDinhKy(cfg = docCauHinh(), { now = new Date(), ...them } = {}) {
  try {
    if (!batApi(cfg) || now - lanThu < NGHI.loi || !denLuot(docTangTruong(), now)) return null;
    lanThu = +now;
    const d = await capNhatTangTruong(cfg, { now, ...them });
    if (d.loi) ghi(`[tang-truong] lỗi: ${d.loi}`);
    return d;
  } catch (e) {
    ghi(`[tang-truong] lỗi: ${e.message}`);
    return null;
  }
}
