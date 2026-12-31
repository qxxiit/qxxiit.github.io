import Foundation
import PDFKit
import Vision

// The editor always uses coordinates relative to the visible, rotated page,
// with the origin at the upper left. Do not send PDF objects to the WebView.
struct StudyLayout {
    typealias Line = (text:String,box:CGRect)
    static let unit=CGRect(x:0,y:0,width:1,height:1)
    let page: PDFPage
    let transform: CGAffineTransform
    let frame: CGRect
    init?(_ page:PDFPage) {
        let rect=page.bounds(for:.cropBox)
        let t=page.transform(for:.cropBox)
        let bounds=rect.applying(t)
        guard bounds.width.isFinite, bounds.height.isFinite, bounds.minX.isFinite, bounds.minY.isFinite,
              min(bounds.width,bounds.height)>0, max(bounds.width,bounds.height)<=100000 else {return nil}
        self.page=page
        transform=t
        frame=bounds
    }
    static func coords(_ box:CGRect)->[CGFloat] { [box.minX,box.minY,box.width,box.height] }
    func position(_ rect:CGRect)->CGRect {
        let b=rect.applying(transform)
        return CGRect(x:(b.minX-frame.minX)/frame.width,y:(frame.maxY-b.maxY)/frame.height,
                      width:b.width/frame.width,height:b.height/frame.height).intersection(Self.unit)
    }
    // Goodnotes and other scanners may supply a searchable, invisible OCR
    // layer. Do not give it the same priority as digitally typeset text.
    func invisibleText() -> Bool {
        guard let ref=page.pageRef else {return false}
        let ops=CGPDFOperatorTableCreate()!
        CGPDFOperatorTableSetCallback(ops,"Tr") { scanner,context in
            var mode:CGPDFInteger=0
            if let context=context, CGPDFScannerPopInteger(scanner,&mode),mode==3 || mode==7 {
                context.assumingMemoryBound(to:Bool.self).pointee=true
            }
        }
        let stream=CGPDFContentStreamCreateWithPage(ref)
        var invisible=false
        withUnsafeMutablePointer(to:&invisible) { pointer in
            let scanner=CGPDFScannerCreate(stream,ops,pointer)
            _=CGPDFScannerScan(scanner)
        }
        return invisible
    }
    func render(side:CGFloat, region:CGRect=StudyLayout.unit) -> CGImage? {
        let w=region.width*frame.width, h=region.height*frame.height
        guard w>0,h>0,Self.unit.contains(region) else {return nil}
        let scale=min(side/max(w,h),12000/max(frame.width,frame.height))
        let width=max(1,Int(w*scale)),height=max(1,Int(h*scale))
        guard let ctx=CGContext(data:nil,width:width,height:height,bitsPerComponent:8,bytesPerRow:0,
          space:CGColorSpaceCreateDeviceRGB(),bitmapInfo:CGImageAlphaInfo.noneSkipLast.rawValue) else {return nil}
        ctx.setFillColor(gray:1,alpha:1)
        ctx.fill(CGRect(x:0,y:0,width:width,height:height))
        ctx.scaleBy(x:scale,y:scale)
        ctx.translateBy(x:-region.minX*frame.width,y:-(1-region.maxY)*frame.height)
        let wasVisible=page.displaysAnnotations
        defer {page.displaysAnnotations=wasVisible}
        page.displaysAnnotations=true
        page.draw(with:.cropBox,to:ctx)
        return ctx.makeImage()
    }
    func pdfLines() -> [Line] {
        let count=page.numberOfCharacters
        guard count>0, count<80_000,let selected=page.selection(for:NSRange(location:0,length:count)) else {return []}
        return selected.selectionsByLine().compactMap { line in
            let b=position(line.bounds(for:page))
            guard !b.isEmpty,let text=line.string?.trimmingCharacters(in:.whitespacesAndNewlines),!text.isEmpty else {return nil}
            return (text,b)
        }
    }
    // Mask the visible boxes in the *rendered* image. Removing annotations
    // during rendering could expose text behind an opaque shape.
    private func masked(_ image:CGImage,_ notes:[Line])->CGImage {
        guard !notes.isEmpty,
              let ctx=CGContext(data:nil,width:image.width,height:image.height,bitsPerComponent:8,
                bytesPerRow:0,space:CGColorSpaceCreateDeviceRGB(),bitmapInfo:CGImageAlphaInfo.noneSkipLast.rawValue) else {return image}
        let w=CGFloat(image.width), h=CGFloat(image.height)
        ctx.draw(image,in:CGRect(x:0,y:0,width:w,height:h))
        ctx.setFillColor(gray:1,alpha:1)
        for (_,b) in notes {
            ctx.fill(CGRect(x:b.minX*w,y:(1-b.maxY)*h,width:b.width*w,height:b.height*h).integral)
        }
        return ctx.makeImage() ?? image
    }
    func analyze(_ bitmap:CGImage, text:String) -> [String:Any]? {
        let hidden = !text.isEmpty && invisibleText()
        var notes=[Line]()
        let pdf=pdfLines()
        var raw=[String]()
        if !text.isEmpty {raw.append(text)}
        for item in page.annotations where item.shouldDisplay && item.type=="FreeText" {
            let bounds=position(item.bounds)
            if !bounds.isEmpty,let content=item.contents?.trimmingCharacters(in:.whitespacesAndNewlines),!content.isEmpty {
                raw.append(content)
                notes.append((content,bounds))
            }
        }
        let layer=raw.joined(separator:"\n")
        guard layer.utf8.count<=2_000_000 else {return nil}
        // OCR ink separately so typed annotations can be inserted exactly
        // once, including multiline notes and their original punctuation.
        let request=VNRecognizeTextRequest()
        request.recognitionLevel = .accurate
        request.recognitionLanguages=["ko-KR","en-US"]
        request.usesLanguageCorrection=true
        var vision=[Line](),confidence=[Float]()
        var failed=false
        do {
            let input=masked(bitmap,notes)
            try VNImageRequestHandler(cgImage:input,options:[:]).perform([request])
            for result in request.results ?? [] {
                guard let line=result.topCandidates(1).first else {continue}
                let box=result.boundingBox
                let b=CGRect(x:box.minX,y:1-box.maxY,width:box.width,height:box.height).intersection(Self.unit)
                if !b.isEmpty {
                    vision.append((line.string,b))
                    confidence.append(line.confidence)
                }
            }
        } catch {failed=true}
        func encode(_ l:Line)->[String:Any] {["text":l.text,"box":Self.coords(l.box)]}
        let ocr=(vision+notes).sorted{$0.box.midY<$1.box.midY}.map{$0.text}.joined(separator:"\n")
        guard ocr.utf8.count<=2_000_000 else {return nil}
        var result:[String:Any]=["layer":layer,"ocr":vision.isEmpty ? "" : ocr]
        // Keep the existing plain variants available on extremely dense pages.
        guard pdf.count+vision.count+notes.count<=1500, text.utf16.count<80000,
              text.isEmpty || !pdf.isEmpty else {return result}
        let tables=StudyTables.detect(bitmap,lines:vision).filter{$0.cells.count*($0.cells.first?.count ?? 0)<=240}.map { grid -> [String:Any] in
            // Unverified formula cells stay legible even when OCR is unavailable.
            let images=grid.cells.map { row in row.map { cell -> String in
                let pixels=cell.applying(CGAffineTransform(scaleX:CGFloat(bitmap.width),y:CGFloat(bitmap.height)))
                guard let part=bitmap.cropping(to:pixels.integral) else {return ""}
                return StudyImport.jpeg(part) ?? ""
            }}
            return ["box":Self.coords(grid.box),"rows":grid.rows,"cells":grid.cells.map{$0.map(Self.coords)},"images":images]
        }
        let observed=vision.enumerated().map { i,line -> [String:Any] in
            var value=encode(line)
            value["confidence"]=confidence[i]
            return value
        }
        result["layout"]=["pdf":pdf.map(encode),"vision":observed,"notes":notes.map(encode),
            "tables":tables,"hidden":hidden,"ocrFailed":failed,"formula":StudyFormula.available] as [String:Any]
        return result
    }
}
