// Mood: gói con số cường độ đặt tên sẵn, dùng chung giữa các Trang (bản Swift của src/lib/mood.mjs).
// Mood có sẵn đọc từ src/mood-san.json của bộ máy; apMood() tính con số thật ngay trên biểu mẫu.
import Foundation

/// Một ô số mood quản của một loại nguồn. `khoa` viết như bộ máy: "moiLuot.cuon", "diemToiThieu"…
struct OMood { let khoa: String; let nhan: String; let kp: WritableKeyPath<NguonCH, Int>; let toiDa: Int }

enum Mood {
    static let loai: [(ma: String, ten: String)] = [
        ("bang-tin", "Bảng tin"), ("nhom", "Nhóm"), ("nhom-feed", "Feed nhóm"), ("bai-minh", "Người bình luận bài của Trang"),
    ]
    /// Trần ngày lấy từ mood bị chặn ở 40 / 100 / 30 (như TRAN_MOOD của bộ máy).
    static let tran: [(khoa: String, nhan: String, kp: WritableKeyPath<TranNgayCH, Int>, toiDa: Int)] = [
        ("binhLuan", "Bình luận / ngày", \.binhLuan, 40),
        ("camXuc", "Cảm xúc / ngày", \.camXuc, 100),
        ("ghe", "Ghé / ngày", \.ghe, 30),
    ]

    private static let luotCuon = OMood(khoa: "moiLuot.cuon", nhan: "Mỗi lượt: cuộn", kp: \.cuon, toiDa: 30)
    private static let luotBL = OMood(khoa: "moiLuot.binhLuan", nhan: "Mỗi lượt: bình luận", kp: \.luotBinhLuan, toiDa: 8)
    private static let luotCX = OMood(khoa: "moiLuot.camXuc", nhan: "Mỗi lượt: cảm xúc", kp: \.luotCamXuc, toiDa: 15)
    private static let luotGhe = OMood(khoa: "moiLuot.ghe", nhan: "Mỗi lượt: ghé", kp: \.luotGhe, toiDa: 10)
    private static let ngayBL = OMood(khoa: "moiNgay.binhLuan", nhan: "Mỗi ngày: bình luận", kp: \.ngayBinhLuan, toiDa: 25)
    private static let ngayCX = OMood(khoa: "moiNgay.camXuc", nhan: "Mỗi ngày: cảm xúc", kp: \.ngayCamXuc, toiDa: 60)
    private static let ngayGhe = OMood(khoa: "moiNgay.ghe", nhan: "Mỗi ngày: ghé", kp: \.ngayGhe, toiDa: 20)
    private static let diemTT = OMood(khoa: "diemToiThieu", nhan: "Điểm tối thiểu để tương tác", kp: \.diemToiThieu, toiDa: 10)
    private static let diemBL = OMood(khoa: "diemBinhLuan", nhan: "Điểm tối thiểu để bình luận", kp: \.diemBinhLuan, toiDa: 10)

    /// Các ô mood quản của một loại nguồn (thứ tự như O_MOOD); loại khác → rỗng.
    static func o(_ loai: String) -> [OMood] {
        switch loai {
        case "bang-tin": return [luotCuon, luotBL, luotCX, ngayBL, ngayCX]
        case "nhom": return [luotCuon, luotBL, luotCX, luotGhe, ngayBL, ngayCX, ngayGhe, diemTT, diemBL]
        case "nhom-feed": return [luotCuon, luotBL, luotCX, ngayBL, ngayCX, diemTT, diemBL]
        case "bai-minh": return [luotGhe, ngayGhe]
        default: return []
        }
    }

    /// Mood có sẵn, đọc một lần từ bộ máy. Thiếu tệp / hỏng (bộ máy cũ) → [] (Trang hiện "mood không còn").
    static let san: [MoodCH] = {
        guard let data = FileManager.default.contents(atPath: MoiTruong.thuMucMay + "/src/mood-san.json"),
              let ds = try? JSONDecoder().decode([MoodLong].self, from: data) else { return [] }
        return ds.compactMap(\.m)
    }()
}

/// Một mood. Dạng JSON như bộ máy: { ma, ten, moTa, tranNgay: {…}, nguon: { <loại>: { moiLuot, moiNgay, diem… } } }.
struct MoodCH: Codable, Hashable, Identifiable {
    var ma = "", ten = "", moTa = ""
    var tranNgay = TranNgayCH()
    var nguon: [String: NguonCH] = [:]      // khoá = loại nguồn; chỉ dùng các ô số mood quản
    var thieu: Set<String> = []             // ô mood không đặt: "tranNgay.ghe", "nhom.moiLuot.cuon"… (mood sửa tay thiếu ô)
    var id: String { ma }

    init() {}

    /// `ma` rỗng / không phải chữ → ném lỗi (mục bị bỏ qua). Ô thiếu, không phải số hoặc âm → vào `thieu`.
    init(from d: Decoder) throws {
        let c = try d.container(keyedBy: KhoaTuDo.self)
        guard let ma = try? c.decode(String.self, forKey: KhoaTuDo("ma")), !ma.isEmpty else {
            throw DecodingError.dataCorrupted(.init(codingPath: d.codingPath, debugDescription: "Mood thiếu mã"))
        }
        self.ma = ma
        let ten = c.lay("ten", "")
        self.ten = ten.isEmpty ? ma : ten
        moTa = c.lay("moTa", "")
        let tn = try? c.nestedContainer(keyedBy: KhoaTuDo.self, forKey: KhoaTuDo("tranNgay"))
        for x in Mood.tran {
            if let v = MoodCH.so(tn, x.khoa) { tranNgay[keyPath: x.kp] = v } else { thieu.insert("tranNgay.\(x.khoa)") }
        }
        let nc = try? c.nestedContainer(keyedBy: KhoaTuDo.self, forKey: KhoaTuDo("nguon"))
        for (loai, _) in Mood.loai {
            var n = NguonCH.moi(loai)
            let kc = try? nc?.nestedContainer(keyedBy: KhoaTuDo.self, forKey: KhoaTuDo(loai))
            for o in Mood.o(loai) {
                if let v = MoodCH.so(kc, o.khoa) { n[keyPath: o.kp] = v } else { thieu.insert("\(loai).\(o.khoa)") }
            }
            nguon[loai] = n
        }
    }

    /// Chỉ ghi các ô mood quản không nằm trong `thieu`; khối rỗng thì bỏ.
    func encode(to e: Encoder) throws {
        var c = e.container(keyedBy: KhoaTuDo.self)
        try c.encode(ma, forKey: KhoaTuDo("ma"))
        try c.encode(ten, forKey: KhoaTuDo("ten"))
        if !moTa.isEmpty { try c.encode(moTa, forKey: KhoaTuDo("moTa")) }
        var tn: [String: Int] = [:]
        for x in Mood.tran where !thieu.contains("tranNgay.\(x.khoa)") { tn[x.khoa] = tranNgay[keyPath: x.kp] }
        if !tn.isEmpty { try c.encode(tn, forKey: KhoaTuDo("tranNgay")) }
        var khoi: [(String, NguonCH, [OMood])] = []
        for (loai, _) in Mood.loai {
            guard let n = nguon[loai] else { continue }
            let cacO = Mood.o(loai).filter { !thieu.contains("\(loai).\($0.khoa)") }
            if !cacO.isEmpty { khoi.append((loai, n, cacO)) }
        }
        guard !khoi.isEmpty else { return }
        var nc = c.nestedContainer(keyedBy: KhoaTuDo.self, forKey: KhoaTuDo("nguon"))
        for (loai, n, cacO) in khoi {
            var kc = nc.nestedContainer(keyedBy: KhoaTuDo.self, forKey: KhoaTuDo(loai))
            var nhom: [String: [String: Int]] = [:]
            for o in cacO {
                let ks = o.khoa.split(separator: ".").map(String.init)
                if ks.count == 2 { nhom[ks[0], default: [:]][ks[1]] = n[keyPath: o.kp] }
                else { try kc.encode(n[keyPath: o.kp], forKey: KhoaTuDo(o.khoa)) }
            }
            for (k, v) in nhom { try kc.encode(v, forKey: KhoaTuDo(k)) }
        }
    }

    /// Số hợp lệ của mood (như laSo của bộ máy): số hữu hạn ≥ 0; số thực lấy phần nguyên. Không hợp lệ → nil.
    private static func so(_ c: KeyedDecodingContainer<KhoaTuDo>?, _ duong: String) -> Int? {
        guard var c = c else { return nil }
        let ks = duong.split(separator: ".").map(String.init)
        for k in ks.dropLast() {
            guard let n = try? c.nestedContainer(keyedBy: KhoaTuDo.self, forKey: KhoaTuDo(k)) else { return nil }
            c = n
        }
        let k = KhoaTuDo(ks.last ?? "")
        if let n = try? c.decode(Int.self, forKey: k) { return n >= 0 ? n : nil }
        if let x = try? c.decode(Double.self, forKey: k), x.isFinite, x >= 0 { return Int(min(x, 1_000_000)) }
        return nil
    }

    /// Số của mood cho ô trần ngày (đã chặn trần); nil = mood không đặt ô này.
    func soTran(_ i: Int) -> Int? {
        let x = Mood.tran[i]
        return thieu.contains("tranNgay.\(x.khoa)") ? nil : min(tranNgay[keyPath: x.kp], x.toiDa)
    }
    /// Số của mood cho một ô nguồn; nil = mood không có khối loại này hoặc không đặt ô này.
    func soNguon(_ loai: String, _ o: OMood) -> Int? {
        guard let n = nguon[loai], !thieu.contains("\(loai).\(o.khoa)") else { return nil }
        return n[keyPath: o.kp]
    }
}

/// Giải mã dễ dãi một mục mood: mục sai dạng chỉ bị bỏ, không làm hỏng cả danh sách.
struct MoodLong: Decodable {
    let m: MoodCH?
    init(from d: Decoder) throws { m = try? MoodCH(from: d) }
}

/// Mood của một Trang trong JSON trạng thái của bộ máy.
struct MoodTT: Codable, Hashable { let ma: String; let ten: String; let mat: Bool; let chinhRieng: Int }

extension TrangCH {
    /// Đường dẫn ô chỉnh riêng của một nguồn: "nguon.<id>.<khoa>".
    func duongDan(_ n: NguonCH, _ o: OMood) -> String { "nguon.\(n.id).\(o.khoa)" }
}

extension CauHinh {
    /// Mọi mood: có sẵn trước (mục trùng mã trong `mood` thắng), rồi tới tự tạo. Trùng mã trong `mood` thì lấy mục đầu.
    /// Mục mã "khong" (để dành cho lệnh bỏ mood) bị bỏ qua như bộ máy: không liệt kê, không tìm thấy.
    var dsMood: [MoodCH] {
        var ra = Mood.san.map { m in mood.first { $0.ma == m.ma } ?? m }
        for m in mood where m.ma != "khong" && !ra.contains(where: { $0.ma == m.ma }) { ra.append(m) }
        return ra
    }
    func timMood(_ ma: String) -> MoodCH? {
        guard ma != "khong" else { return nil }
        return mood.first { $0.ma == ma } ?? Mood.san.first { $0.ma == ma }
    }
    func laSan(_ ma: String) -> Bool { Mood.san.contains { $0.ma == ma } }

    /// Như apMood của bộ máy: mỗi Trang có mood tìm thấy, ô mood quản không chỉnh riêng lấy số của mood
    /// (trần ngày chặn 40 / 100 / 30; ô mood không đặt thì giữ số của Trang). Mọi Trang có mã mood (kể cả mood
    /// không còn) được dọn `chinhRieng` như bộ máy đếm: chỉ bỏ đường dẫn không trỏ ô mood quản của nguồn đang có.
    /// Ô chỉnh riêng nay bằng số của mood vẫn giữ (bộ máy giữ, nên đổi sang mood khác thì Trang không mất số riêng).
    /// Ô hết là chỉnh riêng chỉ khi người dùng sửa về đúng số mood (`oMoodQuan`) hoặc "Lưu thành mood mới" (`luuThanhMood`).
    mutating func apMood() {
        for i in trang.indices {
            guard !trang[i].mood.isEmpty else { continue }
            var t = trang[i]
            var coThe = Set(Mood.tran.map { "tranNgay.\($0.khoa)" })
            for n in t.nguon { for o in Mood.o(n.loai) { coThe.insert(t.duongDan(n, o)) } }
            let rieng = Set(t.chinhRieng.filter { coThe.contains($0) })
            if let m = timMood(t.mood) {
                for (j, x) in Mood.tran.enumerated() {
                    if !rieng.contains("tranNgay.\(x.khoa)"), let v = m.soTran(j) { t.tranNgay[keyPath: x.kp] = v }
                }
                for k in t.nguon.indices {
                    let n = t.nguon[k]
                    for o in Mood.o(n.loai) {
                        if !rieng.contains(t.duongDan(n, o)), let v = m.soNguon(n.loai, o) { t.nguon[k][keyPath: o.kp] = v }
                    }
                }
            }
            t.chinhRieng = rieng.sorted()
            trang[i] = t
        }
    }

    /// Tạo mood mới từ con số đang có của Trang (nguồn mỗi loại lấy theo nguồn đầu tiên), gắn Trang vào mood đó.
    /// Không số nào của Trang đổi: ô nào khác số mood mới thành chỉnh riêng.
    mutating func luuThanhMood(trang i: Int, ma: String, ten: String) {
        guard trang.indices.contains(i) else { return }
        let t = trang[i]
        var m = MoodCH()
        m.ma = ma; m.ten = ten
        for x in Mood.tran { m.tranNgay[keyPath: x.kp] = min(t.tranNgay[keyPath: x.kp], x.toiDa) }
        for (loai, _) in Mood.loai {
            var n = NguonCH.moi(loai)
            if let dau = t.nguon.first(where: { $0.loai == loai }) {
                for o in Mood.o(loai) { n[keyPath: o.kp] = dau[keyPath: o.kp] }
            }
            m.nguon[loai] = n
        }
        mood.append(m)
        trang[i].mood = ma
        var rieng: [String] = []
        for (j, x) in Mood.tran.enumerated() where t.tranNgay[keyPath: x.kp] != m.soTran(j) { rieng.append("tranNgay.\(x.khoa)") }
        for n in t.nguon {
            for o in Mood.o(n.loai) where n[keyPath: o.kp] != m.soNguon(n.loai, o) { rieng.append(t.duongDan(n, o)) }
        }
        trang[i].chinhRieng = Array(Set(rieng)).sorted()
    }
}
