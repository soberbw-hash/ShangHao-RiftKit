//! 截屏保存 BMP，用于验证界面。用法：cargo run --example grab_screen -- out.bmp
//! 只读屏幕像素，不读内存。

#[cfg(windows)]
fn main() {
    use std::io::Write;
    use windows::Win32::Graphics::Gdi::{
        BitBlt, CreateCompatibleBitmap, CreateCompatibleDC, DeleteDC, DeleteObject, GetDC,
        GetDIBits, ReleaseDC, SelectObject, BITMAPINFO, BITMAPINFOHEADER, BI_RGB, DIB_RGB_COLORS,
        SRCCOPY,
    };

    let args: Vec<String> = std::env::args().collect();
    let out = args.get(1).cloned().unwrap_or_else(|| "screen.bmp".into());
    // 可选：grab_screen out.bmp x y w h scale
    let region: Option<(i32, i32, i32, i32)> = if args.len() >= 6 {
        Some((
            args[2].parse().unwrap_or(0),
            args[3].parse().unwrap_or(0),
            args[4].parse().unwrap_or(0),
            args[5].parse().unwrap_or(0),
        ))
    } else {
        None
    };
    let scale: usize = args.get(6).and_then(|s| s.parse().ok()).unwrap_or(1).max(1);

    unsafe {
        let screen = GetDC(None);
        use windows::Win32::Graphics::Gdi::{GetDeviceCaps, GET_DEVICE_CAPS_INDEX};
        let full_w = GetDeviceCaps(Some(screen), GET_DEVICE_CAPS_INDEX(8)); // HORZRES
        let full_h = GetDeviceCaps(Some(screen), GET_DEVICE_CAPS_INDEX(10)); // VERTRES
        println!("screen {full_w}x{full_h}");
        let (ox, oy, w, h) = match region {
            Some((x, y, rw, rh)) => (x, y, rw, rh),
            None => (0, 0, full_w, full_h),
        };
        let mem = CreateCompatibleDC(Some(screen));
        let bmp = CreateCompatibleBitmap(screen, w, h);
        let old = SelectObject(mem, bmp.into());
        let _ = BitBlt(mem, 0, 0, w, h, Some(screen), ox, oy, SRCCOPY);

        let stride = ((w as usize * 4 + 3) / 4) * 4;
        let mut pixels = vec![0u8; stride * h as usize];
        let mut bmi = BITMAPINFO {
            bmiHeader: BITMAPINFOHEADER {
                biSize: std::mem::size_of::<BITMAPINFOHEADER>() as u32,
                biWidth: w,
                biHeight: h,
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
        let read = GetDIBits(
            mem,
            bmp,
            0,
            h as u32,
            Some(pixels.as_mut_ptr() as *mut _),
            &mut bmi,
            DIB_RGB_COLORS,
        );
        let _ = SelectObject(mem, old);
        let _ = DeleteObject(bmp.into());
        let _ = DeleteDC(mem);
        let _ = ReleaseDC(None, screen);

        if read == 0 {
            eprintln!("GetDIBits failed");
            return;
        }

        // 输出尺寸按 scale 缩小（最近邻采样），便于快速查看
        let ow = (w as usize / scale).max(1);
        let oh = (h as usize / scale).max(1);

        // 写 24bpp BMP（自下而上的行序正好与 GDI 一致）
        let file = std::fs::File::create(&out).expect("create bmp");
        let mut f = std::io::BufWriter::new(file);
        let row_size = ((ow * 3 + 3) / 4) * 4;
        let pixel_bytes = row_size * oh;
        let file_size = 54 + pixel_bytes;
        let mut header = Vec::with_capacity(54);
        header.extend_from_slice(b"BM");
        header.extend_from_slice(&(file_size as u32).to_le_bytes());
        header.extend_from_slice(&[0, 0, 0, 0]);
        header.extend_from_slice(&54u32.to_le_bytes());
        header.extend_from_slice(&40u32.to_le_bytes());
        header.extend_from_slice(&(ow as i32).to_le_bytes());
        header.extend_from_slice(&(oh as i32).to_le_bytes());
        header.extend_from_slice(&1u16.to_le_bytes());
        header.extend_from_slice(&24u16.to_le_bytes());
        header.extend_from_slice(&0u32.to_le_bytes());
        header.extend_from_slice(&(pixel_bytes as u32).to_le_bytes());
        header.extend_from_slice(&[0u8; 16]);
        f.write_all(&header).unwrap();

        let mut row = vec![0u8; row_size];
        for y in 0..oh {
            let src_y = (y * scale).min(h as usize - 1);
            let src = src_y * stride;
            for x in 0..ow {
                let sx = (x * scale).min(w as usize - 1);
                let i = src + sx * 4;
                row[x * 3] = pixels[i];
                row[x * 3 + 1] = pixels[i + 1];
                row[x * 3 + 2] = pixels[i + 2];
            }
            f.write_all(&row).unwrap();
        }
        println!("saved {out} ({ow}x{oh})");
    }
}

#[cfg(not(windows))]
fn main() {
    eprintln!("windows only");
}
