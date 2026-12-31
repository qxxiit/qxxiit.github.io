// Compiled only in a temporary test directory. No workspace or network access.
import Foundation
import PDFKit
import AppKit
StudyTablesTest.run()
precondition(StudyFormula.candidate("$2\\pi$") == "2\\pi")
precondition(StudyFormula.candidate("?")==nil && StudyFormula.candidate("\\href{x}{y}")==nil)
let url=URL(fileURLWithPath:CommandLine.arguments[1])
let raw=NSMutableData()
var box=CGRect(x:0,y:0,width:580,height:750)
let ctx=CGContext(consumer:CGDataConsumer(data:raw)!,mediaBox:&box,nil)!
ctx.beginPDFPage(nil)
func draw(_ ctx:CGContext,_ text:String){
    let line=CTLineCreateWithAttributedString(NSAttributedString(string:text,attributes:[.font:NSFont.systemFont(ofSize:23),.foregroundColor:NSColor.black]))
    ctx.textPosition=CGPoint(x:40,y:640)
    CTLineDraw(line,ctx)
    ctx.setStrokeColor(red:0.85,green:0.15,blue:0.2,alpha:1)
    ctx.setLineWidth(3);ctx.strokeEllipse(in:CGRect(x:120,y:250,width:170,height:170))
}
draw(ctx,"Linear algebra  •  선형대수 예제")
ctx.endPDFPage()
ctx.beginPDFPage(nil)
let raster=CGContext(data:nil,width:580,height:750,bitsPerComponent:8,bytesPerRow:0,space:CGColorSpaceCreateDeviceRGB(),bitmapInfo:CGImageAlphaInfo.noneSkipLast.rawValue)!
raster.setFillColor(gray:1,alpha:1);raster.fill(box)
draw(raster,"Sampling theorem  •  표본화 정리")
ctx.draw(raster.makeImage()!,in:box)
ctx.endPDFPage()
ctx.closePDF()
let doc=PDFDocument(data:raw as Data)!
let note=PDFAnnotation(bounds:CGRect(x:35,y:490,width:510,height:80),forType:.freeText,withProperties:nil)
note.contents="Preview text box";note.font=NSFont.systemFont(ofSize:18);note.fontColor = .black;note.color = .clear
doc.page(at:0)!.addAnnotation(note)
let shape=PDFAnnotation(bounds:CGRect(x:90,y:215,width:230,height:240),forType:.square,withProperties:nil)
shape.color = .blue
let border=PDFBorder();border.lineWidth=5;shape.border=border
doc.page(at:0)!.addAnnotation(shape)
let bytes=doc.dataRepresentation()!
try! bytes.write(to:url)
let source=StudyImport()
func call(_ operation:String,_ values:[String:Any]=[:]) -> [String:Any]{
  var result:[String:Any]?
  source.handle(values.merging(["id":10,"action":operation]){$1}){result=$0}
  let deadline=Date().addingTimeInterval(40)
  while result==nil&&Date()<deadline {RunLoop.main.run(until:Date().addingTimeInterval(0.02))}
  return result!
}
precondition(call("studyPDFOpen",["data":"not-a-pdf"])["ok"] as? Bool==false)
let info=call("studyPDFOpen",["data":bytes.base64EncodedString()])["value"] as! [String:Any]
let token=info["token"] as! String
precondition(info["total"] as? Int==2)
precondition(call("studyPDFPage",["token":"invalid","number":1])["ok"] as? Bool==false)
precondition(call("studyPDFPage",["token":token,"number":3])["ok"] as? Bool==false)
for invalid in [[0.0,0.1,0.0,0.5],[0.8,0.8,0.9,0.9],[-0.1,0.1,0.5,0.6]] {
 precondition(call("studyPDFCrop",["token":token,"number":1,"box":invalid])["ok"] as? Bool==false)
}
let crop=call("studyPDFCrop",["token":token,"number":1,"box":[0.05,0.10,0.70,0.08]])["value"] as! String
precondition(crop.hasPrefix("data:image/jpeg;base64,"))
for i in 1...2{
 let page=call("studyPDFPage",["token":token,"number":i])["value"] as! [String:Any]
 let text=page["layer"] as! String
 let ocr=page["ocr"] as! String
 print("page \(i), OCR characters \(ocr.count), layer \(text)")
 let layout=page["layout"] as! [String:Any]
 if i==1{
   precondition(text.contains("Linear algebra")&&text.contains("Preview text box"))
   let notes=layout["notes"] as! [[String:Any]]
   let b=notes[0]["box"] as! [CGFloat]
   precondition(notes.count==1 && abs(b[1]-0.24)<0.001 && abs(b[0]-35.0/580)<0.001)
   precondition(layout["hidden"] as? Bool==false)
 }
 if i==2 && ocr.isEmpty {precondition(layout["ocrFailed"] as? Bool==true || (layout["vision"] as! [Any]).isEmpty)}
 let data=Data(base64Encoded:String((page["image"] as! String).split(separator:",")[1]))!
 let bitmap=NSBitmapImageRep(data:data)!
 precondition(bitmap.pixelsHigh==1700)
 var red=0,blue=0
 for y in stride(from:0,to:bitmap.pixelsHigh,by:4){
   for x in stride(from:0,to:bitmap.pixelsWide,by:4){
     let c=bitmap.colorAt(x:x,y:y)!.usingColorSpace(.deviceRGB)!
     if c.redComponent > c.blueComponent+0.3 {red+=1}
     if c.blueComponent > c.redComponent+0.3 {blue+=1}
   }
 }
 precondition(red>200)
 if i==1{precondition(blue>200)}
}
precondition(call("studyPDFClose",["token":token])["ok"] as? Bool==true)
precondition(call("studyPDFPage",["token":token,"number":1])["ok"] as? Bool==false)
print("PASS")
