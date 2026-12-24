// Xây Kênh Facebook — app thanh menu + cửa sổ quản lý.
// Thanh menu: tình trạng nhanh, chạy ngay / tạm dừng từng Trang. Cửa sổ: tổng quan, nhật ký trực tiếp,
// hoạt động, cấu hình, cập nhật. Việc tương tác thật do bộ máy Node (Contents/Resources/engine) làm,
// chạy nền bằng launchd (vn.pdl.xay-kenh-facebook) — app tự cài / sửa dịch vụ khi mở.
import Cocoa
import SwiftUI
import Combine

final class UngDung: NSObject, NSApplicationDelegate, NSMenuDelegate, NSWindowDelegate {
    var thanh: NSStatusItem!
    var cuaSo: NSWindow?
    var hen: Timer?
    var theoDoi: Set<AnyCancellable> = []
    let kho = Kho.chung
    let cn = CapNhat.chung

    func applicationDidFinishLaunching(_ n: Notification) {
        // Chỉ một bản chạy: bản thứ hai nhờ bản đang chạy mở cửa sổ rồi thoát.
        let cung = NSRunningApplication.runningApplications(withBundleIdentifier: Bundle.main.bundleIdentifier ?? "")
        if cung.contains(where: { $0.processIdentifier != getpid() }) {
            DistributedNotificationCenter.default().postNotificationName(.init("vn.pdl.xkfb.mo-cua-so"), object: nil, deliverImmediately: true)
            exit(0)
        }
        DistributedNotificationCenter.default().addObserver(forName: .init("vn.pdl.xkfb.mo-cua-so"), object: nil, queue: .main) { [weak self] _ in
            self?.moCuaSo()
        }

        thanh = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
        let menu = NSMenu()
        menu.delegate = self
        thanh.menu = menu
        datBieuTuong()

        let moiTao = MoiTruong.chuanBiDuLieu()
        DispatchQueue.global().async {
            MoiTruong.damBaoDichVu()
            DispatchQueue.main.async { self.kho.lamMoi() }
        }
        kho.$trangThai.combineLatest(kho.$dichVuChay, cn.$tinhTrang).receive(on: RunLoop.main)
            .sink { [weak self] _ in DispatchQueue.main.async { self?.datBieuTuong() } }.store(in: &theoDoi)
        hen = Timer.scheduledTimer(withTimeInterval: 30, repeats: true) { [weak self] _ in self?.kho.lamMoi() }
        cn.batDauTuKiem()

        // launchd mở app lúc đăng nhập máy (có XKFB_DATA) → chỉ hiện thanh menu. Người dùng tự mở → hiện cửa sổ.
        let doLaunchd = ProcessInfo.processInfo.environment["XKFB_DATA"] != nil
        if moiTao || !doLaunchd {
            if moiTao { DieuHuong.chung.muc = .cauHinh }
            moCuaSo()
        }
    }

    func applicationShouldHandleReopen(_ s: NSApplication, hasVisibleWindows: Bool) -> Bool {
        moCuaSo(); return true
    }

    // MARK: Biểu tượng thanh menu

    func datBieuTuong() {
        guard let nut = thanh?.button else { return }
        let ds = kho.trangThai?.trang ?? []
        let ten: String
        if ds.contains(where: { $0.dangChay != nil }) { ten = "arrow.triangle.2.circlepath" }
        else if kho.trangThai == nil && kho.loiTrangThai != nil { ten = "exclamationmark.bubble" }
        else if ds.contains(where: { $0.loi > 0 || $0.tamDung != nil || !$0.coHoSo || $0.dangNhap?.tinhTrang == "loi" }) { ten = "exclamationmark.bubble" }
        else if !kho.dichVuChay && kho.trangThai != nil { ten = "hand.thumbsdown" }
        else { ten = "hand.thumbsup" }
        let anh = NSImage(systemSymbolName: ten, accessibilityDescription: "Xây Kênh Facebook")
        anh?.isTemplate = true
        nut.image = anh
        let bl = ds.reduce(0) { $0 + $1.binhLuan }, cx = ds.reduce(0) { $0 + $1.camXuc }
        nut.title = ds.isEmpty ? "" : " \(bl)"
        nut.imagePosition = .imageLeading
        nut.toolTip = "Xây Kênh Facebook — hôm nay \(cx) cảm xúc, \(bl) bình luận" + (cn.coBanMoi ? " · có bản mới" : "")
    }

    // MARK: Menu

    func menuNeedsUpdate(_ menu: NSMenu) {
        dungMenu(menu)
        kho.lamMoi { [weak self] in self?.dungMenu(menu) }
    }

    func muc(_ tieuDe: String, _ chon: Selector?, phim: String = "", tuongTrung: String? = nil, dt: Any? = nil, bat: Bool = true) -> NSMenuItem {
        let m = NSMenuItem(title: tieuDe, action: bat ? chon : nil, keyEquivalent: phim)
        m.target = self
        m.representedObject = dt
        if let tuongTrung { m.image = NSImage(systemSymbolName: tuongTrung, accessibilityDescription: nil) }
        return m
    }

    func dongChu(_ s: String, _ tuongTrung: String? = nil) -> NSMenuItem {
        let m = NSMenuItem(title: s, action: nil, keyEquivalent: "")
        m.isEnabled = false
        if let tuongTrung { m.image = NSImage(systemSymbolName: tuongTrung, accessibilityDescription: nil) }
        return m
    }

    func dungMenu(_ menu: NSMenu) {
        menu.removeAllItems()
        menu.autoenablesItems = true
        menu.addItem(muc("Mở Xây Kênh Facebook…", #selector(moCuaSoTuMenu), phim: "o", tuongTrung: "macwindow"))
        if cn.coBanMoi {
            menu.addItem(muc("Có bản mới \(cn.banMoi?.phienBan ?? "") — cập nhật…", #selector(moCapNhat), tuongTrung: "sparkles"))
        }
        menu.addItem(.separator())
        if let tt = kho.trangThai {
            menu.addItem(dongChu(kho.dichVuChay ? "Chạy nền: bật · giờ hoạt động \(tt.gioHoatDong)" : "Chạy nền: TẮT",
                                 kho.dichVuChay ? "checkmark.circle" : "pause.circle"))
            if !tt.trang.isEmpty {
                // Dấu chọn chỉ khi mọi Trang cùng một mood (hoặc cùng không mood).
                let cung = Set(tt.trang.map { $0.mood?.ma ?? "" })
                menu.addItem(menuMood("Mood cho mọi Trang", trang: nil, hienTai: cung.count == 1 ? cung.first : nil))
            }
            for t in tt.trang { menu.addItem(mucTrang(t)) }
        } else {
            menu.addItem(dongChu(kho.dangLamMoi ? "Đang đọc tình trạng…" : "Không đọc được tình trạng", "exclamationmark.triangle"))
            if let l = kho.loiTrangThai { menu.addItem(dongChu(String(l.prefix(80)))) }
        }
        menu.addItem(.separator())
        menu.addItem(muc("Tăng trưởng người theo dõi", #selector(moTangTruong), tuongTrung: "chart.line.uptrend.xyaxis"))
        menu.addItem(muc("Nhật ký trực tiếp", #selector(moNhatKy), phim: "l", tuongTrung: "text.alignleft"))
        menu.addItem(muc("Cấu hình…", #selector(moCauHinh), phim: ",", tuongTrung: "slider.horizontal.3"))
        let cuaSo = muc("Chạy có cửa sổ Chrome (xem trực tiếp)", #selector(batTatCuaSo), tuongTrung: "eye", bat: kho.trangThai != nil)
        cuaSo.state = kho.trangThai?.coCuaSo == true ? .on : .off
        cuaSo.toolTip = "Bật: từ lượt sau Chrome hiện cửa sổ để xem bộ chạy làm gì (cửa sổ có thể bật lên trước mặt). Tắt: chạy ẩn như thường."
        menu.addItem(cuaSo)
        let ff = muc("Lấy đăng nhập nhiều Trang từ Firefox…", #selector(layTuFirefoxTatCa), tuongTrung: "arrow.down.doc", bat: kho.trangThai != nil)
        ff.toolTip = "Chọn các Trang rồi nạp phiên Facebook đang đăng nhập trong Firefox vào hồ sơ Chrome của từng Trang, không cần gõ mật khẩu."
        menu.addItem(ff)
        menu.addItem(muc(kho.dichVuChay ? "Tắt chạy nền theo lịch" : "Bật chạy nền theo lịch", #selector(batTatDichVu),
                         tuongTrung: kho.dichVuChay ? "pause.circle" : "play.circle"))
        menu.addItem(.separator())
        menu.addItem(muc("Thoát", #selector(thoat), phim: "q"))
    }

    func mucTrang(_ t: TrangTT) -> NSMenuItem {
        let coNhip = kho.trangThai?.nhip != nil
        var trangThai = "⏰ \(t.keTiep ?? (coNhip ? (t.lyDoKeTiep ?? "—") : "—"))"
        if let d = t.dangChay { trangThai = "⟳ đang \(d.viec ?? "chạy")" }
        else if !t.coHoSo { trangThai = "⚠︎ chưa đăng nhập" }
        else if let d = t.dangNhap, d.tinhTrang == "loi" { trangThai = "⚠︎ \(d.moTa.lowercased())" }
        else if t.tamDung != nil { trangThai = "⏸ tạm dừng" }
        else if !t.bat { trangThai = "đã tắt" }
        else if !kho.dichVuChay { trangThai = "chạy nền tắt" }
        let ht = t.hienTrang(dichVuChay: kho.dichVuChay)
        let m = NSMenuItem(title: "\(ht.cham) \(t.ten)  —  💬 \(t.binhLuan)/\(t.binhLuanToiDa)  👍 \(t.camXuc)/\(t.camXucToiDa)  \(trangThai)", action: nil, keyEquivalent: "")
        let sub = NSMenu()
        if let d = t.tamDung { sub.addItem(dongChu("Tạm dừng tới \(gioNgan(d.den)) — \(d.lyDo ?? "")", "pause.circle")) }
        if t.loi > 0 { sub.addItem(dongChu("\(t.loi) lỗi hôm nay: \(String((t.loiCuoi ?? "").prefix(70)))", "exclamationmark.triangle")) }
        if let g = t.ganNhat { sub.addItem(dongChu("Gần nhất \(gioNgan(g.ts)): \(g.loai == "binh_luan" ? "bình luận" : "cảm xúc") — \(g.tacGia ?? "")")) }
        if coNhip {
            if let v = t.luotVua { sub.addItem(dongChu("Vừa \(gioNgan(v.ts)) · \(v.tenNguon ?? ""): \(v.moTa)", "clock.arrow.circlepath")) }
            sub.addItem(dongChu("Kế: \(t.keTiep.map { "\($0) — " } ?? "")\(t.lyDoKeTiep ?? "")", "forward.end"))
        } else {
            sub.addItem(dongChu("Lịch: \(t.lich.joined(separator: ", "))", "clock"))
        }
        sub.addItem(.separator())
        let ranh = t.dangChay == nil && t.coHoSo
        sub.addItem(muc("Chạy ngay 1 lượt…", #selector(chayThat(_:)), tuongTrung: "play.fill", dt: t.ma, bat: ranh))
        sub.addItem(muc("Chạy thử (không đăng)", #selector(chayThu(_:)), tuongTrung: "flask", dt: t.ma, bat: ranh))
        if t.tamDung != nil {
            sub.addItem(muc("Bỏ tạm dừng", #selector(boTamDung(_:)), tuongTrung: "play.circle", dt: t.ma))
        } else {
            sub.addItem(muc("Tạm dừng 24 giờ", #selector(tamDung(_:)), tuongTrung: "pause.circle", dt: t.ma))
        }
        sub.addItem(muc(t.bat ? "Tắt khỏi lịch" : "Bật trong lịch", #selector(batTatTrang(_:)), dt: t.ma))
        sub.addItem(menuMood("Mood", trang: t.ma, hienTai: t.mood?.ma ?? "", mat: t.mood?.mat == true ? t.mood : nil))
        sub.addItem(muc("Lấy đăng nhập từ Firefox…", #selector(layTuFirefox(_:)), tuongTrung: "arrow.down.doc", dt: t.ma))
        sub.addItem(muc("Đăng nhập lại…", #selector(dangNhap(_:)), tuongTrung: "person.badge.key", dt: t.ma, bat: t.dangChay == nil))
        if !t.binhLuanGanDay.isEmpty {
            sub.addItem(.separator())
            sub.addItem(dongChu("Bình luận gần đây (bấm để mở bài)"))
            for b in t.binhLuanGanDay {
                let nd = String((b.noiDung ?? "").prefix(60))
                sub.addItem(muc("\(gioNgan(b.ts)) · \(b.tacGia ?? "?"): \(nd)", #selector(moLink(_:)), dt: b.link, bat: b.link != nil))
            }
        }
        m.submenu = sub
        return m
    }

    /// Một lựa chọn trong menu "Mood": Trang (nil = mọi Trang) + mã mood ("khong" = bỏ mood).
    struct ChonMood { let trang: String?; let mood: String }

    /// Menu con đổi mood nhanh: "Không dùng mood" + mọi mood, dấu chọn ở mood `hienTai` ("" = không mood, nil = không đánh dấu).
    func menuMood(_ tieuDe: String, trang: String?, hienTai: String?, mat: MoodTT? = nil) -> NSMenuItem {
        let m = NSMenuItem(title: tieuDe, action: nil, keyEquivalent: "")
        m.image = NSImage(systemSymbolName: "dial.medium", accessibilityDescription: nil)
        let sub = NSMenu()
        let khong = muc("Không dùng mood", #selector(chonMood(_:)), dt: ChonMood(trang: trang, mood: "khong"))
        khong.state = hienTai == "" ? .on : .off
        sub.addItem(khong)
        sub.addItem(.separator())
        for x in kho.dsMood {
            let i = muc(x.ten, #selector(chonMood(_:)), dt: ChonMood(trang: trang, mood: x.ma))
            i.state = x.ma == hienTai ? .on : .off
            sub.addItem(i)
        }
        if let mat {
            let i = dongChu("\(mat.ten) — mood không còn", "exclamationmark.triangle")
            i.state = .on
            sub.addItem(i)
        }
        m.submenu = sub
        return m
    }

    @objc func chonMood(_ s: NSMenuItem) {
        guard s.state != .on, let c = s.representedObject as? ChonMood else { return }   // đang dùng rồi: không làm gì
        kho.doiMood(maTrang: c.trang, mood: c.mood)
    }

    func trang(_ s: NSMenuItem) -> TrangTT? {
        guard let ma = s.representedObject as? String else { return nil }
        return kho.trangThai?.trang.first { $0.ma == ma }
    }

    @objc func chayThat(_ s: NSMenuItem) { if let t = trang(s) { kho.chayThat(t) } }
    @objc func chayThu(_ s: NSMenuItem) { if let t = trang(s) { kho.chayThu(t) } }
    @objc func tamDung(_ s: NSMenuItem) { if let t = trang(s) { kho.dieuKhien(["tam-dung", t.ma, "24"]) } }
    @objc func boTamDung(_ s: NSMenuItem) { if let t = trang(s) { kho.dieuKhien(["bo-tam-dung", t.ma]) } }
    @objc func batTatTrang(_ s: NSMenuItem) { if let t = trang(s) { kho.dieuKhien([t.bat ? "tat" : "bat", t.ma]) } }
    @objc func dangNhap(_ s: NSMenuItem) { if let t = trang(s) { kho.dangNhap(ma: t.ma, ten: t.ten) } }
    @objc func moLink(_ s: NSMenuItem) {
        if let l = s.representedObject as? String, let u = URL(string: l) { NSWorkspace.shared.open(u) }
    }
    @objc func batTatDichVu() { kho.batChayNen(!kho.dichVuChay) }
    @objc func layTuFirefox(_ s: NSMenuItem) { if let t = trang(s) { kho.layTuFirefox(ma: t.ma, ten: t.ten) } }
    @objc func layTuFirefoxTatCa() { DieuHuong.chung.muc = .tongQuan; moCuaSo(); LayLoat.chung.mo() }
    @objc func batTatCuaSo() { kho.dieuKhien(["cua-so", kho.trangThai?.coCuaSo == true ? "tat" : "bat"]) }
    @objc func moCuaSoTuMenu() { moCuaSo() }
    @objc func moTangTruong() { DieuHuong.chung.muc = .tangTruong; moCuaSo() }
    @objc func moNhatKy() { DieuHuong.chung.muc = .nhatKy; moCuaSo() }
    @objc func moCauHinh() { DieuHuong.chung.muc = .cauHinh; moCuaSo() }
    @objc func moCapNhat() { DieuHuong.chung.muc = .capNhat; moCuaSo() }
    @objc func thoat() { NSApp.terminate(nil) }

    // MARK: Cửa sổ

    func moCuaSo() {
        if cuaSo == nil {
            let w = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1040, height: 700),
                             styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView],
                             backing: .buffered, defer: false)
            w.title = "Xây Kênh Facebook"
            w.contentViewController = NSHostingController(rootView: CuaSoChinh())
            w.setContentSize(NSSize(width: 1040, height: 700))
            w.isReleasedWhenClosed = false
            w.delegate = self
            w.center()
            w.setFrameAutosaveName("CuaSoChinh")
            cuaSo = w
        }
        // Có cửa sổ thì hiện trên Dock / ⌘-Tab; đóng cửa sổ thì về lại chỉ thanh menu.
        NSApp.setActivationPolicy(.regular)
        cuaSo?.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
    }

    func windowWillClose(_ n: Notification) {
        DispatchQueue.main.async {
            NSApp.setActivationPolicy(.accessory)
            self.cuaSo = nil  // giải phóng giao diện khi đóng cho nhẹ RAM
        }
    }
}

// Thanh menu ứng dụng (khi cửa sổ đang mở): ⌘Q thoát, ⌘W đóng, cắt/chép/dán cho ô nhập.
func taoThanhMenuUngDung() -> NSMenu {
    let chinh = NSMenu()
    let app = NSMenuItem(); chinh.addItem(app)
    let mApp = NSMenu()
    mApp.addItem(withTitle: "Giới thiệu Xây Kênh Facebook", action: #selector(NSApplication.orderFrontStandardAboutPanel(_:)), keyEquivalent: "")
    mApp.addItem(.separator())
    mApp.addItem(withTitle: "Ẩn", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
    mApp.addItem(withTitle: "Thoát Xây Kênh Facebook", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
    app.submenu = mApp
    let sua = NSMenuItem(); chinh.addItem(sua)
    let mSua = NSMenu(title: "Sửa")
    mSua.addItem(withTitle: "Hoàn tác", action: Selector(("undo:")), keyEquivalent: "z")
    mSua.addItem(withTitle: "Làm lại", action: Selector(("redo:")), keyEquivalent: "Z")
    mSua.addItem(.separator())
    mSua.addItem(withTitle: "Cắt", action: #selector(NSText.cut(_:)), keyEquivalent: "x")
    mSua.addItem(withTitle: "Chép", action: #selector(NSText.copy(_:)), keyEquivalent: "c")
    mSua.addItem(withTitle: "Dán", action: #selector(NSText.paste(_:)), keyEquivalent: "v")
    mSua.addItem(withTitle: "Chọn tất cả", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a")
    sua.submenu = mSua
    let cs = NSMenuItem(); chinh.addItem(cs)
    let mCs = NSMenu(title: "Cửa sổ")
    mCs.addItem(withTitle: "Đóng", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
    mCs.addItem(withTitle: "Thu nhỏ", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m")
    cs.submenu = mCs
    return chinh
}

let ungDung = NSApplication.shared
let uyQuyen = UngDung()
ungDung.delegate = uyQuyen
ungDung.mainMenu = taoThanhMenuUngDung()
ungDung.setActivationPolicy(.accessory)
ungDung.run()
