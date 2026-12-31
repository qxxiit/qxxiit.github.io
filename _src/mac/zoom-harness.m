// Test-only, in-process AppKit WebKit host. Its text input client measures
// actual textarea glyphs without using the editor's JS layout algorithm.
#import <Cocoa/Cocoa.h>
#import <WebKit/WebKit.h>

@interface Probe : NSObject
@property WebView *web;
@end

@implementation Probe
+ (NSString *)webScriptNameForSelector:(SEL)s {
    if (s == @selector(top:)) return @"top";
    if (s == @selector(size:height:)) return @"size";
    if (s == @selector(mark:)) return @"mark";
    if (s == @selector(commit:)) return @"commit";
    return nil;
}
+ (BOOL)isSelectorExcludedFromWebScript:(SEL)s {
    return [self webScriptNameForSelector:s] == nil;
}
- (id<NSTextInput>)client { return (id)self.web.mainFrame.frameView.documentView; }
- (double)top:(int)offset {
    NSRect r = [self.client firstRectForCharacterRange:NSMakeRange(offset, 1)];
    return self.web.bounds.size.height - NSMaxY([self.web.window convertRectFromScreen:r]);
}
- (void)size:(int)width height:(int)height {
    [self.web.window setContentSize:NSMakeSize(width, height)];
}
- (void)mark:(NSString *)s {
    [self.client setMarkedText:s selectedRange:NSMakeRange(s.length, 0)];
}
- (void)commit:(NSString *)s { [self.client insertText:s]; }
@end

int main(int argc, const char *argv[]) {
    @autoreleasepool {
        [NSApplication.sharedApplication setActivationPolicy:NSApplicationActivationPolicyProhibited];
        NSRect bounds = NSMakeRect(0, 0, 1710, 900);
        NSWindow *window = [[NSWindow alloc] initWithContentRect:bounds
            styleMask:NSWindowStyleMaskBorderless backing:NSBackingStoreBuffered defer:NO];
        Probe *probe = [Probe new];
        WebView *web = probe.web = [[WebView alloc] initWithFrame:bounds];
        window.contentView = web;
        NSURL *file = [NSURL fileURLWithPath:@(argv[1])];
        [web.mainFrame loadHTMLString:[NSString stringWithContentsOfURL:file
            encoding:NSUTF8StringEncoding error:nil] baseURL:file];
        __block BOOL started = NO;
        [NSTimer scheduledTimerWithTimeInterval:0.05 repeats:YES block:^(NSTimer *timer) {
            if (!started && [[web stringByEvaluatingJavaScriptFromString:@"String(!!window.zoomReady)"] isEqual:@"true"]) {
                started = YES;
                [window makeFirstResponder:web.mainFrame.frameView.documentView];
                [web.windowScriptObject setValue:probe forKey:@"probe"];
                [web stringByEvaluatingJavaScriptFromString:@"window.runChecks()"];
            }
            NSString *result = [web stringByEvaluatingJavaScriptFromString:@"window.zoomResult || ''"];
            if (result.length) {
                puts(result.UTF8String);
                exit(0);
            }
        }];
        [NSApp run];
    }
}
