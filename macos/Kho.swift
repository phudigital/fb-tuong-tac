// Kho dữ liệu chung cho menu và cửa sổ: tình trạng các Trang, dòng nhật ký, sổ hoạt động; các hành động.
import Cocoa
import Foundation
import SwiftUI

// MARK: - Tình trạng (node src/dieu-khien.mjs trang-thai)

struct TamDung: Codable, Hashable { let den: String; let lyDo: String? }
struct DangChay: Codable, Hashable { let pid: Int; let viec: String?; let tu: String? }
struct GanNhat: Codable, Hashable { let ts: String; let loai: String; let tacGia: String? }
struct BinhLuanGan: Codable, Hashable { let ts: String; let tacGia: String?; let noiDung: String?; let link: String? }
struct TrangTT: Codable, Hashable, Identifiable {
    let ma: String, ten: String, bat: Bool
    let camXuc: Int, camXucToiDa: Int, binhLuan: Int, binhLuanToiDa: Int, loi: Int
    let loiCuoi: String?
    let lich: [String]
    let keTiep: String?
    let tamDung: TamDung?
    let dangChay: DangChay?
    let coHoSo: Bool
    let ganNhat: GanNhat?
    let binhLuanGanDay: [BinhLuanGan]
    var id: String { ma }
}
struct TrangThai: Codable { let gioHoatDong: String; let trang: [TrangTT] }

// MARK: - Nhật ký (chay.log)

enum LoaiDong: String, CaseIterable, Identifiable {
    case tatCa = "Tất cả", binhLuan = "Bình luận", camXuc = "Cảm xúc", loi = "Lỗi", thu = "Chạy thử", heThong = "Hệ thống", khac = "Khác"
    var id: String { rawValue }
    var bieuTuong: String {
        switch self {
        case .binhLuan: return "text.bubble.fill"
        case .camXuc: return "hand.thumbsup.fill"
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
    let thu: Bool
    let noiDung: String
    let loai: LoaiDong
}

let CAM_XUC_RE = try! NSRegularExpression(pattern: "^(Thích|Yêu thích|Thương thương|Haha|Wow|Buồn|Phẫn nộ) — ")
let DONG_RE = try! NSRegularExpression(pattern: "^\\[([^\\]]+)\\] (?:\\[([^\\]]+)\\])?(\\[thử\\])? ?(.*)$")

func phanLoai(_ ma: String?, _ thu: Bool, _ s: String) -> LoaiDong {
    let r = NSRange(s.startIndex..., in: s)
    if s.contains("lỗi") || s.contains("hỏng") || s.contains("BI_CHAN") || s.contains("SAI_DANH_TINH") {
        if !s.contains(", 0 lỗi") || s.contains("lượt hỏng") { return .loi }
    }
    if thu { return .thu }
    if ma == "lich" || ma == nil { return .heThong }
    if s.hasPrefix("bình luận ") { return .binhLuan }
    if CAM_XUC_RE.firstMatch(in: s, range: r) != nil { return .camXuc }
    return .khac
}

func docDongNhatKy(_ dong: String, id: Int) -> DongNhatKy {
    let r = NSRange(dong.startIndex..., in: dong)
    guard let m = DONG_RE.firstMatch(in: dong, range: r) else {
        return DongNhatKy(id: id, luc: nil, ma: nil, thu: false, noiDung: dong, loai: .khac)
    }
    func nhom(_ i: Int) -> String? {
        guard let rr = Range(m.range(at: i), in: dong) else { return nil }
        return String(dong[rr])
    }
    let ma = nhom(2)
    let thu = nhom(3) != nil
    let nd = nhom(4) ?? ""
    return DongNhatKy(id: id, luc: docNgay(nhom(1)), ma: ma, thu: thu, noiDung: nd, loai: phanLoai(ma, thu, nd))
}

// MARK: - Sổ ghi (so-ghi.jsonl)

struct HanhDong: Codable, Identifiable, Hashable {
    let ts: String
    let trang: String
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
        case "bo_qua": return "Bỏ qua"
        case "loi": return "Lỗi"
        default: return loai
        }
    }
    var tomTat: String {
        switch loai {
        case "cam_xuc": return "\(camXuc ?? "Thích") · \(noiDungBai ?? "")"
        case "binh_luan": return noiDung ?? ""
        default: return ghiChu ?? noiDungBai ?? ""
        }
    }
}

// MARK: - Kho

final class Kho: ObservableObject {
    static let chung = Kho()

    @Published var trangThai: TrangThai?
    @Published var loiTrangThai: String?
    @Published var dichVuChay = false
    @Published var nhatKy: [DongNhatKy] = []
    @Published var hoatDong: [HanhDong] = []
    @Published var dangLamMoi = false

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
            if let d = t.tamDung { ds.append("\(t.ten): tạm dừng tới \(gioNgan(d.den)) — \(d.lyDo ?? "")") }
            if t.loi > 0 { ds.append("\(t.ten): \(t.loi) lỗi hôm nay") }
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
            DispatchQueue.main.async {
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

    func bao(_ tieuDe: String, _ noiDung: String) {
        let a = NSAlert()
        a.messageText = tieuDe
        a.informativeText = noiDung
        NSApp.activate(ignoringOtherApps: true)
        a.runModal()
    }

    func hoi(_ tieuDe: String, _ noiDung: String, _ nut: String) -> Bool {
        let a = NSAlert()
        a.messageText = tieuDe
        a.informativeText = noiDung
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

    func chayThat(_ t: TrangTT) {
        guard hoi("Chạy thật 1 lượt cho \(t.ten)?",
                  "Lướt bảng tin, thả cảm xúc và đăng bình luận công khai dưới tên \(t.ten), trong hạn mức ngày (kể cả ngoài giờ hoạt động). Mất khoảng 5–10 phút, chạy ngầm — theo dõi ở mục Nhật ký.",
                  "Chạy thật") else { return }
        chayNen(t.ma, ["src/chay-mot-luot.mjs", "--bo-qua-gio", t.ma])
    }

    func chayThu(_ t: TrangTT) { chayNen(t.ma, ["src/chay-mot-luot.mjs", "--thu", t.ma]) }

    func dangNhap(ma: String, ten: String) {
        bao("Đăng nhập \(ten)",
            "Một cửa sổ Chrome riêng sẽ mở.\n1. Tự đăng nhập Facebook (mật khẩu, mã 2 lớp).\n2. Bấm ảnh đại diện → chọn “\(ten)”.\n3. Kiểm ô bình luận ghi “Bình luận dưới tên \(ten)”.\n4. Thoát hẳn cửa sổ Chrome đó (⌘Q) là xong.")
        chayNen(ma, ["src/dang-nhap.mjs", ma])
    }

    func dieuKhien(_ args: [String]) {
        DispatchQueue.global().async {
            MoiTruong.chayMay(["src/dieu-khien.mjs"] + args)
            DispatchQueue.main.async { self.lamMoi() }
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
