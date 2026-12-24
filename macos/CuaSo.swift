// Cửa sổ chính: Tổng quan · Tăng trưởng · Nhật ký · Hoạt động · Cấu hình · Cập nhật.
import SwiftUI
import Cocoa
import UniformTypeIdentifiers

enum Muc: String, CaseIterable, Identifiable {
    case tongQuan = "Tổng quan", tangTruong = "Tăng trưởng", nhatKy = "Nhật ký", hoatDong = "Hoạt động", cauHinh = "Cấu hình", capNhat = "Cập nhật"
    var id: String { rawValue }
    var bieuTuong: String {
        switch self {
        case .tongQuan: return "gauge.with.dots.needle.33percent"
        case .tangTruong: return "chart.line.uptrend.xyaxis"
        case .nhatKy: return "text.alignleft"
        case .hoatDong: return "list.bullet.rectangle"
        case .cauHinh: return "slider.horizontal.3"
        case .capNhat: return "arrow.down.circle"
        }
    }
}

final class DieuHuong: ObservableObject {
    static let chung = DieuHuong()
    @Published var muc: Muc = .tongQuan
}

struct CuaSoChinh: View {
    @ObservedObject var kho = Kho.chung
    @ObservedObject var dh = DieuHuong.chung
    @ObservedObject var cn = CapNhat.chung
    @ObservedObject var loat = LayLoat.chung
    let hen = Timer.publish(every: 3, on: .main, in: .common).autoconnect()
    @State private var dem = 0

    var body: some View {
        NavigationSplitView {
            List(selection: Binding(get: { dh.muc }, set: { m in
                // Để sang vòng sau: đổi trang ngay giữa lượt dựng view làm SwiftUI bỏ theo dõi màn mới.
                if let m, m != dh.muc { DispatchQueue.main.async { dh.muc = m } }
            })) {
                ForEach(Muc.allCases) { m in
                    HStack {
                        Label(m.rawValue, systemImage: m.bieuTuong)
                        Spacer()
                        if m == .capNhat && cn.coBanMoi { Circle().fill(.red).frame(width: 8, height: 8) }
                        if m == .tongQuan && !kho.canXuLy.isEmpty {
                            Text("\(kho.canXuLy.count)").font(.caption2.bold()).padding(.horizontal, 5).padding(.vertical, 1)
                                .background(Capsule().fill(.orange.opacity(0.25)))
                        }
                    }
                    .tag(m)
                }
            }
            .navigationSplitViewColumnWidth(min: 170, ideal: 180, max: 220)
            .safeAreaInset(edge: .bottom) {
                Text("Phiên bản \(PHIEN_BAN)").font(.caption).foregroundStyle(.secondary).padding(8)
            }
        } detail: {
            Group {
                switch dh.muc {
                case .tongQuan: ManTongQuan()
                case .tangTruong: ManTangTruong()
                case .nhatKy: ManNhatKy()
                case .hoatDong: ManHoatDong()
                case .cauHinh: ManCauHinh()
                case .capNhat: ManCapNhat()
                }
            }
            .frame(minWidth: 640, minHeight: 480)
        }
        .sheet(isPresented: $loat.hien) { ManLayLoat() }
        .onAppear { kho.lamMoi(); kho.docNhatKy(epBuoc: true); kho.docSoGhi(epBuoc: true) }
        .onReceive(hen) { _ in
            kho.docNhatKy(); kho.docSoGhi()
            dem += 1
            if dem % 5 == 0 { kho.lamMoi() }  // tình trạng: mỗi 15 giây khi cửa sổ mở
        }
    }
}

// MARK: - Tổng quan

struct ManTongQuan: View {
    @ObservedObject var kho = Kho.chung
    @State private var moRong: Set<String> = []
    @State private var dangKeo: String?

    var ds: [TrangTT] { kho.trangThai?.trang ?? [] }

    func doiCho(_ ma: String, _ buoc: Int) {
        var moi = ds.map(\.ma)
        guard let i = moi.firstIndex(of: ma), moi.indices.contains(i + buoc) else { return }
        moi.swapAt(i, i + buoc)
        kho.dieuKhien(["sap-xep"] + moi)
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                HStack(alignment: .firstTextBaseline) {
                    Text("Tổng quan").font(.title2.bold())
                    Spacer()
                    if kho.dangLamMoi { ProgressView().controlSize(.small) }
                    let moHet = !ds.isEmpty && moRong.count == ds.count
                    Button { moRong = moHet ? [] : Set(ds.map(\.ma)) } label: {
                        Label(moHet ? "Thu gọn hết" : "Mở chi tiết hết", systemImage: moHet ? "rectangle.compress.vertical" : "rectangle.expand.vertical")
                    }
                    Button { kho.lamMoi() } label: { Label("Làm mới", systemImage: "arrow.clockwise") }
                }
                DaiTrangThai()
                ForEach(Array(ds.enumerated()), id: \.element.id) { i, t in
                    HangTrang(
                        t: t,
                        moRong: Binding(get: { moRong.contains(t.ma) }, set: { if $0 { moRong.insert(t.ma) } else { moRong.remove(t.ma) } }),
                        lenTren: i > 0 ? { doiCho(t.ma, -1) } : nil,
                        xuongDuoi: i < ds.count - 1 ? { doiCho(t.ma, 1) } : nil,
                        batDauKeo: { dangKeo = t.ma }
                    )
                    .onDrop(of: [.text], delegate: ThaTrang(dich: t.ma, ds: ds.map(\.ma), dangKeo: $dangKeo, kho: kho))
                }
                if ds.count > 1 {
                    Text("Kéo biểu tượng ≡ ở đầu hàng để đổi thứ tự Trang (hoặc dùng menu ⋯ → Lên trên / Xuống dưới).")
                        .font(.caption).foregroundStyle(.secondary)
                }
                if let l = kho.loiTrangThai {
                    Text(l).font(.caption.monospaced()).foregroundStyle(.red).textSelection(.enabled)
                }
            }
            .padding(20)
        }
    }
}

/// Thả một hàng Trang lên hàng khác → đổi thứ tự trong cấu hình.
struct ThaTrang: DropDelegate {
    let dich: String
    let ds: [String]
    @Binding var dangKeo: String?
    let kho: Kho

    func dropUpdated(info: DropInfo) -> DropProposal? { DropProposal(operation: .move) }
    func dropExited(info: DropInfo) {}
    func performDrop(info: DropInfo) -> Bool {
        defer { dangKeo = nil }
        guard let tu = dangKeo, tu != dich, let i = ds.firstIndex(of: tu), let j = ds.firstIndex(of: dich) else { return false }
        var moi = ds
        moi.remove(at: i)
        moi.insert(tu, at: j)
        kho.dieuKhien(["sap-xep"] + moi)
        return true
    }
}

/// Dải trên cùng: chạy nền + nhịp + đăng nhập + việc cần xử lý, kèm nút.
struct DaiTrangThai: View {
    @ObservedObject var kho = Kho.chung
    @ObservedObject var loat = LayLoat.chung

    var body: some View {
        let ds = kho.trangThai?.trang ?? []
        let tot = ds.filter { $0.dangNhap?.tot == true }.count
        VStack(alignment: .leading, spacing: 8) {
            HStack(spacing: 12) {
                Image(systemName: kho.dichVuChay ? "checkmark.circle.fill" : "pause.circle.fill")
                    .font(.title2).foregroundStyle(kho.dichVuChay ? .green : .orange)
                VStack(alignment: .leading, spacing: 2) {
                    Text(kho.dichVuChay ? (kho.trangThai?.nhip ?? "Đang chạy nền theo mốc giờ") : "Chạy nền đang tắt").font(.headline)
                    HStack(spacing: 6) {
                        Text("Giờ hoạt động \(kho.trangThai?.gioHoatDong ?? "?")")
                        Text("·")
                        Image(systemName: tot == ds.count ? "person.crop.circle.badge.checkmark" : "person.crop.circle.badge.exclamationmark")
                            .foregroundStyle(tot == ds.count ? .green : .orange)
                        Text("Đăng nhập \(tot)/\(ds.count) Trang tốt")
                            .help("“Tốt” = đã xác nhận trong 48 giờ qua (lượt chạy có tương tác, lấy từ Firefox hoặc bấm Kiểm).")
                    }
                    .font(.callout).foregroundStyle(.secondary)
                    DemHienTrang(ds: ds, dichVuChay: kho.dichVuChay).padding(.top, 2)
                }
                Spacer()
                if kho.dangKiemDangNhap { ProgressView().controlSize(.small) }
                Button(loat.dangChay ? "Đang lấy đăng nhập \(loat.daXong)/\(loat.tong)…" : "Lấy đăng nhập…") { loat.mo() }
                    .disabled(kho.trangThai == nil)
                    .help("Chọn nhiều Trang rồi lấy đăng nhập Facebook từ Firefox một lượt, không cần gõ mật khẩu.")
                Button("Kiểm đăng nhập") { kho.kiemDangNhap() }
                    .disabled(kho.dangKiemDangNhap || loat.dangChay)
                    .help("Mở Chrome ẩn từng Trang, vào trang cá nhân xem còn đăng nhập và đúng danh nghĩa Trang không. Chỉ đọc, không tương tác. Trang đang chạy lượt thì bỏ qua.")
                Button(kho.dichVuChay ? "Tắt chạy nền" : "Bật chạy nền") { kho.batChayNen(!kho.dichVuChay) }
            }
            if !kho.canXuLy.isEmpty {
                Divider()
                ForEach(kho.canXuLy, id: \.self) {
                    Label($0, systemImage: "exclamationmark.triangle.fill").font(.callout).foregroundStyle(.orange).lineLimit(2)
                }
            }
        }
        .padding(12)
        .background(RoundedRectangle(cornerRadius: 10).fill(.quaternary.opacity(0.5)))
    }
}

/// "● 2 hoạt động  ● 1 tạm dừng  ● 0 đã tắt" — đếm Trang theo trạng thái.
struct DemHienTrang: View {
    let ds: [TrangTT]
    let dichVuChay: Bool
    var body: some View {
        let hs = ds.map { $0.hienTrang(dichVuChay: dichVuChay) }
        let nhom: [(String, Color, Int)] = [
            ("hoạt động", .green, hs.filter { $0.nhom == "hoạt động" }.count),
            ("tạm dừng", .orange, hs.filter { $0.nhom == "tạm dừng" }.count),
            ("cần đăng nhập", .red, hs.filter { $0.nhom == "cần đăng nhập" }.count),
            ("đã tắt", .gray, hs.filter { $0.nhom == "đã tắt" }.count),
        ]
        HStack(spacing: 14) {
            ForEach(nhom.filter { $0.2 > 0 || $0.0 == "hoạt động" || $0.0 == "tạm dừng" }, id: \.0) { n in
                HStack(spacing: 5) {
                    Circle().fill(n.1).frame(width: 9, height: 9)
                    Text("\(n.2) \(n.0)").fontWeight(n.2 > 0 ? .semibold : .regular)
                }
                .foregroundStyle(n.2 > 0 ? .primary : .secondary)
            }
        }
        .font(.callout)
    }
}

struct ThanhHanMuc: View {
    let ten: String, da: Int, toiDa: Int, mau: Color
    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            HStack { Text(ten).foregroundStyle(.secondary); Spacer(); Text("\(da)/\(toiDa)").monospacedDigit() }.font(.caption)
            ProgressView(value: Double(min(da, max(toiDa, 1))), total: Double(max(toiDa, 1))).tint(mau)
        }
        .frame(maxWidth: .infinity)
    }
}

/// Một Trang = một hàng gọn: tên + trạng thái + nút; tiến độ ba loại; lượt vừa / lượt kế. Mở rộng để xem nguồn và bình luận.
struct HangTrang: View {
    let t: TrangTT
    @Binding var moRong: Bool
    let lenTren: (() -> Void)?
    let xuongDuoi: (() -> Void)?
    let batDauKeo: () -> Void
    @ObservedObject var kho = Kho.chung

    var ht: HienTrang { t.hienTrang(dichVuChay: kho.dichVuChay) }
    var dangNhapXau: Bool { !t.coHoSo || t.dangNhap?.tinhTrang == "loi" || t.dangNhap?.tinhTrang == "chua" }
    var canChuY: Bool {
        dangNhapXau || t.tamDung != nil || (t.luotVua?.hong ?? false)
            || (t.nguon ?? []).contains { $0.lyDoKeTiep?.hasPrefix("dừng hôm nay") == true }
    }
    var ranh: Bool { t.dangChay == nil && t.coHoSo }
    var coNhip: Bool { kho.trangThai?.nhip != nil }

    var body: some View {
        VStack(alignment: .leading, spacing: 9) {
            HStack(spacing: 8) {
                Image(systemName: "line.3.horizontal").foregroundStyle(.tertiary)
                    .frame(width: 18, height: 22).contentShape(Rectangle())
                    .help("Kéo để đổi thứ tự")
                    .onDrag { batDauKeo(); return NSItemProvider(object: t.ma as NSString) }
                Text(t.ten).font(.title3.bold()).lineLimit(1)
                    .foregroundStyle(ht.chay ? .primary : .secondary)
                NhanHienTrang(t: t, ht: ht)
                NhanDangNhap(t: t)
                if let m = t.mood { NhanMood(m: m) }
                Spacer(minLength: 8)
                Menu {
                    Button("Mọi nguồn đang bật") { kho.chayThat(t) }
                    Divider()
                    ForEach(t.nguon ?? []) { n in Button(n.tenNgan) { kho.chayThat(t, nguon: n) } }
                } label: { Label("Chạy ngay", systemImage: "play.fill") } primaryAction: { kho.chayThat(t) }
                    .fixedSize().disabled(!ranh)
                    .help("Chạy một lượt thật mọi nguồn đang bật. Bấm mũi tên để chọn một nguồn.")
                if t.tamDung != nil {
                    Button { kho.dieuKhien(["bo-tam-dung", t.ma]) } label: { Label("Bỏ tạm dừng", systemImage: "play.circle") }
                        .buttonStyle(.borderedProminent).tint(.orange)
                        .help("Cho Trang chạy lại ngay theo nhịp.")
                } else {
                    Menu {
                        Button("Tạm dừng 6 giờ") { kho.dieuKhien(["tam-dung", t.ma, "6"]) }
                        Button("Tạm dừng 24 giờ") { kho.dieuKhien(["tam-dung", t.ma, "24"]) }
                    } label: { Label("Tạm dừng", systemImage: "pause.circle") } primaryAction: { kho.dieuKhien(["tam-dung", t.ma, "6"]) }
                        .fixedSize().help("Tạm dừng 6 giờ (mũi tên: chọn 24 giờ).")
                }
                Toggle("", isOn: Binding(get: { t.bat }, set: { kho.dieuKhien([$0 ? "bat" : "tat", t.ma]) }))
                    .toggleStyle(.switch).controlSize(.small).labelsHidden()
                    .help(t.bat ? "Đang bật trong lịch chạy nền — gạt để tắt" : "Đang tắt khỏi lịch — gạt để bật")
                Menu {
                    Menu("Chạy thử (không đăng)") {
                        Button("Mọi nguồn đang bật") { kho.chayThu(t) }
                        Divider()
                        ForEach(t.nguon ?? []) { n in Button(n.tenNgan) { kho.chayThu(t, nguon: n) } }
                    }
                    .disabled(!ranh)
                    Button("Kiểm đăng nhập") { kho.kiemDangNhap(ma: t.ma) }.disabled(kho.dangKiemDangNhap || t.dangChay != nil)
                    Button("Lấy đăng nhập từ Firefox…") { kho.layTuFirefox(ma: t.ma, ten: t.ten) }
                    Button("Đăng nhập lại…") { kho.dangNhap(ma: t.ma, ten: t.ten) }.disabled(t.dangChay != nil)
                    Divider()
                    menuMood
                    Divider()
                    Button("Lên trên") { lenTren?() }.disabled(lenTren == nil)
                    Button("Xuống dưới") { xuongDuoi?() }.disabled(xuongDuoi == nil)
                } label: { Image(systemName: "ellipsis.circle") }
                    .menuStyle(.borderlessButton).fixedSize()
            }

            HStack(spacing: 18) {
                if let cx = t.tran("camXuc"), let bl = t.tran("binhLuan"), let gh = t.tran("ghe") {
                    ThanhHanMuc(ten: "Cảm xúc", da: cx.0, toiDa: cx.1, mau: .pink)
                    ThanhHanMuc(ten: "Bình luận", da: bl.0, toiDa: bl.1, mau: .blue)
                    ThanhHanMuc(ten: "Ghé", da: gh.0, toiDa: gh.1, mau: .green)
                } else {
                    ThanhHanMuc(ten: "Cảm xúc", da: t.camXuc, toiDa: t.camXucToiDa, mau: .pink)
                    ThanhHanMuc(ten: "Bình luận", da: t.binhLuan, toiDa: t.binhLuanToiDa, mau: .blue)
                }
            }
            .padding(.leading, 26)
            .opacity(ht.chay ? 1 : 0.45)

            HStack(alignment: .firstTextBaseline, spacing: 16) {
                DongLuotVua(v: t.luotVua, coTenNguon: true)
                Label {
                    Text("Kế: ").foregroundColor(.secondary) + Text(keTiepChu)
                } icon: { Image(systemName: "forward.end").foregroundStyle(.secondary) }
                .lineLimit(1)
                Spacer(minLength: 8)
                if t.loi > 0 { Label("\(t.loi) lỗi hôm nay", systemImage: "exclamationmark.triangle.fill").foregroundStyle(.red).font(.caption) }
                Button { withAnimation(.easeInOut(duration: 0.15)) { moRong.toggle() } } label: {
                    Label(moRong ? "Thu gọn" : "Chi tiết", systemImage: moRong ? "chevron.up" : "chevron.down")
                }
                .buttonStyle(.borderless).controlSize(.small)
            }
            .font(.callout)
            .padding(.leading, 26)

            if dangNhapXau { DongDangNhap(t: t).padding(.leading, 26) }

            if moRong {
                Divider()
                VStack(alignment: .leading, spacing: 10) {
                    if let ds = t.nguon, !ds.isEmpty {
                        VStack(alignment: .leading, spacing: 6) {
                            ForEach(ds) { DongNguonTT(n: $0, trangBat: t.bat, coNhip: coNhip) }
                        }
                        .padding(8).background(RoundedRectangle(cornerRadius: 8).fill(.quaternary.opacity(0.35)))
                    }
                    if let l = t.loiCuoi, t.loi > 0 {
                        Label("Lỗi gần nhất: \(l)", systemImage: "exclamationmark.triangle").font(.caption).foregroundStyle(.red).lineLimit(2)
                    }
                    if !coNhip && !t.lich.isEmpty {
                        Label("Lịch \(t.lich.joined(separator: " · "))", systemImage: "clock").font(.caption).foregroundStyle(.secondary)
                    }
                    if !t.binhLuanGanDay.isEmpty {
                        Text("Bình luận gần đây").font(.caption.bold()).foregroundStyle(.secondary)
                        ForEach(t.binhLuanGanDay.prefix(3), id: \.self) { b in
                            Button {
                                if let l = b.link, let u = URL(string: l) { NSWorkspace.shared.open(u) }
                            } label: {
                                HStack(alignment: .firstTextBaseline, spacing: 8) {
                                    Text("\(gioNgan(b.ts)) · \(b.tacGia ?? "?")").font(.caption).foregroundStyle(.secondary).frame(width: 170, alignment: .leading).lineLimit(1)
                                    Text(b.noiDung ?? "").font(.callout).lineLimit(2).multilineTextAlignment(.leading)
                                }
                                .frame(maxWidth: .infinity, alignment: .leading)
                            }
                            .buttonStyle(.plain)
                        }
                    }
                }
                .padding(.leading, 26)
            }
        }
        .padding(12).padding(.leading, 6)
        .background(RoundedRectangle(cornerRadius: 12).fill(ht.chay ? Color(nsColor: .controlBackgroundColor) : Color(nsColor: .windowBackgroundColor)))
        .overlay(alignment: .leading) {
            UnevenVach(mau: ht.mau)
        }
        .clipShape(RoundedRectangle(cornerRadius: 12))
        .overlay(RoundedRectangle(cornerRadius: 12).stroke(canChuY ? Color.orange.opacity(0.7) : Color.secondary.opacity(0.2), lineWidth: canChuY ? 1.5 : 1))
    }

    /// Menu con "Mood" đổi nhanh (ghi ngay qua dòng lệnh, có bảng xác nhận); dấu chọn ở mood đang dùng.
    var menuMood: some View {
        let hienTai = t.mood?.ma ?? ""
        return Picker("Mood", selection: Binding(get: { hienTai }, set: { m in
            if m != hienTai { kho.doiMood(maTrang: t.ma, mood: m.isEmpty ? "khong" : m) }
        })) {
            Text("Không dùng mood").tag("")
            Divider()
            ForEach(kho.dsMood) { Text($0.ten).tag($0.ma) }
            if let m = t.mood, m.mat { Text("\(m.ten) — mood không còn").tag(m.ma) }
        }
        .pickerStyle(.menu)
    }

    var keTiepChu: String {
        if !t.bat { return "không chạy — Trang đã tắt (gạt công tắc để bật lại)" }
        if let d = t.tamDung { return "không chạy tới \(gioNgan(d.den)) — đang tạm dừng\(d.lyDo.map { " (\($0))" } ?? "")" }
        if !kho.dichVuChay { return "không chạy — chạy nền đang tắt" }
        if coNhip {
            if let k = t.keTiep { return "\(k) · \(t.lyDoKeTiep ?? "")" }
            return t.lyDoKeTiep ?? "—"
        }
        return t.keTiep ?? "—"
    }
}

/// Vạch màu trạng thái ở mép trái hàng Trang.
struct UnevenVach: View {
    let mau: Color
    var body: some View { Rectangle().fill(mau).frame(width: 5) }
}

extension HienTrang {
    var mau: Color {
        switch self {
        case .hoatDong: return .green
        case .dangChay: return .blue
        case .duHomNay: return .teal
        case .tamDung: return .orange
        case .canDangNhap: return .red
        case .chayNenTat, .daTat: return .gray
        }
    }
    func chu(_ t: TrangTT) -> String {
        switch self {
        case .hoatDong: return "Đang hoạt động"
        case .dangChay: return "Đang chạy: \(t.dangChay?.viec ?? "lượt")"
        case .duHomNay: return "Đang hoạt động · đã đủ hôm nay"
        case .tamDung: return "Tạm dừng đến \(t.tamDung.map { gioNgan($0.den) } ?? "?")"
        case .canDangNhap: return "Ngưng — cần đăng nhập"
        case .chayNenTat: return "Ngưng — chạy nền tắt"
        case .daTat: return "Đã tắt"
        }
    }
    var giaiThich: String {
        switch self {
        case .hoatDong: return "Trang đang bật, bộ lịch tự chạy lượt khi tới nhịp."
        case .dangChay: return "Đang có một lượt chạy cho Trang này."
        case .duHomNay: return "Trang đang bật và đã đủ chỉ tiêu ngày; tối chỉ bù nếu còn thiếu."
        case .tamDung: return "Bộ lịch bỏ qua Trang này tới giờ hết tạm dừng. Bấm “Bỏ tạm dừng” để chạy lại ngay."
        case .canDangNhap: return "Trang đang bật nhưng hết/chưa có đăng nhập nên không chạy được. Vào ⋯ → Đăng nhập lại."
        case .chayNenTat: return "Trang đang bật nhưng chạy nền (dịch vụ) đang tắt nên không lượt nào tự chạy."
        case .daTat: return "Trang đã tắt khỏi lịch, không tự chạy. Gạt công tắc để bật."
        }
    }
}

/// Nhãn trạng thái lớn: "● Đang hoạt động" / "⏸ Tạm dừng đến 15:20" / "■ Đã tắt"…
struct NhanHienTrang: View {
    let t: TrangTT
    let ht: HienTrang
    var body: some View {
        HStack(spacing: 5) {
            if ht == .dangChay { ProgressView().controlSize(.mini) } else { Image(systemName: ht.bieuTuong) }
            Text(ht.chu(t)).lineLimit(1)
        }
        .font(.callout.weight(.semibold))
        .foregroundColor(ht == .daTat || ht == .chayNenTat ? .secondary : ht.mau)
        .padding(.horizontal, 9).padding(.vertical, 3)
        .background(Capsule().fill(ht.mau.opacity(0.16)))
        .overlay(Capsule().stroke(ht.mau.opacity(0.45), lineWidth: 1))
        .help(ht.giaiThich)
    }
}

/// "Vừa: 07:57 · Bảng tin · 0 tương tác, 6 lỗi" — đỏ khi lượt hỏng.
struct DongLuotVua: View {
    let v: LuotVua?
    let coTenNguon: Bool
    var body: some View {
        Label {
            if let v {
                Text("Vừa: ").foregroundColor(.secondary)
                    + Text("\(gioNgan(v.ts))\(coTenNguon ? " · \(v.tenNguon ?? "")" : "") · ")
                    + Text(v.moTa).foregroundColor(v.hong ? .red : v.boQua != nil ? .orange : .primary)
            } else {
                Text("Vừa: ").foregroundColor(.secondary) + Text("chưa có lượt nào").foregroundColor(.secondary)
            }
        } icon: { Image(systemName: "clock.arrow.circlepath").foregroundStyle(.secondary) }
        .lineLimit(1)
    }
}

/// Nhãn mood nhỏ cạnh tên Trang: tên mood, "+N chỉnh riêng"; cam kèm "mood không còn" khi mood đã mất.
struct NhanMood: View {
    let m: MoodTT
    var body: some View {
        HStack(spacing: 4) {
            Image(systemName: m.mat ? "exclamationmark.triangle.fill" : "dial.medium")
            Text(m.ten)
            if m.mat { Text("· mood không còn") }
            if m.chinhRieng > 0 { Text("+\(m.chinhRieng) chỉnh riêng").foregroundStyle(m.mat ? Color.orange : Color.secondary) }
        }
        .font(.caption).lineLimit(1)
        .foregroundStyle(m.mat ? Color.orange : Color.primary)
        .padding(.horizontal, 7).padding(.vertical, 2)
        .background(Capsule().fill(m.mat ? Color.orange.opacity(0.15) : Color.secondary.opacity(0.12)))
        .help(m.mat ? "Mood “\(m.ma)” không còn — Trang đang chạy bằng số riêng. Chọn mood khác ở ⋯ → Mood."
              : m.chinhRieng > 0 ? "Mood “\(m.ten)”, \(m.chinhRieng) ô Trang giữ số riêng." : "Mood “\(m.ten)”")
    }
}

/// Nhãn đăng nhập nhỏ cạnh tên Trang.
struct NhanDangNhap: View {
    let t: TrangTT
    var body: some View {
        let d = t.dangNhap ?? DangNhapTT(tinhTrang: t.coHoSo ? "chua-kiem" : "chua", kq: nil, ts: nil, chiTiet: nil)
        let (chu, mau) = d.nhan
        HStack(spacing: 4) {
            Image(systemName: d.tot ? "checkmark.seal.fill" : d.tinhTrang == "chua-kiem" ? "questionmark.circle" : "exclamationmark.triangle.fill")
            Text(chu)
            if let ts = d.ts, d.tot { Text("· \(gioNgan(ts))").foregroundStyle(.secondary) }
        }
        .font(.caption).foregroundStyle(mau == .secondary ? Color.secondary : mau)
        .padding(.horizontal, 7).padding(.vertical, 2).background(Capsule().fill(mau.opacity(0.1)))
    }
}

/// Dòng trạng thái đăng nhập trên thẻ Trang: nhãn màu + thời điểm xác nhận; chưa tốt thì có nút xử lý ngay.
struct DongDangNhap: View {
    let t: TrangTT
    @ObservedObject var kho = Kho.chung

    var body: some View {
        let d = t.dangNhap ?? DangNhapTT(tinhTrang: t.coHoSo ? "chua-kiem" : "chua", kq: nil, ts: nil, chiTiet: nil)
        let (chu, mau) = d.nhan
        VStack(alignment: .leading, spacing: 4) {
            HStack(spacing: 6) {
                Image(systemName: d.tot ? "checkmark.seal.fill" : d.tinhTrang == "chua-kiem" ? "questionmark.circle" : "exclamationmark.triangle.fill")
                    .foregroundStyle(mau)
                Text(chu).font(.callout.weight(.medium)).foregroundStyle(mau == .secondary ? Color.secondary : mau)
                if let ts = d.ts { Text("· \(gioNgan(ts))").font(.caption).foregroundStyle(.secondary) }
                Spacer()
                if d.tinhTrang != "chua" {
                    Button("Kiểm") { kho.kiemDangNhap(ma: t.ma) }
                        .controlSize(.small).disabled(kho.dangKiemDangNhap || t.dangChay != nil)
                }
            }
            if d.tinhTrang == "loi", let c = d.chiTiet, !c.isEmpty {
                Text(c).font(.caption).foregroundStyle(.secondary).lineLimit(2)
            }
            if d.tinhTrang == "loi" || d.tinhTrang == "chua" {
                HStack {
                    Button("Lấy từ Firefox…") { kho.layTuFirefox(ma: t.ma, ten: t.ten) }
                    Button("Đăng nhập lại…") { kho.dangNhap(ma: t.ma, ten: t.ten) }.disabled(t.dangChay != nil)
                }
                .controlSize(.small)
            }
        }
        .padding(8).background(RoundedRectangle(cornerRadius: 8).fill(mau.opacity(0.08)))
    }
}

struct DongNguonTT: View {
    let n: NguonTT
    let trangBat: Bool
    var coNhip = false
    var soLieu: String {
        let ten = ["camXuc": "cảm xúc", "binhLuan": "bình luận", "ghe": "ghé"]
        return ["camXuc", "binhLuan", "ghe"].compactMap { k -> String? in
            let da = n.homNay[k] ?? 0
            if let td = n.toiDa[k] { return td == 0 && da == 0 ? nil : "\(ten[k]!) \(da)/\(td)" }
            return da > 0 ? "\(ten[k]!) \(da)" : nil
        }.joined(separator: " · ")
    }
    var keTiep: String {
        if !n.bat { return "tắt" }
        if coNhip {
            if let k = n.keTiep { return "kế \(k) · \(n.lyDoKeTiep ?? "")" }
            return n.lyDoKeTiep ?? "—"
        }
        return n.keTiep.map { "kế: \($0)" } ?? (n.lich.isEmpty ? "chạy tay" : (trangBat ? "—" : "Trang tắt"))
    }
    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            HStack(spacing: 6) {
                Image(systemName: n.bieuTuong).font(.caption).frame(width: 14).foregroundStyle(n.bat ? Color.accentColor : .secondary)
                Text(n.tenNgan).font(.callout).lineLimit(1).foregroundStyle(n.bat ? .primary : .secondary)
                Spacer()
                Text(keTiep).font(.caption).lineLimit(1)
                    .foregroundStyle(n.lyDoKeTiep?.hasPrefix("dừng") == true ? Color.orange : Color.secondary)
            }
            if !soLieu.isEmpty { Text(soLieu).font(.caption).foregroundStyle(.secondary).padding(.leading, 20) }
            if let v = n.luotVua { DongLuotVua(v: v, coTenNguon: false).font(.caption).padding(.leading, 20) }
            if let c = n.canhBao {
                Text(c.hasPrefix("TRANG_CHUA_VAO_NHOM") ? "Trang chưa vào nhóm hoặc không bình luận được dưới tên Trang" : c)
                    .font(.caption).foregroundStyle(.orange).lineLimit(2).padding(.leading, 20)
            }
        }
    }
}

// MARK: - Nhật ký

struct ManNhatKy: View {
    @ObservedObject var kho = Kho.chung
    @State private var loc: LoaiDong = .tatCa
    @State private var trang = "__tat_ca"
    @State private var nguon = "__tat_ca"
    @State private var tim = ""
    @State private var tuCuon = true

    /// Các nguồn thấy trong nhật ký (của Trang đang lọc), theo thứ tự xuất hiện.
    var dsNguon: [String] {
        var thay = Set<String>()
        return kho.nhatKy.compactMap { d in
            guard let n = d.nguon, trang == "__tat_ca" || d.ma == trang, thay.insert(n).inserted else { return nil }
            return n
        }
    }

    /// Mới nhất lên đầu.
    var dsLoc: [DongNhatKy] {
        kho.nhatKy.reversed().filter { d in
            (loc == .tatCa || d.loai == loc) &&
            (trang == "__tat_ca" || d.ma == trang) &&
            (nguon == "__tat_ca" || (d.nguon ?? "bang-tin") == nguon || d.nguon == "mcp→" + nguon) &&
            (tim.isEmpty || d.noiDung.localizedCaseInsensitiveContains(tim) || (d.ma ?? "").contains(tim))
        }
    }

    var body: some View {
        VStack(spacing: 0) {
            Picker("", selection: $loc) {
                ForEach(LoaiDong.allCases.filter { $0 != .khac }) { Text($0.rawValue).tag($0) }
            }
            .pickerStyle(.segmented).labelsHidden()
            .padding(.horizontal, 10).padding(.top, 10)
            HStack {
                Picker("", selection: $trang) {
                    Text("Mọi Trang").tag("__tat_ca")
                    Text("Lịch (hệ thống)").tag("lich")
                    ForEach(kho.trangThai?.trang ?? []) { Text($0.ten).tag($0.ma) }
                }
                .fixedSize()
                Picker("", selection: $nguon) {
                    Text("Mọi nguồn").tag("__tat_ca")
                    ForEach(dsNguon.filter { !$0.hasPrefix("mcp→") }, id: \.self) { Text(tenNguon($0)).tag($0) }
                }
                .frame(maxWidth: 260)
                TextField("Tìm…", text: $tim).textFieldStyle(.roundedBorder).frame(minWidth: 120)
                Toggle("Tự về đầu", isOn: $tuCuon).toggleStyle(.checkbox)
                Menu {
                    Button("Mở chay.log trong Console") { MoiTruong.moTep(MoiTruong.tepNhatKy, ung: "Console") }
                    Button("Mở lich-err.log (lỗi dịch vụ)") { MoiTruong.moTep(MoiTruong.thuMucDuLieu + "/lich-err.log", ung: "Console") }
                    Button("Mở thư mục dữ liệu") { MoiTruong.moTep(MoiTruong.thuMucDuLieu) }
                    Divider()
                    Button("Dọn rác ngay…") { kho.donRacNgay() }
                } label: { Image(systemName: "ellipsis.circle") }
                    .menuStyle(.borderlessButton).fixedSize()
            }
            .padding(10)
            Divider()
            ScrollViewReader { cuon in
                List(dsLoc) { d in DongView(d: d, ten: kho.tenTrang, mo: kho.linkCho(d)).id(d.id) }
                    .listStyle(.plain)
                    .onChange(of: kho.nhatKy.last?.noiDung) { _ in
                        if tuCuon, let dau = dsLoc.first { cuon.scrollTo(dau.id, anchor: .top) }
                    }
                    .onAppear { if let dau = dsLoc.first { cuon.scrollTo(dau.id, anchor: .top) } }
            }
            Divider()
            HStack {
                Text("\(dsLoc.count) dòng, mới nhất ở trên (tối đa 3.000 dòng cuối) · bấm biểu tượng ở cuối dòng để mở bài / người trên Facebook").font(.caption).foregroundStyle(.secondary)
                Spacer()
                Circle().fill(.green).frame(width: 6, height: 6)
                Text("Trực tiếp — đọc lại mỗi 3 giây").font(.caption).foregroundStyle(.secondary)
            }
            .padding(.horizontal, 10).padding(.vertical, 5)
        }
    }
}

/// Tên dễ đọc của một id nguồn, tra trong tình trạng các Trang.
func tenNguon(_ id: String) -> String {
    for t in Kho.chung.trangThai?.trang ?? [] {
        if let n = t.nguon?.first(where: { $0.id == id }) { return n.tenNgan }
    }
    return id == "mcp" ? "MCP" : id
}

/// Nút mở link của một dòng: mũi tên khi link đúng bài/người, kính lúp khi chỉ mở được chỗ gần đúng (nhóm / tìm kiếm).
struct NutMoLink: View {
    let mo: LinkMo
    var body: some View {
        Button { NSWorkspace.shared.open(mo.url) } label: {
            Image(systemName: mo.dung ? "arrow.up.right.square" : "magnifyingglass")
                .foregroundStyle(mo.dung ? Color.accentColor : .secondary)
        }
        .buttonStyle(.borderless)
        .help(mo.nhan)
    }
}

/// Mục menu chuột phải cho một link mở được.
@ViewBuilder func menuLink(_ mo: LinkMo?) -> some View {
    if let mo {
        Button(mo.nhan) { NSWorkspace.shared.open(mo.url) }
        Button("Chép link") { NSPasteboard.general.clearContents(); NSPasteboard.general.setString(mo.url.absoluteString, forType: .string) }
    }
}

struct DongView: View {
    let d: DongNhatKy
    let ten: [String: String]
    var mo: LinkMo? = nil
    var body: some View {
        HStack(alignment: .firstTextBaseline, spacing: 8) {
            Text(d.luc.map { gioNgan($0) } ?? "").font(.caption.monospacedDigit()).foregroundStyle(.secondary)
                .frame(width: 78, alignment: .leading)
            Image(systemName: d.loai.bieuTuong).foregroundStyle(d.loai.mau).font(.caption).frame(width: 14)
            if let ma = d.ma {
                Text(ma == "lich" ? "lịch" : (ten[ma] ?? ma)).font(.caption.bold())
                    .padding(.horizontal, 5).padding(.vertical, 1)
                    .background(Capsule().fill(Color.accentColor.opacity(0.12)))
                    .fixedSize()
            }
            if let n = d.nguon, n != "bang-tin" {
                Text(n.hasPrefix("mcp") ? "MCP" : tenNguon(n)).font(.caption2).foregroundStyle(.secondary).lineLimit(1).frame(maxWidth: 140).fixedSize()
            }
            if d.thu { Text("thử").font(.caption2).foregroundStyle(.purple) }
            Text(d.noiDung).font(.callout).foregroundStyle(d.loai == .loi ? .red : .primary).textSelection(.enabled)
            Spacer(minLength: 4)
            if let mo { NutMoLink(mo: mo) }
        }
        .contextMenu { menuLink(mo) }
    }
}

// MARK: - Hoạt động

struct ManHoatDong: View {
    @ObservedObject var kho = Kho.chung
    @State private var loai = "__tat_ca"
    @State private var trang = "__tat_ca"
    @State private var chon: HanhDong.ID?

    var ds: [HanhDong] {
        kho.hoatDong.filter { (loai == "__tat_ca" || $0.loai == loai) && (trang == "__tat_ca" || $0.trang == trang) }
    }

    var body: some View {
        VStack(spacing: 0) {
            HStack {
                Picker("", selection: $loai) {
                    Text("Mọi việc").tag("__tat_ca")
                    Text("Bình luận").tag("binh_luan")
                    Text("Cảm xúc").tag("cam_xuc")
                    Text("Ghé").tag("ghe")
                    Text("Lỗi").tag("loi")
                }
                .pickerStyle(.segmented).fixedSize()
                Picker("", selection: $trang) {
                    Text("Mọi Trang").tag("__tat_ca")
                    ForEach(kho.trangThai?.trang ?? []) { Text($0.ten).tag($0.ma) }
                }
                .fixedSize()
                Spacer()
                Text("\(ds.count) mục").foregroundStyle(.secondary)
            }
            .padding(10)
            Table(ds, selection: $chon) {
                TableColumn("Lúc") { Text(gioNgan($0.luc)).monospacedDigit() }.width(min: 70, ideal: 90, max: 110)
                TableColumn("Trang") { Text(kho.tenTrang[$0.trang] ?? $0.trang) }.width(min: 70, ideal: 110, max: 160)
                TableColumn("Nguồn") { h in
                    Text(tenNguon(h.nguon ?? "bang-tin") + (h.ghe == true ? " · ghé" : "")).lineLimit(1)
                }.width(min: 70, ideal: 120, max: 200)
                TableColumn("Việc") { h in
                    Text(h.tenLoai).foregroundStyle(h.loai == "binh_luan" ? .blue : h.loai == "loi" ? .red : h.loai == "ghe" ? .green : .pink)
                }.width(min: 60, ideal: 75, max: 90)
                TableColumn("Bài của / Người") { Text($0.tacGia ?? "") }.width(min: 80, ideal: 130, max: 200)
                TableColumn("Nội dung") { Text($0.tomTat).lineLimit(2).help($0.tomTat) }
                TableColumn("") { h in if let mo = h.linkMo { NutMoLink(mo: mo) } }.width(26)
            }
            .contextMenu(forSelectionType: HanhDong.ID.self) { ids in
                menuLink(ids.first.flatMap { id in ds.first(where: { $0.id == id }) }?.linkMo)
            } primaryAction: { ids in
                if let id = ids.first, let mo = ds.first(where: { $0.id == id })?.linkMo { NSWorkspace.shared.open(mo.url) }
            }
            Divider()
            HStack(spacing: 4) {
                Text("Bấm đúp một dòng (hoặc nút cuối dòng) để mở trên Facebook.")
                Image(systemName: "arrow.up.right.square").foregroundStyle(Color.accentColor)
                Text("đúng bài / người ·")
                Image(systemName: "magnifyingglass")
                Text("dòng cũ không lưu link: mở nhóm hoặc tìm bài theo tác giả + đầu nội dung")
            }
            .font(.caption).foregroundStyle(.secondary).padding(6)
        }
    }
}

// MARK: - Cập nhật

struct ManCapNhat: View {
    @ObservedObject var cn = CapNhat.chung
    @AppStorage("tuKiemCapNhat") private var tuKiem = true

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                Text("Cập nhật").font(.title2.bold())
                HStack(spacing: 14) {
                    Image(nsImage: NSApp.applicationIconImage).resizable().frame(width: 64, height: 64)
                    VStack(alignment: .leading, spacing: 4) {
                        Text("Xây Kênh Facebook \(PHIEN_BAN)").font(.headline)
                        Text("Nguồn: github.com/\(KHO_GITHUB)").foregroundStyle(.secondary).textSelection(.enabled)
                        if let l = cn.lanKiem { Text("Kiểm lần cuối: \(gioNgan(l))").font(.caption).foregroundStyle(.secondary) }
                    }
                }
                Group {
                    switch cn.tinhTrang {
                    case .chuaKiem: Text("Chưa kiểm.")
                    case .dangKiem: HStack { ProgressView().controlSize(.small); Text("Đang kiểm…") }
                    case .moiNhat: Label("Đang dùng bản mới nhất.", systemImage: "checkmark.seal.fill").foregroundStyle(.green)
                    case .coBanMoi(let v): Label("Có bản mới \(v)", systemImage: "sparkles").foregroundStyle(.blue).font(.headline)
                    case .dangTai(let p): ProgressView("Đang tải… \(Int(p * 100))%", value: p).frame(maxWidth: 360)
                    case .dangCai: HStack { ProgressView().controlSize(.small); Text("Đang cài — app sẽ tự mở lại…") }
                    case .loi(let s): Label(s, systemImage: "xmark.octagon.fill").foregroundStyle(.red).textSelection(.enabled)
                    }
                }
                HStack {
                    Button("Kiểm tra ngay") { cn.kiem() }
                    if cn.coBanMoi {
                        Button("Tải và cài bản \(cn.banMoi?.phienBan ?? "")") { cn.cai() }.buttonStyle(.borderedProminent)
                    }
                    if let b = cn.banMoi, let u = URL(string: b.html_url) {
                        Button("Xem trên GitHub") { NSWorkspace.shared.open(u) }
                    }
                }
                Toggle("Tự kiểm tra khi mở app và mỗi 6 giờ", isOn: $tuKiem)
                if let b = cn.banMoi, let body = b.body, !body.isEmpty {
                    Divider()
                    Text("Ghi chú bản \(b.phienBan)").font(.headline)
                    Text((try? AttributedString(markdown: body, options: .init(interpretedSyntax: .inlineOnlyPreservingWhitespace))) ?? AttributedString(body))
                        .textSelection(.enabled)
                }
                Divider()
                Text("Cập nhật chỉ thay phần mềm. Cấu hình, đăng nhập Facebook và sổ ghi nằm ở \(MoiTruong.thuMucDuLieu) và được giữ nguyên.")
                    .font(.caption).foregroundStyle(.secondary)
            }
            .padding(20).frame(maxWidth: .infinity, alignment: .leading)
        }
    }
}
