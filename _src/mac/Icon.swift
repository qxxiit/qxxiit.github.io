import Cocoa
let folder = URL(fileURLWithPath:CommandLine.arguments[1],isDirectory:true)
guard let monogram=NSImage(contentsOfFile:"assets/mark.svg") else {fatalError("Missing mark.svg")}
monogram.cacheMode = .never
for points in [16,32,128,256,512] {
 for scale in [1,2] {
    let pixels = points * scale
    let image = NSBitmapImageRep(bitmapDataPlanes:nil,pixelsWide:pixels,pixelsHigh:pixels,bitsPerSample:8,samplesPerPixel:4,hasAlpha:true,isPlanar:false,colorSpaceName:.deviceRGB,bytesPerRow:0,bitsPerPixel:0)!
    NSGraphicsContext.saveGraphicsState()
    NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep:image)
    let transform = NSAffineTransform()
    transform.scale(by:CGFloat(pixels)/1024)
    transform.concat()
    NSColor(calibratedRed:0.98,green:0.96,blue:0.91,alpha:1).setFill()
    NSBezierPath(roundedRect:NSRect(x:78,y:78,width:868,height:868),xRadius:202,yRadius:202).fill()
    let size:CGFloat = pixels <= 32 ? 800 : 682
    let offset = (1024-size)/2
    NSGraphicsContext.current?.imageInterpolation = .high
    monogram.draw(in:NSRect(x:offset-12,y:offset-8,width:size,height:size),
                  from:.zero,operation:.sourceOver,fraction:1)
    NSGraphicsContext.restoreGraphicsState()
    let name="icon_\(points)x\(points)"+(scale==2 ? "@2x":"")+".png"
    try image.representation(using:.png,properties:[:])!.write(to:folder.appendingPathComponent(name))
 }
}
