package main

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"net/http"
	"net/url"
	"strings"
	"sync"
	"time"
)

type notifier struct {
	url, key, sender string
	phones           []string
	max              int
	mu               sync.Mutex
	day              string
	sent             int
	client           *http.Client
}

func newNotifier() *notifier {
	n := &notifier{url: env("SMS_URL", ""), key: env("SMS_API_KEY", ""), sender: env("SMS_SENDER_ID", ""), max: 20, client: &http.Client{Timeout: 15 * time.Second}}
	for _, p := range strings.Split(env("ALERT_PHONES", ""), ",") {
		if p = normPhone(p); p != "" {
			n.phones = append(n.phones, p)
		}
	}
	return n
}

func normPhone(p string) string {
	d := strings.Map(func(r rune) rune {
		if r >= '0' && r <= '9' {
			return r
		}
		return -1
	}, p)
	d = strings.TrimPrefix(d, "88")
	if len(d) != 11 || !strings.HasPrefix(d, "01") {
		return ""
	}
	return d
}

func (n *notifier) enabled() bool { return n.url != "" && n.key != "" && len(n.phones) > 0 }

func (n *notifier) take() bool {
	n.mu.Lock()
	defer n.mu.Unlock()
	today := time.Now().Format("2006-01-02")
	if n.day != today {
		n.day, n.sent = today, 0
	}
	if n.sent >= n.max {
		return false
	}
	n.sent++
	return true
}

func (n *notifier) inquiry(q Inquiry) {
	if !n.enabled() || !n.take() {
		return
	}
	topic := q.Topic
	if topic == "" {
		topic = "general"
	}
	text := fmt.Sprintf("CrackNCode: new message from %s (%s) about %s. Read it at crackncode.com/admin", clip(q.Name, 40), clip(q.Contact, 40), clip(topic, 40))
	go func() {
		for _, p := range n.phones {
			ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
			if err := n.send(ctx, p, text); err != nil {
				log.Println("sms alert:", err)
			}
			cancel()
		}
	}()
}

func (n *notifier) send(ctx context.Context, phone, text string) error {
	q := url.Values{}
	q.Set("api_key", n.key)
	q.Set("type", "text")
	q.Set("senderid", n.sender)
	q.Set("number", "88"+phone)
	q.Set("message", text)
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, n.url, strings.NewReader(q.Encode()))
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	res, err := n.client.Do(req)
	if err != nil {
		return err
	}
	defer res.Body.Close()
	body, _ := io.ReadAll(io.LimitReader(res.Body, 2048))
	if res.StatusCode >= 300 {
		return fmt.Errorf("gateway %d: %s", res.StatusCode, body)
	}
	var r struct {
		Code    json.RawMessage `json:"response_code"`
		Message string          `json:"error_message"`
	}
	if json.Unmarshal(body, &r) == nil && len(r.Code) > 0 {
		if code := strings.Trim(string(r.Code), `" `); code != "202" {
			return fmt.Errorf("gateway code %s: %s", code, r.Message)
		}
	}
	return nil
}
