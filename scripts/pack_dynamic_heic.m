#import <Foundation/Foundation.h>
#import <CoreGraphics/CoreGraphics.h>
#import <ImageIO/ImageIO.h>
#import <UniformTypeIdentifiers/UniformTypeIdentifiers.h>

int main(int argc, const char * argv[]) {
    @autoreleasepool {
        if (argc < 7) {
            fprintf(stderr, "Usage: %s <output.heic> <noche.png> <amanecer.png> <mediodia.png> <atardecer.png> <anochecer.png>\n", argv[0]);
            return 1;
        }

        NSString *outPath = [NSString stringWithUTF8String:argv[1]];
        NSMutableArray<NSString *> *inputPaths = [NSMutableArray arrayWithCapacity:5];
        for (int i = 0; i < 5; i++) {
            [inputPaths addObject:[NSString stringWithUTF8String:argv[2 + i]]];
        }

        // apple_desktop:h24 schedule for macOS Dynamic Wallpaper:
        // Frames: 0=noche, 1=amanecer, 2=mediodia, 3=atardecer, 4=anochecer
        // Light mode appearance -> 2 (mediodia), Dark mode appearance -> 0 (noche)
        NSDictionary *plistObj = @{
            @"ap": @{ @"l": @2, @"d": @0 },
            @"ti": @[
                @{ @"t": @(0.00 / 24.0),  @"i": @0 },
                @{ @"t": @(5.75 / 24.0),  @"i": @1 },
                @{ @"t": @(9.50 / 24.0),  @"i": @2 },
                @{ @"t": @(16.75 / 24.0), @"i": @3 },
                @{ @"t": @(18.50 / 24.0), @"i": @4 },
                @{ @"t": @(20.25 / 24.0), @"i": @0 }
            ]
        };

        NSError *err = nil;
        NSData *bplist = [NSPropertyListSerialization dataWithPropertyList:plistObj
                                                                  format:NSPropertyListBinaryFormat_v1_0
                                                                 options:0
                                                                   error:&err];
        if (!bplist || err) {
            fprintf(stderr, "Failed to serialize h24 plist: %s\n", [[err localizedDescription] UTF8String]);
            return 2;
        }

        NSString *b64 = [bplist base64EncodedStringWithOptions:0];
        CGMutableImageMetadataRef meta = CGImageMetadataCreateMutable();
        CFErrorRef cfErr = NULL;
        BOOL okNs = CGImageMetadataRegisterNamespaceForPrefix(
            meta,
            CFSTR("http://ns.apple.com/namespace/1.0/"),
            CFSTR("apple_desktop"),
            &cfErr
        );
        if (!okNs) {
            fprintf(stderr, "Failed to register apple_desktop XMP namespace\n");
            if (cfErr) CFRelease(cfErr);
            CFRelease(meta);
            return 3;
        }

        CGImageMetadataTagRef tag = CGImageMetadataTagCreate(
            CFSTR("http://ns.apple.com/namespace/1.0/"),
            CFSTR("apple_desktop"),
            CFSTR("h24"),
            kCGImageMetadataTypeString,
            (__bridge CFStringRef)b64
        );
        BOOL okTag = CGImageMetadataSetTagWithPath(meta, NULL, CFSTR("apple_desktop:h24"), tag);
        CFRelease(tag);
        if (!okTag) {
            fprintf(stderr, "Failed to set apple_desktop:h24 metadata tag\n");
            CFRelease(meta);
            return 4;
        }

        NSURL *outUrl = [NSURL fileURLWithPath:outPath];
        CGImageDestinationRef dest = CGImageDestinationCreateWithURL(
            (__bridge CFURLRef)outUrl,
            (__bridge CFStringRef)UTTypeHEIC.identifier,
            5,
            NULL
        );
        if (!dest) {
            fprintf(stderr, "Failed to create HEIC destination at %s\n", [outPath UTF8String]);
            CFRelease(meta);
            return 5;
        }

        NSDictionary *encodeOpts = @{
            (__bridge NSString *)kCGImageDestinationLossyCompressionQuality: @0.92
        };

        for (int i = 0; i < 5; i++) {
            NSURL *inUrl = [NSURL fileURLWithPath:inputPaths[i]];
            CGImageSourceRef src = CGImageSourceCreateWithURL((__bridge CFURLRef)inUrl, NULL);
            if (!src) {
                fprintf(stderr, "Failed to open input frame: %s\n", [inputPaths[i] UTF8String]);
                CFRelease(dest);
                CFRelease(meta);
                return 6;
            }
            CGImageRef img = CGImageSourceCreateImageAtIndex(src, 0, NULL);
            if (!img) {
                fprintf(stderr, "Failed to decode frame image: %s\n", [inputPaths[i] UTF8String]);
                CFRelease(src);
                CFRelease(dest);
                CFRelease(meta);
                return 7;
            }

            if (i == 0) {
                CGImageDestinationAddImageAndMetadata(dest, img, meta, (__bridge CFDictionaryRef)encodeOpts);
            } else {
                CGImageDestinationAddImage(dest, img, (__bridge CFDictionaryRef)encodeOpts);
            }

            CGImageRelease(img);
            CFRelease(src);
        }

        BOOL fin = CGImageDestinationFinalize(dest);
        CFRelease(dest);
        CFRelease(meta);
        if (!fin) {
            fprintf(stderr, "Failed to finalize HEIC output\n");
            return 8;
        }

        CGImageSourceRef verify = CGImageSourceCreateWithURL((__bridge CFURLRef)outUrl, NULL);
        size_t count = verify ? CGImageSourceGetCount(verify) : 0;
        if (verify) CFRelease(verify);

        printf("Generated dynamic HEIC (%zu frames): %s\n", count, [outPath UTF8String]);
        return count == 5 ? 0 : 9;
    }
}
