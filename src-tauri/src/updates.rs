const RELEASES: &str = "https://github.com/rafaeldb22/Xenon/releases";

fn stable_version(tag: &str) -> Result<&str, &'static str> {
    let version = tag.strip_prefix('v').ok_or("Versión de GitHub no válida.")?;
    let parts: Vec<_> = version.split('.').collect();
    if parts.len() != 3 || parts.iter().any(|part| {
        part.is_empty() || part.len() > 7 || !part.bytes().all(|byte| byte.is_ascii_digit())
            || (part.len() > 1 && part.starts_with('0'))
    }) {
        return Err("Versión de GitHub no válida.");
    }
    Ok(version)
}

#[cfg(target_os = "windows")]
fn updater_key() -> Option<&'static str> {
    option_env!("XENON_UPDATER_PUBLIC_KEY").map(str::trim).filter(|key| !key.is_empty())
}

#[tauri::command]
pub fn signed_update_configured() -> bool {
    #[cfg(target_os = "windows")]
    { updater_key().is_some() }
    #[cfg(not(target_os = "windows"))]
    { false }
}

#[tauri::command]
pub fn open_xenon_release(tag: String, download: bool) -> Result<(), &'static str> {
    stable_version(&tag)?;
    let url = if download {
        format!("{RELEASES}/download/{tag}/Xenon.exe")
    } else {
        format!("{RELEASES}/tag/{tag}")
    };
    tauri_plugin_opener::open_url(url, None::<&str>)
        .map_err(|_| "No se pudo abrir la versión de GitHub.")
}

#[tauri::command]
pub async fn install_signed_update(app: tauri::AppHandle, tag: String) -> Result<(), &'static str> {
    #[cfg(target_os = "windows")]
    {
        use tauri_plugin_updater::UpdaterExt;

        let version = stable_version(&tag)?;
        let key = updater_key().ok_or("Esta edición no tiene configurada la instalación de actualizaciones.")?;
        let endpoint = format!("{RELEASES}/download/{tag}/latest.json")
            .parse().map_err(|_| "Dirección de actualización no válida.")?;
        let updater = app.updater_builder()
            .pubkey(key)
            .endpoints(vec![endpoint]).map_err(|_| "Dirección de actualización no válida.")?
            .timeout(std::time::Duration::from_secs(120))
            .build().map_err(|_| "No se pudo iniciar el actualizador.")?;
        let mut update = updater.check().await
            .map_err(|_| "No se pudo leer el manifiesto de actualización.")?
            .filter(|update| update.version == version)
            .ok_or("La versión del instalador no coincide con la versión elegida.")?;
        let asset_path = format!("/rafaeldb22/Xenon/releases/download/{tag}/");
        if update.download_url.scheme() != "https"
            || update.download_url.host_str() != Some("github.com")
            || !update.download_url.path().starts_with(&asset_path)
        {
            return Err("El instalador debe pertenecer a la versión oficial de GitHub.");
        }
        update.timeout = Some(std::time::Duration::from_secs(300));
        update.download_and_install(|_, _| {}, || {}).await
            .map_err(|_| "No se pudo descargar o instalar la actualización firmada.")
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = (app, tag);
        Err("La instalación de actualizaciones solo está disponible en Windows.")
    }
}
