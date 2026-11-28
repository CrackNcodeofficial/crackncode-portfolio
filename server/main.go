package main

import (
	"crypto/sha256"
	"embed"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	"io/fs"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"time"
)

//go:embed seed.json
var seedJSON []byte

//go:embed admin
var adminFS embed.FS

type App struct {
	store    *Store
	siteDir  string
	upDir    string
	loginLim *limiter
	inqLim   *limiter
	mu       sync.Mutex
	cacheJS  []byte
	cacheTag string
	notify   *notifier
}

func env(k, d string) string {
	if v := os.Getenv(k); v != "" {
		return v
	}
	return d
}

func main() {
	dataDir := env("DATA_DIR", "data")
	os.MkdirAll(filepath.Join(dataDir, "uploads"), 0o755)
	store, err := openStore(filepath.Join(dataDir, "site.db"))
	if err != nil {
		log.Fatal(err)
	}
	if empty, err := store.empty(); err != nil {
		log.Fatal(err)
	} else if empty {
		if err := store.seed(seedJSON); err != nil {
			log.Fatal(err)
		}
		log.Println("seeded content")
	}
	if err := store.seedMissing(seedJSON); err != nil {
		log.Fatal(err)
	}
	if err := store.ensureAdmin(env("ADMIN_USER", "admin"), os.Getenv("ADMIN_PASSWORD")); err != nil {
		log.Fatal(err)
	}
	app := &App{store: store, siteDir: env("SITE_DIR", "../dist"), upDir: filepath.Join(dataDir, "uploads"), loginLim: newLimiter(8, 15*time.Minute), inqLim: newLimiter(5, time.Hour), notify: newNotifier()}
	addr := env("ADDR", "127.0.0.1:8781")
	log.Println("listening on", addr)
	srv := &http.Server{Addr: addr, Handler: app.routes(), ReadHeaderTimeout: 10 * time.Second, ReadTimeout: 30 * time.Second, WriteTimeout: 60 * time.Second}
	log.Fatal(srv.ListenAndServe())
}

func (a *App) routes() http.Handler {
	m := http.NewServeMux()
	m.HandleFunc("GET /content.js", a.contentJS)
	m.HandleFunc("GET /api/content", a.contentJSON)
	m.HandleFunc("POST /api/inquiries", a.postInquiry)
	m.HandleFunc("GET /healthz", func(w http.ResponseWriter, r *http.Request) { w.Write([]byte("ok")) })

	m.HandleFunc("POST /admin/api/login", a.login)
	m.HandleFunc("POST /admin/api/logout", a.logout)
	m.HandleFunc("GET /admin/api/me", a.auth(a.me))
	m.HandleFunc("GET /admin/api/content", a.auth(a.adminContent))
	m.HandleFunc("PUT /admin/api/company", a.auth(a.putCompany))
	m.HandleFunc("POST /admin/api/c/{col}", a.auth(a.createDoc))
	m.HandleFunc("PUT /admin/api/c/{col}/{id}", a.auth(a.updateDoc))
	m.HandleFunc("DELETE /admin/api/c/{col}/{id}", a.auth(a.deleteDoc))
	m.HandleFunc("POST /admin/api/c/{col}/order", a.auth(a.orderDocs))
	m.HandleFunc("POST /admin/api/upload", a.auth(a.upload))
	m.HandleFunc("GET /admin/api/revisions", a.auth(a.listRevisions))
	m.HandleFunc("POST /admin/api/revisions/{id}/restore", a.auth(a.restoreRevision))
	m.HandleFunc("GET /admin/api/inquiries", a.auth(a.listInquiries))
	m.HandleFunc("PUT /admin/api/inquiries/{id}", a.auth(a.updateInquiry))
	m.HandleFunc("POST /admin/api/password", a.auth(a.changePassword))
	m.HandleFunc("GET /admin/api/export", a.auth(a.export))
	m.HandleFunc("POST /admin/api/import", a.auth(a.importAll))

	adminSub, _ := fs.Sub(adminFS, "admin")
	adminFiles := http.FileServer(http.FS(adminSub))
	m.Handle("GET /admin/", http.StripPrefix("/admin", noStore(adminFiles)))
	m.HandleFunc("GET /admin", func(w http.ResponseWriter, r *http.Request) {
		http.Redirect(w, r, "/admin/", http.StatusMovedPermanently)
	})
	m.Handle("GET /uploads/", http.StripPrefix("/uploads", cacheFor(http.FileServer(noDirs(http.Dir(a.upDir))), 86400)))
	m.HandleFunc("GET /", a.static)
	return securityHeaders(m)
}

func securityHeaders(h http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("Referrer-Policy", "strict-origin-when-cross-origin")
		w.Header().Set("X-Frame-Options", "SAMEORIGIN")
		if strings.HasPrefix(r.URL.Path, "/admin") {
			w.Header().Set("Content-Security-Policy", "default-src 'self'; img-src 'self' data: https:; style-src 'self'; script-src 'self'; frame-ancestors 'none'")
		}
		h.ServeHTTP(w, r)
	})
}

func noStore(h http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-store")
		h.ServeHTTP(w, r)
	})
}

func cacheFor(h http.Handler, secs int) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "public, max-age="+strconv.Itoa(secs))
		h.ServeHTTP(w, r)
	})
}

type noDirFS struct{ http.FileSystem }

func noDirs(f http.FileSystem) http.FileSystem { return noDirFS{f} }

func (n noDirFS) Open(name string) (http.File, error) {
	f, err := n.FileSystem.Open(name)
	if err != nil {
		return nil, err
	}
	if st, _ := f.Stat(); st != nil && st.IsDir() {
		f.Close()
		return nil, os.ErrNotExist
	}
	return f, nil
}

func (a *App) static(w http.ResponseWriter, r *http.Request) {
	p := filepath.Clean("/" + r.URL.Path)
	full := filepath.Join(a.siteDir, filepath.FromSlash(p))
	st, err := os.Stat(full)
	if err == nil && st.IsDir() {
		if !strings.HasSuffix(r.URL.Path, "/") {
			http.Redirect(w, r, p+"/", http.StatusMovedPermanently)
			return
		}
		full = filepath.Join(full, "index.html")
		st, err = os.Stat(full)
	}
	if err != nil {
		if nf, e := os.ReadFile(filepath.Join(a.siteDir, "404.html")); e == nil {
			w.Header().Set("Content-Type", "text/html; charset=utf-8")
			w.WriteHeader(http.StatusNotFound)
			w.Write(nf)
			return
		}
		http.Error(w, "Not found", http.StatusNotFound)
		return
	}
	if strings.HasSuffix(full, ".html") || strings.HasSuffix(full, ".js") || strings.HasSuffix(full, ".css") {
		w.Header().Set("Cache-Control", "no-cache")
	} else {
		w.Header().Set("Cache-Control", "public, max-age=604800")
	}
	http.ServeFile(w, r, full)
}

func writeJSON(w http.ResponseWriter, code int, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(code)
	json.NewEncoder(w).Encode(v)
}

func fail(w http.ResponseWriter, code int, msg string) {
	writeJSON(w, code, map[string]string{"error": msg})
}

func (a *App) invalidate() {
	a.mu.Lock()
	a.cacheJS = nil
	a.mu.Unlock()
}

func (a *App) publicJS() ([]byte, string, error) {
	a.mu.Lock()
	defer a.mu.Unlock()
	if a.cacheJS != nil {
		return a.cacheJS, a.cacheTag, nil
	}
	c, err := a.store.content(true)
	if err != nil {
		return nil, "", err
	}
	b, _ := json.Marshal(c)
	js := append([]byte("window.ccContent="), b...)
	js = append(js, ';', '\n')
	sum := sha256.Sum256(js)
	a.cacheJS, a.cacheTag = js, `"`+hex.EncodeToString(sum[:8])+`"`
	return a.cacheJS, a.cacheTag, nil
}

func (a *App) contentJS(w http.ResponseWriter, r *http.Request) {
	js, tag, err := a.publicJS()
	if err != nil {
		fail(w, 500, "content unavailable")
		return
	}
	w.Header().Set("ETag", tag)
	w.Header().Set("Cache-Control", "no-cache")
	if r.Header.Get("If-None-Match") == tag {
		w.WriteHeader(http.StatusNotModified)
		return
	}
	w.Header().Set("Content-Type", "text/javascript; charset=utf-8")
	w.Write(js)
}

func (a *App) contentJSON(w http.ResponseWriter, r *http.Request) {
	c, err := a.store.content(true)
	if err != nil {
		fail(w, 500, "content unavailable")
		return
	}
	writeJSON(w, 200, c)
}

func clip(s string, n int) string {
	s = strings.TrimSpace(s)
	if len([]rune(s)) > n {
		return string([]rune(s)[:n])
	}
	return s
}

func (a *App) postInquiry(w http.ResponseWriter, r *http.Request) {
	if !a.inqLim.allow(clientIP(r)) {
		fail(w, 429, "Too many messages. Please try again later or message us on WhatsApp.")
		return
	}
	var body struct {
		Inquiry
		Website string `json:"website"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 16<<10)).Decode(&body); err != nil {
		fail(w, 400, "Invalid request")
		return
	}
	if body.Website != "" {
		writeJSON(w, 201, map[string]any{"ok": true})
		return
	}
	q := body.Inquiry
	q.Name, q.Contact, q.Topic, q.Message, q.Source = clip(q.Name, 120), clip(q.Contact, 120), clip(q.Topic, 120), clip(q.Message, 4000), clip(q.Source, 120)
	if q.Name == "" || q.Contact == "" || q.Message == "" {
		fail(w, 400, "Name, phone or email, and a message are required.")
		return
	}
	id, err := a.store.addInquiry(q)
	if err != nil {
		fail(w, 500, "Could not save your message")
		return
	}
	a.notify.inquiry(q)
	writeJSON(w, 201, map[string]any{"ok": true, "id": id})
}

func (a *App) auth(next func(http.ResponseWriter, *http.Request, string)) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		c, err := r.Cookie(sessionCookie)
		user := ""
		if err == nil {
			user = a.store.sessionUser(c.Value)
		}
		if user == "" {
			fail(w, 401, "Please sign in")
			return
		}
		if r.Method != http.MethodGet && !sameOrigin(r) {
			fail(w, 403, "Cross-site request blocked")
			return
		}
		next(w, r, user)
	}
}

func secure(r *http.Request) bool {
	return r.TLS != nil || r.Header.Get("X-Forwarded-Proto") == "https"
}

func (a *App) login(w http.ResponseWriter, r *http.Request) {
	if !sameOrigin(r) {
		fail(w, 403, "Cross-site request blocked")
		return
	}
	if !a.loginLim.allow(clientIP(r)) {
		fail(w, 429, "Too many attempts. Wait 15 minutes.")
		return
	}
	var b struct{ Username, Password string }
	if err := json.NewDecoder(io.LimitReader(r.Body, 4096)).Decode(&b); err != nil {
		fail(w, 400, "Invalid request")
		return
	}
	if !a.store.checkPassword(b.Username, b.Password) {
		fail(w, 401, "Wrong username or password")
		return
	}
	token, err := a.store.newSession(b.Username)
	if err != nil {
		fail(w, 500, "Could not sign in")
		return
	}
	http.SetCookie(w, &http.Cookie{Name: sessionCookie, Value: token, Path: "/admin", HttpOnly: true, Secure: secure(r), SameSite: http.SameSiteStrictMode, MaxAge: int(sessionTTL.Seconds())})
	writeJSON(w, 200, map[string]string{"user": b.Username})
}

func (a *App) logout(w http.ResponseWriter, r *http.Request) {
	if c, err := r.Cookie(sessionCookie); err == nil {
		a.store.endSession(c.Value)
	}
	http.SetCookie(w, &http.Cookie{Name: sessionCookie, Value: "", Path: "/admin", MaxAge: -1, HttpOnly: true, Secure: secure(r), SameSite: http.SameSiteStrictMode})
	writeJSON(w, 200, map[string]bool{"ok": true})
}

func (a *App) me(w http.ResponseWriter, r *http.Request, user string) {
	writeJSON(w, 200, map[string]string{"user": user})
}

func (a *App) adminContent(w http.ResponseWriter, r *http.Request, user string) {
	c, err := a.store.content(false)
	if err != nil {
		fail(w, 500, err.Error())
		return
	}
	writeJSON(w, 200, c)
}

func readDoc(r *http.Request) (Doc, error) {
	var d Doc
	if err := json.NewDecoder(io.LimitReader(r.Body, 512<<10)).Decode(&d); err != nil {
		return nil, err
	}
	if d == nil {
		return nil, errors.New("empty")
	}
	return d, nil
}

func (a *App) putCompany(w http.ResponseWriter, r *http.Request, user string) {
	d, err := readDoc(r)
	if err != nil {
		fail(w, 400, "Invalid JSON")
		return
	}
	if err := a.store.putCompany(user, d); err != nil {
		fail(w, 500, err.Error())
		return
	}
	a.invalidate()
	writeJSON(w, 200, map[string]bool{"ok": true})
}

func colOK(w http.ResponseWriter, r *http.Request) (string, bool) {
	col := r.PathValue("col")
	if !collections[col] {
		fail(w, 404, "Unknown section")
		return "", false
	}
	return col, true
}

func (a *App) createDoc(w http.ResponseWriter, r *http.Request, user string) {
	col, ok := colOK(w, r)
	if !ok {
		return
	}
	d, err := readDoc(r)
	if err != nil {
		fail(w, 400, "Invalid JSON")
		return
	}
	id, err := a.store.create(user, col, d)
	if err != nil {
		fail(w, 500, err.Error())
		return
	}
	a.invalidate()
	writeJSON(w, 201, map[string]string{"id": id})
}

func (a *App) updateDoc(w http.ResponseWriter, r *http.Request, user string) {
	col, ok := colOK(w, r)
	if !ok {
		return
	}
	d, err := readDoc(r)
	if err != nil {
		fail(w, 400, "Invalid JSON")
		return
	}
	if err := a.store.update(user, col, r.PathValue("id"), d); errors.Is(err, errNotFound) {
		fail(w, 404, "Not found")
		return
	} else if err != nil {
		fail(w, 500, err.Error())
		return
	}
	a.invalidate()
	writeJSON(w, 200, map[string]bool{"ok": true})
}

func (a *App) deleteDoc(w http.ResponseWriter, r *http.Request, user string) {
	col, ok := colOK(w, r)
	if !ok {
		return
	}
	if err := a.store.remove(user, col, r.PathValue("id")); errors.Is(err, errNotFound) {
		fail(w, 404, "Not found")
		return
	} else if err != nil {
		fail(w, 500, err.Error())
		return
	}
	a.invalidate()
	writeJSON(w, 200, map[string]bool{"ok": true})
}

func (a *App) orderDocs(w http.ResponseWriter, r *http.Request, user string) {
	col, ok := colOK(w, r)
	if !ok {
		return
	}
	var ids []string
	if err := json.NewDecoder(io.LimitReader(r.Body, 64<<10)).Decode(&ids); err != nil {
		fail(w, 400, "Invalid JSON")
		return
	}
	if err := a.store.reorder(user, col, ids); err != nil {
		fail(w, 500, err.Error())
		return
	}
	a.invalidate()
	writeJSON(w, 200, map[string]bool{"ok": true})
}

var imageTypes = map[string]string{"image/png": ".png", "image/jpeg": ".jpg", "image/webp": ".webp", "image/gif": ".gif"}

func (a *App) upload(w http.ResponseWriter, r *http.Request, user string) {
	r.Body = http.MaxBytesReader(w, r.Body, 8<<20)
	f, hdr, err := r.FormFile("file")
	if err != nil {
		fail(w, 400, "Choose an image under 8 MB")
		return
	}
	defer f.Close()
	head := make([]byte, 512)
	n, _ := io.ReadFull(f, head)
	mime := http.DetectContentType(head[:n])
	ext, ok := imageTypes[mime]
	if !ok {
		fail(w, 400, "Only PNG, JPEG, WebP or GIF images")
		return
	}
	base := slugify(strings.TrimSuffix(hdr.Filename, filepath.Ext(hdr.Filename)))
	if base == "" {
		base = "image"
	}
	name := base + "-" + randomHex(4) + ext
	out, err := os.Create(filepath.Join(a.upDir, name))
	if err != nil {
		fail(w, 500, "Could not save")
		return
	}
	defer out.Close()
	size, err := io.Copy(out, io.MultiReader(strings.NewReader(string(head[:n])), f))
	if err != nil {
		os.Remove(out.Name())
		fail(w, 400, "Upload failed")
		return
	}
	a.store.db.Exec(`INSERT INTO uploads(name,original,mime,size,at) VALUES(?,?,?,?,?)`, name, hdr.Filename, mime, size, now())
	writeJSON(w, 201, map[string]string{"url": "/uploads/" + name})
}

func (a *App) listRevisions(w http.ResponseWriter, r *http.Request, user string) {
	limit, _ := strconv.Atoi(r.URL.Query().Get("limit"))
	if limit <= 0 || limit > 500 {
		limit = 100
	}
	revs, err := a.store.revisions(limit)
	if err != nil {
		fail(w, 500, err.Error())
		return
	}
	writeJSON(w, 200, revs)
}

func (a *App) restoreRevision(w http.ResponseWriter, r *http.Request, user string) {
	id, _ := strconv.ParseInt(r.PathValue("id"), 10, 64)
	if err := a.store.restore(user, id); errors.Is(err, errNotFound) {
		fail(w, 404, "Not found")
		return
	} else if err != nil {
		fail(w, 400, err.Error())
		return
	}
	a.invalidate()
	writeJSON(w, 200, map[string]bool{"ok": true})
}

func (a *App) listInquiries(w http.ResponseWriter, r *http.Request, user string) {
	list, err := a.store.inquiries()
	if err != nil {
		fail(w, 500, err.Error())
		return
	}
	writeJSON(w, 200, list)
}

func (a *App) updateInquiry(w http.ResponseWriter, r *http.Request, user string) {
	id, _ := strconv.ParseInt(r.PathValue("id"), 10, 64)
	var b struct{ Status string }
	if err := json.NewDecoder(io.LimitReader(r.Body, 1024)).Decode(&b); err != nil {
		fail(w, 400, "Invalid JSON")
		return
	}
	switch b.Status {
	case "new", "contacted", "won", "closed":
	default:
		fail(w, 400, "Unknown status")
		return
	}
	if err := a.store.setInquiryStatus(id, b.Status); err != nil {
		fail(w, 404, "Not found")
		return
	}
	writeJSON(w, 200, map[string]bool{"ok": true})
}

func (a *App) changePassword(w http.ResponseWriter, r *http.Request, user string) {
	var b struct{ Current, Next string }
	if err := json.NewDecoder(io.LimitReader(r.Body, 4096)).Decode(&b); err != nil {
		fail(w, 400, "Invalid request")
		return
	}
	if !a.store.checkPassword(user, b.Current) {
		fail(w, 401, "Current password is wrong")
		return
	}
	if len(b.Next) < 10 {
		fail(w, 400, "Use at least 10 characters")
		return
	}
	if err := a.store.setPassword(user, b.Next); err != nil {
		fail(w, 500, err.Error())
		return
	}
	if c, err := r.Cookie(sessionCookie); err == nil {
		a.store.endOtherSessions(user, c.Value)
	}
	writeJSON(w, 200, map[string]bool{"ok": true})
}

func (a *App) export(w http.ResponseWriter, r *http.Request, user string) {
	c, err := a.store.content(false)
	if err != nil {
		fail(w, 500, err.Error())
		return
	}
	w.Header().Set("Content-Disposition", `attachment; filename="crackncode-content-`+time.Now().Format("2006-01-02")+`.json"`)
	writeJSON(w, 200, c)
}

func (a *App) importAll(w http.ResponseWriter, r *http.Request, user string) {
	raw, err := io.ReadAll(io.LimitReader(r.Body, 8<<20))
	if err != nil {
		fail(w, 400, "Invalid file")
		return
	}
	if err := a.store.replaceAll(user, raw); err != nil {
		fail(w, 400, err.Error())
		return
	}
	a.invalidate()
	writeJSON(w, 200, map[string]bool{"ok": true})
}
