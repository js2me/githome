package main

import (
	"embed"
	"fmt"
	"io/fs"
	"log"
	"net/http"
	"os"
	"strconv"

	"github.com/wailsapp/wails/v2"
	"github.com/wailsapp/wails/v2/pkg/options"
	"github.com/wailsapp/wails/v2/pkg/options/assetserver"
)

//go:embed all:dist
var bundle embed.FS

func main() {
	assets, err := fs.Sub(bundle, "dist")
	if err != nil {
		log.Fatal(err)
	}
	server := &assetserver.Options{Assets: assets}
	// The benchmark and development server serve the UI and mock API on one origin.
	if raw := os.Getenv("GITHOME_DEMO_PORT"); raw != "" {
		port, err := strconv.ParseUint(raw, 10, 16)
		if err != nil || port == 0 {
			log.Fatal("Invalid demo port")
		}
		server.Middleware = func(next http.Handler) http.Handler {
			return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				if r.URL.Path != "/" && r.URL.Path != "/index.html" {
					next.ServeHTTP(w, r)
					return
				}
				w.Header().Set("Content-Type", "text/html")
				fmt.Fprintf(w, `<html><head></head><body><script>location.replace("http://127.0.0.1:%d/")</script></body></html>`, port)
			})
		}
	}
	err = wails.Run(&options.App{Title: "GitHome • Wails", Width: 1280, Height: 800, AssetServer: server})
	if err != nil {
		log.Fatal(err)
	}
}
