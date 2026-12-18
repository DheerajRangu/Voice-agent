import AppKit
import CoreImage
let url = CommandLine.arguments[1]
let filter = CIFilter(name:"CIQRCodeGenerator")!
filter.setValue(Data(url.utf8),forKey:"inputMessage")
filter.setValue("M",forKey:"inputCorrectionLevel")
let qr=filter.outputImage!.transformed(by:CGAffineTransform(scaleX:12,y:12))
let image=qr.composited(over:CIImage(color:.white).cropped(to:qr.extent.insetBy(dx:-48,dy:-48)))
let context=CIContext(options:[.useSoftwareRenderer:true])
let detector=CIDetector(ofType:CIDetectorTypeQRCode,context:context,options:nil)!
guard (detector.features(in:image).first as? CIQRCodeFeature)?.messageString == url else { fatalError("QR verification failed") }
try context.writePNGRepresentation(of:image,to:URL(fileURLWithPath:CommandLine.arguments[2]),format:.RGBA8,colorSpace:CGColorSpaceCreateDeviceRGB())
