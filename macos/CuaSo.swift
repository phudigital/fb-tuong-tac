// Cửa sổ chính: Tổng quan · Nhật ký · Hoạt động · Cấu hình · Cập nhật.
import SwiftUI
import Cocoa

enum Muc: String, CaseIterable, Identifiable {
    case tongQuan = "Tổng quan", nhatKy = "Nhật ký", hoatDong = "Hoạt động", cauHinh = "Cấu hình", capNhat = "Cập nhật"
    var id: String { rawValue }
    var bieuTuong: String {
        switch self {
        case .tongQuan: return "gauge.with.dots.needle.33percent"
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
                case .nhatKy: ManNhatKy()
                case .hoatDong: ManHoatDong()
                case .cauHinh: ManCauHinh()
                case .capNhat: ManCapNhat()
                }
            }
            .frame(minWidth: 640, minHeight: 480)
        }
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

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                HStack(alignment: .firstTextBaseline) {
                    Text("Tổng quan").font(.title2.bold())
                    Spacer()
                    if kho.dangLamMoi { ProgressView().controlSize(.small) }
                    Button { kho.lamMoi() } label: { Label("Làm mới", systemImage: "arrow.clockwise") }
                }
                HStack(spacing: 12) {
                    Image(systemName: kho.dichVuChay ? "checkmark.circle.fill" : "pause.circle.fill")
                        .font(.title).foregroundStyle(kho.dichVuChay ? .green : .orange)
                    VStack(alignment: .leading) {
                        Text(kho.dichVuChay ? "Đang chạy nền theo lịch" : "Chạy nền đang tắt").font(.headline)
                        Text("Giờ hoạt động \(kho.trangThai?.gioHoatDong ?? "?") (giờ Việt Nam)").foregroundStyle(.secondary)
                    }
                    Spacer()
                    Button(kho.dichVuChay ? "Tắt chạy nền" : "Bật chạy nền") { kho.batChayNen(!kho.dichVuChay) }
                }
                .padding().background(RoundedRectangle(cornerRadius: 10).fill(.quaternary.opacity(0.5)))

                if let ds = kho.trangThai?.trang, !ds.isEmpty {
                    let tot = ds.filter { $0.dangNhap?.tot == true }.count
                    HStack(spacing: 12) {
                        Image(systemName: tot == ds.count ? "person.crop.circle.badge.checkmark" : "person.crop.circle.badge.exclamationmark")
                            .font(.title).foregroundStyle(tot == ds.count ? .green : .orange)
                        VStack(alignment: .leading) {
                            Text("Đăng nhập: \(tot)/\(ds.count) Trang tốt").font(.headline)
                            Text("“Tốt” = đã xác nhận trong 48 giờ qua (lượt chạy có tương tác, lấy từ Firefox hoặc bấm Kiểm).")
                                .font(.callout).foregroundStyle(.secondary)
                        }
                        Spacer()
                        if kho.dangKiemDangNhap { ProgressView().controlSize(.small) }
                        Button("Kiểm đăng nhập") { kho.kiemDangNhap() }
                            .disabled(kho.dangKiemDangNhap)
                            .help("Mở Chrome ẩn từng Trang, vào trang cá nhân xem còn đăng nhập và đúng danh nghĩa Trang không. Chỉ đọc, không tương tác. Trang đang chạy lượt thì bỏ qua.")
                    }
                    .padding().background(RoundedRectangle(cornerRadius: 10).fill(.quaternary.opacity(0.5)))
                }

                if !kho.canXuLy.isEmpty {
                    VStack(alignment: .leading, spacing: 4) {
                        ForEach(kho.canXuLy, id: \.self) { Label($0, systemImage: "exclamationmark.triangle.fill").foregroundStyle(.orange) }
                    }
                    .padding().frame(maxWidth: .infinity, alignment: .leading)
                    .background(RoundedRectangle(cornerRadius: 10).fill(.orange.opacity(0.1)))
                }

                LazyVGrid(columns: [GridItem(.adaptive(minimum: 300), spacing: 16, alignment: .top)], alignment: .leading, spacing: 16) {
                    ForEach(kho.trangThai?.trang ?? []) { TheTrang(t: $0) }
                }

                if let l = kho.loiTrangThai {
                    Text(l).font(.caption.monospaced()).foregroundStyle(.red).textSelection(.enabled)
                }
            }
            .padding(20)
        }
    }
}

struct ThanhHanMuc: View {
    let ten: String, da: Int, toiDa: Int, mau: Color
    var body: some View {
        VStack(alignment: .leading, spacing: 3) {
            HStack { Text(ten); Spacer(); Text("\(da)/\(toiDa)").monospacedDigit() }.font(.callout)
            ProgressView(value: Double(min(da, max(toiDa, 1))), total: Double(max(toiDa, 1))).tint(mau)
        }
    }
}

struct TheTrang: View {
    let t: TrangTT
    @ObservedObject var kho = Kho.chung

    var trangThaiChu: (String, Color) {
        if let d = t.dangChay { return ("Đang \(d.viec ?? "chạy")…", .blue) }
        if !t.coHoSo { return ("Chưa đăng nhập", .red) }
        if let d = t.tamDung { return ("Tạm dừng tới \(gioNgan(d.den))", .orange) }
        if !t.bat { return ("Đã tắt khỏi lịch", .secondary) }
        return ("Lượt kế: \(t.keTiep ?? "—")", .green)
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                Text(t.ten).font(.title3.bold())
                Spacer()
                let (chu, mau) = trangThaiChu
                HStack(spacing: 4) {
                    if t.dangChay != nil { ProgressView().controlSize(.mini) } else { Circle().fill(mau).frame(width: 8, height: 8) }
                    Text(chu).font(.callout)
                }
                .padding(.horizontal, 8).padding(.vertical, 3).background(Capsule().fill(mau.opacity(0.12)))
            }
            DongDangNhap(t: t)
            if let cx = t.tran("camXuc"), let bl = t.tran("binhLuan"), let gh = t.tran("ghe") {
                ThanhHanMuc(ten: "Cảm xúc hôm nay", da: cx.0, toiDa: cx.1, mau: .pink)
                ThanhHanMuc(ten: "Bình luận hôm nay", da: bl.0, toiDa: bl.1, mau: .blue)
                ThanhHanMuc(ten: "Ghé hôm nay", da: gh.0, toiDa: gh.1, mau: .green)
            } else {
                ThanhHanMuc(ten: "Cảm xúc hôm nay", da: t.camXuc, toiDa: t.camXucToiDa, mau: .pink)
                ThanhHanMuc(ten: "Bình luận hôm nay", da: t.binhLuan, toiDa: t.binhLuanToiDa, mau: .blue)
            }
            if let ds = t.nguon, !ds.isEmpty {
                VStack(alignment: .leading, spacing: 5) {
                    ForEach(ds) { DongNguonTT(n: $0, trangBat: t.bat) }
                }
                .padding(8).background(RoundedRectangle(cornerRadius: 8).fill(.quaternary.opacity(0.35)))
            }
            HStack {
                Label("Lịch \(t.lich.joined(separator: " · "))", systemImage: "clock").font(.caption).foregroundStyle(.secondary)
                Spacer()
                if t.loi > 0 { Label("\(t.loi) lỗi", systemImage: "exclamationmark.triangle.fill").font(.caption).foregroundStyle(.red) }
            }
            if let l = t.loiCuoi, t.loi > 0 { Text(l).font(.caption).foregroundStyle(.red).lineLimit(2) }
            if !t.binhLuanGanDay.isEmpty {
                Divider()
                Text("Bình luận gần đây").font(.caption.bold()).foregroundStyle(.secondary)
                ForEach(t.binhLuanGanDay.prefix(3), id: \.self) { b in
                    Button {
                        if let l = b.link, let u = URL(string: l) { NSWorkspace.shared.open(u) }
                    } label: {
                        VStack(alignment: .leading, spacing: 1) {
                            Text("\(gioNgan(b.ts)) · \(b.tacGia ?? "?")").font(.caption).foregroundStyle(.secondary)
                            Text(b.noiDung ?? "").font(.callout).lineLimit(2).multilineTextAlignment(.leading)
                        }
                        .frame(maxWidth: .infinity, alignment: .leading)
                    }
                    .buttonStyle(.plain)
                }
            }
            Divider()
            HStack {
                Menu("Chạy ngay") {
                    Button("Mọi nguồn đang bật") { kho.chayThat(t) }
                    Divider()
                    ForEach(t.nguon ?? []) { n in Button(n.tenNgan) { kho.chayThat(t, nguon: n) } }
                } primaryAction: { kho.chayThat(t) }
                    .fixedSize().disabled(t.dangChay != nil || !t.coHoSo)
                Menu("Chạy thử") {
                    Button("Mọi nguồn đang bật") { kho.chayThu(t) }
                    Divider()
                    ForEach(t.nguon ?? []) { n in Button(n.tenNgan) { kho.chayThu(t, nguon: n) } }
                } primaryAction: { kho.chayThu(t) }
                    .fixedSize().disabled(t.dangChay != nil || !t.coHoSo)
                    .help("Đọc + AI chọn + gõ thử rồi xoá, không đăng gì. Bấm mũi tên để chọn một nguồn.")
                Spacer()
                Menu {
                    if t.tamDung != nil {
                        Button("Bỏ tạm dừng") { kho.dieuKhien(["bo-tam-dung", t.ma]) }
                    } else {
                        Button("Tạm dừng 6 giờ") { kho.dieuKhien(["tam-dung", t.ma, "6"]) }
                        Button("Tạm dừng 24 giờ") { kho.dieuKhien(["tam-dung", t.ma, "24"]) }
                    }
                    Button(t.bat ? "Tắt khỏi lịch" : "Bật trong lịch") { kho.dieuKhien([t.bat ? "tat" : "bat", t.ma]) }
                    Divider()
                    Button("Lấy đăng nhập từ Firefox…") { kho.layTuFirefox(ma: t.ma, ten: t.ten) }
                    Button("Đăng nhập lại…") { kho.dangNhap(ma: t.ma, ten: t.ten) }.disabled(t.dangChay != nil)
                } label: { Image(systemName: "ellipsis.circle") }
                    .menuStyle(.borderlessButton).fixedSize()
            }
        }
        .padding()
        .background(RoundedRectangle(cornerRadius: 12).fill(Color(nsColor: .controlBackgroundColor)))
        .overlay(RoundedRectangle(cornerRadius: 12).stroke(.quaternary))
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
    var soLieu: String {
        let ten = ["camXuc": "cảm xúc", "binhLuan": "bình luận", "ghe": "ghé"]
        return ["camXuc", "binhLuan", "ghe"].compactMap { k -> String? in
            let da = n.homNay[k] ?? 0
            if let td = n.toiDa[k] { return td == 0 && da == 0 ? nil : "\(ten[k]!) \(da)/\(td)" }
            return da > 0 ? "\(ten[k]!) \(da)" : nil
        }.joined(separator: " · ")
    }
    var body: some View {
        VStack(alignment: .leading, spacing: 1) {
            HStack(spacing: 6) {
                Image(systemName: n.bieuTuong).font(.caption).frame(width: 14).foregroundStyle(n.bat ? Color.accentColor : .secondary)
                Text(n.tenNgan).font(.callout).lineLimit(1).foregroundStyle(n.bat ? .primary : .secondary)
                Spacer()
                Text(!n.bat ? "tắt" : n.keTiep.map { "kế: \($0)" } ?? (n.lich.isEmpty ? "chạy tay" : (trangBat ? "—" : "Trang tắt")))
                    .font(.caption).foregroundStyle(.secondary)
            }
            if !soLieu.isEmpty { Text(soLieu).font(.caption).foregroundStyle(.secondary).padding(.leading, 20) }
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
                List(dsLoc) { d in DongView(d: d, ten: kho.tenTrang).id(d.id) }
                    .listStyle(.plain)
                    .onChange(of: kho.nhatKy.last?.noiDung) { _ in
                        if tuCuon, let dau = dsLoc.first { cuon.scrollTo(dau.id, anchor: .top) }
                    }
                    .onAppear { if let dau = dsLoc.first { cuon.scrollTo(dau.id, anchor: .top) } }
            }
            Divider()
            HStack {
                Text("\(dsLoc.count) dòng, mới nhất ở trên (tối đa 3.000 dòng cuối)").font(.caption).foregroundStyle(.secondary)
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

struct DongView: View {
    let d: DongNhatKy
    let ten: [String: String]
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
        }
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
            }
            .contextMenu(forSelectionType: HanhDong.ID.self) { ids in
                if let id = ids.first, let h = ds.first(where: { $0.id == id }), let l = h.link, let u = URL(string: l) {
                    Button("Mở bài trên Facebook") { NSWorkspace.shared.open(u) }
                    Button("Chép link") { NSPasteboard.general.clearContents(); NSPasteboard.general.setString(l, forType: .string) }
                }
            } primaryAction: { ids in
                if let id = ids.first, let l = ds.first(where: { $0.id == id })?.link, let u = URL(string: l) { NSWorkspace.shared.open(u) }
            }
            Divider()
            Text("Bấm đúp một dòng để mở bài trên Facebook.").font(.caption).foregroundStyle(.secondary).padding(6)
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
