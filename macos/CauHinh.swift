// Giao diện cấu hình: AI, giờ hoạt động, tuỳ chọn chạy, và từng Trang (giới thiệu, giọng văn, lịch, hạn mức).
// Ghi lại config.json nhưng giữ nguyên các khoá lạ do người dùng tự thêm.
import SwiftUI
import Foundation

struct MoiLuotCH: Codable, Hashable { var cuon = 10; var binhLuan = 3; var camXuc = 6 }
struct MoiNgayCH: Codable, Hashable { var binhLuan = 8; var camXuc = 20 }

struct TrangCH: Codable, Hashable, Identifiable {
    var ma = ""
    var ten = ""
    var bat = true
    var gioiThieu = ""
    var giongVan = ""
    var chuDeUuTien: [String] = []
    var lich: [String] = []
    var moiLuot = MoiLuotCH()
    var moiNgay = MoiNgayCH()
    var id: String { ma }

    enum CodingKeys: String, CodingKey { case ma, ten, bat, gioiThieu, giongVan, chuDeUuTien, lich, moiLuot, moiNgay }
    init() {}
    init(from d: Decoder) throws {
        let c = try d.container(keyedBy: CodingKeys.self)
        ma = try c.decodeIfPresent(String.self, forKey: .ma) ?? ""
        ten = try c.decodeIfPresent(String.self, forKey: .ten) ?? ""
        bat = try c.decodeIfPresent(Bool.self, forKey: .bat) ?? true
        gioiThieu = try c.decodeIfPresent(String.self, forKey: .gioiThieu) ?? ""
        giongVan = try c.decodeIfPresent(String.self, forKey: .giongVan) ?? ""
        chuDeUuTien = try c.decodeIfPresent([String].self, forKey: .chuDeUuTien) ?? []
        lich = try c.decodeIfPresent([String].self, forKey: .lich) ?? []
        moiLuot = try c.decodeIfPresent(MoiLuotCH.self, forKey: .moiLuot) ?? MoiLuotCH()
        moiNgay = try c.decodeIfPresent(MoiNgayCH.self, forKey: .moiNgay) ?? MoiNgayCH()
    }
}

struct AICH: Codable, Hashable { var provider = "deepseek"; var apiKey = ""; var model = "" }
struct GioCH: Codable, Hashable { var batDau = "06:30"; var ketThuc = "22:00" }

struct CauHinh: Codable, Hashable {
    var ai = AICH()
    var gioHoatDong = GioCH()
    var zalo = true
    var headless = true
    var trang: [TrangCH] = []

    enum CodingKeys: String, CodingKey { case ai, gioHoatDong, zalo, headless, trang }
    init() {}
    init(from d: Decoder) throws {
        let c = try d.container(keyedBy: CodingKeys.self)
        ai = try c.decodeIfPresent(AICH.self, forKey: .ai) ?? AICH()
        gioHoatDong = try c.decodeIfPresent(GioCH.self, forKey: .gioHoatDong) ?? GioCH()
        zalo = try c.decodeIfPresent(Bool.self, forKey: .zalo) ?? true
        headless = try c.decodeIfPresent(Bool.self, forKey: .headless) ?? true
        trang = try c.decodeIfPresent([TrangCH].self, forKey: .trang) ?? []
    }

    static func doc() -> (CauHinh, String?) {
        guard let data = FileManager.default.contents(atPath: MoiTruong.tepCauHinh) else { return (CauHinh(), "Chưa có tệp cấu hình — điền rồi bấm Lưu.") }
        do { return (try JSONDecoder().decode(CauHinh.self, from: data), nil) } catch {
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
            t.forEach { cu[$0.key] = $0.value }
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
            for m in t.lich where !hopLe(m) { ds.append("\(t.ten): mốc lịch “\(m)” phải dạng HH:MM") }
        }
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
        if chonTrang != "__chung" && !c.trang.contains(where: { $0.ma == chonTrang }) { chonTrang = "__chung" }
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
                Button("Lưu") { luu() }.keyboardShortcut("s").buttonStyle(.borderedProminent).disabled(!daSua)
            }
            .padding()
            if !s.ch.loi.isEmpty {
                VStack(alignment: .leading, spacing: 2) {
                    ForEach(s.ch.loi, id: \.self) { Label($0, systemImage: "exclamationmark.triangle.fill").foregroundStyle(.orange) }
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
                            .disabled(s.chonTrang == nil || s.chonTrang == "__chung")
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
        }
        .formStyle(.grouped)
    }

    func luu() {
        if !s.ch.loi.isEmpty {
            guard kho.hoi("Cấu hình còn lỗi", s.ch.loi.joined(separator: "\n") + "\n\nVẫn lưu?", "Vẫn lưu") else { return }
        }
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

    func themTrang() {
        var t = TrangCH()
        var n = s.ch.trang.count + 1
        while s.ch.trang.contains(where: { $0.ma == "fb-trang-\(n)" }) { n += 1 }
        t.ma = "fb-trang-\(n)"
        t.ten = ""
        t.lich = ["09:00", "15:00", "20:00"]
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

struct FormTrang: View {
    @Binding var t: TrangCH
    let laMoi: Bool
    private var kho: Kho { Kho.chung }

    var body: some View {
        Form {
            Section("Trang") {
                TextField("Mã (không dấu, dùng làm tên hồ sơ)", text: $t.ma).disabled(!laMoi)
                TextField("Tên hiển thị trên Facebook", text: $t.ten)
                Text("Tên phải đúng như ô bình luận ghi “Bình luận dưới tên …” — tool kiểm tên này trước khi đăng.")
                    .font(.caption).foregroundStyle(.secondary)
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
                TextField("Chủ đề ưu tiên (cách nhau dấu phẩy)", text: Binding(
                    get: { t.chuDeUuTien.joined(separator: ", ") },
                    set: { t.chuDeUuTien = $0.split(separator: ",").map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty } }))
            }
            Section("Lịch & hạn mức") {
                TextField("Mốc giờ chạy (HH:MM, cách nhau dấu phẩy)", text: Binding(
                    get: { t.lich.joined(separator: ", ") },
                    set: { t.lich = $0.split(separator: ",").map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty } }))
                Text("Mỗi mốc lệch ngẫu nhiên 0–12 phút cho tự nhiên.").font(.caption).foregroundStyle(.secondary)
                Stepper("Mỗi lượt: cuộn \(t.moiLuot.cuon) lần", value: $t.moiLuot.cuon, in: 3...30)
                Stepper("Mỗi lượt: tối đa \(t.moiLuot.camXuc) cảm xúc", value: $t.moiLuot.camXuc, in: 0...15)
                Stepper("Mỗi lượt: tối đa \(t.moiLuot.binhLuan) bình luận", value: $t.moiLuot.binhLuan, in: 0...8)
                Stepper("Mỗi ngày: tối đa \(t.moiNgay.camXuc) cảm xúc", value: $t.moiNgay.camXuc, in: 0...60)
                Stepper("Mỗi ngày: tối đa \(t.moiNgay.binhLuan) bình luận", value: $t.moiNgay.binhLuan, in: 0...25)
                if t.moiNgay.binhLuan > 12 {
                    Label("Bình luận nhiều mỗi ngày dễ bị Facebook hạn chế Trang.", systemImage: "exclamationmark.triangle").foregroundStyle(.orange)
                }
            }
        }
        .formStyle(.grouped)
    }
}
