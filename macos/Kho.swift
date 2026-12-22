// Kho dữ liệu chung cho menu và cửa sổ: tình trạng các Trang, dòng nhật ký, sổ hoạt động; các hành động.
import Cocoa
import Foundation
import SwiftUI

// MARK: - Tình trạng (node src/dieu-khien.mjs trang-thai)

struct TamDung: Codable, Hashable { let den: String; let lyDo: String? }
struct DangChay: Codable, Hashable { let pid: Int; let viec: String?; let tu: String? }
struct GanNhat: Codable, Hashable { let ts: String; let loai: String; let tacGia: String? }
struct BinhLuanGan: Codable, Hashable { let ts: String; let tacGia: String?; let noiDung: String?; let link: String? }
/// Trạng thái đăng nhập (src/lib/dang-nhap-tt.mjs): tinhTrang chua | loi | tot | chua-kiem; kq tot | het-phien | bi-chan | sai-trang | loi.
struct DangNhapTT: Codable, Hashable {
    let tinhTrang: String
    let kq: String?, ts: String?, chiTiet: String?
    var tot: Bool { tinhTrang == "tot" }
    var moTa: String {
        switch kq {
        case "het-phien": return "Hết phiên — cần đăng nhập lại"
        case "bi-chan": return "Facebook đòi xác minh"
        case "sai-trang": return "Không ở danh nghĩa Trang"
        case "loi": return "Kiểm lỗi"
        default: return "Lỗi đăng nhập"
        }
    }
    var nhan: (String, Color) {
        switch tinhTrang {
        case "chua": return ("Chưa đăng nhập", .red)
        case "loi": return (moTa, .orange)
        case "tot": return ("Đăng nhập tốt", .green)
        default: return ("Chưa kiểm đăng nhập", .secondary)
        }
    }
}
/// Kết quả lượt vừa chạy theo nhịp (lich-nhip.json).
struct LuotVua: Codable, Hashable {
    let ts: String
    let camXuc: Int, binhLuan: Int, ghe: Int, loi: Int
    let boQua: String?
    let nguon: String?, tenNguon: String?
    var tong: Int { camXuc + binhLuan + ghe }
    var hong: Bool { boQua == nil && tong == 0 }
    var moTa: String {
        if let b = boQua { return "bỏ qua: \(b)" }
        var ds = [(camXuc, "cảm xúc"), (binhLuan, "bình luận"), (ghe, "ghé")].filter { $0.0 > 0 }.map { "\($0.0) \($0.1)" }
        if ds.isEmpty { ds = ["0 tương tác"] }
        if loi > 0 { ds.append("\(loi) lỗi") }
        return ds.joined(separator: ", ")
    }
}
struct TrangTT: Codable, Hashable, Identifiable {
    let ma: String, ten: String, bat: Bool
    let camXuc: Int, camXucToiDa: Int, binhLuan: Int, binhLuanToiDa: Int, loi: Int
    let loiCuoi: String?
    let lich: [String]
    let keTiep: String?
    let lyDoKeTiep: String?
    let luotVua: LuotVua?
    let tamDung: TamDung?
    let dangChay: DangChay?
    let coHoSo: Bool
    let dangNhap: DangNhapTT?
    let ganNhat: GanNhat?
    let binhLuanGanDay: [BinhLuanGan]
    let tranNgay: [String: [Int]]?    // {binhLuan:[đã, trần], camXuc:[…], ghe:[…]}
    let nguon: [NguonTT]?
    let mood: MoodTT?                 // nil: Trang không mood, hoặc bộ máy bản cũ
    var id: String { ma }
    func tran(_ k: String) -> (Int, Int)? {
        guard let v = tranNgay?[k], v.count == 2 else { return nil }
        return (v[0], v[1])
    }
    /// Đã đủ mọi hạn mức trong ngày (cảm xúc / bình luận / ghé có chỉ tiêu > 0).
    var duHomNay: Bool {
        let ds = ["camXuc", "binhLuan", "ghe"].compactMap { tran($0) }.filter { $0.1 > 0 }
        if !ds.isEmpty { return ds.allSatisfy { $0.0 >= $0.1 } }
        return camXucToiDa + binhLuanToiDa > 0 && camXuc >= camXucToiDa && binhLuan >= binhLuanToiDa
    }
    /// Trạng thái hoạt động một Trang, theo thứ tự ưu tiên: đang chạy lượt > đã tắt > tạm dừng > cần đăng nhập > chạy nền tắt > đủ hôm nay > đang hoạt động.
    func hienTrang(dichVuChay: Bool) -> HienTrang {
        if dangChay != nil { return .dangChay }
        if !bat { return .daTat }
        if tamDung != nil { return .tamDung }
        if !coHoSo || dangNhap?.tinhTrang == "loi" || dangNhap?.tinhTrang == "chua" { return .canDangNhap }
        if !dichVuChay { return .chayNenTat }
        if duHomNay { return .duHomNay }
        return .hoatDong
    }
}

enum HienTrang {
    case hoatDong, dangChay, duHomNay, tamDung, canDangNhap, chayNenTat, daTat
    /// Trang có đang được bộ lịch cho chạy không (dùng để làm mờ hàng không hoạt động).
    var chay: Bool { self == .hoatDong || self == .dangChay || self == .duHomNay }
    var nhom: String {
        switch self {
        case .hoatDong, .dangChay, .duHomNay: return "hoạt động"
        case .tamDung: return "tạm dừng"
        case .canDangNhap: return "cần đăng nhập"
        case .chayNenTat, .daTat: return "đã tắt"
        }
    }
    var bieuTuong: String {
        switch self {
        case .hoatDong: return "play.circle.fill"
        case .dangChay: return "bolt.circle.fill"
        case .duHomNay: return "checkmark.circle.fill"
        case .tamDung: return "pause.circle.fill"
        case .canDangNhap: return "exclamationmark.circle.fill"
        case .chayNenTat: return "moon.circle.fill"
        case .daTat: return "stop.circle.fill"
        }
    }
    /// Chấm màu cho menu thanh trên.
    var cham: String {
        switch self {
        case .hoatDong, .duHomNay: return "🟢"
        case .dangChay: return "🔵"
        case .tamDung: return "🟠"
        case .canDangNhap: return "🔴"
        case .chayNenTat, .daTat: return "⚪️"
        }
    }
}
struct NguonTT: Codable, Hashable, Identifiable {
    let id: String, loai: String, ten: String, bat: Bool
    let cheDo: String?
    let lich: [String]
    let keTiep: String?
    let lyDoKeTiep: String?
    let luotVua: LuotVua?
    let homNay: [String: Int]
    let toiDa: [String: Int]
    let canhBao: String?
    var bieuTuong: String {
        switch loai {
        case "bang-tin": return "newspaper"
        case "bai-minh": return "bubble.left.and.bubble.right"
        case "nhom-feed": return "rectangle.stack.person.crop"
        case "keu-goi-cheo": return "megaphone"
        default: return "person.3"
        }
    }
    var tenNgan: String {
        switch loai {
        case "bang-tin": return "Bảng tin"
        case "bai-minh": return "Người bình luận bài của Trang"
        case "nhom-feed": return "Feed nhóm"
        case "keu-goi-cheo": return "Kêu gọi tương tác chéo"
        default: return ten
        }
    }
}
struct TrangThai: Codable { let gioHoatDong: String; let coCuaSo: Bool?; let nhip: String?; let trang: [TrangTT] }

// MARK: - Nhật ký (chay.log)

enum LoaiDong: String, CaseIterable, Identifiable {
    case tatCa = "Tất cả", binhLuan = "Bình luận", camXuc = "Cảm xúc", ghe = "Ghé", loi = "Lỗi", thu = "Chạy thử", mcp = "MCP", heThong = "Hệ thống", khac = "Khác"
    var id: String { rawValue }
    var bieuTuong: String {
        switch self {
        case .binhLuan: return "text.bubble.fill"
        case .camXuc: return "hand.thumbsup.fill"
        case .ghe: return "figure.walk"
        case .mcp: return "cpu"
        case .loi: return "exclamationmark.triangle.fill"
        case .thu: return "flask.fill"
        case .heThong: return "gearshape.fill"
        case .khac, .tatCa: return "info.circle.fill"
        }
    }
    var mau: Color {
        switch self {
        case .binhLuan: return .blue
        case .camXuc: return .pink
        case .ghe: return .green
        case .mcp: return .indigo
        case .loi: return .red
        case .thu: return .purple
        case .heThong: return .gray
        case .khac, .tatCa: return .secondary
        }
    }
}

struct DongNhatKy: Identifiable, Hashable {
    let id: Int
    let luc: Date?
    let ma: String?      // mã Trang, nil nếu dòng hệ thống
    let nguon: String?   // id nguồn ("mcp→nhom-…" khi MCP chạy một nguồn)
    let thu: Bool
    let noiDung: String
    let loai: LoaiDong
}

let CAM_XUC_RE = try! NSRegularExpression(pattern: "^(Thích|Yêu thích|Thương thương|Haha|Wow|Buồn|Phẫn nộ) — ")
// [lúc] [mã Trang][nguồn][thử] nội dung — nguồn và [thử] có thể vắng.
let DONG_RE = try! NSRegularExpression(pattern: "^\\[([^\\]]+)\\] (?:\\[([^\\]]+)\\])?(?:\\[(?!thử\\])([^\\]]+)\\])?(\\[thử\\])? ?(.*)$")

func phanLoai(_ ma: String?, _ thu: Bool, _ s: String, nguon: String? = nil) -> LoaiDong {
    let r = NSRange(s.startIndex..., in: s)
    if s.contains("lỗi") || s.contains("hỏng") || s.contains("BI_CHAN") || s.contains("SAI_DANH_TINH") || s.contains("TRANG_CHUA_VAO_NHOM") {
        if !s.contains(", 0 lỗi") || s.contains("lượt hỏng") { return .loi }
    }
    if nguon?.hasPrefix("mcp") == true { return .mcp }
    if thu { return .thu }
    if ma == "lich" || ma == nil { return .heThong }
    if s.hasPrefix("bình luận ") { return .binhLuan }
    if s.hasPrefix("ghé ") { return .ghe }
    if CAM_XUC_RE.firstMatch(in: s, range: r) != nil { return .camXuc }
    return .khac
}

func docDongNhatKy(_ dong: String, id: Int) -> DongNhatKy {
    let r = NSRange(dong.startIndex..., in: dong)
    guard let m = DONG_RE.firstMatch(in: dong, range: r) else {
        return DongNhatKy(id: id, luc: nil, ma: nil, nguon: nil, thu: false, noiDung: dong, loai: .khac)
    }
    func nhom(_ i: Int) -> String? {
        guard let rr = Range(m.range(at: i), in: dong) else { return nil }
        return String(dong[rr])
    }
    let ma = nhom(2)
    let nguon = nhom(3)
    let thu = nhom(4) != nil
    let nd = nhom(5) ?? ""
    return DongNhatKy(id: id, luc: docNgay(nhom(1)), ma: ma, nguon: nguon, thu: thu, noiDung: nd, loai: phanLoai(ma, thu, nd, nguon: nguon))
}

// MARK: - Sổ ghi (so-ghi.jsonl)

struct HanhDong: Codable, Identifiable, Hashable {
    let ts: String
    let trang: String
    let nguon: String?
    let ghe: Bool?
    let loai: String
    let khoa: String?
    let tacGia: String?
    let camXuc: String?
    let link: String?
    let noiDung: String?
    let noiDungBai: String?
    let ghiChu: String?
    var id: String { ts + trang + loai + (khoa ?? "") }
    var luc: Date { docNgay(ts) ?? .distantPast }
    var tenLoai: String {
        switch loai {
        case "cam_xuc": return "Cảm xúc"
        case "binh_luan": return "Bình luận"
        case "ghe": return "Ghé"
        case "bo_qua": return "Bỏ qua"
        case "theo_doi": return "Theo dõi lại"
        case "tham_gia_nhom": return "Tham gia nhóm"
        case "loi": return "Lỗi"
        default: return loai
        }
    }
    var tomTat: String {
        switch loai {
        case "cam_xuc": return "\(camXuc ?? "Thích") · \(noiDungBai ?? "")"
        case "binh_luan": return noiDung ?? ""
        case "ghe": return [camXuc, noiDung].compactMap { $0 }.joined(separator: " · ")
        default: return ghiChu ?? noiDungBai ?? ""
        }
    }
}

/// Link mở được cho một dòng hoạt động, kèm nhãn nút.
struct LinkMo: Hashable {
    let url: URL
    let nhan: String
    /// true: link đúng bài/người; false: chỉ là chỗ gần đúng (nhóm, tìm kiếm) vì dòng cũ không lưu được link bài.
    let dung: Bool
}

func laUrl(_ s: String?) -> URL? {
    guard let s, s.hasPrefix("http"), let u = URL(string: s) else { return nil }
    return u
}

extension HanhDong {
    /// Link bài nếu có; không thì khoá nếu là URL (trang người được ghé, bài bị bỏ qua…);
    /// không thì nhóm của nguồn (nhom-ID / bl-ID); cuối cùng là tìm bài trên Facebook theo tác giả + đầu nội dung.
    var linkMo: LinkMo? {
        if let u = laUrl(link) { return LinkMo(url: u, nhan: "Mở bài trên Facebook", dung: true) }
        if let u = laUrl(khoa) {
            let nguoi = loai == "ghe" || !(khoa ?? "").contains("/posts/") && !(khoa ?? "").contains("fbid=") && !(khoa ?? "").contains("/reel/") && !(khoa ?? "").contains("/videos/")
            return LinkMo(url: u, nhan: nguoi ? "Mở trang cá nhân trên Facebook" : "Mở bài trên Facebook", dung: true)
        }
        if let n = nguon, let r = n.range(of: #"^(nhom|bl)-(\d+)$"#, options: .regularExpression) {
            let id = n[r].split(separator: "-").last.map(String.init) ?? ""
            if let u = URL(string: "https://www.facebook.com/groups/\(id)") { return LinkMo(url: u, nhan: "Mở nhóm (dòng này không lưu link bài)", dung: false) }
        }
        let doan = (khoa?.split(separator: "|", maxSplits: 1).dropFirst().first.map(String.init) ?? noiDungBai ?? "").prefix(60)
        let q = [tacGia, String(doan)].compactMap { $0 }.joined(separator: " ").trimmingCharacters(in: .whitespaces)
        guard loai != "loi", !q.isEmpty, var c = URLComponents(string: "https://www.facebook.com/search/posts/") else { return nil }
        c.queryItems = [URLQueryItem(name: "q", value: q)]
        return c.url.map { LinkMo(url: $0, nhan: "Tìm bài trên Facebook (dòng này không lưu link bài)", dung: false) }
    }
}

/// Tên người trong một dòng nhật ký tương tác: "bình luận X: …", "Thích — X: …", "ghé X: …", "ghé X dở dang …".
let TEN_TRONG_DONG = try! NSRegularExpression(pattern: "^(?:bình luận |ghé |(?:Thích|Yêu thích|Thương thương|Haha|Wow|Buồn|Phẫn nộ) — )(.+?)(?:: | dở dang)")
let URL_TRONG_DONG = try! NSRegularExpression(pattern: "https?://[^\\s\"')]+")

// MARK: - Kho

final class Kho: ObservableObject {
    static let chung = Kho()

    @Published var trangThai: TrangThai?
    @Published var loiTrangThai: String?
    @Published var dichVuChay = false
    @Published var nhatKy: [DongNhatKy] = []
    @Published var hoatDong: [HanhDong] = [] {
        didSet { chiMucHoatDong = Dictionary(grouping: hoatDong.filter { $0.tacGia != nil }) { "\($0.trang)|\($0.tacGia ?? "")" } }
    }
    private var chiMucHoatDong: [String: [HanhDong]] = [:]

    /// Link cho một dòng nhật ký: link có sẵn trong dòng, hoặc dòng sổ ghi cùng Trang + người + loại, lệch giờ ≤ 3 phút.
    func linkCho(_ d: DongNhatKy) -> LinkMo? {
        let s = d.noiDung, r = NSRange(s.startIndex..., in: s)
        if let m = URL_TRONG_DONG.firstMatch(in: s, range: r), let rr = Range(m.range, in: s), let u = URL(string: String(s[rr])) {
            return LinkMo(url: u, nhan: "Mở link trong dòng", dung: true)
        }
        let loai: String
        switch d.loai {
        case .binhLuan: loai = "binh_luan"
        case .camXuc: loai = "cam_xuc"
        case .ghe: loai = "ghe"
        default: return nil
        }
        guard let ma = d.ma, let luc = d.luc, let m = TEN_TRONG_DONG.firstMatch(in: s, range: r), let rr = Range(m.range(at: 1), in: s) else { return nil }
        let ds = chiMucHoatDong["\(ma)|\(s[rr])"] ?? []
        let gan = ds.filter { $0.loai == loai && abs($0.luc.timeIntervalSince(luc)) < 180 }
            .min { abs($0.luc.timeIntervalSince(luc)) < abs($1.luc.timeIntervalSince(luc)) }
        return gan?.linkMo
    }
    @Published var dangLamMoi = false
    /// Mọi mood (có sẵn trước, rồi tự tạo) — đọc lại cùng lúc làm mới, cho menu đổi mood nhanh.
    @Published var dsMood: [MoodCH] = []

    private var mocNhatKy: (Date, UInt64)?
    private var mocSoGhi: (Date, UInt64)?
    private var hoanThanh: [() -> Void] = []

    var tenTrang: [String: String] {
        Dictionary(uniqueKeysWithValues: (trangThai?.trang ?? []).map { ($0.ma, $0.ten) })
    }

    var canXuLy: [String] {
        var ds: [String] = []
        if trangThai == nil { ds.append("Không đọc được tình trạng: \(loiTrangThai ?? "?")") }
        if !dichVuChay { ds.append("Chạy nền theo lịch đang tắt") }
        for t in trangThai?.trang ?? [] {
            if !t.coHoSo { ds.append("\(t.ten): chưa đăng nhập Facebook") }
            else if let d = t.dangNhap, d.tinhTrang == "loi" {
                ds.append("\(t.ten): \(d.moTa.lowercased())\(d.chiTiet.map { $0.isEmpty ? "" : " — \($0.prefix(120))" } ?? "")")
            }
            if let d = t.tamDung { ds.append("\(t.ten): tạm dừng tới \(gioNgan(d.den)) — \(d.lyDo ?? "")") }
            if t.loi > 0 { ds.append("\(t.ten): \(t.loi) lỗi hôm nay") }
            for n in t.nguon ?? [] {
                if let c = n.canhBao {
                    let chu = c.hasPrefix("TRANG_CHUA_VAO_NHOM") ? "Trang chưa vào nhóm (hoặc không bình luận được dưới tên Trang)"
                        : c.hasPrefix("SO_NGOAI") || c.contains("so-ghe") ? "sổ ghé chung lỗi — lượt ghé bị bỏ" : c
                    ds.append("\(t.ten) · \(n.tenNgan): \(chu)")
                }
                if let l = n.lyDoKeTiep, l.hasPrefix("dừng hôm nay") { ds.append("\(t.ten) · \(n.tenNgan): \(l)") }
            }
        }
        return ds
    }

    /// Làm mới tình trạng (chạy node ở luồng nền).
    func lamMoi(xong: (() -> Void)? = nil) {
        if let xong { hoanThanh.append(xong) }
        if dangLamMoi { return }
        dangLamMoi = true
        DispatchQueue.global(qos: .utility).async {
            let (ma, txt) = MoiTruong.chayMay(["src/dieu-khien.mjs", "trang-thai"])
            let tt = ma == 0 ? try? JSONDecoder().decode(TrangThai.self, from: Data(txt.utf8)) : nil
            let dv = MoiTruong.dangNap(NHAN_DICH_VU)
            let dm = CauHinh.doc().0.dsMood
            DispatchQueue.main.async {
                if self.dsMood != dm { self.dsMood = dm }
                self.trangThai = tt
                self.loiTrangThai = tt == nil ? String(txt.trimmingCharacters(in: .whitespacesAndNewlines).suffix(300)) : nil
                self.dichVuChay = dv
                self.dangLamMoi = false
                let ds = self.hoanThanh
                self.hoanThanh = []
                ds.forEach { $0() }
            }
        }
    }

    private func dauVet(_ duongDan: String) -> (Date, UInt64)? {
        guard let a = try? FileManager.default.attributesOfItem(atPath: duongDan) else { return nil }
        return ((a[.modificationDate] as? Date) ?? .distantPast, (a[.size] as? UInt64) ?? 0)
    }

    /// Đọc tối đa ~600 KB cuối nhật ký nếu tệp đổi.
    func docNhatKy(epBuoc: Bool = false) {
        let p = MoiTruong.tepNhatKy
        let dv = dauVet(p)
        if !epBuoc, let dv, let cu = mocNhatKy, cu == dv { return }
        mocNhatKy = dv
        DispatchQueue.global(qos: .utility).async {
            guard let fh = FileHandle(forReadingAtPath: p) else { return }
            defer { try? fh.close() }
            let co = (try? fh.seekToEnd()) ?? 0
            let doc: UInt64 = 600_000
            try? fh.seek(toOffset: co > doc ? co - doc : 0)
            let data = (try? fh.readToEnd()) ?? Data()
            var txt = String(decoding: data, as: UTF8.self)
            if co > doc, let i = txt.firstIndex(of: "\n") { txt = String(txt[txt.index(after: i)...]) }
            let dong = txt.split(separator: "\n", omittingEmptySubsequences: true).suffix(3000)
            let ds = dong.enumerated().map { docDongNhatKy(String($0.element), id: $0.offset) }
            DispatchQueue.main.async { self.nhatKy = ds }
        }
    }

    func docSoGhi(epBuoc: Bool = false) {
        let p = MoiTruong.tepSoGhi
        let dv = dauVet(p)
        if !epBuoc, let dv, let cu = mocSoGhi, cu == dv { return }
        mocSoGhi = dv
        DispatchQueue.global(qos: .utility).async {
            guard let txt = try? String(contentsOfFile: p, encoding: .utf8) else { return }
            let dec = JSONDecoder()
            let ds = txt.split(separator: "\n").compactMap { try? dec.decode(HanhDong.self, from: Data($0.utf8)) }
            DispatchQueue.main.async { self.hoatDong = ds.reversed() }
        }
    }

    // MARK: Hành động

    private var viec: [String: Process] = [:]

    /// Nội dung hộp thoại; dài quá (bảng xác nhận đổi mood mọi Trang) thì đặt trong khung cuộn.
    private func datNoiDung(_ a: NSAlert, _ s: String) {
        guard s.split(separator: "\n", omittingEmptySubsequences: false).count > 24 else { a.informativeText = s; return }
        let cuon = NSTextView.scrollableTextView()
        cuon.frame = NSRect(x: 0, y: 0, width: 460, height: 340)
        cuon.borderType = .bezelBorder
        if let tv = cuon.documentView as? NSTextView {
            tv.isEditable = false
            tv.font = .systemFont(ofSize: NSFont.smallSystemFontSize)
            tv.string = s
        }
        a.accessoryView = cuon
    }

    func bao(_ tieuDe: String, _ noiDung: String) {
        let a = NSAlert()
        a.messageText = tieuDe
        datNoiDung(a, noiDung)
        NSApp.activate(ignoringOtherApps: true)
        a.runModal()
    }

    func hoi(_ tieuDe: String, _ noiDung: String, _ nut: String) -> Bool {
        let a = NSAlert()
        a.messageText = tieuDe
        datNoiDung(a, noiDung)
        a.addButton(withTitle: nut)
        a.addButton(withTitle: "Huỷ")
        NSApp.activate(ignoringOtherApps: true)
        return a.runModal() == .alertFirstButtonReturn
    }

    private func chayNen(_ ma: String, _ args: [String]) {
        do {
            viec[ma] = try MoiTruong.chayMayNen(args) { [weak self] in
                self?.viec[ma] = nil
                self?.lamMoi()
                self?.docNhatKy()
                self?.docSoGhi()
            }
        } catch {
            bao("Không chạy được", "\(error.localizedDescription)\nNode: \(MoiTruong.node)")
        }
        DispatchQueue.main.asyncAfter(deadline: .now() + 2) { self.lamMoi() }
    }

    /// nguon nil = mọi nguồn đang bật của Trang.
    func chayThat(_ t: TrangTT, nguon: NguonTT? = nil) {
        let viec = nguon.map { "nguồn “\($0.tenNgan)”" } ?? "mọi nguồn đang bật"
        guard hoi("Chạy thật 1 lượt cho \(t.ten) — \(viec)?",
                  "Thả cảm xúc, đăng bình luận công khai dưới tên \(t.ten) và ghé trang người khác (tuỳ nguồn), trong hạn mức ngày (kể cả ngoài giờ hoạt động). Mỗi nguồn mất khoảng 5–15 phút, chạy ngầm — theo dõi ở mục Nhật ký.",
                  "Chạy thật") else { return }
        chayNen(t.ma, ["src/chay-mot-luot.mjs", "--bo-qua-gio"] + (nguon.map { ["--nguon", $0.id] } ?? []) + [t.ma])
    }

    func chayThu(_ t: TrangTT, nguon: NguonTT? = nil) {
        chayNen(t.ma, ["src/chay-mot-luot.mjs", "--thu", "--bo-qua-gio"] + (nguon.map { ["--nguon", $0.id] } ?? []) + [t.ma])
    }

    func dangNhap(ma: String, ten: String) {
        bao("Đăng nhập \(ten)",
            "Một cửa sổ Chrome riêng sẽ mở.\n1. Tự đăng nhập Facebook (mật khẩu, mã 2 lớp).\n2. Bấm ảnh đại diện → chọn “\(ten)”.\n3. Kiểm ô bình luận ghi “Bình luận dưới tên \(ten)”.\n4. Thoát hẳn cửa sổ Chrome đó (⌘Q) là xong.")
        chayNen(ma, ["src/dang-nhap.mjs", ma])
    }

    /// Nạp phiên Facebook đang đăng nhập trong Firefox vào hồ sơ Chrome của một Trang (nhiều Trang: LayLoat).
    func layTuFirefox(ma: String, ten: String) {
        guard hoi("Lấy đăng nhập từ Firefox cho \(ten)?",
                  "Đọc phiên Facebook đang đăng nhập trong Firefox trên máy này (chỉ cookie facebook.com), nạp vào hồ sơ Chrome của bot, chuyển sang danh nghĩa Trang rồi kiểm lại. Kiểm không đạt thì giữ phiên cũ.\nMỗi Trang khoảng 15–30 giây; Trang đang chạy lượt khác thì chờ lượt đó xong (tối đa 15 phút).",
                  "Lấy đăng nhập") else { return }
        DispatchQueue.global().async {
            let (ma0, ra) = MoiTruong.chayMay(["src/lay-tu-firefox.mjs", ma])
            let kq = ra.split(separator: "\n").filter { $0.hasPrefix("✓") || $0.hasPrefix("✗") }.joined(separator: "\n")
            DispatchQueue.main.async {
                self.bao(ma0 == 0 ? "Đã lấy đăng nhập từ Firefox" : "Chưa lấy được đăng nhập",
                         kq.isEmpty ? String(ra.suffix(600)) : kq)
                self.lamMoi()
            }
        }
    }

    @Published var dangKiemDangNhap = false

    /// Kiểm đăng nhập (Chrome ẩn, chỉ đọc /me). ma nil = mọi Trang. Trang đang chạy lượt thì bỏ qua.
    func kiemDangNhap(ma: String? = nil) {
        if dangKiemDangNhap { return }
        dangKiemDangNhap = true
        DispatchQueue.global().async {
            let (ma0, ra) = MoiTruong.chayMay(["src/dieu-khien.mjs", "kiem-dang-nhap"] + (ma.map { [$0] } ?? []))
            struct KQ: Decodable { let ma: String; let ten: String?; let kq: String?; let chiTiet: String? }
            let dong = ra.split(separator: "\n").last { $0.hasPrefix("[{") || $0 == "[]" }
            let ds = dong.flatMap { try? JSONDecoder().decode([KQ].self, from: Data($0.utf8)) }
            DispatchQueue.main.async {
                self.dangKiemDangNhap = false
                self.lamMoi()
                guard ma0 == 0, let ds else {
                    self.bao("Không kiểm được đăng nhập", String(ra.suffix(600)))
                    return
                }
                let chu = ds.map { k -> String in
                    let ten = k.ten ?? k.ma
                    switch k.kq {
                    case "tot": return "✓ \(ten): đăng nhập tốt"
                    case nil: return "… \(ten): \(k.chiTiet ?? "chưa kiểm")"
                    default:
                        let d = DangNhapTT(tinhTrang: "loi", kq: k.kq, ts: nil, chiTiet: k.chiTiet)
                        return "✗ \(ten): \(d.moTa)\(k.chiTiet.map { $0.isEmpty ? "" : " — \($0.prefix(160))" } ?? "")"
                    }
                }.joined(separator: "\n")
                self.bao(ds.allSatisfy { $0.kq == "tot" } ? "Đăng nhập tốt" : "Kết quả kiểm đăng nhập", chu)
            }
        }
    }

    /// Dọn rác ngay: nhật ký / tệp tạm cũ, cache Chrome vượt ngân sách, Chrome mồ côi (giữ cấu hình, đăng nhập, trạng thái).
    func donRacNgay() {
        guard hoi("Dọn rác ngay?",
                  "Cắt nhật ký cũ hơn 30 ngày, sổ ghi cũ hơn 60 ngày; xoá tệp chạy thử / việc cũ hơn 14 ngày, dấu vết lỗi cũ hơn 7 ngày; cắt log dịch vụ còn 1 MB cuối.\nTỉa cache Chrome còn tối đa 600 MB cho mọi Trang (bỏ phần cũ nhất trước), tệp tạm dở dang, thư mục tạm cũ của phần mềm; dừng Chrome mồ côi. Trang đang chạy thì để yên.\nKhông đụng cấu hình, đăng nhập, tạm dừng. Dịch vụ nền vẫn tự dọn mỗi ngày.",
                  "Dọn ngay") else { return }
        DispatchQueue.global().async {
            let (ma0, ra) = MoiTruong.chayMay(["src/dieu-khien.mjs", "don-rac"])
            struct KQ: Decodable { let truoc: Double; let sau: Double; let chiTiet: [String]; let tomTat: [String]?; let canhBao: [String]? }
            let dong = ra.split(separator: "\n").last { $0.hasPrefix("{") }
            let kq = dong.flatMap { try? JSONDecoder().decode(KQ.self, from: Data($0.utf8)) }
            DispatchQueue.main.async {
                guard ma0 == 0, let kq else {
                    self.bao("Dọn rác lỗi", String(ra.suffix(600)))
                    return
                }
                let mb = { (n: Double) in String(format: "%.1f MB", n / 1_048_576) }
                self.bao("Đã dọn rác: \(mb(kq.truoc)) → \(mb(kq.sau))",
                         ((kq.tomTat ?? []) + (kq.chiTiet.isEmpty ? ["Không có gì cũ để dọn."] : kq.chiTiet) + (kq.canhBao ?? [])).joined(separator: "\n"))
                self.docNhatKy(epBuoc: true)
                self.docSoGhi(epBuoc: true)
            }
        }
    }

    func dieuKhien(_ args: [String]) {
        DispatchQueue.global().async {
            MoiTruong.chayMay(["src/dieu-khien.mjs"] + args)
            DispatchQueue.main.async { self.lamMoi() }
        }
    }

    // MARK: Đổi mood nhanh

    /// Một Trang trong kết quả `mood … --xem` của bộ máy.
    struct DoiMoodXem: Decodable {
        struct Dong: Decodable { let nhan: String; let truoc: Double?; let sau: Double? }
        struct Giu: Decodable { let nhan: String }
        let ma: String, ten: String
        let truoc: String?, sau: String?
        let thayDoi: [Dong]
        let giu: [Giu]
    }

    /// Đang đổi mood nhanh (từ lúc xem trước tới khi dòng lệnh ghi xong). Chỉ đổi trên luồng chính.
    /// Màn Cấu hình đọc cờ này để không Lưu chen vào, kẻo ghi đè mood vừa đổi bằng mood cũ của biểu mẫu.
    @Published private(set) var dangDoiMood = false

    /// Dòng lỗi của bộ máy ("Error: …"); không có thì đuôi đầu ra.
    static func loiMay(_ ra: String) -> String {
        if let d = ra.split(separator: "\n").last(where: { $0.hasPrefix("Error: ") }) { return String(d.dropFirst(7)) }
        return String(ra.trimmingCharacters(in: .whitespacesAndNewlines).suffix(600))
    }

    /// Đổi mood ngay (ghi qua dòng lệnh, không qua Cấu hình): xem trước bằng --xem, hỏi lại các dòng thay đổi rồi ghi.
    /// maTrang nil = mọi Trang; mood "khong" = bỏ mood. Mỗi lúc chỉ một lần đổi.
    func doiMood(maTrang: String?, mood: String) {
        if dangDoiMood { NSSound.beep(); return }
        dangDoiMood = true
        let dich = maTrang ?? "--tat-ca"
        let ai = maTrang.map { tenTrang[$0] ?? $0 } ?? "mọi Trang"
        let lenh = ["src/dieu-khien.mjs", "mood", dich, mood]
        DispatchQueue.global().async {
            let (ma0, ra) = MoiTruong.chayMay(lenh + ["--xem"])
            let dong = ra.split(separator: "\n").last { $0.hasPrefix("[") }
            let ds = ma0 == 0 ? dong.flatMap { try? JSONDecoder().decode([DoiMoodXem].self, from: Data($0.utf8)) } : nil
            let tenMood = mood == "khong" ? "Không dùng mood"
                : ds?.compactMap(\.sau).first ?? CauHinh.doc().0.dsMood.first { $0.ma == mood }?.ten ?? mood
            DispatchQueue.main.async {
                guard let ds else {
                    self.dangDoiMood = false
                    self.bao("Không đổi được mood", Kho.loiMay(ra))
                    return
                }
                let doi = ds.filter { !$0.thayDoi.isEmpty || $0.truoc != $0.sau }
                if doi.isEmpty {
                    self.dangDoiMood = false
                    self.bao("Không có gì thay đổi", mood == "khong" ? "\(ai) đang không dùng mood." : "\(ai) đã ở mood “\(tenMood)”, con số không đổi.")
                    return
                }
                let so = { (x: Double?) in x.map { $0 == $0.rounded() ? String(Int($0)) : String($0) } ?? "—" }
                var khoi = doi.map { t -> String in
                    var dong = ["\(t.ten): \(t.truoc ?? "không mood") → \(t.sau ?? "không mood")"]
                    dong += t.thayDoi.map { "   \($0.nhan): \(so($0.truoc)) → \(so($0.sau))" }
                    if !t.giu.isEmpty { dong.append("   Giữ nguyên ô chỉnh riêng: \(t.giu.map(\.nhan).joined(separator: ", "))") }
                    return dong.joined(separator: "\n")
                }
                let yen = ds.filter { x in !doi.contains { $0.ma == x.ma } }
                if !yen.isEmpty { khoi.append("Không đổi: \(yen.map(\.ten).joined(separator: ", "))") }
                khoi.append("Có hiệu lực ngay, từ lượt chạy kế tiếp.")
                guard self.hoi("Đổi mood \(ai) sang “\(tenMood)”?", khoi.joined(separator: "\n\n"), "Đổi mood") else {
                    self.dangDoiMood = false
                    return
                }
                DispatchQueue.global().async {
                    let (ma1, ra1) = MoiTruong.chayMay(lenh)
                    DispatchQueue.main.async {
                        self.dangDoiMood = false
                        if ma1 != 0 { self.bao("Không đổi được mood", Kho.loiMay(ra1)) }
                        // Lỗi vẫn đọc lại: tệp có thể đã ghi trước khi lỗi; tệp không đổi thì hai bước này vô hại.
                        self.lamMoi()
                        SoanCauHinh.chung.sauGhiNgoai()
                    }
                }
            }
        }
    }

    func batChayNen(_ bat: Bool) {
        if !bat && !hoi("Tắt chạy nền theo lịch?", "Các Trang sẽ không tự tương tác nữa cho tới khi bật lại (kể cả sau khi khởi động lại máy).", "Tắt") { return }
        DispatchQueue.global().async {
            MoiTruong.batChayNen(bat)
            DispatchQueue.main.async { self.lamMoi() }
        }
    }
}
