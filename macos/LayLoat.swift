// Lấy đăng nhập hàng loạt từ Firefox: chọn Trang, chạy lần lượt, xem tiến độ và kết quả từng Trang.
// Bộ máy: node src/lay-tu-firefox.mjs --json <mã…> — mỗi sự kiện một dòng JSON {su, ma, …}.
import SwiftUI

enum BuocLay: Equatable {
    case cho, dangLay, ban, dung
    case tot(tamDung: String?)
    case hong(String)
    var xong: Bool {
        switch self {
        case .tot, .hong, .dung: return true
        default: return false
        }
    }
}

final class LayLoat: ObservableObject {
    static let chung = LayLoat()
    @Published var hien = false
    @Published var chon: Set<String> = []
    @Published private(set) var buoc: [String: BuocLay] = [:]
    @Published private(set) var dangChay = false
    @Published private(set) var dangDung = false
    @Published private(set) var loiChung: String?
    private var viec: Process?

    var tong: Int { buoc.count }
    var daXong: Int { buoc.values.filter(\.xong).count }

    static func canLay(_ t: TrangTT) -> Bool { !t.coHoSo || ["loi", "chua"].contains(t.dangNhap?.tinhTrang ?? "") }

    /// Mở bảng; chọn sẵn các Trang hỏng hoặc chưa đăng nhập. Đang chạy thì chỉ mở lại để xem tiến độ.
    func mo() {
        if !dangChay {
            buoc = [:]
            loiChung = nil
            chon = Set((Kho.chung.trangThai?.trang ?? []).filter(Self.canLay).map(\.ma))
        }
        hien = true
    }

    func chay() {
        let ds = (Kho.chung.trangThai?.trang ?? []).map(\.ma).filter(chon.contains)
        guard !dangChay, !ds.isEmpty else { return }
        buoc = Dictionary(uniqueKeysWithValues: ds.map { ($0, .cho) })
        loiChung = nil
        dangDung = false
        dangChay = true
        do {
            viec = try MoiTruong.chayMayDong(["src/lay-tu-firefox.mjs", "--json"] + ds, dong: { [weak self] d in
                self?.nhan(d)
            }, xong: { [weak self] ra in self?.ketThuc(ra) })
        } catch {
            ketThuc(error.localizedDescription)
        }
    }

    /// Bộ máy làm cho xong Trang đang lấy rồi mới dừng, để không mất phiên giữa lúc thay cookie.
    func dung() {
        dangDung = true
        viec?.terminate()
    }

    private struct SuKien: Decodable { let su: String; let ma: String; let ok: Bool?; let huy: Bool?; let loi: String?; let tamDung: String? }

    private func nhan(_ dong: String) {
        guard let x = try? JSONDecoder().decode(SuKien.self, from: Data(dong.utf8)), buoc[x.ma] != nil else { return }
        switch x.su {
        case "dang-lay": buoc[x.ma] = .dangLay
        case "ban": buoc[x.ma] = .ban
        case "xong":
            buoc[x.ma] = x.ok == true ? .tot(tamDung: x.tamDung) : x.huy == true ? .dung : .hong(x.loi ?? "không rõ lỗi")
            Kho.chung.lamMoi()
        default: break
        }
    }

    private func ketThuc(_ ra: String) {
        viec = nil
        dangChay = false
        dangDung = false
        // Bộ máy hỏng trước khi báo đủ (không có Node, cấu hình lỗi…): đừng để hàng nào treo ở "đang lấy".
        if buoc.values.contains(where: { !$0.xong }) {
            for (ma, b) in buoc where !b.xong { buoc[ma] = .hong("chưa lấy được") }
            loiChung = ra.isEmpty ? "Bộ máy dừng bất thường." : String(ra.suffix(400))
        }
        Kho.chung.lamMoi()
        Kho.chung.docNhatKy()
    }
}

struct ManLayLoat: View {
    @ObservedObject var kho = Kho.chung
    @ObservedObject var loat = LayLoat.chung

    var body: some View {
        let ds = kho.trangThai?.trang ?? []
        let can = Set(ds.filter(LayLoat.canLay).map(\.ma))
        VStack(alignment: .leading, spacing: 12) {
            Text("Lấy đăng nhập từ Firefox").font(.title3.bold())
            Text("Nạp phiên Facebook đang đăng nhập trong Firefox vào từng Trang rồi kiểm lại. Chỉ đọc cookie facebook.com. Kiểm không đạt thì giữ phiên cũ. Mỗi Trang khoảng 10–30 giây; Trang đang có lượt chạy thì làm sau cùng.")
                .font(.callout).foregroundStyle(.secondary).fixedSize(horizontal: false, vertical: true)
            HStack(spacing: 8) {
                Button("Chọn tất cả") { loat.chon = Set(ds.map(\.ma)) }
                Button("Chỉ Trang cần đăng nhập (\(can.count))") { loat.chon = can }.disabled(can.isEmpty)
                Button("Bỏ chọn") { loat.chon = [] }
                Spacer()
                if loat.tong > 0 { Text("Xong \(loat.daXong)/\(loat.tong)").monospacedDigit().foregroundStyle(.secondary) }
            }
            .controlSize(.small).disabled(loat.dangChay)
            ScrollView {
                VStack(spacing: 0) {
                    ForEach(ds) { t in
                        hang(t)
                        if t.ma != ds.last?.ma { Divider() }
                    }
                }
            }
            .frame(minHeight: 120, idealHeight: min(CGFloat(ds.count) * 40 + 8, 380), maxHeight: 380)
            .background(RoundedRectangle(cornerRadius: 8).fill(.quaternary.opacity(0.4)))
            if let l = loat.loiChung {
                Label(l, systemImage: "exclamationmark.triangle.fill").font(.caption).foregroundStyle(.orange).lineLimit(6).textSelection(.enabled)
            }
            HStack {
                if loat.dangDung { Text("Đang dừng — làm cho xong Trang đang lấy…").font(.callout).foregroundStyle(.secondary) }
                Spacer()
                Button(loat.dangChay ? "Ẩn" : "Đóng") { loat.hien = false }.keyboardShortcut(.cancelAction)
                if loat.dangChay {
                    Button("Dừng") { loat.dung() }.disabled(loat.dangDung)
                } else {
                    Button(loat.chon.isEmpty ? "Lấy đăng nhập" : "Lấy đăng nhập \(loat.chon.count) Trang") { loat.chay() }
                        .keyboardShortcut(.defaultAction).disabled(loat.chon.isEmpty)
                }
            }
        }
        .padding(20).frame(width: 580)
    }

    func hang(_ t: TrangTT) -> some View {
        VStack(alignment: .leading, spacing: 3) {
            HStack(spacing: 8) {
                Toggle(isOn: Binding(get: { loat.chon.contains(t.ma) },
                                     set: { if $0 { loat.chon.insert(t.ma) } else { loat.chon.remove(t.ma) } })) {
                    Text(t.ten).lineLimit(1)
                }
                .toggleStyle(.checkbox).disabled(loat.dangChay)
                Spacer(minLength: 8)
                if let b = loat.buoc[t.ma] { nhan(b) } else { NhanDangNhap(t: t) }
            }
            if case .hong(let l)? = loat.buoc[t.ma] {
                Text(l).font(.caption).foregroundStyle(.secondary).lineLimit(3).padding(.leading, 20).textSelection(.enabled)
            }
            if case .tot(let den?)? = loat.buoc[t.ma] {
                Text("Trang vẫn đang tạm dừng tới \(gioNgan(den)); bấm “Bỏ tạm dừng” ở Tổng quan để chạy lại.")
                    .font(.caption).foregroundStyle(.secondary).padding(.leading, 20)
            }
        }
        .padding(.horizontal, 10).padding(.vertical, 8)
    }

    @ViewBuilder func nhan(_ b: BuocLay) -> some View {
        switch b {
        case .cho: Text("Chờ tới lượt").font(.caption).foregroundStyle(.secondary)
        case .dangLay: HStack(spacing: 6) { ProgressView().controlSize(.small); Text("Đang lấy…").font(.caption) }
        case .ban: Label("Đang có lượt chạy, làm sau", systemImage: "clock").font(.caption).foregroundStyle(.orange)
        case .dung: Text("Đã dừng, chưa lấy").font(.caption).foregroundStyle(.secondary)
        case .tot: Label("Đã lấy", systemImage: "checkmark.circle.fill").font(.caption).foregroundStyle(.green)
        case .hong: Label("Không lấy được", systemImage: "xmark.circle.fill").font(.caption).foregroundStyle(.red)
        }
    }
}
