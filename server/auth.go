package main

import (
	"database/sql"
	"errors"
	"net/http"
	"strings"
	"sync"
	"time"

	"golang.org/x/crypto/bcrypt"
)

const sessionCookie = "cc_admin"
const sessionTTL = 14 * 24 * time.Hour

var dummyHash, _ = bcrypt.GenerateFromPassword([]byte("not-a-real-password"), 12)

func (s *Store) ensureAdmin(username, password string) error {
	var n int
	if err := s.db.QueryRow(`SELECT COUNT(*) FROM admins`).Scan(&n); err != nil {
		return err
	}
	if n > 0 {
		return nil
	}
	if len(password) < 10 {
		return errors.New("ADMIN_PASSWORD must be set (10+ characters) to create the first admin")
	}
	return s.setPassword(username, password)
}

func (s *Store) setPassword(username, password string) error {
	h, err := bcrypt.GenerateFromPassword([]byte(password), 12)
	if err != nil {
		return err
	}
	_, err = s.db.Exec(`INSERT INTO admins(username,hash,created_at) VALUES(?,?,?) ON CONFLICT(username) DO UPDATE SET hash=excluded.hash`, username, string(h), now())
	return err
}

func (s *Store) checkPassword(username, password string) bool {
	var h string
	err := s.db.QueryRow(`SELECT hash FROM admins WHERE username=?`, username).Scan(&h)
	if err != nil {
		bcrypt.CompareHashAndPassword(dummyHash, []byte(password))
		return false
	}
	return bcrypt.CompareHashAndPassword([]byte(h), []byte(password)) == nil
}

func (s *Store) newSession(username string) (string, error) {
	token := randomHex(32)
	s.db.Exec(`DELETE FROM sessions WHERE expires < ?`, time.Now().Unix())
	_, err := s.db.Exec(`INSERT INTO sessions(token,username,expires) VALUES(?,?,?)`, token, username, time.Now().Add(sessionTTL).Unix())
	return token, err
}

func (s *Store) sessionUser(token string) string {
	var u string
	var exp int64
	err := s.db.QueryRow(`SELECT username, expires FROM sessions WHERE token=?`, token).Scan(&u, &exp)
	if errors.Is(err, sql.ErrNoRows) || err != nil || exp < time.Now().Unix() {
		return ""
	}
	return u
}

func (s *Store) endSession(token string) {
	s.db.Exec(`DELETE FROM sessions WHERE token=?`, token)
}

func (s *Store) endOtherSessions(username, keep string) {
	s.db.Exec(`DELETE FROM sessions WHERE username=? AND token<>?`, username, keep)
}

type limiter struct {
	mu   sync.Mutex
	hits map[string][]time.Time
	max  int
	per  time.Duration
}

func newLimiter(max int, per time.Duration) *limiter {
	return &limiter{hits: map[string][]time.Time{}, max: max, per: per}
}

func (l *limiter) allow(key string) bool {
	l.mu.Lock()
	defer l.mu.Unlock()
	cut := time.Now().Add(-l.per)
	kept := l.hits[key][:0]
	for _, t := range l.hits[key] {
		if t.After(cut) {
			kept = append(kept, t)
		}
	}
	if len(kept) >= l.max {
		l.hits[key] = kept
		return false
	}
	l.hits[key] = append(kept, time.Now())
	return true
}

func clientIP(r *http.Request) string {
	if v := r.Header.Get("X-Forwarded-For"); v != "" {
		return strings.TrimSpace(strings.Split(v, ",")[0])
	}
	host := r.RemoteAddr
	if i := strings.LastIndex(host, ":"); i > 0 {
		host = host[:i]
	}
	return host
}

func sameOrigin(r *http.Request) bool {
	origin := r.Header.Get("Origin")
	if origin == "" {
		return r.Header.Get("Sec-Fetch-Site") == "" || r.Header.Get("Sec-Fetch-Site") == "same-origin"
	}
	o := strings.TrimPrefix(strings.TrimPrefix(origin, "https://"), "http://")
	return o == r.Host
}
