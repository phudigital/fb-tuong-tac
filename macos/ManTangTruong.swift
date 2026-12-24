// Tăng trưởng: số người theo dõi từng Trang trong 7 ngày / 1 / 3 / 6 tháng.
// Số do bộ máy lấy (src/lib/tang-truong.mjs) và ghi ở tang-truong.json; ở đây chỉ đọc tệp đó rồi vẽ.
import Charts
import Cocoa
import SwiftUI

// MARK: - Dữ liệu

/// Một Trang trong tang-truong.json; ngay: "2026-12-24" → [tổng, mới, bỏ].
struct TangTruongTrang: Decodable {
    let loi: String?
    let ngay: [String: [Int?]]
}
struct TangTruongTep: Decodable {
    let capNhat: String?, loi: String?
    let trang: [String: TangTruongTrang]
}

enum KhoangTT: Int, CaseIterable, Identifiable {
    case tuan = 7, mot = 30, ba = 90, sau = 180
    var id: Int { rawValue }
    var ten: String {
        switch self {
        case .tuan: return "7 ngày"
        case .mot: return "1 tháng"
        case .ba: return "3 tháng"
        case .sau: return "6 tháng"
        }
    }
    /// Khoảng dài thì gộp cột theo tuần cho dễ nhìn.
    var gop: Int { self == .ba || self == .sau ? 7 : 1 }
}

struct DiemTT: Identifiable, Equatable {
    let ngay: Date
    let tong: Int, rong: Int
    let moi: Int?, bo: Int?
    var id: Date { ngay }
}

/// Số của một Trang (hoặc mọi Trang cộng lại) trong một khoảng.
struct ChuoiTT {
    var diem: [DiemTT] = []
    var goc = 0  // tổng ngay trước khoảng
    var tong: Int { diem.last?.tong ?? goc }
    var rong: Int { tong - goc }
    var moi: Int { diem.reduce(0) { $0 + ($1.moi ?? 0) } }
    var bo: Int { diem.reduce(0) { $0 + ($1.bo ?? 0) } }
    var phanTram: Double? { goc > 0 ? Double(rong) / Double(goc) * 100 : nil }
    var moiNgay: Double { diem.isEmpty ? 0 : Double(rong) / Double(diem.count) }
}

enum TinhTT {
    static let lich = Calendar(identifier: .gregorian)
    /// "2026-12-24" → 12 giờ trưa ngày đó theo giờ máy (giữa cột trên biểu đồ).
    static func ngay(_ s: String) -> Date? {
        let p = s.split(separator: "-").compactMap { Int($0) }
        guard p.count == 3 else { return nil }
        return lich.date(from: DateComponents(year: p[0], month: p[1], day: p[2], hour: 12))
    }
    static func lui(_ d: Date, _ n: Int) -> Date { lich.date(byAdding: .day, value: -n, to: d) ?? d }

    /// soNgay ngày kết thúc ở `cuoi`; ngày thiếu số thì giữ tổng của ngày trước. Trang chưa có số cho đầu khoảng thì
    /// tính từ ngày đầu tiên có số (không coi cả tổng là mới tăng).
    static func chuoi(_ t: TangTruongTrang, soNgay: Int, cuoi: Date) -> ChuoiTT? {
        var bang: [Date: [Int?]] = [:]
        for (k, v) in t.ngay { if let d = ngay(k), v.first ?? nil != nil { bang[d] = v } }
        guard let dauTien = bang.keys.min() else { return nil }
        let truoc = lui(cuoi, soNgay)
        let mocGoc = bang.keys.filter { $0 <= truoc }.max() ?? dauTien
        var tong = (bang[mocGoc]?.first ?? nil) ?? 0
        var kq = ChuoiTT(diem: [], goc: tong)
        for i in stride(from: soNgay - 1, through: 0, by: -1) {
            let d = lui(cuoi, i), v = bang[d]
            let nay = (v?.first ?? nil) ?? tong
            let cot = { (j: Int) -> Int? in v.flatMap { $0.count > j ? $0[j] : nil } }
            kq.diem.append(DiemTT(ngay: d, tong: nay, rong: nay - tong, moi: cot(1), bo: cot(2)))
            tong = nay
        }
        return kq
    }

    static func cong(_ ds: [ChuoiTT]) -> ChuoiTT {
        guard let mau = ds.first else { return ChuoiTT() }
        let them = { (a: [Int?]) -> Int? in a.contains { $0 != nil } ? a.reduce(0) { $0 + ($1 ?? 0) } : nil }
        return ChuoiTT(diem: mau.diem.indices.map { i in
            let cung = ds.map { $0.diem[i] }
            return DiemTT(ngay: mau.diem[i].ngay, tong: cung.reduce(0) { $0 + $1.tong }, rong: cung.reduce(0) { $0 + $1.rong },
                          moi: them(cung.map(\.moi)), bo: them(cung.map(\.bo)))
        }, goc: ds.reduce(0) { $0 + $1.goc })
    }

    /// Gộp n ngày một cột, tính từ ngày cuối lùi lại; cột đứng ở giữa nhóm.
    static func gop(_ ds: [DiemTT], _ n: Int) -> [CotTT] {
        stride(from: ds.count, to: 0, by: -n).reversed().map { het in
            let nhom = ds[max(0, het - n)..<het]
            return CotTT(dau: nhom.first!.ngay, cuoi: nhom.last!.ngay, rong: nhom.reduce(0) { $0 + $1.rong })
        }
    }
}

struct CotTT: Identifiable {
    let dau: Date, cuoi: Date
    let rong: Int
    var id: Date { dau }
    var giua: Date { dau.addingTimeInterval(cuoi.timeIntervalSince(dau) / 2) }
}

final class KhoTangTruong: ObservableObject {
    static let chung = KhoTangTruong()
    @Published var tep: TangTruongTep?
    @Published var dangLay = false
    @Published var loi: String?
    private var moc: Date?

    /// Đọc tệp nếu vừa đổi (dịch vụ nền ghi 6 giờ một lần).
    func doc() {
        let p = MoiTruong.thuMucDuLieu + "/tang-truong.json"
        let m = (try? FileManager.default.attributesOfItem(atPath: p))?[.modificationDate] as? Date
        guard let m, m != moc else { return }
        guard let d = FileManager.default.contents(atPath: p), let t = try? JSONDecoder().decode(TangTruongTep.self, from: d) else { return }
        moc = m
        tep = t
        loi = t.loi
    }

    /// Mở màn mà số đã cũ quá một giờ (hoặc chưa có) thì lấy luôn.
    func moMan() {
        doc()
        if let c = docNgay(tep?.capNhat), Date().timeIntervalSince(c) < 3600 { return }
        layMoi()
    }

    func layMoi() {
        if dangLay { return }
        dangLay = true
        DispatchQueue.global(qos: .userInitiated).async {
            let (ma, ra) = MoiTruong.chayMay(["src/dieu-khien.mjs", "tang-truong", "--cap-nhat"])
            DispatchQueue.main.async {
                self.dangLay = false
                self.doc()
                if ma != 0 { self.loi = Kho.loiMay(ra) }
            }
        }
    }
}

// MARK: - Màn hình

private let TAT_CA = "__tat_ca"

private func so(_ n: Int) -> String { n.formatted(.number.locale(Locale(identifier: "vi_VN"))) }
private func coDau(_ n: Int) -> String { n > 0 ? "+\(so(n))" : n < 0 ? "−\(so(-n))" : "0" }
private func coDau(_ x: Double, _ duoi: String = "") -> String {
    let s = abs(x).formatted(.number.precision(.fractionLength(abs(x) < 10 ? 1 : 0)).locale(Locale(identifier: "vi_VN")))
    return (x > 0.049 ? "+" : x < -0.049 ? "−" : "") + s + duoi
}
private func mauTang(_ n: Int) -> Color { n > 0 ? .green : n < 0 ? .red : .secondary }
private func ngayThang(_ d: Date) -> String {
    let c = TinhTT.lich.dateComponents([.day, .month], from: d)
    return String(format: "%02d/%02d", c.day ?? 0, c.month ?? 0)
}

struct ManTangTruong: View {
    @ObservedObject var kho = Kho.chung
    @ObservedObject var tt = KhoTangTruong.chung
    @State var khoang: KhoangTT = .tuan
    @State var chon = TAT_CA
    let hen = Timer.publish(every: 15, on: .main, in: .common).autoconnect()

    struct Dong: Identifiable {
        let ma: String, ten: String
        let nay: ChuoiTT
        let truoc: ChuoiTT?  // khoảng liền trước, chỉ khi đủ số
        let loi: String?
        var id: String { ma }
    }

    private var cuoi: Date? { tt.tep?.trang.values.flatMap { $0.ngay.keys }.max().flatMap(TinhTT.ngay) }

    /// Mọi Trang có số, theo thứ tự ở Tổng quan.
    private func tinhDong() -> [Dong] {
        guard let tep = tt.tep, let cuoi else { return [] }
        let thuTu = kho.trangThai?.trang.map(\.ma) ?? tep.trang.keys.sorted()
        return thuTu.compactMap { ma in
            guard let t = tep.trang[ma], let nay = TinhTT.chuoi(t, soNgay: khoang.rawValue, cuoi: cuoi) else { return nil }
            let cuoiTruoc = TinhTT.lui(cuoi, khoang.rawValue)
            let duTruoc = t.ngay.keys.min().flatMap(TinhTT.ngay).map { $0 <= TinhTT.lui(cuoiTruoc, khoang.rawValue) } ?? false
            return Dong(ma: ma, ten: kho.tenTrang[ma] ?? ma, nay: nay,
                        truoc: duTruoc ? TinhTT.chuoi(t, soNgay: khoang.rawValue, cuoi: cuoiTruoc) : nil, loi: t.loi)
        }
    }

    /// Trang chưa có số nào nhưng có lý do.
    private var chuaCo: [(String, String)] {
        (kho.trangThai?.trang ?? []).compactMap { t in
            guard let x = tt.tep?.trang[t.ma], x.ngay.isEmpty else { return nil }
            return (t.ten, x.loi ?? "chưa có số")
        }
    }

    var body: some View {
        let ds = tinhDong()
        let gopLai = Dong(ma: TAT_CA, ten: "Tất cả Trang", nay: TinhTT.cong(ds.map(\.nay)),
                          truoc: ds.contains { $0.truoc == nil } ? nil : TinhTT.cong(ds.compactMap(\.truoc)), loi: nil)
        let dang = ds.first { $0.ma == chon } ?? gopLai
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                dauMan
                if let l = tt.loi { canhBao("Chưa lấy được số mới: \(l)") }
                if ds.isEmpty {
                    trong
                } else {
                    the(dang)
                    BieuDoTT(ten: dang.ten, chuoi: dang.nay, khoang: khoang)
                    bang([gopLai] + ds, dang: dang.ma)
                    ForEach(chuaCo, id: \.0) { canhBao("\($0.0): \($0.1)") }
                    Text("Ngày tính theo Facebook, chốt khoảng 14–15 giờ hôm sau (giờ Việt Nam), nên số của ngày cuối còn thay đổi. Tự cập nhật 6 giờ một lần, giữ 6 tháng gần nhất.")
                        .font(.caption).foregroundStyle(.secondary)
                }
            }
            .padding(20).frame(maxWidth: .infinity, alignment: .leading)
        }
        .onAppear { tt.moMan() }
        .onReceive(hen) { _ in tt.doc() }
    }

    private var dauMan: some View {
        HStack(spacing: 12) {
            VStack(alignment: .leading, spacing: 2) {
                Text("Tăng trưởng").font(.title2.bold())
                Text(tt.tep?.capNhat.map { "Cập nhật \(gioNgan($0))" } ?? "Người theo dõi các Trang").font(.caption).foregroundStyle(.secondary)
            }
            Spacer(minLength: 8)
            Picker("Khoảng thời gian", selection: $khoang) {
                ForEach(KhoangTT.allCases) { Text($0.ten).tag($0) }
            }
            .pickerStyle(.segmented).labelsHidden().fixedSize()
            Button { tt.layMoi() } label: {
                ZStack {
                    Image(systemName: "arrow.clockwise").opacity(tt.dangLay ? 0 : 1)
                    if tt.dangLay { ProgressView().controlSize(.small) }
                }
                .frame(width: 18, height: 16)
            }
            .disabled(tt.dangLay).help("Lấy số mới từ Facebook ngay").accessibilityLabel("Lấy số mới")
        }
    }

    private var trong: some View {
        VStack(spacing: 10) {
            if tt.dangLay {
                ProgressView()
                Text("Đang lấy số 6 tháng gần nhất từ Facebook…").foregroundStyle(.secondary)
            } else {
                Image(systemName: "chart.line.uptrend.xyaxis").font(.largeTitle).foregroundStyle(.secondary)
                Text("Chưa có số người theo dõi").font(.headline)
                Text("Cần mục mxhApi trong cấu hình (địa chỉ và tệp khoá của Worker mxh), và Trang đã nối với Worker.")
                    .foregroundStyle(.secondary).multilineTextAlignment(.center)
                Button("Lấy số ngay") { tt.layMoi() }
            }
        }
        .frame(maxWidth: .infinity, minHeight: 300)
    }

    private func canhBao(_ s: String) -> some View {
        Label(s, systemImage: "exclamationmark.triangle.fill").font(.callout).foregroundStyle(.orange).textSelection(.enabled)
    }

    // MARK: Thẻ số

    private func the(_ d: Dong) -> some View {
        let c = d.nay
        return HStack(spacing: 10) {
            o("Người theo dõi", so(c.tong), "đầu kỳ \(so(c.goc))")
            o("Tăng ròng", coDau(c.rong), [c.phanTram.map { coDau($0, "%") }, d.truoc.map { "kỳ trước \(coDau($0.rong))" }].compactMap { $0 }.joined(separator: " · "),
              mau: mauTang(c.rong))
            o("Trung bình mỗi ngày", coDau(c.moiNgay), "trong \(khoang.ten)", mau: mauTang(c.rong))
            o("Theo dõi mới / bỏ", "\(so(c.moi)) / \(so(c.bo))", c.moi > 0 ? "cứ 100 người mới thì \(Int((Double(c.bo) / Double(c.moi) * 100).rounded())) bỏ" : "không có người mới")
        }
        .fixedSize(horizontal: false, vertical: true)  // bốn thẻ cao bằng nhau
    }

    private func o(_ nhan: String, _ giaTri: String, _ phu: String, mau: Color = .primary) -> some View {
        VStack(alignment: .leading, spacing: 3) {
            Text(nhan).font(.caption).foregroundStyle(.secondary)
            Text(giaTri).font(.title.weight(.semibold)).monospacedDigit().foregroundColor(mau).lineLimit(1).minimumScaleFactor(0.6)
            Text(phu.isEmpty ? " " : phu).font(.caption).foregroundStyle(.secondary).lineLimit(1).minimumScaleFactor(0.8)
        }
        .padding(12).frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .background(RoundedRectangle(cornerRadius: 10).fill(.quaternary.opacity(0.5)))
        .accessibilityElement(children: .combine)
    }

    // MARK: Bảng so các Trang

    private func bang(_ ds: [Dong], dang: String) -> some View {
        VStack(spacing: 0) {
            hang("Trang", "Người theo dõi", "Tăng ròng", "%", "Mới / bỏ", mau: .secondary) { Text("Diễn biến").frame(width: 90) }
                .font(.caption).foregroundStyle(.secondary).padding(.horizontal, 10).padding(.bottom, 4)
            ForEach(ds) { d in
                Button { chon = d.ma } label: {
                    hang(d.ten, so(d.nay.tong), coDau(d.nay.rong), d.nay.phanTram.map { coDau($0, "%") } ?? "–", "\(so(d.nay.moi)) / \(so(d.nay.bo))",
                         mau: mauTang(d.nay.rong), loi: d.loi) { DuongNho(diem: d.nay.diem, mau: mauTang(d.nay.rong)).frame(width: 90, height: 22) }
                        .fontWeight(d.ma == TAT_CA ? .semibold : .regular)
                        .padding(.horizontal, 10).padding(.vertical, 6)
                        .background(RoundedRectangle(cornerRadius: 7).fill(d.ma == dang ? Color.accentColor.opacity(0.16) : .clear))
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .help("Xem biểu đồ của \(d.ten)")
                .accessibilityAddTraits(d.ma == dang ? .isSelected : [])
                if d.ma == TAT_CA { Divider().padding(.vertical, 3) }
            }
        }
    }

    private func hang<V: View>(_ ten: String, _ tong: String, _ rong: String, _ pt: String, _ moiBo: String,
                               mau: Color? = nil, loi: String? = nil, @ViewBuilder _ cuoi: () -> V) -> some View {
        HStack(spacing: 10) {
            HStack(spacing: 5) {
                Text(ten).lineLimit(1)
                if let loi { Image(systemName: "exclamationmark.triangle.fill").foregroundColor(.orange).help("Số cũ — \(loi)") }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            Text(tong).frame(width: 80, alignment: .trailing)
            Text(rong).foregroundColor(mau).frame(width: 58, alignment: .trailing)
            Text(pt).foregroundColor(mau).frame(width: 52, alignment: .trailing)
            Text(moiBo).frame(width: 84, alignment: .trailing)
            cuoi()
        }
        .monospacedDigit()
    }
}

/// Đường nhỏ trong bảng.
private struct DuongNho: View {
    let diem: [DiemTT]
    let mau: Color
    var body: some View {
        GeometryReader { g in
            let ds = diem.map { Double($0.tong) }
            let thap = ds.min() ?? 0, cao = ds.max() ?? 0
            Path { p in
                for (i, v) in ds.enumerated() {
                    let x = g.size.width * CGFloat(i) / CGFloat(max(1, ds.count - 1))
                    let y = cao > thap ? g.size.height * CGFloat(1 - (v - thap) / (cao - thap)) : g.size.height / 2
                    i == 0 ? p.move(to: CGPoint(x: x, y: y)) : p.addLine(to: CGPoint(x: x, y: y))
                }
            }
            .stroke(mau, style: StrokeStyle(lineWidth: 1.5, lineCap: .round, lineJoin: .round))
        }
        .padding(.vertical, 2)
        .accessibilityHidden(true)
    }
}

// MARK: - Biểu đồ

private struct BieuDoTT: View {
    let ten: String
    let chuoi: ChuoiTT
    let khoang: KhoangTT
    @State private var tro: Date?

    private var mien: ClosedRange<Date> {
        let d = chuoi.diem
        return (d.first?.ngay ?? Date()).addingTimeInterval(-43_200)...(d.last?.ngay ?? Date()).addingTimeInterval(43_200)
    }
    /// Trục tung ôm sát số (không từ 0) để thấy được thay đổi nhỏ.
    private var mienTong: ClosedRange<Int> {
        let ds = chuoi.diem.map(\.tong)
        let thap = ds.min() ?? 0, cao = ds.max() ?? 1
        let le = max(2, (cao - thap) / 8)
        return max(0, thap - le)...(cao + le)
    }
    /// 7 ngày: đủ từng ngày; dài hơn: khoảng 7 mốc đều nhau, luôn có ngày cuối.
    private var mocNgay: [Date] {
        let n = chuoi.diem.count
        let buoc = max(1, Int((Double(n) / 7).rounded(.up)))
        return stride(from: n - 1, through: 0, by: -buoc).map { chuoi.diem[$0].ngay }
    }
    private var diemTro: DiemTT? {
        tro.flatMap { t in chuoi.diem.min { abs($0.ngay.timeIntervalSince(t)) < abs($1.ngay.timeIntervalSince(t)) } }
    }

    var body: some View {
        let cot = TinhTT.gop(chuoi.diem, khoang.gop)
        VStack(alignment: .leading, spacing: 8) {
            HStack {
                Text(ten).font(.headline)
                Spacer()
                if let d = diemTro {
                    Text("\(ngayThang(d.ngay)): \(so(d.tong)) người · \(coDau(d.rong))" + (d.moi.map { " (mới \(so($0)), bỏ \(so(d.bo ?? 0)))" } ?? ""))
                        .monospacedDigit()
                } else {
                    Text("Rê chuột trên biểu đồ để xem từng ngày").foregroundStyle(.secondary)
                }
            }
            .font(.callout).lineLimit(1)
            duong
            Text(khoang.gop == 1 ? "Tăng / giảm mỗi ngày" : "Tăng / giảm mỗi tuần").font(.caption).foregroundStyle(.secondary).padding(.top, 4)
            cotTang(cot)
        }
        .padding(14)
        .background(RoundedRectangle(cornerRadius: 12).fill(Color(nsColor: .controlBackgroundColor)))
        .overlay(RoundedRectangle(cornerRadius: 12).stroke(Color.secondary.opacity(0.2), lineWidth: 1))
    }

    private var duong: some View {
        Chart {
            ForEach(chuoi.diem) { d in
                AreaMark(x: .value("Ngày", d.ngay), yStart: .value("Đáy", mienTong.lowerBound), yEnd: .value("Người theo dõi", d.tong))
                    .foregroundStyle(LinearGradient(colors: [Color.accentColor.opacity(0.28), Color.accentColor.opacity(0.03)], startPoint: .top, endPoint: .bottom))
                LineMark(x: .value("Ngày", d.ngay), y: .value("Người theo dõi", d.tong))
                    .foregroundStyle(Color.accentColor).lineStyle(StrokeStyle(lineWidth: 2, lineCap: .round, lineJoin: .round))
            }
            if let d = diemTro ?? chuoi.diem.last {
                if tro != nil { RuleMark(x: .value("Ngày", d.ngay)).foregroundStyle(Color.secondary.opacity(0.4)).lineStyle(StrokeStyle(lineWidth: 1)) }
                PointMark(x: .value("Ngày", d.ngay), y: .value("Người theo dõi", d.tong)).foregroundStyle(Color.accentColor).symbolSize(45)
            }
        }
        .chartXScale(domain: mien).chartYScale(domain: mienTong)
        .chartXAxis { trucNgay(nhan: false) }
        .chartYAxis { trucSo { so($0) } }
        .chartOverlay { p in vungTro(p) }
        .frame(height: 190)
    }

    private func cotTang(_ cot: [CotTT]) -> some View {
        Chart {
            ForEach(cot) { c in
                BarMark(x: .value("Ngày", c.giua), y: .value("Tăng ròng", c.rong), width: .fixed(khoang == .tuan ? 34 : khoang == .ba ? 24 : 12))
                    .foregroundStyle(c.rong < 0 ? Color.red : Color.green).cornerRadius(2)
                    .opacity(diemTro.map { $0.ngay >= c.dau && $0.ngay <= c.cuoi } ?? true ? 0.85 : 0.4)
            }
            RuleMark(y: .value("Không", 0)).foregroundStyle(Color.secondary.opacity(0.5)).lineStyle(StrokeStyle(lineWidth: 1))
        }
        .chartXScale(domain: mien)
        .chartXAxis { trucNgay(nhan: true) }
        .chartYAxis { trucSo { coDau($0) } }
        .chartOverlay { p in vungTro(p) }
        .frame(height: 110)
    }

    private func trucNgay(nhan: Bool) -> some AxisContent {
        AxisMarks(values: mocNgay) { v in
            AxisGridLine().foregroundStyle(Color.secondary.opacity(0.12))
            if nhan, let d = v.as(Date.self) { AxisValueLabel(anchor: .top) { Text(ngayThang(d)).monospacedDigit().fixedSize() } }
        }
    }

    /// Nhãn rộng bằng nhau ở hai biểu đồ để trục ngày thẳng hàng.
    private func trucSo(_ chu: @escaping (Int) -> String) -> some AxisContent {
        AxisMarks(position: .trailing, values: .automatic(desiredCount: 4)) { v in
            AxisGridLine().foregroundStyle(Color.secondary.opacity(0.18))
            if let n = v.as(Int.self) { AxisValueLabel { Text(chu(n)).monospacedDigit().frame(width: 46, alignment: .leading) } }
        }
    }

    private func vungTro(_ p: ChartProxy) -> some View {
        GeometryReader { g in
            Rectangle().fill(.clear).contentShape(Rectangle()).onContinuousHover { h in
                switch h {
                case .active(let c): tro = p.value(atX: c.x - g[p.plotAreaFrame].origin.x, as: Date.self)
                case .ended: tro = nil
                }
            }
        }
    }
}
