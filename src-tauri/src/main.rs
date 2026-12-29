// Prevents additional console window on Windows in release, DO NOT REMOVE!!
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    if !astra_launcher_lib::ensure_elevated() {
        return;
    }
    astra_launcher_lib::run()
}
