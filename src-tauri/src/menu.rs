use crate::i18n::Locale;
use tauri::AppHandle;

#[cfg(target_os = "macos")]
pub fn localize(app: &AppHandle, locale: &Locale) -> tauri::Result<()> {
    use tauri::menu::{AboutMetadata, HELP_SUBMENU_ID, Menu, PredefinedMenuItem as Item, Submenu, WINDOW_SUBMENU_ID};

    // Keep Tauri's predefined macOS roles, shortcuts and submenu IDs.
    let label = |key| Some(locale.text(key));
    let about = AboutMetadata {
        name: Some("xSuobser".into()),
        version: Some(app.package_info().version.to_string()),
        ..Default::default()
    };
    let application = Submenu::with_items(app, "xSuobser", true, &[
        &Item::about(app, label("menu.about"), Some(about))?,
        &Item::separator(app)?,
        &Item::services(app, label("menu.services"))?,
        &Item::separator(app)?,
        &Item::hide(app, label("menu.hide"))?,
        &Item::hide_others(app, label("menu.hideOthers"))?,
        &Item::separator(app)?,
        &Item::quit(app, label("menu.quit"))?,
    ])?;
    let file = Submenu::with_items(app, locale.text("menu.file"), true, &[
        &Item::close_window(app, label("menu.close"))?,
    ])?;
    let edit = Submenu::with_items(app, locale.text("menu.edit"), true, &[
        &Item::undo(app, label("menu.undo"))?,
        &Item::redo(app, label("menu.redo"))?,
        &Item::separator(app)?,
        &Item::cut(app, label("menu.cut"))?,
        &Item::copy(app, label("menu.copy"))?,
        &Item::paste(app, label("menu.paste"))?,
        &Item::select_all(app, label("menu.selectAll"))?,
    ])?;
    let view = Submenu::with_items(app, locale.text("menu.view"), true, &[
        &Item::fullscreen(app, label("menu.fullscreen"))?,
    ])?;
    let window = Submenu::with_id_and_items(app, WINDOW_SUBMENU_ID, locale.text("menu.window"), true, &[
        &Item::minimize(app, label("menu.minimize"))?,
        &Item::maximize(app, label("menu.zoom"))?,
        &Item::separator(app)?,
        &Item::close_window(app, label("menu.close"))?,
    ])?;
    let help = Submenu::with_id_and_items(app, HELP_SUBMENU_ID, locale.text("menu.help"), true, &[])?;
    let menu = Menu::with_items(app, &[&application, &file, &edit, &view, &window, &help])?;
    app.set_menu(menu)?;
    Ok(())
}

#[cfg(not(target_os = "macos"))]
pub fn localize(_: &AppHandle, _: &Locale) -> tauri::Result<()> {
    Ok(())
}
