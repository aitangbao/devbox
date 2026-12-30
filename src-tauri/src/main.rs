use std::{fs::OpenOptions, io::Write, time::SystemTime};
use tauri::Manager;
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};

/// 只接收本地生成的 PNG，使用新文件写入下载目录，避免覆盖同名文件。
#[tauri::command]
fn save_qr(app: tauri::AppHandle, bytes: Vec<u8>) -> Result<String, String> {
    if bytes.len() > 2_000_000 || !bytes.starts_with(b"\x89PNG\r\n\x1a\n") {
        return Err("无效的 PNG 图片".into());
    }
    write_download(&app,&bytes,"png")
}

/// 仅向下载目录写入新文件，扩展名不允许携带路径。
#[tauri::command]
fn save_file(app: tauri::AppHandle, request: tauri::ipc::Request<'_>) -> Result<String,String> {
    let tauri::ipc::InvokeBody::Raw(bytes) = request.body() else {
        return Err("文件格式无效".into());
    };
    let ext = request.headers().get("x-extension").and_then(|s|s.to_str().ok()).unwrap_or("bin");
    if ext.is_empty() || ext.len()>12 || !ext.bytes().all(|c|c.is_ascii_alphanumeric()) || bytes.len()>20*1024*1024 {
        return Err("文件过大或扩展名无效".into());
    }
    write_download(&app, bytes, ext)
}

fn write_download(app: &tauri::AppHandle,bytes:&[u8],ext:&str)->Result<String,String>{
    let folder = app.path().download_dir().map_err(|_| "无法定位下载目录")?;
    let stamp = SystemTime::now().duration_since(SystemTime::UNIX_EPOCH)
        .map_err(|_| "系统时间无效")?.as_millis();
    let name = format!("DevBox-{stamp}.{ext}");
    let path = folder.join(&name);
    let mut file = OpenOptions::new().write(true).create_new(true).open(&path)
        .map_err(|_| "无法创建文件，请检查下载目录权限")?;
    if file.write_all(&bytes).is_err() {
        let _ = std::fs::remove_file(path);
        return Err("文件保存失败".into());
    }
    Ok(name)
}

/// 在 macOS 原生目录选择框确认后导出 ZIP，取消时返回空结果。
#[tauri::command]
async fn export_zip(bytes: Vec<u8>) -> Result<Option<String>,String> {
    if bytes.len()>20*1024*1024 || !bytes.starts_with(b"PK") {
        return Err("ZIP 文件无效或过大".into());
    }
    tauri::async_runtime::spawn_blocking(move || {
        let result=std::process::Command::new("/usr/bin/osascript")
            .args(["-e",r#"try
return POSIX path of (choose folder with prompt "选择 SQL 代码 ZIP 的导出目录")
on error number -128
return ""
end try"#]).output().map_err(|_|"无法打开目录选择框".to_string())?;
        if !result.status.success(){return Err("目录选择失败".into());}
        let folder=String::from_utf8(result.stdout).map_err(|_|"目录路径无效".to_string())?;
        let folder=folder.trim_end_matches('\n');
        if folder.is_empty(){return Ok(None);}
        let stamp=SystemTime::now().duration_since(SystemTime::UNIX_EPOCH).map_err(|_|"系统时间无效".to_string())?.as_millis();
        let path=std::path::Path::new(folder).join(format!("DevBox-{stamp}.zip"));
        let mut file=OpenOptions::new().write(true).create_new(true).open(&path).map_err(|_|"无法写入所选目录".to_string())?;
        if file.write_all(&bytes).is_err(){
            let _=std::fs::remove_file(&path);
            return Err("ZIP 保存失败".into());
        }
        Ok(Some(path.to_string_lossy().into_owned()))
    }).await.map_err(|_|"导出任务失败".to_string())?
}

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![save_qr, save_file, export_zip])
        .plugin(tauri_plugin_global_shortcut::Builder::new()
            .with_handler(|app, _, event| {
                if event.state() == ShortcutState::Pressed {
                    if let Some(window) = app.get_webview_window("main") {
                        if let Err(err) = window.unminimize().and_then(|_| window.show()).and_then(|_| window.set_focus()) {
                            eprintln!("唤起窗口失败：{err}");
                        }
                    }
                }
            }).build())
        .setup(|app| {
            // 快捷键被其他应用占用时，仍允许用户通过 Dock 打开工具箱。
            if let Err(err) = app.global_shortcut().register("Alt+Space") {
                eprintln!("快捷键注册失败：{err}");
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("无法启动 DevBox");
}
