// Giao diện cấu hình: AI, giờ hoạt động, tuỳ chọn chạy, và từng Trang (giới thiệu, giọng văn, lịch, hạn mức).
// Ghi lại config.json nhưng giữ nguyên các khoá lạ do người dùng tự thêm.
import SwiftUI
import Foundation

struct MoiLuotCH: Codable, Hashable { var cuon = 10; var binhLuan = 3; var camXuc = 6 }
struct MoiNgayCH: Codable, Hashable { var binhLuan = 8; var camXuc = 20 }
struct TranNgayCH: Codable, Hashable { var binhLuan = 15; var camXuc = 40; var ghe = 10 }
struct HanMucCH: Codable, Hashable { var binhLuan = 0; var camXuc = 0; var ghe = 0 }
struct GheTuBaiCH: Codable, Hashable { var soBai = 4; var nguoiMoiBai = 5 }

/// Bộ giải mã dễ dãi: khoá thiếu hoặc sai kiểu → giữ giá trị mặc định.
struct KhoaTuDo: CodingKey {
    var stringValue: String
    init(_ s: String) { stringValue = s }
    init?(stringValue: String) { self.stringValue = stringValue }
    var intValue: Int? { nil }
    init?(intValue: Int) { nil }
}
extension KeyedDecodingContainer where K == KhoaTuDo {
    func lay<T: Decodable>(_ k: String, _ macDinh: T) -> T { (try? decodeIfPresent(T.self, forKey: KhoaTuDo(k))) ?? macDinh }
    /// Số nguyên dễ tính: nhận cả 5.0 (sửa tay / công cụ khác ghi số thực).
    func laySo(_ k: String, _ macDinh: Int) -> Int {
        if let n = try? decodeIfPresent(Int.self, forKey: KhoaTuDo(k)) { return n }
        if let x = try? decodeIfPresent(Double.self, forKey: KhoaTuDo(k)), x.isFinite, x >= 0 { return Int(x) }
        return macDinh
    }
    /// Danh sách chữ dễ tính: một mục sai kiểu chỉ bỏ mục đó, không mất cả danh sách.
    func layDsChu(_ k: String, _ macDinh: [String] = []) -> [String] {
        guard let ds = try? decodeIfPresent([ChuLong].self, forKey: KhoaTuDo(k)) else { return macDinh }
        return ds.compactMap(\.s)
    }
}
struct ChuLong: Decodable {
    let s: String?
    init(from d: Decoder) throws { s = try? d.singleValueContainer().decode(String.self) }
}

/// Một nguồn của Trang: bảng tin, nhóm, người bình luận bài của Trang (spec 5.1). Mặc định giống src/lib/nguon.mjs.
struct NguonCH: Codable, Hashable, Identifiable {
    static let loaiHopLe = ["bang-tin", "nhom", "bai-minh", "nhom-feed"]
    var id = "bang-tin"
    var loai = "bang-tin"
    var bat = true
    var lich: [String] = []
    // bảng tin + nhóm
    var cuon = 10
    var luotBinhLuan = 3, luotCamXuc = 6, luotGhe = 0
    var ngayBinhLuan = 8, ngayCamXuc = 20, ngayGhe = 0
    // nhóm
    var url = ""
    var ten = ""
    var cheDo = "tuong-tac"
    var sapXep = "moi"
    var diemToiThieu = 6
    var diemBinhLuan = 8
    var chuDeUuTien: [String] = []
    var giongVan = ""
    var tuNe: [String] = []
    var baiToiDaNgay = 3
    var gheTuBai = GheTuBaiCH()
    var chiBinhLuan = false
    var kichBan: [String] = []
    var quyTac = ""
    // feed nhóm (groups/feed)
    var moiNhomLuot = 2
    // bài của Trang
    var soBai = 10
    var chiNguoiTrongNgay = 7

    static func moi(_ loai: String) -> NguonCH {
        var n = NguonCH()
        n.loai = loai
        switch loai {
        case "nhom":
            n.id = "nhom-moi"; n.cuon = 8
            n.luotBinhLuan = 2; n.luotCamXuc = 5; n.luotGhe = 2
            n.ngayBinhLuan = 4; n.ngayCamXuc = 10; n.ngayGhe = 4
        case "nhom-feed":
            n.id = "feed-nhom"; n.cuon = 8
            n.luotBinhLuan = 3; n.luotCamXuc = 5; n.ngayBinhLuan = 8; n.ngayCamXuc = 15
            n.diemToiThieu = 5; n.diemBinhLuan = 5
        case "bai-minh":
            n.id = "bai-minh"; n.luotGhe = 4; n.ngayGhe = 8
            n.luotBinhLuan = 0; n.luotCamXuc = 0; n.ngayBinhLuan = 0; n.ngayCamXuc = 0
        default:
            n.id = "bang-tin"
        }
        return n
    }

    var tenHienThi: String {
        switch loai {
        case "bang-tin": return "Bảng tin"
        case "bai-minh": return "Người bình luận bài của Trang"
        case "nhom-feed": return "Feed nhóm"
        default: return ten.isEmpty ? (NguonCH.soNhom(url).map { "Nhóm \($0)" } ?? "Nhóm (chưa có link)") : ten
        }
    }
    var bieuTuong: String {
        switch loai {
        case "bang-tin": return "newspaper"
        case "bai-minh": return "bubble.left.and.bubble.right"
        case "nhom-feed": return "rectangle.stack.person.crop"
        default: return "person.3"
        }
    }
    /// Nguồn có phần chọn bài / bình luận kiểu nhóm (nhóm cụ thể hoặc feed các nhóm).
    var kieuNhom: Bool { loai == "nhom" || loai == "nhom-feed" }

    /// Số / tên nhóm trong link facebook.com/groups/<…> (như idNhom ở bộ máy).
    static func soNhom(_ url: String) -> String? {
        let re = try! NSRegularExpression(pattern: "^https?://(?:www\\.|m\\.|web\\.)?facebook\\.com/groups/([A-Za-z0-9._-]+)", options: .caseInsensitive)
        let s = url.trimmingCharacters(in: .whitespaces)
        guard let m = re.firstMatch(in: s, range: NSRange(s.startIndex..., in: s)), let r = Range(m.range(at: 1), in: s) else { return nil }
        return String(s[r])
    }

    init() {}
    init(from d: Decoder) throws {
        let c = try d.container(keyedBy: KhoaTuDo.self)
        let loai = c.lay("loai", "bang-tin")
        var n = NguonCH.moi(loai)
        n.loai = loai
        n.id = c.lay("id", n.id)
        n.bat = c.lay("bat", true)
        n.lich = c.lay("lich", [String]())
        if let l = try? c.nestedContainer(keyedBy: KhoaTuDo.self, forKey: KhoaTuDo("moiLuot")) {
            n.cuon = l.lay("cuon", n.cuon); n.luotBinhLuan = l.lay("binhLuan", n.luotBinhLuan)
            n.luotCamXuc = l.lay("camXuc", n.luotCamXuc); n.luotGhe = l.lay("ghe", n.luotGhe)
        }
        if let l = try? c.nestedContainer(keyedBy: KhoaTuDo.self, forKey: KhoaTuDo("moiNgay")) {
            n.ngayBinhLuan = l.lay("binhLuan", n.ngayBinhLuan); n.ngayCamXuc = l.lay("camXuc", n.ngayCamXuc); n.ngayGhe = l.lay("ghe", n.ngayGhe)
        }
        n.url = c.lay("url", ""); n.ten = c.lay("ten", ""); n.cheDo = c.lay("cheDo", n.cheDo); n.sapXep = c.lay("sapXep", n.sapXep)
        n.diemToiThieu = c.lay("diemToiThieu", n.diemToiThieu); n.diemBinhLuan = c.lay("diemBinhLuan", n.diemBinhLuan)
        n.chuDeUuTien = c.lay("chuDeUuTien", [String]()); n.giongVan = c.lay("giongVan", ""); n.tuNe = c.lay("tuNe", [String]())
        n.baiToiDaNgay = c.lay("baiToiDaNgay", n.baiToiDaNgay); n.gheTuBai = c.lay("gheTuBai", n.gheTuBai)
        n.chiBinhLuan = c.lay("chiBinhLuan", false); n.kichBan = c.lay("kichBan", [String]()); n.quyTac = c.lay("quyTac", "")
        n.moiNhomLuot = c.lay("moiNhomLuot", n.moiNhomLuot)
        n.soBai = c.lay("soBai", n.soBai); n.chiNguoiTrongNgay = c.lay("chiNguoiTrongNgay", n.chiNguoiTrongNgay)
        self = n
    }

    /// Chỉ ghi các trường của đúng loại nguồn.
    func encode(to e: Encoder) throws {
        var c = e.container(keyedBy: KhoaTuDo.self)
        func g<T: Encodable>(_ k: String, _ v: T) throws { try c.encode(v, forKey: KhoaTuDo(k)) }
        try g("id", id); try g("loai", loai); try g("bat", bat); try g("lich", lich)
        switch loai {
        case "nhom":
            try g("url", url); try g("ten", ten); try g("cheDo", cheDo); try g("sapXep", sapXep)
            try g("moiLuot", ["cuon": cuon, "binhLuan": luotBinhLuan, "camXuc": luotCamXuc, "ghe": luotGhe])
            try g("moiNgay", ["binhLuan": ngayBinhLuan, "camXuc": ngayCamXuc, "ghe": ngayGhe])
            try g("diemToiThieu", diemToiThieu); try g("diemBinhLuan", diemBinhLuan)
            try g("chuDeUuTien", chuDeUuTien); try g("giongVan", giongVan); try g("tuNe", tuNe)
            try g("baiToiDaNgay", baiToiDaNgay); try g("gheTuBai", gheTuBai)
            try g("chiBinhLuan", chiBinhLuan); try g("quyTac", quyTac.trimmingCharacters(in: .whitespacesAndNewlines))
            try g("kichBan", kichBan.map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty })
        case "nhom-feed":
            try g("moiLuot", ["cuon": cuon, "binhLuan": luotBinhLuan, "camXuc": luotCamXuc])
            try g("moiNgay", ["binhLuan": ngayBinhLuan, "camXuc": ngayCamXuc])
            try g("diemToiThieu", diemToiThieu); try g("diemBinhLuan", diemBinhLuan)
            try g("chuDeUuTien", chuDeUuTien); try g("giongVan", giongVan); try g("tuNe", tuNe)
            try g("baiToiDaNgay", baiToiDaNgay); try g("moiNhomLuot", moiNhomLuot)
            try g("chiBinhLuan", chiBinhLuan); try g("quyTac", quyTac.trimmingCharacters(in: .whitespacesAndNewlines))
            try g("kichBan", kichBan.map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty })
        case "bai-minh":
            try g("soBai", soBai); try g("chiNguoiTrongNgay", chiNguoiTrongNgay)
            try g("moiLuot", ["ghe": luotGhe]); try g("moiNgay", ["ghe": ngayGhe])
        default:
            try g("moiLuot", ["cuon": cuon, "binhLuan": luotBinhLuan, "camXuc": luotCamXuc])
            try g("moiNgay", ["binhLuan": ngayBinhLuan, "camXuc": ngayCamXuc])
        }
    }
}

struct TrangCH: Codable, Hashable, Identifiable {
    var ma = ""
    var ten = ""
    var url = ""
    var bat = true
    var gioiThieu = ""
    var giongVan = ""
    var chuDeUuTien: [String] = []
    var tranNgay = TranNgayCH()
    var khongGheLaiTrongNgay = 14
    var nguon: [NguonCH] = [NguonCH.moi("bang-tin")]
    var mood = ""                    // mã mood; rỗng = không dùng mood
    var chinhRieng: [String] = []    // ô Trang tự giữ số riêng: "tranNgay.binhLuan", "nguon.<id>.moiNgay.camXuc"…
    var id: String { ma }

    init() {}
    init(from d: Decoder) throws {
        let c = try d.container(keyedBy: KhoaTuDo.self)
        ma = c.lay("ma", ""); ten = c.lay("ten", ""); url = c.lay("url", ""); bat = c.lay("bat", true)
        gioiThieu = c.lay("gioiThieu", ""); giongVan = c.lay("giongVan", ""); chuDeUuTien = c.lay("chuDeUuTien", [String]())
        tranNgay = c.lay("tranNgay", TranNgayCH())
        khongGheLaiTrongNgay = c.lay("khongGheLaiTrongNgay", 14)
        mood = c.lay("mood", ""); chinhRieng = c.layDsChu("chinhRieng")
        if let ds = try? c.decodeIfPresent([NguonCH].self, forKey: KhoaTuDo("nguon")) {
            nguon = ds
        } else {
            // Cấu hình cũ: một nguồn bảng tin lấy từ lich / moiLuot / moiNgay của Trang.
            var n = NguonCH.moi("bang-tin")
            n.lich = c.lay("lich", [String]())
            let l = c.lay("moiLuot", MoiLuotCH()), g = c.lay("moiNgay", MoiNgayCH())
            n.cuon = l.cuon; n.luotBinhLuan = l.binhLuan; n.luotCamXuc = l.camXuc
            n.ngayBinhLuan = g.binhLuan; n.ngayCamXuc = g.camXuc
            nguon = [n]
        }
    }

    /// Ghi dạng mới, kèm lich / moiLuot / moiNgay lấy từ nguồn bảng tin để bản cũ vẫn đọc được.
    func encode(to e: Encoder) throws {
        var c = e.container(keyedBy: KhoaTuDo.self)
        func g<T: Encodable>(_ k: String, _ v: T) throws { try c.encode(v, forKey: KhoaTuDo(k)) }
        try g("ma", ma); try g("ten", ten); try g("url", url); try g("bat", bat)
        try g("gioiThieu", gioiThieu); try g("giongVan", giongVan); try g("chuDeUuTien", chuDeUuTien)
        try g("tranNgay", tranNgay); try g("khongGheLaiTrongNgay", khongGheLaiTrongNgay); try g("nguon", nguon)
        // Luôn ghi (kể cả rỗng) để phép ghép trong ghi() xoá giá trị cũ.
        try g("mood", mood); try g("chinhRieng", Array(Set(chinhRieng)).sorted())
        if let bt = nguon.first(where: { $0.loai == "bang-tin" }) {
            try g("lich", bt.lich)
            try g("moiLuot", MoiLuotCH(cuon: bt.cuon, binhLuan: bt.luotBinhLuan, camXuc: bt.luotCamXuc))
            try g("moiNgay", MoiNgayCH(binhLuan: bt.ngayBinhLuan, camXuc: bt.ngayCamXuc))
        } else {
            try g("lich", [String]())
        }
    }
}

struct SoGheNgoaiCH: Codable, Hashable { var script = ""; var log = "" }
struct MCPCH: Codable, Hashable {
    var choPhepLamThat = false
    var moiNgay = HanMucCH(binhLuan: 5, camXuc: 15, ghe: 3)
    init() {}
    init(from d: Decoder) throws {
        let c = try d.container(keyedBy: KhoaTuDo.self)
        choPhepLamThat = c.lay("choPhepLamThat", false)
        moiNgay = c.lay("moiNgay", HanMucCH(binhLuan: 5, camXuc: 15, ghe: 3))
    }
}
extension TranNgayCH {
    init(from d: Decoder) throws {
        let c = try d.container(keyedBy: KhoaTuDo.self)
        self.init(binhLuan: c.lay("binhLuan", 15), camXuc: c.lay("camXuc", 40), ghe: c.lay("ghe", 10))
    }
}
extension GheTuBaiCH {
    init(from d: Decoder) throws {
        let c = try d.container(keyedBy: KhoaTuDo.self)
        self.init(soBai: c.lay("soBai", 4), nguoiMoiBai: c.lay("nguoiMoiBai", 5))
    }
}
extension MoiLuotCH {
    init(from d: Decoder) throws {
        let c = try d.container(keyedBy: KhoaTuDo.self)
        self.init(cuon: c.lay("cuon", 10), binhLuan: c.lay("binhLuan", 3), camXuc: c.lay("camXuc", 6))
    }
}
extension MoiNgayCH {
    init(from d: Decoder) throws {
        let c = try d.container(keyedBy: KhoaTuDo.self)
        self.init(binhLuan: c.lay("binhLuan", 8), camXuc: c.lay("camXuc", 20))
    }
}
extension HanMucCH {
    init(from d: Decoder) throws {
        let c = try d.container(keyedBy: KhoaTuDo.self)
        self.init(binhLuan: c.lay("binhLuan", 0), camXuc: c.lay("camXuc", 0), ghe: c.lay("ghe", 0))
    }
}

struct AICH: Codable, Hashable { var provider = "deepseek"; var apiKey = ""; var model = "" }

/// Module chung "Kêu gọi tương tác chéo" (cfg.keuGoiCheo): áp cho mọi Trang, mặc định như cauHinhCheo ở src/lib/nguon.mjs.
struct KeuGoiCheoCH: Codable, Hashable {
    var bat = true
    var nhom: [String] = []
    var kho: [String] = []
    var noiDung = "tron"
    var tiLeAI = 30
    var moiNgay = 15
    var moiLuot = 2
    var moiNhomNgay = 5
    var khongLapNgay = 2
    var boTrang: [String] = []
    var lich = ["08:30", "11:30", "15:00", "19:30"]   // chỉ dùng khi tắt nhịp
    static let tiLeTran = 0.65

    init() {}
    init(from d: Decoder) throws {
        let c = try d.container(keyedBy: KhoaTuDo.self)
        bat = c.lay("bat", true); nhom = c.layDsChu("nhom"); kho = c.layDsChu("kho")
        noiDung = c.lay("noiDung", "tron"); tiLeAI = c.laySo("tiLeAI", 30); moiNgay = c.laySo("moiNgay", 15)
        moiLuot = c.laySo("moiLuot", 2); moiNhomNgay = c.laySo("moiNhomNgay", 5); khongLapNgay = c.laySo("khongLapNgay", 2)
        boTrang = c.layDsChu("boTrang"); lich = c.layDsChu("lich", lich)
    }
    func encode(to e: Encoder) throws {
        var c = e.container(keyedBy: KhoaTuDo.self)
        try c.encode(bat, forKey: KhoaTuDo("bat")); try c.encode(Self.gon(nhom), forKey: KhoaTuDo("nhom"))
        try c.encode(Self.gon(kho), forKey: KhoaTuDo("kho")); try c.encode(noiDung, forKey: KhoaTuDo("noiDung"))
        try c.encode(tiLeAI, forKey: KhoaTuDo("tiLeAI")); try c.encode(moiNgay, forKey: KhoaTuDo("moiNgay"))
        try c.encode(moiLuot, forKey: KhoaTuDo("moiLuot")); try c.encode(moiNhomNgay, forKey: KhoaTuDo("moiNhomNgay"))
        try c.encode(khongLapNgay, forKey: KhoaTuDo("khongLapNgay")); try c.encode(boTrang, forKey: KhoaTuDo("boTrang"))
        try c.encode(lich, forKey: KhoaTuDo("lich"))
    }
    static func gon(_ ds: [String]) -> [String] { ds.map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty } }
    var nhomHopLe: [String] { Self.gon(nhom).filter { NguonCH.soNhom($0) != nil } }
    /// Số câu/ngày thực tế của một Trang: min(cài đặt, 65% trần bình luận/ngày); 0 khi tắt hoặc bỏ Trang.
    func hanThucTe(_ t: TrangCH) -> Int {
        if !bat || boTrang.contains(t.ma) || nhomHopLe.isEmpty { return 0 }
        return max(0, min(moiNgay, Int((Self.tiLeTran * Double(t.tranNgay.binhLuan)).rounded(.down))))
    }
}
struct GioCH: Codable, Hashable { var batDau = "06:30"; var ketThuc = "22:00" }
/// lichNhip: chỉ app sửa công tắc bat; các khoá khác (batDau, ketThuc, nghi…) giữ nguyên khi lưu.
struct NhipCH: Codable, Hashable {
    var bat = true
    init() {}
    init(from d: Decoder) throws {
        let c = try d.container(keyedBy: CodingKeys.self)
        bat = (try? c.decodeIfPresent(Bool.self, forKey: .bat)) ?? true
    }
}

struct CauHinh: Codable, Hashable {
    var ai = AICH()
    var gioHoatDong = GioCH()
    var zalo = true
    var headless = true
    var trang: [TrangCH] = []
    var soGheNgoai = SoGheNgoaiCH()   // hai ô trống = tắt (ghi null)
    var mcp = MCPCH()
    var lichNhip = NhipCH()
    var keuGoiCheo = KeuGoiCheoCH()
    var mood: [MoodCH] = []           // mood tự tạo + bản sửa của mood có sẵn (trùng mã)

    enum CodingKeys: String, CodingKey { case ai, gioHoatDong, zalo, headless, trang, soGheNgoai, mcp, lichNhip, keuGoiCheo, mood }
    init() {}
    init(from d: Decoder) throws {
        let c = try d.container(keyedBy: CodingKeys.self)
        ai = try c.decodeIfPresent(AICH.self, forKey: .ai) ?? AICH()
        gioHoatDong = try c.decodeIfPresent(GioCH.self, forKey: .gioHoatDong) ?? GioCH()
        zalo = try c.decodeIfPresent(Bool.self, forKey: .zalo) ?? true
        headless = try c.decodeIfPresent(Bool.self, forKey: .headless) ?? true
        trang = try c.decodeIfPresent([TrangCH].self, forKey: .trang) ?? []
        soGheNgoai = (try? c.decodeIfPresent(SoGheNgoaiCH.self, forKey: .soGheNgoai)) ?? SoGheNgoaiCH()
        mcp = (try? c.decodeIfPresent(MCPCH.self, forKey: .mcp)) ?? MCPCH()
        lichNhip = (try? c.decodeIfPresent(NhipCH.self, forKey: .lichNhip)) ?? NhipCH()
        keuGoiCheo = (try? c.decodeIfPresent(KeuGoiCheoCH.self, forKey: .keuGoiCheo)) ?? KeuGoiCheoCH()
        mood = ((try? c.decodeIfPresent([MoodLong].self, forKey: .mood)) ?? nil)?.compactMap(\.m) ?? []
    }

    func encode(to e: Encoder) throws {
        var c = e.container(keyedBy: CodingKeys.self)
        try c.encode(ai, forKey: .ai)
        try c.encode(gioHoatDong, forKey: .gioHoatDong)
        try c.encode(zalo, forKey: .zalo)
        try c.encode(headless, forKey: .headless)
        try c.encode(trang, forKey: .trang)
        let tat = soGheNgoai.script.trimmingCharacters(in: .whitespaces).isEmpty && soGheNgoai.log.trimmingCharacters(in: .whitespaces).isEmpty
        if tat { try c.encodeNil(forKey: .soGheNgoai) } else { try c.encode(soGheNgoai, forKey: .soGheNgoai) }
        try c.encode(mcp, forKey: .mcp)
        try c.encode(lichNhip, forKey: .lichNhip)
        var kc = keuGoiCheo
        kc.boTrang = kc.boTrang.filter { m in trang.contains { $0.ma == m } } // bỏ mã Trang đã xoá
        try c.encode(kc, forKey: .keuGoiCheo)
        try c.encode(mood, forKey: .mood)
    }

    static func doc() -> (CauHinh, String?) {
        guard let data = FileManager.default.contents(atPath: MoiTruong.tepCauHinh) else { return (CauHinh(), "Chưa có tệp cấu hình — điền rồi bấm Lưu.") }
        do {
            var c = try JSONDecoder().decode(CauHinh.self, from: data)
            c.apMood()   // biểu mẫu giữ con số thật, để goc và ch bắt đầu bằng nhau
            return (c, nil)
        } catch {
            return (CauHinh(), "config.json hỏng: \(error.localizedDescription)")
        }
    }

    /// Ghi đè các khoá đã biết lên JSON gốc (giữ khoá lạ), ghi nguyên tử với quyền 600.
    func ghi() throws {
        let p = MoiTruong.tepCauHinh
        var goc = (FileManager.default.contents(atPath: p).flatMap { try? JSONSerialization.jsonObject(with: $0) } as? [String: Any]) ?? [:]
        let moi = try JSONSerialization.jsonObject(with: JSONEncoder().encode(self)) as! [String: Any]
        let trangCu = (goc["trang"] as? [[String: Any]]) ?? []
        for (k, v) in moi where k != "trang" {
            if var cu = goc[k] as? [String: Any], let vv = v as? [String: Any] {
                vv.forEach { cu[$0.key] = $0.value }
                goc[k] = cu
            } else {
                goc[k] = v
            }
        }
        goc["trang"] = ((moi["trang"] as? [[String: Any]]) ?? []).map { t -> [String: Any] in
            var cu = trangCu.first { ($0["ma"] as? String) == (t["ma"] as? String) } ?? [:]
            let nguonCu = (cu["nguon"] as? [[String: Any]]) ?? []
            t.forEach { cu[$0.key] = $0.value }
            // Giữ khoá lạ trong từng nguồn (ghép theo id).
            cu["nguon"] = ((t["nguon"] as? [[String: Any]]) ?? []).map { n -> [String: Any] in
                var x = nguonCu.first { ($0["id"] as? String) == (n["id"] as? String) } ?? [:]
                n.forEach { x[$0.key] = $0.value }
                return x
            }
            return cu
        }
        let data = try JSONSerialization.data(withJSONObject: goc, options: [.prettyPrinted, .sortedKeys, .withoutEscapingSlashes])
        try FileManager.default.createDirectory(atPath: MoiTruong.thuMucDuLieu, withIntermediateDirectories: true)
        let tam = p + ".tmp"
        FileManager.default.createFile(atPath: tam, contents: data, attributes: [.posixPermissions: 0o600])
        _ = try FileManager.default.replaceItemAt(URL(fileURLWithPath: p), withItemAt: URL(fileURLWithPath: tam))
    }

    /// Các lỗi khiến không nên lưu.
    var loi: [String] {
        var ds: [String] = []
        let gio = try! NSRegularExpression(pattern: "^([01]\\d|2[0-3]):[0-5]\\d$")
        func hopLe(_ s: String) -> Bool { gio.firstMatch(in: s, range: NSRange(s.startIndex..., in: s)) != nil }
        if ai.apiKey.trimmingCharacters(in: .whitespaces).isEmpty || ai.apiKey.hasPrefix("sk-...") { ds.append("Chưa có khoá AI") }
        if !hopLe(gioHoatDong.batDau) || !hopLe(gioHoatDong.ketThuc) { ds.append("Giờ hoạt động phải dạng HH:MM") }
        var maDaCo = Set<String>()
        for t in trang {
            if t.ma.isEmpty || t.ma.range(of: "^[a-z0-9-]+$", options: .regularExpression) == nil { ds.append("Mã Trang “\(t.ma)” chỉ gồm chữ thường không dấu, số, gạch ngang") }
            if !maDaCo.insert(t.ma).inserted { ds.append("Trùng mã Trang \(t.ma)") }
            if t.ten.isEmpty { ds.append("Trang \(t.ma) chưa có tên (phải đúng tên hiển thị trên Facebook)") }
            var idDaCo = Set<String>()
            for n in t.nguon {
                let ten = "\(t.ten) · \(n.tenHienThi)"
                if n.id.range(of: "^[a-z0-9-]+$", options: .regularExpression) == nil { ds.append("\(ten): mã nguồn “\(n.id)” chỉ gồm chữ thường không dấu, số, gạch ngang") }
                if !idDaCo.insert(n.id).inserted { ds.append("\(t.ten): trùng mã nguồn \(n.id)") }
                if n.loai == "nhom" && NguonCH.soNhom(n.url) == nil { ds.append("\(ten): link nhóm phải dạng https://www.facebook.com/groups/<số hoặc tên>") }
                for m in n.lich where !hopLe(m) { ds.append("\(ten): mốc giờ “\(m)” phải dạng HH:MM") }
            }
        }
        let sc = soGheNgoai.script.trimmingCharacters(in: .whitespaces), lg = soGheNgoai.log.trimmingCharacters(in: .whitespaces)
        if sc.isEmpty != lg.isEmpty { ds.append("Sổ ghé chung: cần chọn đủ cả script lẫn tệp sổ (hoặc để trống cả hai)") }
        for u in KeuGoiCheoCH.gon(keuGoiCheo.nhom) where NguonCH.soNhom(u) == nil {
            ds.append("Kêu gọi chéo: link nhóm “\(u)” phải dạng https://www.facebook.com/groups/<số hoặc tên>")
        }
        for m in keuGoiCheo.lich where !hopLe(m) { ds.append("Kêu gọi chéo: mốc giờ “\(m)” phải dạng HH:MM") }
        var maMood = Set<String>()
        for m in mood {
            if m.ma.range(of: "^[a-z0-9-]+$", options: .regularExpression) == nil { ds.append("Mã mood “\(m.ma)” chỉ gồm chữ thường không dấu, số, gạch nối") }
            if m.ma == "khong" { ds.append("Mã mood “khong” để dành cho lệnh bỏ mood, hãy đặt mã khác") }
            if !maMood.insert(m.ma).inserted { ds.append("Trùng mã mood \(m.ma)") }
            if m.ten.trimmingCharacters(in: .whitespaces).isEmpty { ds.append("Mood \(m.ma) chưa có tên") }
            for x in Mood.tran where !m.thieu.contains("tranNgay.\(x.khoa)") && m.tranNgay[keyPath: x.kp] > x.toiDa {
                ds.append("Mood \(m.ten.isEmpty ? m.ma : m.ten): trần \(x.nhan.lowercased()) không được quá \(x.toiDa)")
            }
        }
        return ds
    }

    /// Nhắc nhở (không chặn lưu).
    var canhBao: [String] {
        var ds: [String] = []
        for t in trang {
            let tongBL = t.nguon.filter(\.bat).filter { $0.loai != "bai-minh" }.reduce(0) { $0 + $1.ngayBinhLuan } + keuGoiCheo.hanThucTe(t)
            if tongBL > t.tranNgay.binhLuan { ds.append("\(t.ten): tổng bình luận/ngày các nguồn, kể cả kêu gọi chéo (\(tongBL)), lớn hơn trần của Trang (\(t.tranNgay.binhLuan)) — trần sẽ chặn trước") }
            if t.tranNgay.binhLuan > 20 { ds.append("\(t.ten): trần \(t.tranNgay.binhLuan) bình luận/ngày khá cao, nên ≤ 20") }
            if !t.mood.isEmpty && timMood(t.mood) == nil { ds.append("\(t.ten): mood “\(t.mood)” không còn — Trang đang chạy bằng số riêng") }
            if t.nguon.contains(where: { $0.loai == "bai-minh" && $0.bat }) && t.url.isEmpty { ds.append("\(t.ten): nguồn “Người bình luận bài của Trang” cần Link Trang") }
        }
        let fm = FileManager.default
        for p in [soGheNgoai.script, soGheNgoai.log] where !p.isEmpty && !fm.fileExists(atPath: p) { ds.append("Sổ ghé chung: không thấy tệp \(p)") }
        let kc = keuGoiCheo
        if kc.bat && kc.nhomHopLe.isEmpty { ds.append("Kêu gọi chéo: đang bật nhưng chưa có nhóm nào") }
        if kc.bat && kc.noiDung == "kho" && KeuGoiCheoCH.gon(kc.kho).isEmpty { ds.append("Kêu gọi chéo: chế độ “chỉ kho” nhưng kho chưa có câu") }
        return ds
    }
}

// MARK: - Giao diện

/// Trạng thái màn Cấu hình giữ ngoài view: SwiftUI có thể dựng lại view bất cứ lúc nào.
final class SoanCauHinh: ObservableObject {
    static let chung = SoanCauHinh()
    @Published var ch = CauHinh()
    @Published var goc = CauHinh()
    @Published var thongBao: String?
    @Published var chonTrang: String? = "__chung"
    @Published var hienKhoa = false
    @Published var dangThuAI = false
    @Published var ketQuaAI: String?
    @Published var dangKiemSo = false
    @Published var ketQuaSo: String?
    @Published var daChep: String?
    @Published var nodePath = UserDefaults.standard.string(forKey: "nodePath") ?? "" {
        didSet { UserDefaults.standard.set(nodePath, forKey: "nodePath"); MoiTruong.quenNode(); capNhatNode() }
    }
    /// Node đang dùng — tìm ở luồng nền (phải chạy `node --version`), không bao giờ trong `body`.
    @Published var nodeDangDung = "đang tìm…"
    func capNhatNode() {
        DispatchQueue.global(qos: .userInitiated).async {
            let n = MoiTruong.node
            DispatchQueue.main.async { self.nodeDangDung = n }
        }
    }
    func tuTimNode() {
        DispatchQueue.global(qos: .userInitiated).async {
            let n = MoiTruong.timNode() ?? ""
            DispatchQueue.main.async { self.nodePath = n }
        }
    }
    var daSua: Bool { ch != goc }
    init() {
        // Gán thẳng giá trị đầu, không phát thay đổi (đối tượng có thể được tạo lúc SwiftUI đang dựng view).
        let (c, l) = CauHinh.doc()
        _ch = Published(initialValue: c)
        _goc = Published(initialValue: c)
        _thongBao = Published(initialValue: l)
        capNhatNode()
    }
    func napLai() {
        let (c, l) = CauHinh.doc()
        ch = c; goc = c; thongBao = l
        if chonTrang != "__chung" && chonTrang != "__cheo" && chonTrang != "__mood" && !c.trang.contains(where: { $0.ma == chonTrang }) { chonTrang = "__chung" }
    }
    /// Gọi sau khi lệnh ngoài (đổi mood nhanh ở thanh menu / Tổng quan) vừa ghi tệp.
    /// Biểu mẫu chưa sửa → đọc lại cả tệp. Đang sửa dở → chỉ lấy phần mood của các Trang tệp đã đổi
    /// (mood, chinhRieng, ô mood quản) vào cả `ch` lẫn `goc`; sửa dở khác giữ nguyên, Lưu không đưa mood cũ về.
    func sauGhiNgoai() {
        if !daSua { napLai(); return }
        let (tep, l) = CauHinh.doc()
        guard l == nil else { return }   // tệp không đọc được: để yên biểu mẫu
        let (c, g) = CauHinh.ghepMoodNgoai(ch: ch, goc: goc, tep: tep)
        if c != ch { ch = c }
        if g != goc { goc = g }
    }
}

/// Phần mood của một Trang: mã mood, ô chỉnh riêng, số các ô mood quản (khoá gồm loại nguồn + đường dẫn).
struct PhanMood: Equatable { let mood: String; let chinhRieng: Set<String>; let so: [String: Int] }

extension TrangCH {
    var phanMood: PhanMood {
        var so: [String: Int] = [:]
        for x in Mood.tran { so["tranNgay.\(x.khoa)"] = tranNgay[keyPath: x.kp] }
        for n in nguon { for o in Mood.o(n.loai) { so["\(n.loai)|\(duongDan(n, o))"] = n[keyPath: o.kp] } }
        return PhanMood(mood: mood, chinhRieng: Set(chinhRieng), so: so)
    }

    /// Chép phần mood của `f` (cùng Trang, đọc từ tệp): mã mood, chinhRieng, ba trần ngày, ô mood quản của nguồn
    /// cùng id và cùng loại. Nguồn chỉ có trong biểu mẫu giữ số và ô chỉnh riêng của nó; nguồn chỉ có trong tệp bỏ qua.
    mutating func layPhanMood(_ f: TrangCH) {
        let chiMau = nguon.filter { n in !f.nguon.contains { $0.id == n.id && $0.loai == n.loai } }
        let riengMau = chinhRieng.filter { p in chiMau.contains { p.hasPrefix("nguon.\($0.id).") } }
        mood = f.mood
        chinhRieng = Array(Set(f.chinhRieng + riengMau)).sorted()
        for x in Mood.tran { tranNgay[keyPath: x.kp] = f.tranNgay[keyPath: x.kp] }
        for k in nguon.indices {
            guard let n = f.nguon.first(where: { $0.id == nguon[k].id && $0.loai == nguon[k].loai }) else { continue }
            for o in Mood.o(n.loai) { nguon[k][keyPath: o.kp] = n[keyPath: o.kp] }
        }
    }
}

extension CauHinh {
    /// Ghép ba phía sau một lần ghi ngoài: Trang nào có phần mood trong `tep` khác `goc` (tức lệnh ngoài đã đổi)
    /// thì `ch` lấy phần mood đó rồi tính lại theo mood của biểu mẫu; `goc` lấy phần mood của `tep` cho mọi Trang
    /// có ở cả hai. Trang chỉ có ở một phía, Trang tệp không đổi, và mọi thứ ngoài phần mood: giữ như cũ.
    static func ghepMoodNgoai(ch: CauHinh, goc: CauHinh, tep: CauHinh) -> (ch: CauHinh, goc: CauHinh) {
        var c = ch, g = goc
        var daDoi = Set<String>()
        for i in g.trang.indices {
            guard let f = tep.trang.first(where: { $0.ma == g.trang[i].ma }) else { continue }
            if f.phanMood != g.trang[i].phanMood { daDoi.insert(f.ma) }
            g.trang[i].layPhanMood(f)
        }
        var chiSo: [Int] = []
        for i in c.trang.indices where daDoi.contains(c.trang[i].ma) {
            guard let f = tep.trang.first(where: { $0.ma == c.trang[i].ma }) else { continue }
            c.trang[i].layPhanMood(f)
            chiSo.append(i)
        }
        // Tính lại theo mood của biểu mẫu (có thể đang sửa dở số mood) — chỉ cho các Trang vừa chép.
        var tinh = c
        tinh.apMood()
        for i in chiSo { c.trang[i] = tinh.trang[i] }
        return (c, g)
    }
}

/// Nút Lưu của màn Cấu hình: tắt khi chưa sửa gì hoặc khi đang đổi mood nhanh. Tách riêng để chỉ nút này
/// theo dõi Kho (không dựng lại cả biểu mẫu mỗi lần Kho đổi).
struct NutLuu: View {
    @ObservedObject var kho = Kho.chung
    let daSua: Bool
    let luu: () -> Void
    var body: some View {
        Button("Lưu") { luu() }.keyboardShortcut("s").buttonStyle(.borderedProminent).disabled(!daSua || kho.dangDoiMood)
            .help(kho.dangDoiMood ? "Đang đổi mood nhanh — chờ một chút rồi bấm Lưu" : "")
    }
}

struct ManCauHinh: View {
    @ObservedObject var s = SoanCauHinh.chung
    private var kho: Kho { Kho.chung }

    var daSua: Bool { s.daSua }

    var body: some View {
        VStack(spacing: 0) {
            HStack {
                Text("Cấu hình").font(.title2.bold())
                Spacer()
                if let tb = s.thongBao { Text(tb).foregroundStyle(.secondary).font(.callout) }
                Button("Mở tệp JSON") { MoiTruong.moTep(MoiTruong.tepCauHinh, ung: "TextEdit") }
                Button("Hoàn tác") { s.ch = s.goc }.disabled(!daSua)
                NutLuu(daSua: daSua) { luu() }
            }
            .padding()
            if !s.ch.loi.isEmpty {
                VStack(alignment: .leading, spacing: 2) {
                    ForEach(s.ch.loi, id: \.self) { Label($0, systemImage: "exclamationmark.triangle.fill").foregroundStyle(.orange) }
                }
                .font(.callout).frame(maxWidth: .infinity, alignment: .leading).padding(.horizontal).padding(.bottom, 8)
            }
            if !s.ch.canhBao.isEmpty {
                VStack(alignment: .leading, spacing: 2) {
                    ForEach(s.ch.canhBao, id: \.self) { Label($0, systemImage: "info.circle").foregroundStyle(.secondary) }
                }
                .font(.callout).frame(maxWidth: .infinity, alignment: .leading).padding(.horizontal).padding(.bottom, 8)
            }
            Divider()
            HStack(spacing: 0) {
                VStack(spacing: 0) {
                    ScrollView {
                        VStack(alignment: .leading, spacing: 2) {
                            nhomMuc("Chung")
                            dongMuc("AI, giờ chạy, tuỳ chọn", icon: "slider.horizontal.3", ma: "__chung")
                            dongMuc("Kêu gọi tương tác chéo", icon: "megaphone", ma: "__cheo")
                            dongMuc("Mood", icon: "dial.medium", ma: "__mood")
                            nhomMuc("Trang").padding(.top, 10)
                            ForEach(s.ch.trang) { t in
                                dongMuc(t.ten.isEmpty ? t.ma : t.ten, icon: t.bat ? "flag.fill" : "flag.slash", ma: t.ma)
                            }
                        }
                        .padding(8)
                        .frame(maxWidth: .infinity, alignment: .leading)
                    }
                    Divider()
                    HStack {
                        Button { themTrang() } label: { Label("Thêm Trang", systemImage: "plus") }
                        Spacer()
                        Button(role: .destructive) { xoaTrang() } label: { Image(systemName: "minus") }
                            .disabled(s.chonTrang == nil || s.chonTrang == "__chung" || s.chonTrang == "__cheo" || s.chonTrang == "__mood")
                    }
                    .buttonStyle(.borderless).padding(8)
                }
                .frame(width: 220)
                .background(Color(nsColor: .controlBackgroundColor).opacity(0.5))
                Divider()
                Group {
                    if let ma = s.chonTrang, ma != "__chung", let i = s.ch.trang.firstIndex(where: { $0.ma == ma }) {
                        FormTrang(t: $s.ch.trang[i], laMoi: !s.goc.trang.contains { $0.ma == ma })
                            .id(ma)
                    } else if s.chonTrang == "__cheo" {
                        formCheo
                    } else if s.chonTrang == "__mood" {
                        ManMood()
                    } else {
                        formChung
                    }
                }
                .frame(minWidth: 460, maxWidth: .infinity, maxHeight: .infinity)
            }
        }
        .onAppear {
            // Đọc lại tệp (có thể đã sửa tay) — để sau lượt dựng view, không phát thay đổi giữa chừng.
            DispatchQueue.main.async { if !s.daSua { s.napLai() } }
        }
    }

    func nhomMuc(_ ten: String) -> some View {
        Text(ten).font(.caption.weight(.semibold)).foregroundStyle(.secondary).padding(.horizontal, 8).padding(.vertical, 2)
    }

    func dongMuc(_ ten: String, icon: String, ma: String) -> some View {
        let chon = s.chonTrang == ma
        return Button { s.chonTrang = ma } label: {
            Label(ten, systemImage: icon)
                .lineLimit(1)
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(.horizontal, 8).padding(.vertical, 5)
                .foregroundStyle(chon ? Color.white : Color.primary)
                .background(RoundedRectangle(cornerRadius: 6).fill(chon ? Color.accentColor : Color.clear))
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
    }

    var formChung: some View {
        Form {
            Section("AI viết bình luận") {
                Picker("Nhà cung cấp", selection: $s.ch.ai.provider) {
                    Text("DeepSeek").tag("deepseek")
                    Text("OpenAI").tag("openai")
                    Text("Anthropic (Claude)").tag("anthropic")
                }
                TextField("Mô hình (để trống = mặc định)", text: $s.ch.ai.model)
                HStack {
                    if s.hienKhoa { TextField("Khoá API", text: $s.ch.ai.apiKey) } else { SecureField("Khoá API", text: $s.ch.ai.apiKey) }
                    Button { s.hienKhoa.toggle() } label: { Image(systemName: s.hienKhoa ? "eye.slash" : "eye") }.buttonStyle(.borderless)
                }
                HStack {
                    Button(s.dangThuAI ? "Đang thử…" : "Thử khoá AI") { thuAI() }.disabled(s.dangThuAI || daSua)
                    if daSua { Text("Lưu trước rồi thử").foregroundStyle(.secondary).font(.caption) }
                    if let kq = s.ketQuaAI { Text(kq).font(.caption).foregroundStyle(kq.hasPrefix("AI lỗi") ? .red : .green) }
                }
            }
            Section("Giờ hoạt động (giờ Việt Nam)") {
                TextField("Bắt đầu", text: $s.ch.gioHoatDong.batDau)
                TextField("Kết thúc", text: $s.ch.gioHoatDong.ketThuc)
                Text("Ngoài khung này lịch tự bỏ qua; nút “Chạy ngay” vẫn chạy được.").font(.caption).foregroundStyle(.secondary)
                Toggle("Chạy theo nhịp (06:00–18:00 làm cho kịp chỉ tiêu ngày, tối chỉ bù phần thiếu)", isOn: $s.ch.lichNhip.bat)
                Text(s.ch.lichNhip.bat
                     ? "Nguồn nào chậm hơn kỳ vọng thì chạy; lượt không tương tác được thì bù sau 30–45 phút. Mốc giờ của từng nguồn không dùng."
                     : "Tắt: mỗi nguồn chỉ chạy ở các mốc giờ riêng của nó (trống = chỉ chạy tay / MCP).")
                    .font(.caption).foregroundStyle(.secondary)
            }
            Section("Tuỳ chọn chạy") {
                Toggle("Chạy Chrome ẩn (không hiện cửa sổ)", isOn: $s.ch.headless)
                Toggle("Báo Zalo khi bị chặn / lỗi (cần skill pdl-zalo-notify)", isOn: $s.ch.zalo)
                HStack {
                    TextField("Đường dẫn node (để trống = tự tìm)", text: $s.nodePath)
                    Button("Tự tìm") { s.tuTimNode() }
                }
                Text("Đang dùng: \(s.nodeDangDung)").font(.caption).foregroundStyle(.secondary).textSelection(.enabled)
                Text("Dữ liệu: \(MoiTruong.thuMucDuLieu)").font(.caption).foregroundStyle(.secondary).textSelection(.enabled)
            }
            Section("Sổ ghé chung (dùng chung với skill bình luận chéo)") {
                HStack {
                    TextField("Script engagement_log.py", text: $s.ch.soGheNgoai.script)
                    Button("Chọn…") { if let p = chonTep("Chọn engagement_log.py") { s.ch.soGheNgoai.script = p } }
                }
                HStack {
                    TextField("Tệp sổ engagement-log.md", text: $s.ch.soGheNgoai.log)
                    Button("Chọn…") { if let p = chonTep("Chọn engagement-log.md") { s.ch.soGheNgoai.log = p } }
                }
                HStack {
                    Button(s.dangKiemSo ? "Đang kiểm…" : "Kiểm thử") { kiemSoNgoai() }
                        .disabled(s.dangKiemSo || s.ch.soGheNgoai.script.isEmpty || s.ch.soGheNgoai.log.isEmpty)
                    if let kq = s.ketQuaSo { Text(kq).font(.caption).foregroundStyle(kq.hasPrefix("Lỗi") ? .red : .green).lineLimit(2) }
                }
                Text("Để trống cả hai = tắt. Khi bật, trước mỗi lượt ghé tool hỏi sổ này để không ghé lại người đã được ghé (bởi bất kỳ Trang nào), và ghi thêm người vừa ghé. Sổ lỗi → lượt đó không ghé ai.")
                    .font(.caption).foregroundStyle(.secondary)
            }
            Section("MCP — cho Claude, Codex, Antigravity điều khiển") {
                Toggle("Cho phép MCP làm thật (thả cảm xúc, bình luận, ghé)", isOn: $s.ch.mcp.choPhepLamThat)
                Text("Tắt: công cụ bên ngoài chỉ xem và chạy thử. Bật: vẫn phải gửi xac_nhan: true cho từng việc; vẫn theo giờ hoạt động, tạm dừng và trần ngày của Trang.")
                    .font(.caption).foregroundStyle(.secondary)
                Stepper("MCP mỗi ngày: tối đa \(s.ch.mcp.moiNgay.camXuc) cảm xúc", value: $s.ch.mcp.moiNgay.camXuc, in: 0...40)
                Stepper("MCP mỗi ngày: tối đa \(s.ch.mcp.moiNgay.binhLuan) bình luận", value: $s.ch.mcp.moiNgay.binhLuan, in: 0...20)
                Stepper("MCP mỗi ngày: tối đa \(s.ch.mcp.moiNgay.ghe) lần ghé", value: $s.ch.mcp.moiNgay.ghe, in: 0...20)
                HStack {
                    Button("Chép cho Claude Code") { chep(CauHinhMCP.claudeCode(node: s.nodeDangDung)) }
                    Button("… Claude Desktop / Antigravity") { chep(CauHinhMCP.json(node: s.nodeDangDung)) }
                    Button("… Codex") { chep(CauHinhMCP.toml(node: s.nodeDangDung)) }
                }
                .disabled(!s.nodeDangDung.hasPrefix("/"))
                if let c = s.daChep { Text(c).font(.caption.monospaced()).foregroundStyle(.secondary).textSelection(.enabled).lineLimit(4) }
            }
        }
        .formStyle(.grouped)
    }

    var formCheo: some View {
        let kc = s.ch.keuGoiCheo
        return Form {
            Section("Kêu gọi tương tác chéo — dùng chung cho mọi Trang") {
                Toggle("Bật", isOn: $s.ch.keuGoiCheo.bat)
                Text("Mỗi Trang để lại một câu kêu gọi theo dõi chéo dưới các bài giao lưu trong các nhóm dưới đây. Ai ghé Trang và bình luận sẽ được nguồn “Người bình luận bài của Trang” ghé lại, theo dõi lại.")
                    .font(.caption).foregroundStyle(.secondary)
            }
            Section("Nhóm (mỗi dòng một link)") {
                TextEditor(text: dsDong($s.ch.keuGoiCheo.nhom)).font(.body.monospaced()).frame(minHeight: 110)
                Text("\(kc.nhomHopLe.count) nhóm. Trang chưa vào nhóm thì bộ máy tự bấm “Tham gia nhóm”; nhóm cần duyệt hoặc hỏi câu hỏi thì bỏ qua 3 ngày rồi thử lại (câu hỏi bạn tự trả lời). Nhóm ít câu nhất hôm nay được chọn trước.")
                    .font(.caption).foregroundStyle(.secondary)
            }
            Section("Câu kêu gọi") {
                Picker("Lấy câu", selection: $s.ch.keuGoiCheo.noiDung) {
                    Text("Kho + AI viết thêm").tag("tron")
                    Text("Chỉ kho").tag("kho")
                    Text("Chỉ AI viết").tag("ai")
                }
                if kc.noiDung == "tron" {
                    Stepper("AI viết khoảng \(kc.tiLeAI)% số câu (kho cạn thì AI viết bù)", value: $s.ch.keuGoiCheo.tiLeAI, in: 0...100, step: 10)
                }
                Stepper("Một câu trong kho không dùng lại (mọi Trang) trong \(kc.khongLapNgay) ngày", value: $s.ch.keuGoiCheo.khongLapNgay, in: 0...30)
                TextEditor(text: dsDong($s.ch.keuGoiCheo.kho)).frame(minHeight: 240)
                Text("\(KeuGoiCheoCH.gon(kc.kho).count) câu trong kho, mỗi dòng một câu. AI viết câu mới theo tinh thần các câu này. Câu có link, số điện thoại, hashtag, mời nhắn tin hoặc dài quá 200 ký tự sẽ bị bỏ.")
                    .font(.caption).foregroundStyle(.secondary)
            }
            Section("Số câu") {
                Stepper("Mỗi Trang tối đa \(kc.moiNgay) câu/ngày", value: $s.ch.keuGoiCheo.moiNgay, in: 0...40)
                Stepper("Mỗi lượt tối đa \(kc.moiLuot) câu", value: $s.ch.keuGoiCheo.moiLuot, in: 1...5)
                Stepper("Mỗi nhóm tối đa \(kc.moiNhomNgay) câu/ngày (của một Trang)", value: $s.ch.keuGoiCheo.moiNhomNgay, in: 1...20)
                ForEach(s.ch.trang) { t in
                    Toggle(isOn: Binding(
                        get: { !s.ch.keuGoiCheo.boTrang.contains(t.ma) },
                        set: { on in
                            s.ch.keuGoiCheo.boTrang.removeAll { $0 == t.ma }
                            if !on { s.ch.keuGoiCheo.boTrang.append(t.ma) }
                        })) {
                        Text("\(t.ten.isEmpty ? t.ma : t.ten)") + Text("  thực tế \(kc.hanThucTe(t)) câu/ngày · 65% trần là \(Int((KeuGoiCheoCH.tiLeTran * Double(t.tranNgay.binhLuan)).rounded(.down)))").foregroundColor(.secondary)
                    }
                }
                Text("Số câu thực tế = nhỏ hơn giữa cài đặt và 65% trần bình luận/ngày của Trang, và vẫn tính chung vào trần đó.")
                    .font(.caption).foregroundStyle(.secondary)
            }
            Section("Giờ chạy") {
                TextField("Mốc giờ (HH:MM, cách nhau dấu phẩy)", text: dsPhay($s.ch.keuGoiCheo.lich))
                Text(s.ch.lichNhip.bat ? "Đang chạy theo nhịp: bộ máy tự rải lượt trong ngày, mốc giờ này không dùng." : "Đang tắt nhịp: mỗi Trang chạy một lượt kêu gọi ở mỗi mốc giờ trên.")
                    .font(.caption).foregroundStyle(.secondary)
            }
        }
        .formStyle(.grouped)
    }

    func luu() {
        // Đổi mood nhanh đang ghi qua dòng lệnh: Lưu lúc này sẽ đưa mood cũ của biểu mẫu về. Kiểm cả sau hộp hỏi.
        let choDoiMood = "Đang đổi mood nhanh — chờ một chút rồi bấm Lưu lại"
        if kho.dangDoiMood { s.thongBao = choDoiMood; return }
        if !s.ch.loi.isEmpty {
            guard kho.hoi("Cấu hình còn lỗi", s.ch.loi.joined(separator: "\n") + "\n\nVẫn lưu?", "Vẫn lưu") else { return }
        }
        if kho.dangDoiMood { s.thongBao = choDoiMood; return }
        do {
            try s.ch.ghi()
            s.goc = s.ch
            s.thongBao = "Đã lưu lúc \(gioNgan(Date())) — lịch chạy nền tự đọc lại"
            DispatchQueue.global().async { MoiTruong.damBaoDichVu(); DispatchQueue.main.async { kho.lamMoi() } }
        } catch {
            kho.bao("Không lưu được", error.localizedDescription)
        }
    }

    func thuAI() {
        s.dangThuAI = true; s.ketQuaAI = nil
        DispatchQueue.global().async {
            let (_, ra) = MoiTruong.chayMay(["src/dieu-khien.mjs", "thu-ai"])
            DispatchQueue.main.async { s.ketQuaAI = String(ra.trimmingCharacters(in: .whitespacesAndNewlines).prefix(160)); s.dangThuAI = false }
        }
    }

    func chonTep(_ tieuDe: String) -> String? {
        let p = NSOpenPanel()
        p.message = tieuDe
        p.canChooseFiles = true; p.canChooseDirectories = false; p.allowsMultipleSelection = false
        p.showsHiddenFiles = true
        NSApp.activate(ignoringOtherApps: true)
        return p.runModal() == .OK ? p.url?.path : nil
    }

    func kiemSoNgoai() {
        s.dangKiemSo = true; s.ketQuaSo = nil
        let sc = s.ch.soGheNgoai.script, lg = s.ch.soGheNgoai.log
        DispatchQueue.global().async {
            // Chỉ đọc: hỏi một link giả, không ghi gì vào sổ.
            let (ma, ra) = MoiTruong.chay("/usr/bin/env", ["python3", "-I", sc, "check", "--log", lg, "--profile", "https://www.facebook.com/xkfb-kiem-thu"],
                                          env: MoiTruong.moiTruongNode)
            let dong = ra.split(separator: "\n").map(String.init).first { $0.hasPrefix("PROFILE") }
            let kq = ma == 0 && dong != nil ? "Sổ trả lời đúng: \(dong!)" : "Lỗi (mã \(ma)): \(ra.trimmingCharacters(in: .whitespacesAndNewlines).suffix(160))"
            DispatchQueue.main.async { s.ketQuaSo = kq; s.dangKiemSo = false }
        }
    }

    func chep(_ chu: String) {
        NSPasteboard.general.clearContents()
        NSPasteboard.general.setString(chu, forType: .string)
        s.daChep = "Đã chép:\n" + chu
    }

    func themTrang() {
        var t = TrangCH()
        var n = s.ch.trang.count + 1
        while s.ch.trang.contains(where: { $0.ma == "fb-trang-\(n)" }) { n += 1 }
        t.ma = "fb-trang-\(n)"
        t.ten = ""
        t.nguon[0].lich = ["09:00", "15:00", "20:00"]
        s.ch.trang.append(t)
        s.chonTrang = t.ma
    }

    func xoaTrang() {
        guard let ma = s.chonTrang, let t = s.ch.trang.first(where: { $0.ma == ma }) else { return }
        guard kho.hoi("Xoá Trang \(t.ten.isEmpty ? t.ma : t.ten) khỏi cấu hình?",
                      "Chỉ xoá khỏi cấu hình (bấm Lưu để áp dụng). Hồ sơ đăng nhập và sổ ghi của Trang vẫn giữ.", "Xoá") else { return }
        s.ch.trang.removeAll { $0.ma == ma }
        s.chonTrang = "__chung"
    }
}

/// Ô nhập danh sách cách nhau dấu phẩy.
/// Danh sách ⇄ chữ nhiều dòng (mỗi dòng một mục). Giữ dòng trống khi đang gõ; dòng trống bị bỏ lúc lưu.
func dsDong(_ b: Binding<[String]>) -> Binding<String> {
    Binding(get: { b.wrappedValue.joined(separator: "\n") },
            set: { b.wrappedValue = $0.components(separatedBy: "\n") })
}

func dsPhay(_ b: Binding<[String]>) -> Binding<String> {
    Binding(get: { b.wrappedValue.joined(separator: ", ") },
            set: { b.wrappedValue = $0.split(separator: ",").map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty } })
}

struct FormTrang: View {
    @Binding var t: TrangCH
    let laMoi: Bool
    @State private var chonNguon: Int? = nil
    @ObservedObject private var s = SoanCauHinh.chung
    private var kho: Kho { Kho.chung }
    /// Mood tìm thấy của Trang (nil = không dùng mood hoặc mood không còn).
    private var mood: MoodCH? { t.mood.isEmpty ? nil : s.ch.timMood(t.mood) }

    /// Ô trần ngày thứ i của Mood.tran: sửa thì cập nhật chinhRieng theo số của mood.
    func oTran(_ i: Int) -> some View {
        let x = Mood.tran[i], duong = "tranNgay.\(x.khoa)"
        let nhan = ["binhLuan": "Tối đa \(t.tranNgay.binhLuan) bình luận", "camXuc": "Tối đa \(t.tranNgay.camXuc) cảm xúc",
                    "ghe": "Tối đa \(t.tranNgay.ghe) lần ghé trang người khác"][x.khoa] ?? x.nhan
        return stepperMood(nhan, oMoodQuan($t.tranNgay[dynamicMember: x.kp], duong: duong, soMood: mood?.soTran(i), chinhRieng: $t.chinhRieng),
                           0...x.toiDa, rieng: t.chinhRieng.contains(duong))
    }

    var body: some View {
        Form {
            MucMoodTrang(t: t)
            Section("Trang") {
                TextField("Mã (không dấu, dùng làm tên hồ sơ)", text: $t.ma).disabled(!laMoi)
                TextField("Tên hiển thị trên Facebook", text: $t.ten)
                Text("Tên phải đúng như ô bình luận ghi “Bình luận dưới tên …” — tool kiểm tên này trước khi đăng.")
                    .font(.caption).foregroundStyle(.secondary)
                TextField("Link Trang (https://www.facebook.com/…)", text: $t.url)
                Toggle("Bật trong lịch chạy nền", isOn: $t.bat)
                HStack {
                    Button("Đăng nhập Facebook cho Trang này…") { kho.dangNhap(ma: t.ma, ten: t.ten) }
                        .disabled(laMoi || t.ten.isEmpty)
                    if laMoi { Text("Lưu trước rồi đăng nhập").font(.caption).foregroundStyle(.secondary) }
                }
            }
            Section("Giọng của Trang (AI dựa vào đây để chọn bài và viết bình luận)") {
                VStack(alignment: .leading) {
                    Text("Giới thiệu Trang").font(.caption).foregroundStyle(.secondary)
                    TextEditor(text: $t.gioiThieu).frame(minHeight: 60).font(.body)
                }
                VStack(alignment: .leading) {
                    Text("Giọng văn, cách xưng hô").font(.caption).foregroundStyle(.secondary)
                    TextEditor(text: $t.giongVan).frame(minHeight: 60).font(.body)
                }
                TextField("Chủ đề ưu tiên (cách nhau dấu phẩy)", text: dsPhay($t.chuDeUuTien))
            }
            Section("Trần mỗi ngày (tổng mọi nguồn, kể cả MCP)") {
                oTran(1)   // cảm xúc
                oTran(0)   // bình luận
                oTran(2)   // ghé
                Stepper("Không ghé lại một người trong \(t.khongGheLaiTrongNgay) ngày", value: $t.khongGheLaiTrongNgay, in: 0...90)
                if t.tranNgay.binhLuan > 20 {
                    Label("Bình luận nhiều mỗi ngày dễ bị Facebook hạn chế Trang.", systemImage: "exclamationmark.triangle").foregroundStyle(.orange)
                }
            }
            Section {
                ForEach(t.nguon.indices, id: \.self) { i in dongNguon(i) }
                if t.nguon.isEmpty { Text("Chưa có nguồn — Trang sẽ không làm gì.").foregroundStyle(.secondary) }
            } header: {
                HStack {
                    Text("Nguồn")
                    Spacer()
                    Menu {
                        Button("Bảng tin") { them("bang-tin") }.disabled(t.nguon.contains { $0.id == "bang-tin" })
                        Button("Nhóm…") { them("nhom") }
                        Button("Feed nhóm (bài mới từ các nhóm đã tham gia)") { them("nhom-feed") }.disabled(t.nguon.contains { $0.loai == "nhom-feed" })
                        Button("Người bình luận bài của Trang") { them("bai-minh") }.disabled(t.nguon.contains { $0.id == "bai-minh" })
                    } label: { Label("Thêm nguồn", systemImage: "plus") }
                        .menuStyle(.borderlessButton).fixedSize()
                }
            }
            if let i = chonNguon, t.nguon.indices.contains(i) {
                FormNguon(n: $t.nguon[i], dsId: t.nguon.enumerated().filter { $0.offset != i }.map(\.element.id), coLinkTrang: !t.url.isEmpty,
                          mood: mood, chinhRieng: $t.chinhRieng)
                    .id(i)
            }
        }
        .formStyle(.grouped)
    }

    func dongNguon(_ i: Int) -> some View {
        let n = t.nguon[i]
        let chon = chonNguon == i
        return HStack {
            Toggle("", isOn: $t.nguon[i].bat).labelsHidden().toggleStyle(.switch).controlSize(.small)
            Image(systemName: n.bieuTuong).frame(width: 18).foregroundStyle(n.bat ? Color.accentColor : .secondary)
            VStack(alignment: .leading, spacing: 1) {
                Text(n.tenHienThi).lineLimit(1)
                Text(moTa(n)).font(.caption).foregroundStyle(.secondary).lineLimit(1)
            }
            Spacer()
            Button(chon ? "Đóng" : "Sửa") { chonNguon = chon ? nil : i }
            Button(role: .destructive) { xoa(i) } label: { Image(systemName: "trash") }.buttonStyle(.borderless)
        }
    }

    func moTa(_ n: NguonCH) -> String {
        let lich = Kho.chung.trangThai?.nhip != nil ? "tự chạy theo nhịp"
            : n.lich.isEmpty ? "không tự chạy" : "lịch " + n.lich.joined(separator: " · ")
        switch n.loai {
        case "nhom":
            let cd = ["tuong-tac": "tương tác tại nhóm", "ghe": "ghé người bình luận", "ca-hai": "tương tác + ghé"][n.cheDo] ?? n.cheDo
            return "\(cd) · \(lich)"
        case "bai-minh": return "ghé tối đa \(n.ngayGhe)/ngày · \(lich)"
        case "nhom-feed": return "các nhóm đã tham gia · \(n.ngayCamXuc) cảm xúc, \(n.ngayBinhLuan) bình luận/ngày · \(lich)"
        default: return "\(n.ngayCamXuc) cảm xúc, \(n.ngayBinhLuan) bình luận/ngày · \(lich)"
        }
    }

    func them(_ loai: String) {
        var n = NguonCH.moi(loai)
        if loai == "nhom" {
            var k = 1
            while t.nguon.contains(where: { $0.id == n.id }) { k += 1; n.id = "nhom-moi-\(k)" }
        }
        t.nguon.append(n)
        if !t.mood.isEmpty { s.ch.apMood() }   // nguồn mới lấy ngay số của mood
        chonNguon = t.nguon.count - 1
    }

    func xoa(_ i: Int) {
        guard kho.hoi("Xoá nguồn “\(t.nguon[i].tenHienThi)”?", "Chỉ xoá khỏi cấu hình (bấm Lưu để áp dụng). Sổ ghi cũ vẫn giữ.", "Xoá") else { return }
        chonNguon = nil
        t.nguon.remove(at: i)
        if !t.mood.isEmpty { s.ch.apMood() }   // bỏ ô chỉnh riêng của nguồn vừa xoá
    }
}

struct FormNguon: View {
    @Binding var n: NguonCH
    let dsId: [String]
    let coLinkTrang: Bool
    let mood: MoodCH?                  // mood tìm thấy của Trang (nil = không mood)
    @Binding var chinhRieng: [String]  // chinhRieng của Trang

    /// Stepper cho một ô; ô mood quản của loại nguồn này thì sửa xong cập nhật chinhRieng và hiện nhãn "chỉnh riêng".
    func oSo(_ nhan: String, _ khoa: String, _ kp: WritableKeyPath<NguonCH, Int>, _ r: ClosedRange<Int>) -> some View {
        let b = $n[dynamicMember: kp]
        guard let o = Mood.o(n.loai).first(where: { $0.khoa == khoa }) else { return stepperMood(nhan, b, r, rieng: false) }
        let duong = "nguon.\(n.id).\(o.khoa)"
        return stepperMood(nhan, oMoodQuan(b, duong: duong, soMood: mood?.soNguon(n.loai, o), chinhRieng: $chinhRieng),
                           r, rieng: chinhRieng.contains(duong))
    }

    var body: some View {
        Section("Nguồn: \(n.tenHienThi)") {
            if n.loai == "nhom" {
                TextField("Link nhóm (https://www.facebook.com/groups/…)", text: Binding(get: { n.url }, set: { doiLink($0) }))
                TextField("Tên nhóm (để trống — tự điền khi chạy lần đầu)", text: $n.ten)
                Text("Trang phải là thành viên nhóm và bình luận được dưới tên Trang; nếu không, lượt sẽ báo “Trang chưa vào nhóm” và không gõ chữ nào.")
                    .font(.caption).foregroundStyle(.secondary)
                Picker("Làm gì", selection: $n.cheDo) {
                    Text("Tương tác tại nhóm").tag("tuong-tac")
                    Text("Ghé trang người bình luận").tag("ghe")
                    Text("Cả hai").tag("ca-hai")
                }
                Picker("Đọc bài", selection: $n.sapXep) {
                    Text("Mới nhất").tag("moi")
                    Text("Nổi bật (mặc định của nhóm)").tag("noi-bat")
                }
            }
            if n.loai == "nhom-feed" {
                Text("Lướt facebook.com/groups/feed — bài mới từ mọi nhóm Trang đã tham gia. Bài nào ô bình luận không ghi tên Trang (Trang chưa vào nhóm đó) thì bỏ qua, không tạm dừng.")
                    .font(.caption).foregroundStyle(.secondary)
                Stepper("Tối đa \(n.moiNhomLuot) bài mỗi nhóm trong một lượt", value: $n.moiNhomLuot, in: 1...5)
            }
            if n.loai == "bai-minh" {
                if !coLinkTrang { Label("Cần điền Link Trang ở trên.", systemImage: "exclamationmark.triangle").foregroundStyle(.orange) }
                Stepper("Quét bình luận \(n.soBai) bài gần nhất của Trang", value: $n.soBai, in: 1...30)
                Stepper("Chỉ người bình luận trong \(n.chiNguoiTrongNgay) ngày qua", value: $n.chiNguoiTrongNgay, in: 1...60)
            }
            TextField("Mốc giờ chạy (HH:MM, cách nhau dấu phẩy; trống = chỉ chạy tay / MCP)", text: dsPhay($n.lich))
            if Kho.chung.trangThai?.nhip != nil {
                Text("Đang chạy theo nhịp nên mốc giờ này không dùng (chỉ dùng khi tắt “Chạy theo nhịp” ở mục Giờ hoạt động).")
                    .font(.caption).foregroundStyle(.secondary)
            }
            Text("Mã nguồn: \(n.id)").font(.caption).foregroundStyle(.secondary).textSelection(.enabled)
        }
        if n.loai != "bai-minh" {
            Section("Mỗi lượt") {
                oSo("Cuộn \(n.cuon) lần", "moiLuot.cuon", \.cuon, 3...30)
                oSo("Tối đa \(n.luotCamXuc) cảm xúc", "moiLuot.camXuc", \.luotCamXuc, 0...15)
                oSo("Tối đa \(n.luotBinhLuan) bình luận", "moiLuot.binhLuan", \.luotBinhLuan, 0...8)
                if n.loai == "nhom" && n.cheDo != "tuong-tac" { oSo("Tối đa \(n.luotGhe) người ghé", "moiLuot.ghe", \.luotGhe, 0...10) }
            }
            Section("Mỗi ngày (của nguồn này)") {
                oSo("Tối đa \(n.ngayCamXuc) cảm xúc", "moiNgay.camXuc", \.ngayCamXuc, 0...60)
                oSo("Tối đa \(n.ngayBinhLuan) bình luận", "moiNgay.binhLuan", \.ngayBinhLuan, 0...25)
                if n.loai == "nhom" && n.cheDo != "tuong-tac" { oSo("Tối đa \(n.ngayGhe) người ghé", "moiNgay.ghe", \.ngayGhe, 0...20) }
            }
        } else {
            Section("Hạn mức ghé") {
                oSo("Mỗi lượt: tối đa \(n.luotGhe) người", "moiLuot.ghe", \.luotGhe, 0...10)
                oSo("Mỗi ngày: tối đa \(n.ngayGhe) người", "moiNgay.ghe", \.ngayGhe, 0...20)
            }
        }
        if n.kieuNhom {
            Section("Chọn bài trong nhóm") {
                oSo("AI chấm từ \(n.diemToiThieu)/10 mới tương tác", "diemToiThieu", \.diemToiThieu, 1...10)
                oSo("Từ \(n.diemBinhLuan)/10 mới bình luận (dưới mức chỉ thả cảm xúc)", "diemBinhLuan", \.diemBinhLuan, 1...10)
                Stepper("Bỏ bài cũ hơn \(n.baiToiDaNgay) ngày", value: $n.baiToiDaNgay, in: 1...30)
                TextField("Từ cần né (bài / người có từ này thì bỏ; cách nhau dấu phẩy)", text: dsPhay($n.tuNe))
                TextField("Chủ đề quan tâm trong nhóm (trống = theo Trang)", text: dsPhay($n.chuDeUuTien))
                VStack(alignment: .leading) {
                    Text("Giọng văn trong nhóm (trống = theo Trang)").font(.caption).foregroundStyle(.secondary)
                    TextEditor(text: $n.giongVan).frame(minHeight: 44).font(.body)
                }
            }
            if n.cheDo != "ghe" || n.loai == "nhom-feed" {
                Section("Bình luận trong nhóm") {
                    Toggle("Chỉ bình luận (không thả cảm xúc)", isOn: $n.chiBinhLuan)
                    if n.chiBinhLuan {
                        Text("Số bài mỗi lượt theo “Tối đa bình luận”. Bài dưới mức điểm bình luận sẽ bỏ qua.").font(.caption).foregroundStyle(.secondary)
                    }
                    VStack(alignment: .leading) {
                        Text("Mẫu câu / kịch bản — mỗi dòng một mẫu. AI chọn mẫu hợp bài rồi viết lại theo chi tiết bài, không chép nguyên văn (trống = AI tự viết).")
                            .font(.caption).foregroundStyle(.secondary)
                        TextEditor(text: dsDong($n.kichBan)).frame(minHeight: 70).font(.body)
                    }
                    VStack(alignment: .leading) {
                        Text("Quy định riêng khi bình luận (vd. luôn hỏi một câu mở; xưng em; không bình luận bài về tiền). Không thể bỏ các quy tắc an toàn: không link, số điện thoại, hashtag, quảng bá Trang.")
                            .font(.caption).foregroundStyle(.secondary)
                        TextEditor(text: $n.quyTac).frame(minHeight: 60).font(.body)
                    }
                }
            }
            if n.loai == "nhom" && n.cheDo != "tuong-tac" {
                Section("Ghé người bình luận trong nhóm") {
                    Stepper("Lấy từ \(n.gheTuBai.soBai) bài nhiều bình luận nhất", value: $n.gheTuBai.soBai, in: 1...10)
                    Stepper("Tối đa \(n.gheTuBai.nguoiMoiBai) người mỗi bài", value: $n.gheTuBai.nguoiMoiBai, in: 1...15)
                }
            }
        }
    }

    /// Dán link nhóm → tự đặt mã nguồn nhom-<số nhóm> (nếu mã đang là mã tự tạo).
    func doiLink(_ s: String) {
        n.url = s.trimmingCharacters(in: .whitespaces)
        guard n.id.hasPrefix("nhom-"), let so = NguonCH.soNhom(n.url) else { return }
        let goc = "nhom-" + so.lowercased().replacingOccurrences(of: "[^a-z0-9-]", with: "-", options: .regularExpression)
        var id = goc, k = 2
        while dsId.contains(id) { id = "\(goc)-\(k)"; k += 1 }
        let cu = "nguon.\(n.id).", moi = "nguon.\(id)."
        n.id = id
        // Ô chỉnh riêng đi theo mã nguồn mới.
        if cu != moi && chinhRieng.contains(where: { $0.hasPrefix(cu) }) {
            chinhRieng = chinhRieng.map { $0.hasPrefix(cu) ? moi + $0.dropFirst(cu.count) : $0 }
        }
    }
}

/// Chuỗi cấu hình máy chủ MCP cho các công cụ bên ngoài (đường dẫn node + mcp.mjs trong app + thư mục dữ liệu).
enum CauHinhMCP {
    static let ten = "xay-kenh-facebook"
    static var tepMCP: String { MoiTruong.thuMucMay + "/src/mcp.mjs" }
    static func nhay(_ s: String) -> String { "\"" + s.replacingOccurrences(of: "\\", with: "\\\\").replacingOccurrences(of: "\"", with: "\\\"") + "\"" }
    static func claudeCode(node: String) -> String {
        "claude mcp add \(ten) -e XKFB_DATA=\(nhay(MoiTruong.thuMucDuLieu)) -- \(nhay(node)) \(nhay(tepMCP))"
    }
    static func json(node: String) -> String {
        let o: [String: Any] = ["mcpServers": [ten: ["command": node, "args": [tepMCP], "env": ["XKFB_DATA": MoiTruong.thuMucDuLieu]]]]
        let d = (try? JSONSerialization.data(withJSONObject: o, options: [.prettyPrinted, .sortedKeys, .withoutEscapingSlashes])) ?? Data()
        return String(decoding: d, as: UTF8.self)
    }
    static func toml(node: String) -> String {
        "[mcp_servers.\(ten)]\ncommand = \(nhay(node))\nargs = [\(nhay(tepMCP))]\nenv = { XKFB_DATA = \(nhay(MoiTruong.thuMucDuLieu)) }"
    }
}
