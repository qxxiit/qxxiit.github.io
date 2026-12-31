import Foundation
import CoreGraphics

// Imported notes often include pasted tables with no selectable text. Recover
// their cells geometrically, even if Vision returned only a few captions.
// All input/output boxes are unit rectangles with the top-left as the origin.
enum StudyTables {
    typealias Grid = (box:CGRect, rows:[[String]], cells:[[CGRect]])
    typealias Line = (text:String, box:CGRect)

    static func detect(_ image:CGImage, lines:[Line]) -> [Grid] {
        let width = image.width, height = image.height
        guard width >= 100, height >= 100, width <= 4096, height <= 4096,
              let context = CGContext(data:nil,width:width,height:height,bitsPerComponent:8,
                bytesPerRow:4*width,space:CGColorSpaceCreateDeviceRGB(),
                bitmapInfo:CGImageAlphaInfo.noneSkipFirst.rawValue | CGBitmapInfo.byteOrder32Little.rawValue),
              let data = context.data else { return [] }
        context.draw(image,in:CGRect(x:0,y:0,width:width,height:height))
        let pixels = data.assumingMemoryBound(to:UInt32.self)
        var grids = [Grid]()
        withExtendedLifetime(context) {
            // Repeated flat runs across a pasted background locate possible
            // tables. Require a substantial region, not the ruled page itself.
            var runs = [Range<Int>:[Int]]()
            let minimum = max(60,width/6)
            for y in 0..<height {
                let row = pixels.advanced(by:y*width)
                var start = 0
                while start <= width-minimum {
                    // A long enough run starting before the probe must
                    // include it. Jump past short runs on textured paper.
                    let probe = start+minimum-1
                    let color = row[probe]
                    var x = probe+1
                    while x < width && row[x] == color { x += 1 }
                    if color&255 > 170 {
                        var lower = probe
                        while lower > start && row[lower-1] == color { lower -= 1 }
                        if x-lower >= minimum { runs[lower..<x, default:[]].append(y) }
                    }
                    start = x
                }
            }
            let candidates = runs.filter{$0.value.count >= 8}.sorted{
                if $0.key.count == $1.key.count { return $0.key.lowerBound < $1.key.lowerBound }
                return $0.key.count > $1.key.count
            }
            for (bounds,indices) in candidates.prefix(32) {
                let ranges = grouped(indices, gap:max(18,height/30))
                for band in ranges where band.count >= max(40,height/24) {
                    if let grid = scan(pixels,width,height,bounds,band,lines),
                       !grids.contains(where:{$0.box.intersects(grid.box)}) {
                        grids.append(grid)
                    }
                }
            }
        }
        return grids.sorted{$0.box.minY < $1.box.minY}
    }

    private static func grouped(_ indices:[Int],gap:Int) -> [Range<Int>] {
        var result = [Range<Int>]()
        guard var first = indices.first else { return [] }
        var previous = first
        for index in indices.dropFirst() {
            if index-previous > gap {result.append(first..<previous+1);first=index}
            previous=index
        }
        result.append(first..<previous+1)
        return result
    }

    private static func scan(_ pixels:UnsafePointer<UInt32>,_ width:Int,_ height:Int,
                             _ bounds:Range<Int>,_ band:Range<Int>,_ lines:[Line]) -> Grid? {
        let left = bounds.lowerBound, right = bounds.upperBound
        // Include a possible heading above the first continuous background run.
        let top = max(0,band.lowerBound-height/30)
        let bottom = min(height,band.upperBound+height/40)
        var ink = [[Int]](repeating:[],count:bottom-top)
        for y in top..<bottom {
            let row = pixels.advanced(by:y*width)
            for x in bounds {
                let value = row[x]
                // Exclude highlights, coloured pen marks and full-width rules.
                if value&255 < 200 && (value>>8)&255 < 200 && (value>>16)&255 < 200 {
                    ink[y-top].append(x)
                }
            }
        }
        let active = ink.indices.filter{ink[$0].count >= max(3,bounds.count/150) && ink[$0].count < bounds.count*2/3}
        var rows = grouped(active,gap:max(2,height/470)).filter{$0.count >= max(3,height/400)}
        guard rows.count >= 3, rows.count <= 100 else {return nil}
        let center: (Range<Int>)->Int = {($0.lowerBound+$0.upperBound)/2}
        let steps = zip(rows,rows.dropFirst()).map{center($1)-center($0)}.sorted()
        let pitch = steps[steps.count/2]
        guard pitch >= 10 else {return nil}
        rows = rows.filter{band.lowerBound-pitch*3/5 <= center($0)+top && center($0)+top < band.upperBound}
        // A short footnote may follow the table, or the heading above it may
        // be from the previous section. Only keep the regular row sequence.
        while rows.count >= 3 && abs(center(rows[1])-center(rows[0])-pitch) > pitch/3 { rows.removeFirst() }
        while rows.count >= 3 && abs(center(rows.last!)-center(rows[rows.count-2])-pitch) > pitch/3 { rows.removeLast() }
        guard rows.count >= 3, rows.allSatisfy({$0.count < pitch}),
              zip(rows,rows.dropFirst()).allSatisfy({abs(center($1)-center($0)-pitch) <= pitch/3}) else {return nil}

        // Search for common whitespace gutters across all rows. A single
        // annotation across the edge must not create an extra column.
        var occupied = [Int](repeating:0,count:width)
        for row in rows {
            for y in row { for x in ink[y] {occupied[x]+=1} }
        }
        let gutters = grouped(bounds.filter{occupied[$0]<=1},gap:1)
            .filter{$0.count >= pitch*2/3 && $0.lowerBound-left >= pitch/3 && right-$0.upperBound >= pitch/3}
        guard (1...11).contains(gutters.count) else {return nil}
        let xs = [left]+gutters.map(center)+[right]
        for row in rows {
            for (a,b) in zip(xs,xs.dropFirst()) {
                guard b-a >= pitch, row.contains(where:{y in ink[y].contains(where:{$0>=a && $0<b})}) else {return nil}
            }
        }
        var ys = [max(0,top+center(rows[0])-pitch/2)]
        for (a,b) in zip(rows,rows.dropFirst()) {ys.append(top+(a.upperBound+b.lowerBound)/2)}
        ys.append(min(height,top+center(rows.last!)+pitch/2))
        let cells = zip(ys,ys.dropFirst()).map{a,b in
            zip(xs,xs.dropFirst()).map{l,r in
                CGRect(x:CGFloat(l)/CGFloat(width), y:CGFloat(a)/CGFloat(height),
                       width:CGFloat(r-l)/CGFloat(width), height:CGFloat(b-a)/CGFloat(height))
            }
        }
        let outer = cells.first!.first!.union(cells.last!.last!)
        let candidates = lines.filter{outer.intersects($0.box)}.sorted{$0.box.minX < $1.box.minX}
        let values = cells.map{row in
            row.map{cell in
                candidates.filter{
                    cell.contains(CGPoint(x:$0.box.midX,y:$0.box.midY)) &&
                    cell.intersection($0.box).width >= $0.box.width*0.75
                }.map{$0.text}.joined(separator:" ")
            }
        }
        return (outer,values,cells)
    }
}
