use std::path::Path;

/// 逐文件登记依赖。
///
/// 只写 `rerun-if-changed=../dist`（目录）时，cargo 是否递归监听取决于版本与文件系统：
/// 实际遇到过「dist 已重新构建，但 exe 里仍是旧前端」的情况，表现就是改了代码没生效。
/// 这里把 dist 下每个文件都登记一遍，并用文件总数当指纹兜底。
fn watch_dist(dir: &Path, count: &mut usize) {
    let Ok(entries) = std::fs::read_dir(dir) else {
        return;
    };
    for entry in entries.flatten() {
        let path = entry.path();
        if path.is_dir() {
            watch_dist(&path, count);
        } else {
            println!("cargo:rerun-if-changed={}", path.display());
            *count += 1;
        }
    }
}

fn main() {
    // 前端产物变了就必须重跑构建脚本，否则 tauri 会把旧 dist 继续嵌在 exe 里
    println!("cargo:rerun-if-changed=../dist");
    let mut files = 0usize;
    watch_dist(Path::new("../dist"), &mut files);
    // 文件数变化（新增/删除 chunk）时也强制重跑
    println!("cargo:rustc-env=RIFTKIT_DIST_FILES={files}");
    let is_release = std::env::var("PROFILE").as_deref() == Ok("release");
    if is_release {
        let manifest = r#"
<assembly xmlns="urn:schemas-microsoft-com:asm.v1" manifestVersion="1.0">
  <dependency>
    <dependentAssembly>
      <assemblyIdentity
        type="win32"
        name="Microsoft.Windows.Common-Controls"
        version="6.0.0.0"
        processorArchitecture="*"
        publicKeyToken="6595b64144ccf1df"
        language="*"
      />
    </dependentAssembly>
  </dependency>
  <trustInfo xmlns="urn:schemas-microsoft-com:asm.v3">
    <security>
      <requestedPrivileges>
        <requestedExecutionLevel level="requireAdministrator" uiAccess="false" />
      </requestedPrivileges>
    </security>
  </trustInfo>
</assembly>
"#;
        let attrs = tauri_build::Attributes::new()
            .windows_attributes(tauri_build::WindowsAttributes::new().app_manifest(manifest));
        tauri_build::try_build(attrs).expect("failed to run tauri-build");
    } else {
        tauri_build::build()
    }
}
