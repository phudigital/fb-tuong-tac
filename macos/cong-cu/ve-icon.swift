// Vẽ icon app 1024×1024 (PNG): khối bo góc nền chuyển màu xanh → tím, bong bóng chat trắng có ngón tay cái.
// Dùng: swift macos/cong-cu/ve-icon.swift macos/AppIcon.png
import Cocoa

let ra = CommandLine.arguments.count > 1 ? CommandLine.arguments[1] : "icon-1024.png"
let co: CGFloat = 1024
let anh = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: Int(co), pixelsHigh: Int(co), bitsPerSample: 8,
                           samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
NSGraphicsContext.saveGraphicsState()
NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: anh)
let ctx = NSGraphicsContext.current!.cgContext

// Khối nền theo lưới icon macOS: 824×824, lề 100, bo góc ~185.
let khung = CGRect(x: 100, y: 100, width: 824, height: 824)
let nen = CGPath(roundedRect: khung, cornerWidth: 185, cornerHeight: 185, transform: nil)

// Bóng đổ nhẹ
ctx.saveGState()
ctx.setShadow(offset: CGSize(width: 0, height: -12), blur: 28, color: NSColor.black.withAlphaComponent(0.28).cgColor)
ctx.addPath(nen); ctx.setFillColor(NSColor.black.cgColor); ctx.fillPath()
ctx.restoreGState()

// Nền chuyển màu
ctx.saveGState()
ctx.addPath(nen); ctx.clip()
let mau = [NSColor(srgbRed: 0.18, green: 0.55, blue: 1.0, alpha: 1).cgColor,
           NSColor(srgbRed: 0.36, green: 0.27, blue: 0.93, alpha: 1).cgColor,
           NSColor(srgbRed: 0.62, green: 0.20, blue: 0.85, alpha: 1).cgColor] as CFArray
let gd = CGGradient(colorsSpace: CGColorSpaceCreateDeviceRGB(), colors: mau, locations: [0, 0.6, 1])!
ctx.drawLinearGradient(gd, start: CGPoint(x: 150, y: 924), end: CGPoint(x: 874, y: 100), options: [])
// Ánh sáng mảng trên
let sang = CGGradient(colorsSpace: CGColorSpaceCreateDeviceRGB(),
                      colors: [NSColor.white.withAlphaComponent(0.22).cgColor, NSColor.white.withAlphaComponent(0).cgColor] as CFArray,
                      locations: [0, 1])!
ctx.drawRadialGradient(sang, startCenter: CGPoint(x: 330, y: 860), startRadius: 0, endCenter: CGPoint(x: 330, y: 860), endRadius: 560, options: [])
ctx.restoreGState()

// Bong bóng chat trắng
let bong = CGMutablePath()
let khungBong = CGRect(x: 232, y: 300, width: 560, height: 450)
bong.addPath(CGPath(roundedRect: khungBong, cornerWidth: 150, cornerHeight: 150, transform: nil))
bong.move(to: CGPoint(x: 330, y: 330))
bong.addLine(to: CGPoint(x: 270, y: 215))
bong.addLine(to: CGPoint(x: 455, y: 310))
bong.closeSubpath()
ctx.saveGState()
ctx.setShadow(offset: CGSize(width: 0, height: -8), blur: 20, color: NSColor.black.withAlphaComponent(0.25).cgColor)
ctx.addPath(bong); ctx.setFillColor(NSColor.white.cgColor); ctx.fillPath()
ctx.restoreGState()

// Ngón tay cái (SF Symbol) màu nền, nằm giữa bong bóng
let cauHinh = NSImage.SymbolConfiguration(pointSize: 260, weight: .semibold)
if let tay = NSImage(systemSymbolName: "hand.thumbsup.fill", accessibilityDescription: nil)?.withSymbolConfiguration(cauHinh) {
    let s = tay.size
    let dich = NSRect(x: khungBong.midX - s.width / 2, y: khungBong.midY - s.height / 2 + 6, width: s.width, height: s.height)
    let to = NSImage(size: s, flipped: false) { r in
        tay.draw(in: r)
        NSColor(srgbRed: 0.30, green: 0.36, blue: 0.97, alpha: 1).set()
        r.fill(using: .sourceAtop)
        return true
    }
    to.draw(in: dich)
}

NSGraphicsContext.restoreGraphicsState()
try! anh.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: ra))
print("đã vẽ \(ra)")
