use gpui::{prelude::*, *};
use serde::Deserialize;
use std::path::PathBuf;

#[derive(Deserialize)]
struct File {
    path: String,
    diff: String,
    note: String,
    #[serde(skip)]
    start: usize,
}
struct Review {
    files: Vec<File>,
    rows: Vec<String>,
    matches: Vec<usize>,
    query: String,
    selected: usize,
    top: usize,
    left: usize,
    focus: FocusHandle,
}
impl Review {
    fn load(focus: FocusHandle) -> Self {
        let path = std::env::args_os()
            .nth(1)
            .map(PathBuf::from)
            .unwrap_or_else(|| {
                std::env::current_exe()
                    .expect("executable path")
                    .with_file_name("data")
                    .join("255.json")
            });
        let data = std::fs::read(&path).unwrap_or_else(|error| {
            eprintln!("{}: {error}", path.display());
            std::process::exit(1);
        });
        let mut files: Vec<File> = serde_json::from_slice(&data).unwrap_or_else(|error| {
            eprintln!("{}: {error}", path.display());
            std::process::exit(1);
        });
        if files.is_empty() {
            eprintln!("{}: no files to review", path.display());
            std::process::exit(1);
        }
        let mut rows = Vec::new();
        for f in &mut files {
            f.start = rows.len();
            rows.push(f.path.clone());
            rows.extend(f.diff.lines().skip(1).map(str::to_owned));
            if !f.note.is_empty() {
                rows.push(format!("> {}", f.note));
            }
        }
        Self {
            matches: (0..files.len()).collect(),
            files,
            rows,
            query: String::new(),
            selected: 0,
            top: 0,
            left: 0,
            focus,
        }
    }
    fn select(&mut self, i: usize) {
        self.selected = i;
        self.top = self.files[i].start.min(self.rows.len().saturating_sub(30));
    }
    fn filter(&mut self) {
        self.left = 0;
        self.matches = (0..self.files.len())
            .filter(|&i| self.files[i].path.contains(&self.query))
            .collect();
    }
    fn key(&mut self, e: &KeyDownEvent, _: &mut Window, cx: &mut Context<Self>) {
        let key = e.keystroke.key.as_str();
        match key {
            "end" => {
                self.query = "file-4999.ts".into();
                self.filter();
                if let Some(&i) = self.matches.first() {
                    self.select(i)
                }
            }
            "pagedown" => self.top = (self.top + 20).min(self.rows.len().saturating_sub(30)),
            "pageup" => self.top = self.top.saturating_sub(20),
            "enter" => {
                if let Some(&i) = self.matches.first() {
                    self.select(i)
                }
            }
            "escape" => {
                self.query.clear();
                self.filter()
            }
            "backspace" => {
                self.query.pop();
                self.filter()
            }
            k if k.len() == 1 && "abcdefghijklmnopqrstuvwxyz0123456789-./".contains(k) => {
                self.query.push_str(k);
                self.filter()
            }
            _ => return,
        }
        cx.notify()
    }
    fn wheel(&mut self, e: &ScrollWheelEvent, _: &mut Window, cx: &mut Context<Self>) {
        let delta = if e.delta.pixel_delta(px(24.)).y > px(0.) {
            -3
        } else {
            3
        };
        if e.position.x < px(320.) {
            self.left = self
                .left
                .saturating_add_signed(delta)
                .min(self.matches.len().saturating_sub(20))
        } else {
            self.top = self
                .top
                .saturating_add_signed(delta)
                .min(self.rows.len().saturating_sub(30))
        }
        cx.notify()
    }
}

fn line(h: f32, bg: u32) -> Div {
    div()
        .flex()
        .items_center()
        .h(px(h))
        .flex_none()
        .bg(rgb(bg))
        .px(px(16.))
}
fn code(row: &str) -> Div {
    let (bg, fg) = match row.as_bytes().first().copied() {
        Some(b'+') => (0xe2f6ec, 0x12664d),
        Some(b'-') => (0xfce9eb, 0xa53645),
        Some(b'>') => (0xfff2cc, 0x805c0b),
        _ => (0xe9edf4, 0x203350),
    };
    let el = line(24., bg).text_color(rgb(fg));
    if row.starts_with(['+', '-']) {
        el.child(div().w(px(28.)).child(row[..1].to_owned()))
            .child(
                div()
                    .w(px(100.))
                    .text_color(rgb(0x7241ac))
                    .child("export const"),
            )
            .child(row[1..].trim_start_matches("export const ").to_owned())
    } else {
        el.child(row.to_owned())
    }
}
impl Render for Review {
    fn render(&mut self, _: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        let marker = if self.selected == 4999 || (self.top / 20) % 2 == 1 {
            0xf29445
        } else {
            0x16b896
        };
        let tree = div()
            .flex()
            .flex_col()
            .w(px(320.))
            .bg(rgb(0xf4f6fa))
            .child(
                line(36., 0xf4f6fa)
                    .text_color(rgb(0x3056a4))
                    .child(format!("Filter files    {}", self.query)),
            )
            .children(self.matches.iter().skip(self.left).take(20).map(|&i| {
                line(
                    36.,
                    if self.selected == i {
                        0xd3efe9
                    } else {
                        0xf4f6fa
                    },
                )
                .id(i)
                .cursor_pointer()
                .child(
                    self.files[i]
                        .path
                        .trim_start_matches("packages/")
                        .to_owned(),
                )
                .on_click(cx.listener(move |this, _, _, cx| {
                    this.select(i);
                    cx.notify()
                }))
            }));
        let diff = div()
            .flex()
            .flex_col()
            .flex_1()
            .child(
                line(36., 0xffffff)
                    .text_color(rgb(0x3056a4))
                    .child(self.files[self.selected].path.clone()),
            )
            .children(self.rows.iter().skip(self.top).take(30).map(|s| code(s)));
        let title = format!(
            "GitHome     /     Orders     /     !7    Add an estimated delivery date       •       {} files",
            self.files.len()
        );
        let header = div()
            .flex()
            .items_center()
            .bg(rgb(0x19263a))
            .text_color(white())
            .gap(px(16.))
            .child(div().w(px(16.)).h(px(44.)).bg(rgb(marker)))
            .child(title);
        div()
            .size_full()
            .flex()
            .flex_col()
            .bg(rgb(0xffffff))
            .text_size(px(14.))
            .text_color(rgb(0x203350))
            .track_focus(&self.focus)
            .on_key_down(cx.listener(Self::key))
            .on_scroll_wheel(cx.listener(Self::wheel))
            .child(header)
            .child(div().flex().flex_1().child(tree).child(diff))
    }
}
fn main() {
    Application::new().run(|cx| {
        cx.on_window_closed(|cx| cx.quit()).detach();
        cx.open_window(
            WindowOptions {
                window_bounds: Some(WindowBounds::Windowed(Bounds::new(
                    point(px(0.), px(0.)),
                    size(px(1280.), px(800.)),
                ))),
                titlebar: Some(TitlebarOptions {
                    title: Some("GitHome GPUI".into()),
                    ..Default::default()
                }),
                ..Default::default()
            },
            |win, cx| {
                cx.new(|cx| {
                    let focus = cx.focus_handle();
                    win.focus(&focus);
                    Review::load(focus)
                })
            },
        )
        .unwrap();
        cx.activate(true);
    });
}
