package main

import (
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"net/http"
	"regexp"
	"strings"
	"unicode"
	"unicode/utf8"

	"golang.org/x/crypto/scrypt"
)

const (
	sessionCookie = "fp_session"
	previewCookie = "fp_preview_kid"
	passwordMin   = 6
	passwordMax   = 32
)

var phoneRe = regexp.MustCompile(`^1[3-9]\d{9}$`)
var pinRe = regexp.MustCompile(`^\d{4}$`)

func hashPin(pin string) string {
	var saltBytes [8]byte
	rand.Read(saltBytes[:])
	salt := hex.EncodeToString(saltBytes[:])
	key, _ := scrypt.Key([]byte(pin), []byte(salt), 16384, 8, 1, 32)
	return salt + ":" + hex.EncodeToString(key)
}

func verifyPin(pin, stored string) bool {
	if stored == "" {
		return false
	}
	parts := strings.SplitN(stored, ":", 2)
	if len(parts) != 2 || parts[0] == "" || parts[1] == "" {
		return false
	}
	target, err := hex.DecodeString(parts[1])
	if err != nil {
		return false
	}
	got, err := scrypt.Key([]byte(pin), []byte(parts[0]), 16384, 8, 1, 32)
	if err != nil || len(got) != len(target) {
		return false
	}
	return subtle.ConstantTimeCompare(got, target) == 1
}

func isPin(v string) bool { return pinRe.MatchString(v) }

func isPassword(v string) bool {
	n := utf8.RuneCountInString(v)
	if n < passwordMin || n > passwordMax {
		return false
	}
	for _, r := range v {
		if unicode.IsSpace(r) {
			return false
		}
	}
	return true
}

func isPhone(v string) bool { return phoneRe.MatchString(strings.TrimSpace(v)) }

// ptrStr 安全解引用可空字符串，配合掩码使用。
func ptrStr(v *string) string {
	if v == nil {
		return ""
	}
	return *v
}

// maskPhone 展示用脱敏：11 位固定「前 3 + **** + 后 4」，
// 其他长度只保留末 2 位、其余打码，任何情况下都不回原文。
func maskPhone(v string) string {
	phone := strings.TrimSpace(v)
	if phone == "" {
		return ""
	}
	runes := []rune(phone)
	n := len(runes)
	if n == 11 {
		return string(runes[:3]) + "****" + string(runes[7:])
	}
	const keep = 2
	if n <= keep {
		return strings.Repeat("*", n)
	}
	return strings.Repeat("*", n-keep) + string(runes[n-keep:])
}

func normalizeAnswer(v string) string {
	v = strings.TrimSpace(strings.ToLower(v))
	return strings.Map(func(r rune) rune {
		if unicode.IsSpace(r) {
			return -1
		}
		return r
	}, v)
}

func hashAnswer(answer string) string { return hashPin(normalizeAnswer(answer)) }

func verifyAnswer(answer, stored string) bool { return verifyPin(normalizeAnswer(answer), stored) }

func hmacSecret() []byte {
	return []byte(env("SESSION_SECRET", "family-points-local-secret"))
}

func tokenSign(payload string) string {
	mac := hmac.New(sha256.New, hmacSecret())
	mac.Write([]byte(payload))
	return base64.RawURLEncoding.EncodeToString(mac.Sum(nil))
}

func createToken(s Session) string {
	now := nowMillis()
	payloadStruct := Session{Role: s.Role, ID: s.ID, Name: s.Name, FamilyID: s.FamilyID, Ts: now, SV: s.SV}
	raw, _ := json.Marshal(payloadStruct)
	payload := base64.RawURLEncoding.EncodeToString(raw)
	return payload + "." + tokenSign(payload)
}

func parseToken(token string) (*Session, bool) {
	parts := strings.Split(token, ".")
	if len(parts) != 2 || parts[0] == "" || parts[1] == "" {
		return nil, false
	}
	expected := tokenSign(parts[0])
	if len(expected) != len(parts[1]) || subtle.ConstantTimeCompare([]byte(expected), []byte(parts[1])) != 1 {
		return nil, false
	}
	raw, err := base64.RawURLEncoding.DecodeString(parts[0])
	if err != nil {
		return nil, false
	}
	var s Session
	if json.Unmarshal(raw, &s) != nil {
		return nil, false
	}
	if s.Role != "parent" && s.Role != "kid" {
		return nil, false
	}
	return &s, true
}

func getSession(r *http.Request) *Session {
	c, err := r.Cookie(sessionCookie)
	if err != nil || c.Value == "" {
		return nil
	}
	s, ok := parseToken(c.Value)
	if !ok {
		return nil
	}
	m, err := getMember(s.ID)
	if err != nil || m == nil || m.Role != s.Role {
		return nil
	}
	if s.FamilyID != "" && m.FamilyID != s.FamilyID {
		return nil
	}
	tokenVersion := s.SV
	if tokenVersion == 0 {
		tokenVersion = 1
	}
	if tokenVersion != m.SessionVersion {
		return nil
	}
	s.FamilyID = m.FamilyID
	s.Name = m.Name
	return s
}

func getPreviewKidID(r *http.Request) string {
	c, err := r.Cookie(previewCookie)
	if err != nil {
		return ""
	}
	return c.Value
}

func getKidViewSession(r *http.Request) (*Session, bool) {
	s := getSession(r)
	if s == nil {
		return nil, false
	}
	if s.Role == "kid" {
		m, _ := getMember(s.ID)
		if m == nil || m.Role != "kid" || m.FamilyID != s.FamilyID {
			return nil, false
		}
		return s, false
	}
	if s.Role != "parent" {
		return nil, false
	}
	parent, _ := getMember(s.ID)
	if parent == nil || parent.Role != "parent" || parent.FamilyID != s.FamilyID {
		return nil, false
	}
	kidID := getPreviewKidID(r)
	if kidID == "" {
		return nil, false
	}
	m, _ := getMember(kidID)
	if m == nil || m.Role != "kid" || m.FamilyID != s.FamilyID {
		return nil, false
	}
	return &Session{Role: "kid", ID: m.ID, Name: m.Name, FamilyID: m.FamilyID, Ts: nowMillis()}, true
}

func setSessionCookie(w http.ResponseWriter, s Session) {
	m, _ := getMember(s.ID)
	sv := 1
	if m != nil {
		sv = m.SessionVersion
	}
	token := createToken(Session{Role: s.Role, ID: s.ID, Name: s.Name, FamilyID: s.FamilyID, SV: sv})
	http.SetCookie(w, &http.Cookie{
		Name:     sessionCookie,
		Value:    token,
		Path:     "/",
		HttpOnly: true,
		SameSite: http.SameSiteLaxMode,
		MaxAge:   60 * 60 * 24 * 3650,
	})
}

func clearSessionCookie(w http.ResponseWriter) {
	http.SetCookie(w, &http.Cookie{
		Name:     sessionCookie,
		Value:    "",
		Path:     "/",
		HttpOnly: true,
		SameSite: http.SameSiteLaxMode,
		MaxAge:   -1,
	})
}

func setPreviewKid(w http.ResponseWriter, kidID string) {
	http.SetCookie(w, &http.Cookie{
		Name:     previewCookie,
		Value:    kidID,
		Path:     "/",
		HttpOnly: true,
		SameSite: http.SameSiteLaxMode,
		MaxAge:   60 * 60 * 2,
	})
}

func clearPreviewKid(w http.ResponseWriter) {
	http.SetCookie(w, &http.Cookie{
		Name:     previewCookie,
		Value:    "",
		Path:     "/",
		HttpOnly: true,
		SameSite: http.SameSiteLaxMode,
		MaxAge:   -1,
	})
}

func clientIP(r *http.Request) string {
	if xff := r.Header.Get("X-Forwarded-For"); xff != "" {
		first := strings.TrimSpace(strings.Split(xff, ",")[0])
		if first != "" {
			return first
		}
	}
	if ip := r.Header.Get("X-Real-IP"); ip != "" {
		return strings.TrimSpace(ip)
	}
	host := r.RemoteAddr
	if i := strings.LastIndex(host, ":"); i > 0 {
		host = host[:i]
	}
	return host
}

var errUnauthorized = errors.New("unauthorized")
