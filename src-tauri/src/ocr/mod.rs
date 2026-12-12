//! 屏幕 OCR：给海克斯三选一浮层用。
//!
//! LCU 不暴露「当前三个候选海克斯」，游戏把它们画在画面上。所以只能截屏 + OCR 读名字，
//! 再跟本地海斗数据里的海克斯名匹配出 S/A/B/C 评级。
//!
//! 走 Windows 原生 `Windows.Media.Ocr`（系统自带中文识别，Windows 10 1809+），
//! 不装第三方引擎、不读游戏内存、不模拟按键。截屏用 GDI BitBlt，只取屏幕像素。
//!
//! 设计要点：
//! - 截 32bpp BGRA，再手动转 Gray8 —— Windows OCR 对 Gray8 最稳，也省内存
//! - GDI DIB 行是自下而上的，转灰度时翻转行序
//! - 非 Windows 平台返回 `available: false`，命令本身不编译失败

use serde::Serialize;

/// 一行识别结果，坐标为相对截屏区域的归一化值（0..1），方便浮层定位卡片。
#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct OcrLine {
    pub text: String,
    /// 行中心 x / 区域宽
    pub center_x: f64,
    /// 行中心 y / 区域高
    pub center_y: f64,
}

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct OcrCapture {
    /// 本机是否具备 OCR 能力（Windows 且有中文识别器）
    pub available: bool,
    /// 整段识别文本（换行分隔）
    pub text: String,
    pub lines: Vec<OcrLine>,
    /// 失败或不可用时给前端展示的说明
    pub message: String,
    pub width: i32,
    pub height: i32,
}

impl OcrCapture {
    fn unavailable(msg: impl Into<String>) -> Self {
        Self {
            available: false,
            text: String::new(),
            lines: Vec::new(),
            message: msg.into(),
            width: 0,
            height: 0,
        }
    }
}

/// 纯函数：BGRA(自下而上) → Gray8(自上而下)。
/// 抽出来是为了能在非 Windows 平台单测，GDI 行序错误是这类代码最常见的坑。
pub fn bgra_bottom_up_to_gray(bgra: &[u8], width: usize, height: usize, stride: usize) -> Vec<u8> {
    let mut gray = vec![0u8; width * height];
    for out_y in 0..height {
        // GDI 自下而上：输出第 out_y 行对应输入倒数第 out_y 行
        let src_y = height - 1 - out_y;
        let src_row = src_y * stride;
        let dst_row = out_y * width;
        for x in 0..width {
            let i = src_row + x * 4;
            if i + 2 >= bgra.len() {
                break;
            }
            let b = bgra[i] as u32;
            let g = bgra[i + 1] as u32;
            let r = bgra[i + 2] as u32;
            // 整数近似 ITU-R BT.601 亮度，(r*77 + g*150 + b*29) >> 8
            let luma = (r * 77 + g * 150 + b * 29) >> 8;
            gray[dst_row + x] = luma as u8;
        }
    }
    gray
}

/// 低分辨率的小字容易漏检。双线性放大只用于识别，窗口位置仍使用原始坐标。
#[cfg(windows)]
fn enlarge_gray(gray: &[u8], w: usize, h: usize) -> Vec<u8> {
    let mut out = vec![0; 4 * w * h];
    for y in 0..h {
        let dy = if y + 1 < h { w } else { 0 };
        for x in 0..w {
            let i = y * w + x;
            let next = if x + 1 < w { i + 1 } else { i };
            let j = 4 * y * w + 2 * x;
            let a = u16::from(gray[i]);
            let b = u16::from(gray[next]);
            let c = u16::from(gray[i + dy]);
            let d = u16::from(gray[next + dy]);
            out[j] = gray[i];
            out[j + 1] = ((a + b) / 2) as u8;
            out[j + 2 * w] = ((a + c) / 2) as u8;
            out[j + 2 * w + 1] = ((a + b + c + d) / 4) as u8;
        }
    }
    out
}

#[cfg(not(windows))]
pub fn capture_and_recognize(
    _x: i32,
    _y: i32,
    width: i32,
    height: i32,
    _threshold: Option<u8>,
) -> OcrCapture {
    let _ = (width, height);
    OcrCapture::unavailable("OCR 仅支持 Windows 平台")
}

#[cfg(windows)]
pub fn capture_and_recognize(
    x: i32,
    y: i32,
    width: i32,
    height: i32,
    threshold: Option<u8>,
) -> OcrCapture {
    use std::future::IntoFuture;
    use windows::Graphics::Imaging::{BitmapPixelFormat, SoftwareBitmap};
    use windows::Media::Ocr::OcrEngine;
    use windows::Storage::Streams::DataWriter;
    use windows::Win32::Graphics::Gdi::{
        BitBlt, CreateCompatibleBitmap, CreateCompatibleDC, DeleteDC, DeleteObject, GetDC,
        GetDIBits, ReleaseDC, SelectObject, BITMAPINFO, BITMAPINFOHEADER, BI_RGB, DIB_RGB_COLORS,
        SRCCOPY,
    };

    if width <= 0 || height <= 0 || width > 8192 || height > 8192 {
        return OcrCapture::unavailable("截图区域尺寸无效");
    }

    // OCR 引擎初始化失败通常是系统没装中文识别语言包
    let engine = match OcrEngine::TryCreateFromUserProfileLanguages() {
        Ok(e) => e,
        Err(e) => return OcrCapture::unavailable(format!("无法初始化系统 OCR：{e}")),
    };

    unsafe {
        // GetDC(None) 取整个屏幕的设备上下文
        let screen_dc = GetDC(None);
        if screen_dc.is_invalid() {
            return OcrCapture::unavailable("无法获取屏幕设备上下文");
        }
        let mem_dc = CreateCompatibleDC(Some(screen_dc));
        let bitmap = CreateCompatibleBitmap(screen_dc, width, height);
        if mem_dc.is_invalid() || bitmap.is_invalid() {
            if !mem_dc.is_invalid() {
                let _ = DeleteDC(mem_dc);
            }
            let _ = ReleaseDC(None, screen_dc);
            return OcrCapture::unavailable("无法创建截图位图");
        }

        let old = SelectObject(mem_dc, bitmap.into());
        // BitBlt 在 windows 0.62 返回 Result<()>，Err 即失败
        if BitBlt(mem_dc, 0, 0, width, height, Some(screen_dc), x, y, SRCCOPY).is_err() {
            let _ = SelectObject(mem_dc, old);
            let _ = DeleteObject(bitmap.into());
            let _ = DeleteDC(mem_dc);
            let _ = ReleaseDC(None, screen_dc);
            return OcrCapture::unavailable("截屏失败（可能处于全屏独占或锁屏）");
        }

        // 32bpp DIB，自下而上（biHeight 为正）
        let stride = ((width as usize * 4 + 3) / 4) * 4;
        let mut pixels = vec![0u8; stride * height as usize];
        let mut bmi = BITMAPINFO {
            bmiHeader: BITMAPINFOHEADER {
                biSize: std::mem::size_of::<BITMAPINFOHEADER>() as u32,
                biWidth: width,
                biHeight: height,
                biPlanes: 1,
                biBitCount: 32,
                biCompression: BI_RGB.0,
                biSizeImage: 0,
                biXPelsPerMeter: 0,
                biYPelsPerMeter: 0,
                biClrUsed: 0,
                biClrImportant: 0,
            },
            bmiColors: [Default::default()],
        };
        // GetDIBits 要求先从设备上下文中解除位图选择。
        let _ = SelectObject(mem_dc, old);
        let read = GetDIBits(
            mem_dc,
            bitmap,
            0,
            height as u32,
            Some(pixels.as_mut_ptr() as *mut _),
            &mut bmi,
            DIB_RGB_COLORS,
        );

        // 清理 GDI 资源
        let _ = DeleteObject(bitmap.into());
        let _ = DeleteDC(mem_dc);
        let _ = ReleaseDC(None, screen_dc);

        if read == 0 {
            return OcrCapture::unavailable("读取截图像素失败");
        }

        let mut gray = bgra_bottom_up_to_gray(&pixels, width as usize, height as usize, stride);
        // 选人和海克斯卡均是深色底浅色字。抑制背景和卡框对 Windows 行检测的影响。
        if let Some(level) = threshold {
            for pixel in &mut gray {
                *pixel = if *pixel >= level { 0 } else { 255 };
            }
        }

        let (original_width, original_height) = (width, height);
        let (gray, width, height) = if width < 1200 && height <= 600 {
            (
                enlarge_gray(&gray, width as usize, height as usize),
                width * 2,
                height * 2,
            )
        } else {
            (gray, width, height)
        };

        // 把灰度字节装进 WinRT IBuffer
        let writer = match DataWriter::new() {
            Ok(w) => w,
            Err(e) => return OcrCapture::unavailable(format!("创建图像缓冲失败：{e}")),
        };
        if let Err(e) = writer.WriteBytes(&gray) {
            return OcrCapture::unavailable(format!("写入图像缓冲失败：{e}"));
        }
        let buffer = match writer.DetachBuffer() {
            Ok(b) => b,
            Err(e) => return OcrCapture::unavailable(format!("导出图像缓冲失败：{e}")),
        };
        let software_bitmap = match SoftwareBitmap::CreateCopyFromBuffer(
            &buffer,
            BitmapPixelFormat::Gray8,
            width,
            height,
        ) {
            Ok(b) => b,
            Err(e) => return OcrCapture::unavailable(format!("创建灰度位图失败：{e}")),
        };

        // RecognizeAsync 先返回 Result<IAsyncOperation>，拆开后再用 block_on 等待。
        // windows-future 的 IAsyncOperation 实现了 IntoFuture。
        let operation = match engine.RecognizeAsync(&software_bitmap) {
            Ok(op) => op,
            Err(e) => return OcrCapture::unavailable(format!("启动 OCR 失败：{e}")),
        };
        let result = match futures_executor_block_on(operation.into_future()) {
            Ok(r) => r,
            Err(e) => return OcrCapture::unavailable(format!("OCR 识别失败：{e}")),
        };

        // 按 OCR 单词的真实边界定位。Windows 有时将三张卡的同一行合成一行。
        let mut lines = Vec::new();
        if let Ok(list) = result.Lines() {
            for i in 0..list.Size().unwrap_or(0) {
                let Ok(words) = list.GetAt(i).and_then(|l| l.Words()) else {
                    continue;
                };
                let mut parts: Vec<Vec<(String, f64, f64, f64, f64)>> = Vec::new();
                for j in 0..words.Size().unwrap_or(0) {
                    let Ok(word) = words.GetAt(j) else { continue };
                    let (Ok(r), Ok(text)) = (word.BoundingRect(), word.Text()) else {
                        continue;
                    };
                    // 以文字间的空隙分卡，避免把双选卡的英雄名按三等分切断。
                    if parts.last().and_then(|p| p.last()).map_or(true, |last| {
                        r.X as f64 - last.3 > (width as f64 * 0.035).max(r.Height as f64)
                    }) {
                        parts.push(Vec::new());
                    }
                    parts.last_mut().unwrap().push((
                        text.to_string_lossy(),
                        r.X as f64,
                        r.Y as f64,
                        (r.X + r.Width) as f64,
                        (r.Y + r.Height) as f64,
                    ));
                }
                for part in parts.iter().filter(|p| !p.is_empty()) {
                    let mut bounds = (width as f64, height as f64, 0.0_f64, 0.0_f64);
                    let mut text = String::new();
                    for (word, left, top, right, bottom) in part {
                        text.push_str(word);
                        bounds.0 = bounds.0.min(*left);
                        bounds.1 = bounds.1.min(*top);
                        bounds.2 = bounds.2.max(*right);
                        bounds.3 = bounds.3.max(*bottom);
                    }
                    lines.push(OcrLine {
                        text,
                        center_x: (bounds.0 + bounds.2) / (2.0 * width as f64),
                        center_y: (bounds.1 + bounds.3) / (2.0 * height as f64),
                    });
                }
            }
        }
        let text_parts: Vec<_> = lines.iter().map(|line| line.text.clone()).collect();
        OcrCapture {
            available: true,
            text: text_parts.join("\n"),
            lines,
            message: String::new(),
            width: original_width,
            height: original_height,
        }
    }
}

/// 在 Tauri 的 tokio 运行时里阻塞等待 WinRT async。
/// 用一个极小的当前线程 executor，避免为等一次 OCR 引入额外依赖。
#[cfg(windows)]
fn futures_executor_block_on<F: std::future::Future>(future: F) -> F::Output {
    use std::pin::pin;
    use std::sync::Arc;
    use std::task::{Context, Poll, Wake, Waker};

    struct NoopWake;
    impl Wake for NoopWake {
        fn wake(self: Arc<Self>) {}
    }
    let waker = Waker::from(Arc::new(NoopWake));
    let mut cx = Context::from_waker(&waker);
    let mut future = pin!(future);
    loop {
        match future.as_mut().poll(&mut cx) {
            Poll::Ready(v) => return v,
            // WinRT async 通过完成回调唤醒；没有 reactor 时 busy-loop 会让出，
            // 这里 sleep 1ms 避免占满 CPU，等待系统回调推进状态。
            Poll::Pending => std::thread::sleep(std::time::Duration::from_millis(1)),
        }
    }
}

#[cfg(all(test, windows))]
mod tests {
    use super::*;

    #[test]
    fn interpolates_gray_without_crossing_rows() {
        assert_eq!(
            enlarge_gray(&[0, 100, 80, 220], 2, 2),
            vec![0, 50, 100, 100, 40, 100, 160, 160, 80, 150, 220, 220, 80, 150, 220, 220]
        );
    }

    #[test]
    fn gray_conversion_is_brightness_ordered() {
        let w = 2usize;
        let h = 1usize;
        // 像素 0 纯白，像素 1 纯黑；BGRA 自下而上只有一行
        let bgra = vec![255, 255, 255, 255, 0, 0, 0, 255];
        let gray = bgra_bottom_up_to_gray(&bgra, w, h, w * 4);
        assert_eq!(gray.len(), 2);
        assert!(gray[0] > 250, "白像素应接近 255，实际 {}", gray[0]);
        assert!(gray[1] < 5, "黑像素应接近 0，实际 {}", gray[1]);
    }

    #[test]
    fn gray_conversion_flips_rows() {
        // 两行：底行(先出现)是黑，顶行是白；转换后输出第一行应是白
        let bgra = vec![
            0, 0, 0, 255, 0, 0, 0, 255, // 底行
            255, 255, 255, 255, 255, 255, 255, 255, // 顶行
        ];
        let gray = bgra_bottom_up_to_gray(&bgra, 2, 2, 8);
        assert!(gray[0] > 250 && gray[1] > 250, "输出首行应为白色");
        assert!(gray[2] < 5 && gray[3] < 5, "输出次行应为黑色");
    }
}
