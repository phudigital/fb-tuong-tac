// Màn Mood trong Cấu hình: danh sách mood, sửa số của một mood, tạo / nhân bản / xoá / về số gốc / áp cho mọi Trang.
// Mọi thao tác chỉ đổi biểu mẫu (s.ch); có hiệu lực khi bấm Lưu, Hoàn tác bỏ được.
import SwiftUI
import AppKit

extension Mood {
    /// Mã mood từ tên: chữ thường, bỏ dấu, ký tự khác chữ/số → "-", rồi thêm -2, -3… cho khỏi trùng `daCo`.
    /// "khong" để dành cho lệnh `mood <Trang> khong` (bỏ mood) nên coi như đã có.
    static func maTuTen(_ ten: String, daCo: Set<String>) -> String {
        let bo = ten.lowercased().replacingOccurrences(of: "đ", with: "d")
            .folding(options: [.diacriticInsensitive, .caseInsensitive, .widthInsensitive], locale: Locale(identifier: "vi_VN"))
        var goc = bo.replacingOccurrences(of: "[^a-z0-9]+", with: "-", options: .regularExpression)
            .trimmingCharacters(in: CharacterSet(charactersIn: "-"))
        if goc.isEmpty { goc = "mood" }
        let tranh = daCo.union(["khong"])
        var ma = goc, k = 2
        while tranh.contains(ma) { ma = "\(goc)-\(k)"; k += 1 }
        return ma
    }

    /// Cận dưới của stepper như ô tương ứng trong biểu mẫu nguồn (cuộn từ 3, điểm từ 1).
    static func toiThieu(_ o: OMood) -> Int { o.khoa == "moiLuot.cuon" ? 3 : o.khoa.hasPrefix("diem") ? 1 : 0 }

    static func maHopLe(_ ma: String) -> Bool { ma.range(of: "^[a-z0-9-]+$", options: .regularExpression) != nil }
}

extension CauHinh {
    /// Mọi mã mood đang có (có sẵn + mọi mục trong `mood`, kể cả mục trùng / sai dạng).
    var maMoodDaCo: Set<String> { Set(Mood.san.map(\.ma)).union(mood.map(\.ma)) }
}

extension SoanCauHinh {
    /// Sửa một Trang theo mã bằng một lần gán `ch` (một lần phát thay đổi), rồi tính lại con số theo mood.
    func suaTrang(_ ma: String, _ f: (inout TrangCH) -> Void) {
        var c = ch
        guard let i = c.trang.firstIndex(where: { $0.ma == ma }) else { return }
        f(&c.trang[i])
        c.apMood()
        ch = c
    }
}

/// Hộp hỏi một dòng chữ (NSAlert kèm ô nhập). Huỷ hoặc để trống → nil.
func hoiChu(_ tieuDe: String, _ noiDung: String, macDinh: String = "", nut: String = "Tạo") -> String? {
    let a = NSAlert()
    a.messageText = tieuDe
    a.informativeText = noiDung
    let o = NSTextField(frame: NSRect(x: 0, y: 0, width: 280, height: 24))
    o.stringValue = macDinh
    a.accessoryView = o
    a.addButton(withTitle: nut)
    a.addButton(withTitle: "Huỷ")
    a.window.initialFirstResponder = o
    NSApp.activate(ignoringOtherApps: true)
    guard a.runModal() == .alertFirstButtonReturn else { return nil }
    let s = o.stringValue.trimmingCharacters(in: .whitespacesAndNewlines)
    return s.isEmpty ? nil : s
}

struct ManMood: View {
    @ObservedObject var s = SoanCauHinh.chung
    @State private var chon: String?
    private var kho: Kho { Kho.chung }

    /// Mood đang chọn; mood đã xoá / chưa chọn → mood đầu danh sách.
    var maChon: String? {
        let ds = s.ch.dsMood
        if let c = chon, ds.contains(where: { $0.ma == c }) { return c }
        return ds.first?.ma
    }

    /// Mục trong `ch.mood` không dùng được: mã sai dạng, mã "khong", hoặc trùng mã với mục trước (dsMood bỏ qua) — chặn Lưu.
    var mucLoi: [(i: Int, ma: String, lyDo: String)] {
        var thay = Set<String>(), ra: [(i: Int, ma: String, lyDo: String)] = []
        for (i, m) in s.ch.mood.enumerated() {
            if !thay.insert(m.ma).inserted { ra.append((i, m.ma, "trùng mã với mục trước — bị bỏ qua")) }
            else if m.ma == "khong" { ra.append((i, m.ma, "mã “khong” để dành cho lệnh bỏ mood — bị bỏ qua")) }
            else if !Mood.maHopLe(m.ma) { ra.append((i, m.ma, "mã sai dạng")) }
        }
        return ra
    }

    var body: some View {
        HStack(spacing: 0) {
            VStack(spacing: 0) {
                ScrollView {
                    VStack(alignment: .leading, spacing: 2) {
                        ForEach(s.ch.dsMood) { m in dongMood(m) }
                        if s.ch.dsMood.isEmpty {
                            Text("Chưa có mood nào (bộ máy cũ không có mood có sẵn).").font(.caption).foregroundStyle(.secondary).padding(8)
                        }
                        if !mucLoi.isEmpty {
                            Text("Mục mood lỗi trong tệp").font(.caption.weight(.semibold)).foregroundStyle(.secondary)
                                .padding(.horizontal, 8).padding(.top, 10)
                            ForEach(mucLoi, id: \.i) { x in
                                HStack {
                                    VStack(alignment: .leading, spacing: 1) {
                                        Text("“\(x.ma)”").lineLimit(1)
                                        Text(x.lyDo).font(.caption).foregroundStyle(.orange).lineLimit(2)
                                    }
                                    Spacer()
                                    Button("Xoá", role: .destructive) { xoaMuc(x.i) }
                                }
                                .padding(.horizontal, 8).padding(.vertical, 4)
                            }
                        }
                    }
                    .padding(8)
                    .frame(maxWidth: .infinity, alignment: .leading)
                }
                Divider()
                HStack {
                    Button { moodMoi() } label: { Label("Mood mới", systemImage: "plus") }
                    Spacer()
                }
                .buttonStyle(.borderless).padding(8)
            }
            .frame(width: 250)
            Divider()
            if let ma = maChon, let m = s.ch.dsMood.first(where: { $0.ma == ma }) {
                banSua(m).id(ma)
            } else {
                Text("Chọn một mood bên trái.").foregroundStyle(.secondary).frame(maxWidth: .infinity, maxHeight: .infinity)
            }
        }
    }

    func dsTrangDung(_ ma: String) -> [TrangCH] { s.ch.trang.filter { $0.mood == ma } }

    func dongMood(_ m: MoodCH) -> some View {
        let dachon = maChon == m.ma
        func so(_ i: Int) -> String { m.soTran(i).map(String.init) ?? "–" }
        let dung = dsTrangDung(m.ma).map { $0.ten.isEmpty ? $0.ma : $0.ten }
        return Button { chon = m.ma } label: {
            VStack(alignment: .leading, spacing: 1) {
                HStack(spacing: 4) {
                    Text(m.ten.isEmpty ? m.ma : m.ten).fontWeight(.medium).lineLimit(1)
                    if s.ch.laSan(m.ma) && s.ch.mood.contains(where: { $0.ma == m.ma }) { Text("đã sửa").font(.caption2) }
                }
                Text("\(so(0)) bình luận · \(so(1)) cảm xúc · \(so(2)) ghé / ngày").font(.caption).lineLimit(1)
                Text(dung.isEmpty ? "chưa Trang nào dùng" : dung.joined(separator: ", ")).font(.caption).lineLimit(2)
                    .opacity(0.75)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.horizontal, 8).padding(.vertical, 5)
            .foregroundStyle(dachon ? Color.white : Color.primary)
            .background(RoundedRectangle(cornerRadius: 6).fill(dachon ? Color.accentColor : Color.clear))
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
    }

    func banSua(_ m: MoodCH) -> some View {
        let san = s.ch.laSan(m.ma)
        let daSuaSan = san && s.ch.mood.contains { $0.ma == m.ma }
        let soTrang = dsTrangDung(m.ma).count
        return Form {
            Section {
                TextField("Tên", text: Binding(get: { m.ten }, set: { v in sua(m.ma) { $0.ten = v } }))
                TextField("Mô tả (dùng khi nào)", text: Binding(get: { m.moTa }, set: { v in sua(m.ma) { $0.moTa = v } }))
                Text("Mã: \(m.ma)" + (san ? " · mood có sẵn" + (daSuaSan ? ", đã sửa số" : "") : " · mood tự tạo")
                     + " · \(soTrang == 0 ? "chưa Trang nào dùng" : "\(soTrang) Trang đang dùng")")
                    .font(.caption).foregroundStyle(.secondary).textSelection(.enabled)
                HStack {
                    Button("Áp cho mọi Trang") { apChoMoiTrang(m) }.disabled(s.ch.trang.isEmpty)
                    Button("Nhân bản…") { nhanBan(m) }
                    if daSuaSan { Button("Về số gốc") { veSoGoc(m.ma) } }
                    if !san {
                        Button("Xoá", role: .destructive) { xoaMood(m) }.disabled(soTrang > 0)
                    }
                }
                if !san && soTrang > 0 {
                    Text("Muốn xoá thì đổi các Trang đang dùng sang mood khác trước.").font(.caption).foregroundStyle(.secondary)
                }
                Text("Sửa số ở đây thì mọi Trang dùng mood này đổi theo ngay trong biểu mẫu (trừ ô Trang chỉnh riêng). Bấm Lưu để áp dụng.")
                    .font(.caption).foregroundStyle(.secondary)
            }
            Section("Trần mỗi ngày (tổng mọi nguồn, kể cả MCP)") {
                ForEach(Mood.tran.indices, id: \.self) { i in
                    let x = Mood.tran[i]
                    let khoa = "tranNgay.\(x.khoa)"
                    oSo(x.nhan, Binding(get: { m.tranNgay[keyPath: x.kp] },
                                        set: { v in sua(m.ma) { $0.tranNgay[keyPath: x.kp] = v; $0.thieu.remove(khoa) } }),
                        0...x.toiDa, thieu: m.thieu.contains(khoa))
                }
            }
            ForEach(Mood.loai, id: \.ma) { l in
                Section("Nguồn: \(l.ten)") {
                    ForEach(Mood.o(l.ma), id: \.khoa) { o in
                        let khoa = "\(l.ma).\(o.khoa)"
                        oSo(o.nhan, Binding(get: { (m.nguon[l.ma] ?? NguonCH.moi(l.ma))[keyPath: o.kp] },
                                            set: { v in sua(m.ma) {
                                                var n = $0.nguon[l.ma] ?? NguonCH.moi(l.ma)
                                                n[keyPath: o.kp] = v
                                                $0.nguon[l.ma] = n
                                                $0.thieu.remove(khoa)
                                            } }),
                            Mood.toiThieu(o)...o.toiDa, thieu: m.thieu.contains(khoa))
                    }
                }
            }
        }
        .formStyle(.grouped)
    }

    func oSo(_ nhan: String, _ b: Binding<Int>, _ r: ClosedRange<Int>, thieu: Bool) -> some View {
        Stepper(value: b, in: r) {
            HStack {
                Text("\(nhan): \(b.wrappedValue)")
                if thieu { Text("mood chưa đặt — Trang giữ số riêng").font(.caption).foregroundStyle(.secondary) }
            }
        }
    }

    // MARK: Thao tác (chỉ đổi s.ch)

    /// Mọi sửa đổi một mood đi qua đây: chép mood có sẵn vào `ch.mood` ở lần sửa đầu, sửa, rồi apMood()
    /// để các Trang dùng mood này đổi số ngay. Không đổi gì thì không chép.
    func sua(_ ma: String, _ f: (inout MoodCH) -> Void) {
        var c = s.ch
        guard let cu = c.timMood(ma) else { return }
        var moi = cu
        f(&moi)
        guard moi != cu else { return }
        if let i = c.mood.firstIndex(where: { $0.ma == ma }) { c.mood[i] = moi } else { c.mood.append(moi) }
        c.apMood()
        s.ch = c
    }

    func moodMoi() {
        guard let ten = hoiChu("Mood mới", "Đặt tên cho mood. Số ban đầu chép từ mood “Đều đặn” (nếu có), sửa lại sau.") else { return }
        var m = s.ch.timMood("deu-dan") ?? MoodCH()
        m.ma = Mood.maTuTen(ten, daCo: s.ch.maMoodDaCo)
        m.ten = ten; m.moTa = ""; m.thieu = []
        for (loai, _) in Mood.loai where m.nguon[loai] == nil { m.nguon[loai] = NguonCH.moi(loai) }
        themMood(m)
        chon = m.ma
    }

    func nhanBan(_ m: MoodCH) {
        guard let ten = hoiChu("Nhân bản mood “\(m.ten)”", "Tên của bản sao (mood tự tạo, sửa số riêng được).",
                               macDinh: "\(m.ten) (bản sao)", nut: "Nhân bản") else { return }
        var x = m
        x.ma = Mood.maTuTen(ten, daCo: s.ch.maMoodDaCo)
        x.ten = ten
        for (loai, _) in Mood.loai where x.nguon[loai] == nil { x.nguon[loai] = NguonCH.moi(loai) }
        themMood(x)
        chon = x.ma
    }

    /// Thêm mood rồi apMood(): mã mới có thể trùng mood đã mất mà Trang còn trỏ tới — Trang đó nhận số của mood mới ngay.
    func themMood(_ m: MoodCH) {
        var c = s.ch
        c.mood.append(m)
        c.apMood()
        s.ch = c
    }

    func xoaMood(_ m: MoodCH) {
        guard !s.ch.laSan(m.ma), dsTrangDung(m.ma).isEmpty else { return }
        guard kho.hoi("Xoá mood “\(m.ten)”?", "Chỉ xoá khỏi biểu mẫu (bấm Lưu để áp dụng, Hoàn tác để lấy lại).", "Xoá") else { return }
        var c = s.ch
        c.mood.removeAll { $0.ma == m.ma }
        c.apMood()
        s.ch = c
        chon = nil
    }

    /// Bỏ bản sửa của mood có sẵn: Trang dùng nó quay về số gốc (trừ ô chỉnh riêng).
    func veSoGoc(_ ma: String) {
        guard s.ch.laSan(ma) else { return }
        var c = s.ch
        c.mood.removeAll { $0.ma == ma }
        c.apMood()
        s.ch = c
    }

    /// Gắn mood cho mọi Trang; ô chỉnh riêng của từng Trang giữ nguyên.
    func apChoMoiTrang(_ m: MoodCH) {
        let n = s.ch.trang.count
        guard kho.hoi("Áp mood “\(m.ten)” cho cả \(n) Trang?",
                      "Các ô Trang đang chỉnh riêng được giữ. Chỉ đổi biểu mẫu — bấm Lưu để áp dụng, Hoàn tác để bỏ.", "Áp dụng") else { return }
        var c = s.ch
        for i in c.trang.indices { c.trang[i].mood = m.ma }
        c.apMood()
        s.ch = c
    }

    /// Xoá một mục lỗi trong `ch.mood` theo vị trí (mã sai dạng / trùng mã).
    func xoaMuc(_ i: Int) {
        guard s.ch.mood.indices.contains(i) else { return }
        let ma = s.ch.mood[i].ma
        // Mục đầu tiên mang mã này mà có Trang dùng: hỏi trước (mục trùng phía sau thì Trang không dùng tới).
        if s.ch.mood.firstIndex(where: { $0.ma == ma }) == i && !dsTrangDung(ma).isEmpty {
            guard kho.hoi("Xoá mục mood “\(ma)”?", "\(dsTrangDung(ma).count) Trang đang dùng mục này. Trang giữ số đang có; nếu không còn mục nào cùng mã, Trang báo “mood không còn”.", "Xoá") else { return }
        }
        var c = s.ch
        c.mood.remove(at: i)
        c.apMood()
        s.ch = c
    }
}

/// Mục mood ở đầu biểu mẫu Trang: chọn mood, số ô chỉnh riêng, về theo mood, lưu thành mood mới.
struct MucMoodTrang: View {
    @ObservedObject var s = SoanCauHinh.chung
    let t: TrangCH

    var body: some View {
        let m = t.mood.isEmpty ? nil : s.ch.timMood(t.mood)
        Section("Mood") {
            Picker("Mood", selection: Binding(get: { t.mood }, set: { chonMood($0) })) {
                Text("Không dùng mood").tag("")
                ForEach(s.ch.dsMood) { x in Text(x.ten.isEmpty ? x.ma : x.ten).tag(x.ma) }
                if m == nil && !t.mood.isEmpty { Text("“\(t.mood)” (không còn)").tag(t.mood) }
            }
            if m == nil && !t.mood.isEmpty {
                Label("Mood “\(t.mood)” không còn — Trang đang chạy bằng số riêng.", systemImage: "exclamationmark.triangle")
                    .foregroundStyle(.orange)
            }
            HStack {
                if !t.chinhRieng.isEmpty {
                    Text("Đang chỉnh riêng \(t.chinhRieng.count) ô").foregroundStyle(.secondary)
                    Button("Về theo mood") { s.suaTrang(t.ma) { $0.chinhRieng = [] } }
                }
                Spacer()
                Button("Lưu thành mood mới…") { luuThanhMood() }
            }
            Text(m == nil ? "Không dùng mood: Trang chạy bằng các con số bên dưới."
                 : "Các ô số mood quản lấy theo mood “\(m!.ten)”. Sửa một ô khác số mood thì ô đó thành “chỉnh riêng”.")
                .font(.caption).foregroundStyle(.secondary)
        }
    }

    /// Chọn mood: giữ ô chỉnh riêng, tính lại số. Bỏ mood: giữ nguyên số đang có, xoá danh sách chỉnh riêng.
    func chonMood(_ ma: String) {
        guard ma != t.mood else { return }
        s.suaTrang(t.ma) { x in
            x.mood = ma
            if ma.isEmpty { x.chinhRieng = [] }
        }
    }

    func luuThanhMood() {
        guard let ten = hoiChu("Lưu thành mood mới", "Tạo mood từ con số đang có của Trang rồi gắn Trang vào mood đó. Không số nào của Trang đổi.",
                               macDinh: t.ten.isEmpty ? "" : "Mood \(t.ten)") else { return }
        var c = s.ch
        guard let i = c.trang.firstIndex(where: { $0.ma == t.ma }) else { return }
        c.luuThanhMood(trang: i, ma: Mood.maTuTen(ten, daCo: c.maMoodDaCo), ten: ten)
        c.apMood()
        s.ch = c
    }
}

/// Ô số mood quản: ghi số rồi cập nhật `chinhRieng` (khác số mood → thêm, bằng → bỏ). `soMood` nil = mood không quản ô này.
func oMoodQuan(_ b: Binding<Int>, duong: String, soMood: Int?, chinhRieng: Binding<[String]>) -> Binding<Int> {
    Binding(get: { b.wrappedValue }, set: { v in
        b.wrappedValue = v
        guard let sm = soMood else { return }
        var r = chinhRieng.wrappedValue
        r.removeAll { $0 == duong }
        if v != sm { r.append(duong) }
        if Set(r) != Set(chinhRieng.wrappedValue) { chinhRieng.wrappedValue = r.sorted() }
    })
}

/// Stepper kèm nhãn nhỏ "chỉnh riêng" khi ô nằm trong `chinhRieng`.
func stepperMood(_ nhan: String, _ b: Binding<Int>, _ r: ClosedRange<Int>, rieng: Bool) -> some View {
    Stepper(value: b, in: r) {
        HStack {
            Text(nhan)
            if rieng { Text("chỉnh riêng").font(.caption).foregroundStyle(.orange) }
        }
    }
}
