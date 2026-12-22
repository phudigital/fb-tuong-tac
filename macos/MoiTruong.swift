// Môi trường chạy: đường dẫn dữ liệu / bộ máy Node, tìm node, chạy lệnh, cài dịch vụ launchd.
import Cocoa
import Foundation

let NHAN_DICH_VU = "vn.pdl.xay-kenh-facebook"
let NHAN_MENU = "vn.pdl.xay-kenh-facebook.menubar"
let KHO_GITHUB = (Bundle.main.object(forInfoDictionaryKey: "XKRepo") as? String) ?? "phudigital/fb-tuong-tac"
let PHIEN_BAN = (Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String) ?? "0.0.0"

enum MoiTruong {
    /// ~/Library/Application Support/Xay Kenh Facebook — cấu hình, hồ sơ Chrome, sổ ghi, nhật ký.
    static var thuMucDuLieu: String {
        if let d = UserDefaults.standard.string(forKey: "thuMucDuLieu"), !d.isEmpty { return d }
        return NSHomeDirectory() + "/Library/Application Support/Xay Kenh Facebook"
    }

    /// Bộ máy Node (src/, node_modules/) nằm trong app: Contents/Resources/engine.
    /// Đặt UserDefaults "thuMucMay" = thư mục dự án để chạy thẳng mã nguồn khi phát triển.
    static var thuMucMay: String {
        if let d = UserDefaults.standard.string(forKey: "thuMucMay"), !d.isEmpty { return d }
        return (Bundle.main.resourcePath ?? ".") + "/engine"
    }

    static var tepCauHinh: String { thuMucDuLieu + "/config.json" }
    static var tepNhatKy: String { thuMucDuLieu + "/chay.log" }
    static var tepSoGhi: String { thuMucDuLieu + "/so-ghi.jsonl" }

    // MARK: Node

    /// Đường dẫn node. Lần đầu phải chạy `node --version` để chọn bản ≥ 20 nên được nhớ lại;
    /// đừng gọi lần đầu trong `body` của SwiftUI (waitUntilExit quay vòng lặp chính, làm hỏng việc cập nhật view).
    static var node: String {
        if let n = UserDefaults.standard.string(forKey: "nodePath"), FileManager.default.isExecutableFile(atPath: n) { return n }
        khoaNode.lock(); defer { khoaNode.unlock() }
        if let n = nodeDaTim { return n }
        let n = timNode() ?? "/usr/local/bin/node"
        nodeDaTim = n
        return n
    }
    private static let khoaNode = NSLock()
    private static var nodeDaTim: String?
    static func quenNode() { khoaNode.lock(); nodeDaTim = nil; khoaNode.unlock() }

    /// Tìm node ≥ 20: nvm (bản mới nhất), Homebrew, /usr/local, Volta, fnm.
    static func timNode() -> String? {
        let fm = FileManager.default
        var ungVien: [String] = []
        let nvm = NSHomeDirectory() + "/.nvm/versions/node"
        if let ds = try? fm.contentsOfDirectory(atPath: nvm) {
            let xep = ds.filter { $0.hasPrefix("v") }.sorted { moiHon($0, $1) }
            ungVien += xep.map { "\(nvm)/\($0)/bin/node" }
        }
        ungVien += ["/opt/homebrew/bin/node", "/usr/local/bin/node", NSHomeDirectory() + "/.volta/bin/node",
                    NSHomeDirectory() + "/.local/share/fnm/aliases/default/bin/node"]
        return ungVien.first { fm.isExecutableFile(atPath: $0) && (phienBanNode($0) ?? 0) >= 20 }
    }

    static func soPhienBan(_ s: String) -> [Int] {
        s.trimmingCharacters(in: CharacterSet(charactersIn: "v")).split(separator: ".").map { Int($0) ?? 0 }
    }

    static func phienBanNode(_ duongDan: String) -> Int? {
        let (ma, ra) = chay(duongDan, ["--version"])
        guard ma == 0 else { return nil }
        return soPhienBan(ra.trimmingCharacters(in: .whitespacesAndNewlines)).first
    }

    static var moiTruongNode: [String: String] {
        var e = ProcessInfo.processInfo.environment
        e["XKFB_DATA"] = thuMucDuLieu
        let thuMucNode = (node as NSString).deletingLastPathComponent
        e["PATH"] = "\(thuMucNode):/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin"
        return e
    }

    // MARK: Chạy lệnh

    /// Chạy và chờ (dùng ở luồng nền).
    @discardableResult
    static func chay(_ chuongTrinh: String, _ args: [String], env: [String: String]? = nil, cwd: String? = nil) -> (Int32, String) {
        let p = Process()
        p.executableURL = URL(fileURLWithPath: chuongTrinh)
        p.arguments = args
        if let env { p.environment = env }
        if let cwd { p.currentDirectoryURL = URL(fileURLWithPath: cwd) }
        let ong = Pipe()
        p.standardOutput = ong
        p.standardError = ong
        do { try p.run() } catch { return (-1, error.localizedDescription) }
        let data = ong.fileHandleForReading.readDataToEndOfFile()
        p.waitUntilExit()
        return (p.terminationStatus, String(data: data, encoding: .utf8) ?? "")
    }

    /// Chạy một script của bộ máy và chờ kết quả.
    @discardableResult
    static func chayMay(_ args: [String]) -> (Int32, String) {
        chay(node, args, env: moiTruongNode, cwd: thuMucMay)
    }

    /// Chạy một script ở nền, không chờ; khi xong gọi xong().
    static func chayMayNen(_ args: [String], xong: (() -> Void)? = nil) throws -> Process {
        let p = Process()
        p.executableURL = URL(fileURLWithPath: node)
        p.arguments = args
        p.environment = moiTruongNode
        p.currentDirectoryURL = URL(fileURLWithPath: thuMucMay)
        p.standardOutput = FileHandle.nullDevice
        p.standardError = FileHandle.nullDevice
        p.terminationHandler = { _ in DispatchQueue.main.async { xong?() } }
        try p.run()
        return p
    }

    /// Chạy một script ở nền, đưa từng dòng in ra về luồng chính ngay khi có; khi xong gọi xong(phần không phải JSON — để báo lỗi).
    static func chayMayDong(_ args: [String], dong: @escaping (String) -> Void, xong: @escaping (String) -> Void) throws -> Process {
        let p = Process()
        p.executableURL = URL(fileURLWithPath: node)
        p.arguments = args
        p.environment = moiTruongNode
        p.currentDirectoryURL = URL(fileURLWithPath: thuMucMay)
        let ong = Pipe()
        p.standardOutput = ong
        p.standardError = ong
        try p.run()
        DispatchQueue.global().async {
            var dem = Data(), khac = ""
            func nhan(_ d: Data) {
                let s = String(decoding: d, as: UTF8.self)
                if s.hasPrefix("{") { DispatchQueue.main.async { dong(s) } } else if !s.isEmpty { khac += s + "\n" }
            }
            while case let d = ong.fileHandleForReading.availableData, !d.isEmpty {
                dem.append(d)
                while let i = dem.firstIndex(of: 0x0A) {
                    nhan(Data(dem[dem.startIndex..<i]))
                    dem = Data(dem[(i + 1)...])
                }
            }
            nhan(dem)
            p.waitUntilExit()
            let het = khac.trimmingCharacters(in: .whitespacesAndNewlines)
            DispatchQueue.main.async { xong(het) }
        }
        return p
    }

    // MARK: Chuẩn bị lần đầu

    /// Tạo thư mục dữ liệu; chưa có config.json thì chép config.example.json. Trả true nếu vừa tạo cấu hình mới.
    @discardableResult
    static func chuanBiDuLieu() -> Bool {
        let fm = FileManager.default
        try? fm.createDirectory(atPath: thuMucDuLieu, withIntermediateDirectories: true)
        guard !fm.fileExists(atPath: tepCauHinh) else { return false }
        let mau = thuMucMay + "/config.example.json"
        if fm.fileExists(atPath: mau) {
            try? fm.copyItem(atPath: mau, toPath: tepCauHinh)
            try? fm.setAttributes([.posixPermissions: 0o600], ofItemAtPath: tepCauHinh)
            return true
        }
        return false
    }

    // MARK: launchd

    static var thuMucLaunchAgents: String { NSHomeDirectory() + "/Library/LaunchAgents" }
    static var plistDichVu: String { "\(thuMucLaunchAgents)/\(NHAN_DICH_VU).plist" }
    static var plistMenu: String { "\(thuMucLaunchAgents)/\(NHAN_MENU).plist" }

    static func dangNap(_ nhan: String) -> Bool {
        chay("/bin/launchctl", ["print", "gui/\(getuid())/\(nhan)"]).0 == 0
    }

    static func noiDungPlist(nhan: String, chuongTrinh: [String], giuSong: Any, env: [String: String], log: String) -> Data? {
        let d: [String: Any] = [
            "Label": nhan,
            "ProgramArguments": chuongTrinh,
            "RunAtLoad": true,
            "KeepAlive": giuSong,
            "ThrottleInterval": 30,
            "AbandonProcessGroup": true,
            "WorkingDirectory": thuMucDuLieu,
            "StandardOutPath": "\(thuMucDuLieu)/\(log)-out.log",
            "StandardErrorPath": "\(thuMucDuLieu)/\(log)-err.log",
            "EnvironmentVariables": env,
        ]
        return try? PropertyListSerialization.data(fromPropertyList: d, format: .xml, options: 0)
    }

    /// Ghi plist nếu khác; trả true nếu có thay đổi.
    static func ghiNeuKhac(_ duongDan: String, _ data: Data) -> Bool {
        if let cu = FileManager.default.contents(atPath: duongDan), cu == data { return false }
        try? FileManager.default.createDirectory(atPath: thuMucLaunchAgents, withIntermediateDirectories: true)
        return FileManager.default.createFile(atPath: duongDan, contents: data)
    }

    /// Đảm bảo 2 dịch vụ trỏ đúng vào bản app hiện tại:
    ///  - dịch vụ lịch (node src/lich.mjs) — nạp lại nếu plist đổi (vd. sau khi cập nhật / đổi node);
    ///  - mở app khi đăng nhập máy — chỉ ghi plist, không nạp lại (tránh tự tắt chính mình).
    /// Người dùng đã tắt chạy nền (UserDefaults "tatChayNen") thì không nạp dịch vụ lịch.
    static func damBaoDichVu() {
        let env = ["XKFB_DATA": thuMucDuLieu, "PATH": moiTruongNode["PATH"] ?? "/usr/bin:/bin"]
        if let d = noiDungPlist(nhan: NHAN_DICH_VU, chuongTrinh: [node, thuMucMay + "/src/lich.mjs"], giuSong: true, env: env, log: "lich") {
            let doi = ghiNeuKhac(plistDichVu, d)
            if !UserDefaults.standard.bool(forKey: "tatChayNen") {
                if doi && dangNap(NHAN_DICH_VU) { chay("/bin/launchctl", ["bootout", "gui/\(getuid())/\(NHAN_DICH_VU)"]) }
                if !dangNap(NHAN_DICH_VU) { chay("/bin/launchctl", ["bootstrap", "gui/\(getuid())", plistDichVu]) }
            }
        }
        let tepApp = Bundle.main.executablePath ?? ""
        if let d = noiDungPlist(nhan: NHAN_MENU, chuongTrinh: [tepApp], giuSong: ["SuccessfulExit": false], env: env, log: "menu") {
            _ = ghiNeuKhac(plistMenu, d)
        }
    }

    static func batChayNen(_ bat: Bool) {
        UserDefaults.standard.set(!bat, forKey: "tatChayNen")
        if bat {
            damBaoDichVu()
        } else {
            chay("/bin/launchctl", ["bootout", "gui/\(getuid())/\(NHAN_DICH_VU)"])
        }
    }

    static func moTep(_ duongDan: String, ung: String? = nil) {
        var a: [String] = []
        if let ung { a += ["-a", ung] }
        a.append(duongDan)
        _ = try? Process.run(URL(fileURLWithPath: "/usr/bin/open"), arguments: a)
    }
}

/// "2026-12-14T18:19:10.496Z" → Date
func docNgay(_ iso: String?) -> Date? {
    guard let iso else { return nil }
    let f = ISO8601DateFormatter()
    f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
    return f.date(from: iso) ?? ISO8601DateFormatter().date(from: iso)
}

/// Giờ ngắn theo giờ máy: "01:19" (hôm nay) hoặc "01:19 15/12".
func gioNgan(_ iso: String?) -> String {
    guard let d = docNgay(iso) else { return iso ?? "?" }
    return gioNgan(d)
}

func gioNgan(_ d: Date) -> String {
    let o = DateFormatter()
    o.dateFormat = Calendar.current.isDateInToday(d) ? "HH:mm" : "HH:mm dd/MM"
    return o.string(from: d)
}
