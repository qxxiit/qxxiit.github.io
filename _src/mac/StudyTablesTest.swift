import Foundation
import CoreGraphics

enum StudyTablesTest {
    static func run() {
        // Page ruled at a similar pitch to a pasted table. All coordinates
        // here are synthetic, with the origin at the upper left.
        let width = 800, height = 1000
        let context = CGContext(data:nil,width:width,height:height,bitsPerComponent:8,bytesPerRow:0,
            space:CGColorSpaceCreateDeviceRGB(),bitmapInfo:CGImageAlphaInfo.noneSkipLast.rawValue)!
        context.translateBy(x:0,y:CGFloat(height))
        context.scaleBy(x:1,y:-1)
        context.setFillColor(gray:1,alpha:1)
        context.fill(CGRect(x:0,y:0,width:width,height:height))
        context.setFillColor(gray:0.59,alpha:1)
        for y in stride(from:30,to:height,by:40) { context.fill(CGRect(x:0,y:y,width:width,height:1)) }
        precondition(StudyTables.detect(context.makeImage()!,lines:[]).isEmpty)
        context.setFillColor(gray:0.93,alpha:1)
        context.fill(CGRect(x:110,y:120,width:480,height:200))
        context.setFillColor(gray:0.1,alpha:1)
        var lines = [StudyTables.Line]()
        for r in 0..<5 {
            for c in 0..<3 {
                let x = 120+160*c, y = 134+r*40
                context.fill(CGRect(x:x,y:y,width:52+r*7,height:12))
                // Leave one cell unrecognized. The next cell must stay put.
                if r==2 && c==1 { continue }
                let box = CGRect(x:x,y:y,width:55,height:12)
                lines.append(("\(r)/\(c)",box.applying(.init(scaleX:1/800,y:1/1000))))
            }
        }
        lines.append(("straddles cells",CGRect(x:0.2,y:0.176,width:0.39,height:0.009)))
        let tables = StudyTables.detect(context.makeImage()!,lines:lines.reversed())
        precondition(tables.count==1)
        let grid = tables[0]
        precondition(grid.rows.count==5 && grid.rows.allSatisfy{$0.count==3})
        precondition(grid.rows[2]==["2/0","","2/2"] && grid.rows[1]==["1/0","1/1","1/2"])
        precondition(grid.cells[2][1].contains(CGPoint(x:0.38,y:0.22)))
        precondition(grid.box.contains(CGPoint(x:0.15,y:0.14)) && grid.box.maxY < 0.35)
        print("PASS table geometry")
    }
}
