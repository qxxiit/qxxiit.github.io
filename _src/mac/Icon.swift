import Cocoa
let folder = URL(fileURLWithPath:CommandLine.arguments[1],isDirectory:true)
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
    NSColor(calibratedRed:0.77,green:0.24,blue:0.19,alpha:1).setStroke()
    for i in 0..<4 {
        let a=CGFloat(i)*CGFloat.pi/4
        let dx=cos(a)*274,dy=sin(a)*274
        let p=NSBezierPath()
        p.lineWidth=86
        p.move(to:NSPoint(x:512-dx,y:512-dy))
        p.line(to:NSPoint(x:512+dx,y:512+dy))
        p.stroke()
    }
    NSGraphicsContext.restoreGraphicsState()
    let name="icon_\(points)x\(points)"+(scale==2 ? "@2x":"")+".png"
    try image.representation(using:.png,properties:[:])!.write(to:folder.appendingPathComponent(name))
 }
}
