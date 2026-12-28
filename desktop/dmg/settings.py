# The window the Mac download opens in, laid out by dmgbuild (see the mac job in release.yml).
# Tauri lays its own .dmg out by scripting Finder, and skips that on CI.
# background.tiff is background.html photographed at 660 x 440, at 1x and 2x. Keep it light: Finder's labels stay black.
# Never set hide_extensions: it marks the app, and its signature stops verifying.
app = defines["app"]
files = [app]
symlinks = {"Applications": "/Applications"}
icon = "src-tauri/icons/icon.icns"
background = "dmg/background.tiff"
window_rect = ((300, 300), (660, 440 + 28))  # 28 is the title bar
default_view = "icon-view"
show_status_bar = show_tab_view = show_toolbar = show_pathbar = show_sidebar = False
icon_size = 128
text_size = 13
arrange_by = None
icon_locations = {"Stash.app": (180, 176), "Applications": (480, 176)}
