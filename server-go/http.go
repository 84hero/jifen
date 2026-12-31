package main

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"strconv"
	"strings"
	"sync"
	"time"
)

var appVersion = env("APP_VERSION", "20261154.010")
var basePath = env("BASE_PATH", "/jifen")

func env(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}

func nowMillis() int64 { return time.Now().UnixMilli() }

type H map[string]any

func writeJSON(w http.ResponseWriter, status int, payload any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(status)
	enc := json.NewEncoder(w)
	enc.SetEscapeHTML(false)
	_ = enc.Encode(payload)
}

func writeOK(w http.ResponseWriter, data H) {
	if data == nil {
		data = H{}
	}
	data["ok"] = true
	data["version"] = appVersion
	writeJSON(w, http.StatusOK, data)
}

func writeFail(w http.ResponseWriter, message string, status int, extra H) {
	if status == 0 {
		status = http.StatusBadRequest
	}
	payload := H{"ok": false, "version": appVersion, "message": message}
	for k, v := range extra {
		payload[k] = v
	}
	writeJSON(w, status, payload)
}

func failRateLimit(w http.ResponseWriter, seconds int) {
	if seconds < 1 {
		seconds = 1
	}
	wait := fmt.Sprintf("%d 秒", seconds)
	if seconds >= 60 {
		wait = fmt.Sprintf("%d 分钟", (seconds+59)/60)
	}
	writeFail(w, "操作太频繁了，"+wait+"后再试", http.StatusTooManyRequests, H{"retryAfterSeconds": seconds})
}

func decodeBody(r *http.Request, dst any) bool {
	defer r.Body.Close()
	body := io.LimitReader(r.Body, 1<<20)
	dec := json.NewDecoder(body)
	if err := dec.Decode(dst); err != nil {
		return false
	}
	return true
}

func itoa(v int) string { return strconv.Itoa(v) }

func toStr(v any) string {
	if v == nil {
		return ""
	}
	switch x := v.(type) {
	case string:
		return x
	case json.Number:
		return x.String()
	default:
		return fmt.Sprint(x)
	}
}

func toIntAny(v any, fallback int) int {
	switch x := v.(type) {
	case nil:
		return fallback
	case float64:
		if x != float64(int(x)) {
			return int(x)
		}
		return int(x)
	case int:
		return x
	case int64:
		return int(x)
	case json.Number:
		if n, err := strconv.Atoi(x.String()); err == nil {
			return n
		}
	case string:
		if n, err := strconv.Atoi(strings.TrimSpace(x)); err == nil {
			return n
		}
	}
	return fallback
}

func toID(v any) string { return strings.TrimSpace(toStr(v)) }

func requireParent(r *http.Request) *Session {
	s := getSession(r)
	if s == nil || s.Role != "parent" {
		return nil
	}
	m, _ := getMember(s.ID)
	if m == nil || m.Role != "parent" || m.FamilyID != s.FamilyID {
		return nil
	}
	return s
}

func requireKid(r *http.Request) *Session {
	s := getSession(r)
	if s == nil || s.Role != "kid" {
		return nil
	}
	m, _ := getMember(s.ID)
	if m == nil || m.Role != "kid" || m.FamilyID != s.FamilyID {
		return nil
	}
	return s
}

func requireOwner(r *http.Request) *Session {
	s := requireParent(r)
	if s == nil {
		return nil
	}
	f, _ := getFamily(s.FamilyID)
	if f == nil || f.OwnerMemberID == nil || *f.OwnerMemberID != s.ID {
		return nil
	}
	return s
}

// ---- 轻量进程内限流，行为与 Node 版保持一致 ----

type rateBucket struct {
	Count        int
	ResetAt      time.Time
	BlockedUntil time.Time
}

var rateMu sync.Mutex
var rateBuckets = map[string]*rateBucket{}

type rateState struct {
	Limited bool
	Retry   int
}

func rateCheck(key string) rateState {
	rateMu.Lock()
	defer rateMu.Unlock()
	b := rateBuckets[key]
	if b != nil && b.BlockedUntil.After(time.Now()) {
		return rateState{true, int((time.Until(b.BlockedUntil) + time.Second - 1) / time.Second)}
	}
	return rateState{}
}

func rateRecordFailure(key string, limit int, window, block time.Duration) rateState {
	rateMu.Lock()
	defer rateMu.Unlock()
	now := time.Now()
	if len(rateBuckets) >= 5000 {
		for k, b := range rateBuckets {
			if !b.BlockedUntil.After(now) && !b.ResetAt.After(now) {
				delete(rateBuckets, k)
			}
		}
	}
	b := rateBuckets[key]
	if b == nil || now.After(b.ResetAt) {
		b = &rateBucket{ResetAt: now.Add(window)}
		rateBuckets[key] = b
	}
	if b.BlockedUntil.After(now) {
		return rateState{true, int((time.Until(b.BlockedUntil) + time.Second - 1) / time.Second)}
	}
	b.Count++
	if b.Count >= limit {
		b.Count = 0
		b.BlockedUntil = now.Add(block)
		b.ResetAt = b.BlockedUntil
		return rateState{true, int((block + time.Second - 1) / time.Second)}
	}
	return rateState{}
}

func rateConsume(key string, limit int, window, block time.Duration) rateState {
	return rateRecordFailure(key, limit, window, block)
}

func rateClear(key string) {
	rateMu.Lock()
	delete(rateBuckets, key)
	rateMu.Unlock()
}

func withRecover(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		defer func() {
			if rec := recover(); rec != nil {
				fmt.Printf("panic %s %s: %v\n", r.Method, r.URL.Path, rec)
				writeFail(w, "服务器开小差了，稍后再试", http.StatusInternalServerError, nil)
			}
		}()
		next.ServeHTTP(w, r)
	})
}

func withLog(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		start := time.Now()
		next.ServeHTTP(w, r)
		if strings.HasPrefix(r.URL.Path, basePath+"/api/") {
			fmt.Printf("%s %s %s\n", r.Method, r.URL.RequestURI(), time.Since(start).Round(time.Millisecond))
		}
	})
}

var errNoBody = errors.New("invalid json")

func parseOptionalStock(raw json.RawMessage) (*int, bool) {
	if len(raw) == 0 {
		return nil, false
	}
	if string(raw) == "null" {
		return nil, true
	}
	var v int
	if err := json.Unmarshal(raw, &v); err != nil {
		var f float64
		if err2 := json.Unmarshal(raw, &f); err2 != nil {
			return nil, false
		}
		v = int(f)
	}
	if v < 0 {
		v = 0
	}
	return &v, true
}

func readAllString(r *http.Request) string {
	b, _ := io.ReadAll(r.Body)
	return string(b)
}
