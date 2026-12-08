import gifshot from 'gifshot';

export async function createGifFromImages(
    imageUrls: string[],
    onProgress?: (progress: number) => void,
    interval: number = 1.0,
    size: number = 600
): Promise<string> {
    return new Promise((resolve, reject) => {
        gifshot.createGIF(
            {
                images: imageUrls,
                gifWidth: size,
                gifHeight: size,
                interval,
                numFrames: imageUrls.length,
                progressCallback: (captureProgress: number) => {
                    if (onProgress) {
                        onProgress(captureProgress * 100);
                    }
                },
            },
            (obj: { error?: boolean | string; errorMsg?: string; image?: string }) => {
                if (!obj.error && obj.image) {
                    resolve(obj.image);
                } else {
                    reject(
                        new Error(
                            obj.errorMsg ||
                                (typeof obj.error === 'string' ? obj.error : 'Failed to create GIF')
                        )
                    );
                }
            }
        );
    });
}
