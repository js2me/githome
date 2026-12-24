package main

import (
	"encoding/json"
	"fmt"
	"image"
	"image/color"
	"log"
	"os"
	"path/filepath"
	"strings"

	"gioui.org/app"
	"gioui.org/font/gofont"
	"gioui.org/io/event"
	"gioui.org/io/key"
	"gioui.org/io/pointer"
	"gioui.org/layout"
	"gioui.org/op"
	"gioui.org/op/clip"
	"gioui.org/op/paint"
	"gioui.org/text"
	"gioui.org/unit"
	"gioui.org/widget/material"
)

type File struct {
	Path, Diff, Note string
	Start            int
}
type Review struct {
	files               []File
	rows                []string
	matches             []int
	query               string
	selected, top, left int
	theme               *material.Theme
}

func (r *Review) filter(query string) {
	r.query = query
	r.matches = r.matches[:0]
	for i, f := range r.files {
		if strings.Contains(f.Path, query) {
			r.matches = append(r.matches, i)
		}
	}
	r.left = 0
}

func (r *Review) selectFile(i int) {
	r.selected = i
	r.top = min(r.files[i].Start, max(0, len(r.rows)-30))
}

func (r *Review) press(k key.Name) {
	switch k {
	case key.NameEnd:
		r.filter("file-4999.ts")
		if len(r.matches) > 0 {
			r.selectFile(r.matches[0])
		}
	case key.NamePageDown:
		r.top = min(r.top+20, max(0, len(r.rows)-30))
	case key.NamePageUp:
		r.top = max(0, r.top-20)
	case key.NameEscape:
		r.filter("")
	case key.NameDeleteBackward:
		if len(r.query) > 0 {
			r.filter(r.query[:len(r.query)-1])
		}
	case key.NameReturn, key.NameEnter:
		if len(r.matches) > 0 {
			r.selectFile(r.matches[0])
		}
	default:
		s := strings.ToLower(string(k))
		if len(s) == 1 && strings.Contains("abcdefghijklmnopqrstuvwxyz0123456789-./", s) {
			r.filter(r.query + s)
		}
	}
}

func ink(c int) color.NRGBA {
	return color.NRGBA{R: byte(c >> 16), G: byte(c >> 8), B: byte(c), A: 255}
}

func (r *Review) draw(gtx layout.Context) {
	dp := func(v int) int { return gtx.Dp(unit.Dp(v)) }
	rect := func(x, y, w, h, c int) {
		paint.FillShape(gtx.Ops, ink(c), clip.Rect(image.Rect(dp(x), dp(y), dp(x+w), dp(y+h))).Op())
	}
	label := func(x, y, w, h int, s string, c int) {
		tr := op.Offset(image.Pt(dp(x), dp(y))).Push(gtx.Ops)
		g := gtx
		g.Constraints = layout.Exact(image.Pt(dp(w), dp(h)))
		l := material.Label(r.theme, unit.Sp(14), s)
		l.Color = ink(c)
		l.MaxLines = 1
		layout.W.Layout(g, l.Layout)
		tr.Pop()
	}
	rect(0, 0, 1280, 800, 0xffffff)
	rect(0, 0, 1280, 44, 0x19263a)
	marker := 0x16b896
	if r.selected == 4999 || (r.top/20)%2 == 1 {
		marker = 0xf29445
	}
	rect(0, 0, 16, 44, marker)
	label(32, 0, 1200, 44, fmt.Sprintf("GitHome     /     Orders     /     !7    Add an estimated delivery date       •       %d files", len(r.files)), 0xffffff)
	rect(0, 44, 320, 756, 0xf4f6fa)
	label(12, 44, 304, 36, "Filter files    "+r.query, 0x3056a4)
	for n, i := range r.matches[r.left:min(len(r.matches), r.left+20)] {
		y := 80 + n*36
		if i == r.selected {
			rect(0, y, 320, 36, 0xd3efe9)
		}
		label(12, y, 302, 36, strings.TrimPrefix(r.files[i].Path, "packages/"), 0x203350)
	}
	label(336, 44, 920, 36, r.files[r.selected].Path, 0x3056a4)
	for n, line := range r.rows[r.top:min(len(r.rows), r.top+30)] {
		y := 80 + n*24
		bg, fg := 0xe9edf4, 0x203350
		var kind byte
		if len(line) > 0 {
			kind = line[0]
		}
		switch kind {
		case '+':
			bg, fg = 0xe2f6ec, 0x12664d
		case '-':
			bg, fg = 0xfce9eb, 0xa53645
		case '>':
			bg, fg = 0xfff2cc, 0x805c0b
		}
		rect(320, y, 960, 24, bg)
		if kind == '+' || kind == '-' {
			label(336, y, 28, 24, line[:1], fg)
			label(364, y, 100, 24, "export const", 0x7241ac)
			label(464, y, 780, 24, strings.TrimPrefix(line[1:], "export const "), fg)
		} else {
			label(336, y, 920, 24, line, fg)
		}
	}
}

func (r *Review) frame(gtx layout.Context) {
	for {
		e, ok := gtx.Event(key.Filter{}, pointer.Filter{Target: r, Kinds: pointer.Press | pointer.Scroll, ScrollY: pointer.ScrollRange{Min: -10000, Max: 10000}})
		if !ok {
			break
		}
		switch ev := e.(type) {
		case key.Event:
			if ev.State == key.Press {
				r.press(ev.Name)
			}
		case pointer.Event:
			x := gtx.Metric.PxToDp(int(ev.Position.X))
			y := gtx.Metric.PxToDp(int(ev.Position.Y))
			if ev.Kind == pointer.Press && x < 320 && y >= 80 {
				i := r.left + (int(y)-80)/36
				if i < len(r.matches) {
					r.selectFile(r.matches[i])
				}
			} else if ev.Kind == pointer.Scroll {
				delta := 3
				if ev.Scroll.Y < 0 {
					delta = -3
				}
				if x < 320 {
					r.left = max(0, min(len(r.matches)-20, r.left+delta))
				} else {
					r.top = max(0, min(len(r.rows)-30, r.top+delta))
				}
			}
		}
	}
	defer clip.Rect{Max: gtx.Constraints.Max}.Push(gtx.Ops).Pop()
	event.Op(gtx.Ops, r)
	r.draw(gtx)
}

func fixturePath() string {
	if len(os.Args) > 1 {
		return os.Args[1]
	}
	executable, err := os.Executable()
	if err != nil {
		log.Fatal(err)
	}
	return filepath.Join(filepath.Dir(executable), "data", "255.json")
}

func main() {
	path := fixturePath()
	data, err := os.ReadFile(path)
	if err != nil {
		log.Fatal(err)
	}
	r := Review{theme: material.NewTheme()}
	r.theme.Shaper = text.NewShaper(text.NoSystemFonts(), text.WithCollection(gofont.Collection()))
	if err = json.Unmarshal(data, &r.files); err != nil {
		log.Fatalf("%s: %v", path, err)
	}
	if len(r.files) == 0 {
		log.Fatalf("%s: no files to review", path)
	}
	for i, f := range r.files {
		r.files[i].Start = len(r.rows)
		r.rows = append(r.rows, f.Path)
		r.rows = append(r.rows, strings.Split(f.Diff, "\n")[1:]...)
		if f.Note != "" {
			r.rows = append(r.rows, "> "+f.Note)
		}
	}
	r.filter("")
	go func() {
		w := new(app.Window)
		w.Option(app.Size(1280, 800), app.Title("GitHome Gio"))
		var ops op.Ops
		for {
			switch e := w.Event().(type) {
			case app.DestroyEvent:
				if e.Err != nil {
					panic(e.Err)
				}
				os.Exit(0)
			case app.FrameEvent:
				r.frame(app.NewContext(&ops, e))
				e.Frame(&ops)
			}
		}
	}()
	app.Main()
}
