package main

import (
	"crypto/rand"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"regexp"
	"sort"
	"strings"
	"time"

	_ "modernc.org/sqlite"
)

var collections = map[string]bool{"products": true, "projects": true, "team": true, "milestones": true, "industries": true, "testimonials": true}

var errNotFound = errors.New("not found")

type Store struct{ db *sql.DB }

type Doc map[string]any

func openStore(path string) (*Store, error) {
	db, err := sql.Open("sqlite", "file:"+path+"?_pragma=journal_mode(WAL)&_pragma=busy_timeout(5000)&_pragma=foreign_keys(1)")
	if err != nil {
		return nil, err
	}
	db.SetMaxOpenConns(1)
	schema := []string{
		`CREATE TABLE IF NOT EXISTS docs(collection TEXT NOT NULL, id TEXT NOT NULL, position INTEGER NOT NULL DEFAULT 0, data TEXT NOT NULL, updated_at TEXT NOT NULL, PRIMARY KEY(collection,id))`,
		`CREATE TABLE IF NOT EXISTS revisions(id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL, actor TEXT NOT NULL, collection TEXT NOT NULL, doc_id TEXT NOT NULL, action TEXT NOT NULL, before TEXT, after TEXT)`,
		`CREATE TABLE IF NOT EXISTS admins(username TEXT PRIMARY KEY, hash TEXT NOT NULL, created_at TEXT NOT NULL)`,
		`CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, username TEXT NOT NULL, expires INTEGER NOT NULL)`,
		`CREATE TABLE IF NOT EXISTS inquiries(id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL, name TEXT NOT NULL, contact TEXT NOT NULL, topic TEXT NOT NULL, message TEXT NOT NULL, source TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'new')`,
		`CREATE TABLE IF NOT EXISTS uploads(name TEXT PRIMARY KEY, original TEXT NOT NULL, mime TEXT NOT NULL, size INTEGER NOT NULL, at TEXT NOT NULL)`,
		`CREATE TABLE IF NOT EXISTS meta(key TEXT PRIMARY KEY, value TEXT NOT NULL)`,
	}
	for _, q := range schema {
		if _, err := db.Exec(q); err != nil {
			return nil, err
		}
	}
	return &Store{db: db}, nil
}

func now() string { return time.Now().UTC().Format(time.RFC3339) }

func randomHex(n int) string {
	b := make([]byte, n)
	rand.Read(b)
	return hex.EncodeToString(b)
}

var slugRe = regexp.MustCompile(`[^a-z0-9]+`)

func slugify(s string) string {
	s = strings.Trim(slugRe.ReplaceAllString(strings.ToLower(s), "-"), "-")
	if len(s) > 48 {
		s = s[:48]
	}
	return s
}

func (s *Store) empty() (bool, error) {
	var n int
	err := s.db.QueryRow(`SELECT COUNT(*) FROM docs`).Scan(&n)
	return n == 0, err
}

func (s *Store) seed(raw []byte) error {
	tx, err := s.db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if err := seedTx(tx, raw); err != nil {
		return err
	}
	return tx.Commit()
}

func validateBackup(raw []byte) error {
	var content map[string]json.RawMessage
	if err := json.Unmarshal(raw, &content); err != nil {
		return err
	}
	var company Doc
	if err := json.Unmarshal(content["company"], &company); err != nil || company == nil {
		return errors.New("backup has no company section")
	}
	for col := range collections {
		if r, ok := content[col]; ok {
			var list []Doc
			if err := json.Unmarshal(r, &list); err != nil {
				return fmt.Errorf("%s is not a list", col)
			}
		}
	}
	return nil
}

func seedTx(tx *sql.Tx, raw []byte) error {
	var content map[string]json.RawMessage
	if err := json.Unmarshal(raw, &content); err != nil {
		return err
	}
	ins := func(col, id string, pos int, data []byte) error {
		_, err := tx.Exec(`INSERT OR REPLACE INTO docs(collection,id,position,data,updated_at) VALUES(?,?,?,?,?)`, col, id, pos, string(data), now())
		return err
	}
	if c, ok := content["company"]; ok {
		if err := ins("company", "main", 0, c); err != nil {
			return err
		}
	}
	for col := range collections {
		var list []Doc
		if raw, ok := content[col]; ok {
			if err := json.Unmarshal(raw, &list); err != nil {
				return fmt.Errorf("%s: %w", col, err)
			}
		}
		for i, d := range list {
			id, _ := d["id"].(string)
			if id == "" {
				id = randomHex(4)
				d["id"] = id
			}
			delete(d, "position")
			b, _ := json.Marshal(d)
			if err := ins(col, id, i, b); err != nil {
				return err
			}
		}
		if _, err := tx.Exec(`INSERT OR REPLACE INTO meta(key,value) VALUES(?,?)`, "seed:"+col, "1"); err != nil {
			return err
		}
	}
	return nil
}

// seedMissing adds sections introduced after a database was first created,
// without touching sections the site already has.
func (s *Store) seedMissing(raw []byte) error {
	var content map[string]json.RawMessage
	if err := json.Unmarshal(raw, &content); err != nil {
		return err
	}
	cols := make([]string, 0, len(content))
	for col := range collections {
		if _, ok := content[col]; ok {
			cols = append(cols, col)
		}
	}
	sort.Strings(cols)
	for _, col := range cols {
		var marked int
		if err := s.db.QueryRow(`SELECT COUNT(*) FROM meta WHERE key=?`, "seed:"+col).Scan(&marked); err != nil {
			return err
		}
		if marked > 0 {
			continue
		}
		var have int
		if err := s.db.QueryRow(`SELECT COUNT(*) FROM docs WHERE collection=?`, col).Scan(&have); err != nil {
			return err
		}
		if have > 0 {
			if _, err := s.db.Exec(`INSERT OR REPLACE INTO meta(key,value) VALUES(?,?)`, "seed:"+col, "1"); err != nil {
				return err
			}
			continue
		}
		var list []Doc
		if err := json.Unmarshal(content[col], &list); err != nil {
			return fmt.Errorf("%s: %w", col, err)
		}
		tx, err := s.db.Begin()
		if err != nil {
			return err
		}
		for i, d := range list {
			id, _ := d["id"].(string)
			if id == "" {
				title, _ := d["title"].(string)
				id = slugify(title)
			}
			if id == "" {
				id = randomHex(4)
			}
			d["id"] = id
			delete(d, "position")
			b, _ := json.Marshal(d)
			if _, err := tx.Exec(`INSERT OR IGNORE INTO docs(collection,id,position,data,updated_at) VALUES(?,?,?,?,?)`, col, id, i, string(b), now()); err != nil {
				tx.Rollback()
				return err
			}
		}
		if _, err := tx.Exec(`INSERT OR REPLACE INTO meta(key,value) VALUES(?,?)`, "seed:"+col, "1"); err != nil {
			tx.Rollback()
			return err
		}
		if err := tx.Commit(); err != nil {
			return err
		}
	}
	return nil
}

func (s *Store) company() (Doc, error) {
	var raw string
	err := s.db.QueryRow(`SELECT data FROM docs WHERE collection='company' AND id='main'`).Scan(&raw)
	if errors.Is(err, sql.ErrNoRows) {
		return Doc{}, nil
	}
	if err != nil {
		return nil, err
	}
	var d Doc
	return d, json.Unmarshal([]byte(raw), &d)
}

func (s *Store) list(col string) ([]Doc, error) {
	rows, err := s.db.Query(`SELECT id, position, data, updated_at FROM docs WHERE collection=? ORDER BY position, id`, col)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []Doc{}
	for rows.Next() {
		var id, raw, at string
		var pos int
		if err := rows.Scan(&id, &pos, &raw, &at); err != nil {
			return nil, err
		}
		var d Doc
		if err := json.Unmarshal([]byte(raw), &d); err != nil {
			return nil, err
		}
		d["id"] = id
		d["position"] = pos
		d["updatedAt"] = at
		out = append(out, d)
	}
	return out, rows.Err()
}

func (s *Store) get(col, id string) (Doc, string, error) {
	var raw string
	err := s.db.QueryRow(`SELECT data FROM docs WHERE collection=? AND id=?`, col, id).Scan(&raw)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, "", errNotFound
	}
	if err != nil {
		return nil, "", err
	}
	var d Doc
	return d, raw, json.Unmarshal([]byte(raw), &d)
}

func clean(d Doc) Doc {
	delete(d, "position")
	delete(d, "updatedAt")
	return d
}

func (s *Store) revision(tx *sql.Tx, actor, col, id, action, before, after string) error {
	_, err := tx.Exec(`INSERT INTO revisions(at,actor,collection,doc_id,action,before,after) VALUES(?,?,?,?,?,?,?)`, now(), actor, col, id, action, nullable(before), nullable(after))
	return err
}

func nullable(s string) any {
	if s == "" {
		return nil
	}
	return s
}

func (s *Store) putCompany(actor string, d Doc) error {
	_, before, err := s.get("company", "main")
	if err != nil && !errors.Is(err, errNotFound) {
		return err
	}
	b, _ := json.Marshal(clean(d))
	tx, err := s.db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if _, err := tx.Exec(`INSERT OR REPLACE INTO docs(collection,id,position,data,updated_at) VALUES('company','main',0,?,?)`, string(b), now()); err != nil {
		return err
	}
	if err := s.revision(tx, actor, "company", "main", "update", before, string(b)); err != nil {
		return err
	}
	return tx.Commit()
}

func (s *Store) create(actor, col string, d Doc) (string, error) {
	d = clean(d)
	id, _ := d["id"].(string)
	id = slugify(id)
	if id == "" {
		name, _ := d["name"].(string)
		if name == "" {
			name, _ = d["title"].(string)
		}
		id = slugify(name)
	}
	if id == "" {
		id = randomHex(4)
	}
	if _, _, err := s.get(col, id); err == nil {
		id = id + "-" + randomHex(2)
	}
	d["id"] = id
	b, _ := json.Marshal(d)
	tx, err := s.db.Begin()
	if err != nil {
		return "", err
	}
	defer tx.Rollback()
	var pos int
	tx.QueryRow(`SELECT COALESCE(MAX(position),-1)+1 FROM docs WHERE collection=?`, col).Scan(&pos)
	if _, err := tx.Exec(`INSERT INTO docs(collection,id,position,data,updated_at) VALUES(?,?,?,?,?)`, col, id, pos, string(b), now()); err != nil {
		return "", err
	}
	if err := s.revision(tx, actor, col, id, "create", "", string(b)); err != nil {
		return "", err
	}
	return id, tx.Commit()
}

func (s *Store) update(actor, col, id string, d Doc) error {
	_, before, err := s.get(col, id)
	if err != nil {
		return err
	}
	d = clean(d)
	d["id"] = id
	b, _ := json.Marshal(d)
	tx, err := s.db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if _, err := tx.Exec(`UPDATE docs SET data=?, updated_at=? WHERE collection=? AND id=?`, string(b), now(), col, id); err != nil {
		return err
	}
	if err := s.revision(tx, actor, col, id, "update", before, string(b)); err != nil {
		return err
	}
	return tx.Commit()
}

func (s *Store) remove(actor, col, id string) error {
	_, before, err := s.get(col, id)
	if err != nil {
		return err
	}
	tx, err := s.db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if _, err := tx.Exec(`DELETE FROM docs WHERE collection=? AND id=?`, col, id); err != nil {
		return err
	}
	if err := s.revision(tx, actor, col, id, "delete", before, ""); err != nil {
		return err
	}
	return tx.Commit()
}

func (s *Store) reorder(actor, col string, ids []string) error {
	tx, err := s.db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	for i, id := range ids {
		if _, err := tx.Exec(`UPDATE docs SET position=? WHERE collection=? AND id=?`, i, col, id); err != nil {
			return err
		}
	}
	b, _ := json.Marshal(ids)
	if err := s.revision(tx, actor, col, "*", "reorder", "", string(b)); err != nil {
		return err
	}
	return tx.Commit()
}

type Revision struct {
	ID         int64  `json:"id"`
	At         string `json:"at"`
	Actor      string `json:"actor"`
	Collection string `json:"collection"`
	DocID      string `json:"docId"`
	Action     string `json:"action"`
	Before     string `json:"before,omitempty"`
	After      string `json:"after,omitempty"`
}

func (s *Store) revisions(limit int) ([]Revision, error) {
	rows, err := s.db.Query(`SELECT id,at,actor,collection,doc_id,action,COALESCE(before,''),COALESCE(after,'') FROM revisions ORDER BY id DESC LIMIT ?`, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []Revision{}
	for rows.Next() {
		var r Revision
		if err := rows.Scan(&r.ID, &r.At, &r.Actor, &r.Collection, &r.DocID, &r.Action, &r.Before, &r.After); err != nil {
			return nil, err
		}
		out = append(out, r)
	}
	return out, rows.Err()
}

func (s *Store) restore(actor string, revID int64) error {
	var col, id, action, before string
	err := s.db.QueryRow(`SELECT collection,doc_id,action,COALESCE(before,'') FROM revisions WHERE id=?`, revID).Scan(&col, &id, &action, &before)
	if errors.Is(err, sql.ErrNoRows) {
		return errNotFound
	}
	if err != nil {
		return err
	}
	if action == "reorder" {
		return errors.New("order changes cannot be restored")
	}
	_, current, cerr := s.get(col, id)
	tx, err := s.db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if before == "" {
		if _, err := tx.Exec(`DELETE FROM docs WHERE collection=? AND id=?`, col, id); err != nil {
			return err
		}
		if err := s.revision(tx, actor, col, id, "restore", current, ""); err != nil {
			return err
		}
		return tx.Commit()
	}
	if errors.Is(cerr, errNotFound) {
		var pos int
		tx.QueryRow(`SELECT COALESCE(MAX(position),-1)+1 FROM docs WHERE collection=?`, col).Scan(&pos)
		if _, err := tx.Exec(`INSERT INTO docs(collection,id,position,data,updated_at) VALUES(?,?,?,?,?)`, col, id, pos, before, now()); err != nil {
			return err
		}
	} else if _, err := tx.Exec(`UPDATE docs SET data=?, updated_at=? WHERE collection=? AND id=?`, before, now(), col, id); err != nil {
		return err
	}
	if err := s.revision(tx, actor, col, id, "restore", current, before); err != nil {
		return err
	}
	return tx.Commit()
}

func visible(d Doc) bool {
	v, ok := d["visible"]
	if !ok {
		return true
	}
	b, _ := v.(bool)
	return b
}

func (s *Store) content(public bool) (map[string]any, error) {
	company, err := s.company()
	if err != nil {
		return nil, err
	}
	out := map[string]any{"company": company}
	cols := make([]string, 0, len(collections))
	for c := range collections {
		cols = append(cols, c)
	}
	sort.Strings(cols)
	for _, col := range cols {
		list, err := s.list(col)
		if err != nil {
			return nil, err
		}
		if public {
			kept := []Doc{}
			for _, d := range list {
				if visible(d) {
					delete(d, "updatedAt")
					delete(d, "position")
					kept = append(kept, d)
				}
			}
			list = kept
		}
		out[col] = list
	}
	return out, nil
}

func (s *Store) replaceAll(actor string, raw []byte) error {
	if err := validateBackup(raw); err != nil {
		return err
	}
	before, _ := s.content(false)
	bb, _ := json.Marshal(before)
	tx, err := s.db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if _, err := tx.Exec(`DELETE FROM docs`); err != nil {
		return err
	}
	if err := seedTx(tx, raw); err != nil {
		return err
	}
	if err := s.revision(tx, actor, "*", "*", "import", string(bb), ""); err != nil {
		return err
	}
	return tx.Commit()
}

type Inquiry struct {
	ID      int64  `json:"id"`
	At      string `json:"at"`
	Name    string `json:"name"`
	Contact string `json:"contact"`
	Topic   string `json:"topic"`
	Message string `json:"message"`
	Source  string `json:"source"`
	Status  string `json:"status"`
}

func (s *Store) addInquiry(q Inquiry) (int64, error) {
	r, err := s.db.Exec(`INSERT INTO inquiries(at,name,contact,topic,message,source) VALUES(?,?,?,?,?,?)`, now(), q.Name, q.Contact, q.Topic, q.Message, q.Source)
	if err != nil {
		return 0, err
	}
	return r.LastInsertId()
}

func (s *Store) inquiries() ([]Inquiry, error) {
	rows, err := s.db.Query(`SELECT id,at,name,contact,topic,message,source,status FROM inquiries ORDER BY id DESC LIMIT 500`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []Inquiry{}
	for rows.Next() {
		var q Inquiry
		if err := rows.Scan(&q.ID, &q.At, &q.Name, &q.Contact, &q.Topic, &q.Message, &q.Source, &q.Status); err != nil {
			return nil, err
		}
		out = append(out, q)
	}
	return out, rows.Err()
}

func (s *Store) setInquiryStatus(id int64, status string) error {
	r, err := s.db.Exec(`UPDATE inquiries SET status=? WHERE id=?`, status, id)
	if err != nil {
		return err
	}
	if n, _ := r.RowsAffected(); n == 0 {
		return errNotFound
	}
	return nil
}
