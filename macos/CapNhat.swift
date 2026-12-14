// Cập nhật online từ GitHub Releases (kho công khai, không cần token).
// Bản phát hành có tệp đính kèm .zip chứa "Xây Kênh Facebook.app". Cài: tải → giải nén → kiểm mã gói & phiên bản
// → script phụ chờ app thoát, thay bản cũ, khởi động lại dịch vụ lịch, mở lại app.
import Cocoa
import Foundation

struct BanPhatHanh: Decodable {
    struct TepDinhKem: Decodable { let name: String; let browser_download_url: String; let size: Int }
    let tag_name: String
    let name: String?
    let body: String?
    let html_url: String
    let published_at: String?
    let draft: Bool?
    let prerelease: Bool?
    let assets: [TepDinhKem]
    var phienBan: String { tag_name.trimmingCharacters(in: CharacterSet(charactersIn: "vV")) }
    var tepZip: TepDinhKem? { assets.first { $0.name.lowercased().hasSuffix(".zip") } }
}

/// So sánh "0.10.1" > "0.9.3".
func moiHon(_ a: String, _ b: String) -> Bool {
    let x = MoiTruong.soPhienBan(a), y = MoiTruong.soPhienBan(b)
    for i in 0..<max(x.count, y.count) {
        let p = i < x.count ? x[i] : 0, q = i < y.count ? y[i] : 0
        if p != q { return p > q }
    }
    return false
}

final class CapNhat: ObservableObject {
    static let chung = CapNhat()

    enum TinhTrang: Equatable {
        case chuaKiem, dangKiem, moiNhat, coBanMoi(String), dangTai(Double), dangCai, loi(String)
    }

    @Published var tinhTrang: TinhTrang = .chuaKiem
    @Published var banMoi: BanPhatHanh?
    @Published var lanKiem: Date?

    private var hen: Timer?

    var coBanMoi: Bool { if case .coBanMoi = tinhTrang { return true }; return false }

    /// Tự kiểm khi mở app và mỗi 6 giờ (tắt được trong mục Cập nhật).
    func batDauTuKiem() {
        if UserDefaults.standard.object(forKey: "tuKiemCapNhat") == nil { UserDefaults.standard.set(true, forKey: "tuKiemCapNhat") }
        DispatchQueue.main.asyncAfter(deadline: .now() + 8) { self.kiemNeuBat() }
        hen = Timer.scheduledTimer(withTimeInterval: 6 * 3600, repeats: true) { [weak self] _ in self?.kiemNeuBat() }
    }

    private func kiemNeuBat() {
        if UserDefaults.standard.bool(forKey: "tuKiemCapNhat") { kiem(imLang: true) }
    }

    func kiem(imLang: Bool = false) {
        if case .dangTai = tinhTrang { return }
        if tinhTrang == .dangCai { return }
        if !imLang { tinhTrang = .dangKiem }
        var rq = URLRequest(url: URL(string: "https://api.github.com/repos/\(KHO_GITHUB)/releases/latest")!)
        rq.setValue("application/vnd.github+json", forHTTPHeaderField: "Accept")
        rq.setValue("XayKenhFacebook/\(PHIEN_BAN)", forHTTPHeaderField: "User-Agent")
        rq.timeoutInterval = 20
        URLSession.shared.dataTask(with: rq) { data, resp, err in
            DispatchQueue.main.async {
                self.lanKiem = Date()
                let ma = (resp as? HTTPURLResponse)?.statusCode ?? 0
                if let err { if !imLang { self.tinhTrang = .loi("Không kết nối được GitHub: \(err.localizedDescription)") }; return }
                if ma == 404 { self.tinhTrang = .moiNhat; return }  // chưa có bản phát hành nào
                guard ma == 200, let data, let b = try? JSONDecoder().decode(BanPhatHanh.self, from: data) else {
                    if !imLang { self.tinhTrang = .loi("GitHub trả mã \(ma)") }
                    return
                }
                self.banMoi = b
                if moiHon(b.phienBan, PHIEN_BAN), b.tepZip != nil {
                    self.tinhTrang = .coBanMoi(b.phienBan)
                } else {
                    self.tinhTrang = .moiNhat
                }
            }
        }.resume()
    }

    // MARK: Cài đặt

    func cai() {
        guard let b = banMoi, let tep = b.tepZip, let url = URL(string: tep.browser_download_url) else { return }
        let dangChay = (Kho.chung.trangThai?.trang ?? []).filter { $0.dangChay != nil }.map(\.ten)
        if !dangChay.isEmpty {
            Kho.chung.bao("Đang có lượt chạy", "\(dangChay.joined(separator: ", ")) đang chạy. Chờ xong lượt (vài phút) rồi cập nhật để không cắt ngang.")
            return
        }
        let duongDanApp = Bundle.main.bundlePath
        guard FileManager.default.isWritableFile(atPath: (duongDanApp as NSString).deletingLastPathComponent) else {
            tinhTrang = .loi("Không ghi được vào \((duongDanApp as NSString).deletingLastPathComponent). Tải bản mới ở trang GitHub và chép tay.")
            return
        }
        tinhTrang = .dangTai(0)
        let tai = TaiVe(url: url) { [weak self] tienDo in
            DispatchQueue.main.async { self?.tinhTrang = .dangTai(tienDo) }
        } xong: { [weak self] ketQua in
            DispatchQueue.main.async {
                switch ketQua {
                case .failure(let e): self?.tinhTrang = .loi("Tải lỗi: \(e.localizedDescription)")
                case .success(let zip): self?.caiTuZip(zip, phienBan: b.phienBan, duongDanApp: duongDanApp)
                }
            }
        }
        tai.batDau()
    }

    private func caiTuZip(_ zip: URL, phienBan: String, duongDanApp: String) {
        tinhTrang = .dangCai
        DispatchQueue.global().async {
            let fm = FileManager.default
            let tam = URL(fileURLWithPath: NSTemporaryDirectory()).appendingPathComponent("xkfb-capnhat-\(UUID().uuidString)")
            try? fm.createDirectory(at: tam, withIntermediateDirectories: true)
            func that(_ s: String) {
                try? fm.removeItem(at: tam)
                DispatchQueue.main.async { self.tinhTrang = .loi(s) }
            }
            let (ma, ra) = MoiTruong.chay("/usr/bin/ditto", ["-x", "-k", zip.path, tam.path])
            try? fm.removeItem(at: zip)
            guard ma == 0 else { return that("Giải nén lỗi: \(ra)") }
            guard let ten = (try? fm.contentsOfDirectory(atPath: tam.path))?.first(where: { $0.hasSuffix(".app") }) else {
                return that("Gói tải về không có .app")
            }
            let appMoi = tam.appendingPathComponent(ten)
            let info = NSDictionary(contentsOf: appMoi.appendingPathComponent("Contents/Info.plist"))
            guard (info?["CFBundleIdentifier"] as? String) == Bundle.main.bundleIdentifier else { return that("Gói tải về không đúng ứng dụng") }
            guard (info?["CFBundleShortVersionString"] as? String) == phienBan else { return that("Phiên bản trong gói không khớp \(phienBan)") }
            guard fm.fileExists(atPath: appMoi.appendingPathComponent("Contents/Resources/engine/src/lich.mjs").path) else {
                return that("Gói thiếu bộ máy chạy (engine)")
            }
            let script = """
            #!/bin/sh
            # Script phụ cập nhật Xây Kênh Facebook — tự xoá sau khi chạy.
            while kill -0 \(getpid()) 2>/dev/null; do sleep 0.5; done
            CU="\(duongDanApp)"
            MOI="\(appMoi.path)"
            rm -rf "$CU.cu" && mv "$CU" "$CU.cu" && /usr/bin/ditto "$MOI" "$CU" && rm -rf "$CU.cu" || { rm -rf "$CU"; mv "$CU.cu" "$CU"; }
            /usr/bin/xattr -dr com.apple.quarantine "$CU" 2>/dev/null
            /bin/launchctl kickstart -k gui/\(getuid())/\(NHAN_DICH_VU) 2>/dev/null
            /usr/bin/open "$CU"
            rm -rf "\(tam.path)"
            """
            let tepScript = tam.appendingPathComponent("cai.sh")
            do {
                try script.write(to: tepScript, atomically: true, encoding: .utf8)
                let p = Process()
                p.executableURL = URL(fileURLWithPath: "/bin/sh")
                p.arguments = [tepScript.path]
                p.standardOutput = FileHandle.nullDevice
                p.standardError = FileHandle.nullDevice
                try p.run()
            } catch {
                return that("Không chạy được script cài: \(error.localizedDescription)")
            }
            DispatchQueue.main.async { NSApp.terminate(nil) }
        }
    }
}

/// Tải tệp có báo tiến độ.
final class TaiVe: NSObject, URLSessionDownloadDelegate {
    let url: URL
    let tienDo: (Double) -> Void
    let xong: (Result<URL, Error>) -> Void
    private var phien: URLSession?

    init(url: URL, tienDo: @escaping (Double) -> Void, xong: @escaping (Result<URL, Error>) -> Void) {
        self.url = url; self.tienDo = tienDo; self.xong = xong
    }

    func batDau() {
        phien = URLSession(configuration: .default, delegate: self, delegateQueue: nil)
        phien?.downloadTask(with: url).resume()
    }

    func urlSession(_ s: URLSession, downloadTask: URLSessionDownloadTask, didWriteData _: Int64, totalBytesWritten: Int64, totalBytesExpectedToWrite: Int64) {
        if totalBytesExpectedToWrite > 0 { tienDo(Double(totalBytesWritten) / Double(totalBytesExpectedToWrite)) }
    }

    func urlSession(_ s: URLSession, downloadTask: URLSessionDownloadTask, didFinishDownloadingTo location: URL) {
        let dich = URL(fileURLWithPath: NSTemporaryDirectory()).appendingPathComponent("xkfb-\(UUID().uuidString).zip")
        do {
            if let r = downloadTask.response as? HTTPURLResponse, r.statusCode != 200 {
                throw NSError(domain: "tai", code: r.statusCode, userInfo: [NSLocalizedDescriptionKey: "HTTP \(r.statusCode)"])
            }
            try FileManager.default.moveItem(at: location, to: dich)
            xong(.success(dich))
        } catch { xong(.failure(error)) }
        s.finishTasksAndInvalidate()
    }

    func urlSession(_ s: URLSession, task: URLSessionTask, didCompleteWithError error: Error?) {
        if let error { xong(.failure(error)); s.finishTasksAndInvalidate() }
    }
}
