package main

import (
	"fmt"
	"net/http"
	"os"
	"path/filepath"
	"time"
)

func health(w http.ResponseWriter, r *http.Request) {
	if err := dbHandle.Ping(); err != nil {
		writeJSON(w, http.StatusInternalServerError, H{"ok": false, "error": "db"})
		return
	}
	writeJSON(w, http.StatusOK, H{"ok": true, "service": "family-points-api", "version": appVersion})
}

func main() {
	dbPath := env("DB_PATH", filepath.Join("data", "family.db"))
	if err := openDB(dbPath); err != nil {
		fmt.Printf("open database %s: %v\n", dbPath, err)
		os.Exit(1)
	}
	defer dbHandle.Close()
	if os.Getenv("SESSION_SECRET") == "" {
		fmt.Println("warning: SESSION_SECRET is empty, using local default")
	}

	mux := http.NewServeMux()
	mux.HandleFunc("/health", health)
	mux.HandleFunc("GET "+basePath+"/api/health", health)
	mux.HandleFunc("GET "+basePath+"/api/me", handleMe)
	mux.HandleFunc("POST "+basePath+"/api/auth", handleAuth)
	mux.HandleFunc("GET "+basePath+"/api/entry", handleEntry)
	mux.HandleFunc("POST "+basePath+"/api/setup", handleSetup)
	mux.HandleFunc("GET "+basePath+"/api/version", handleVersion)
	mux.HandleFunc("GET "+basePath+"/api/data", handleDataExport)
	mux.HandleFunc("GET "+basePath+"/api/kid/state", handleKidState)
	mux.HandleFunc("POST "+basePath+"/api/kid", handleKidAction)
	mux.HandleFunc(basePath+"/api/family", handleFamily)
	mux.HandleFunc("PATCH "+basePath+"/api/family/points", handleFamilyPoints)
	mux.HandleFunc(basePath+"/api/points", handlePoints)
	mux.HandleFunc(basePath+"/api/rewards", handleRewards)
	mux.HandleFunc("POST "+basePath+"/api/rewards/presets", handleRewardPresets)
	mux.HandleFunc(basePath+"/api/gifts", handleGifts)
	mux.HandleFunc("POST "+basePath+"/api/redemptions", handleRedemptions)
	mux.HandleFunc(basePath+"/api/members", handleMembers)
	mux.HandleFunc(basePath+"/api/parents", handleParents)
	mux.HandleFunc("GET "+basePath+"/api/parent/home", handleParentHome)
	mux.HandleFunc("GET "+basePath+"/api/parent/gifts", handleParentGifts)
	mux.HandleFunc("GET "+basePath+"/api/parent/records", handleParentRecords)
	mux.HandleFunc("GET "+basePath+"/api/parent/settings", handleParentSettings)

	addr := ":" + env("PORT", "8080")
	server := &http.Server{
		Addr:              addr,
		Handler:           withRecover(withLog(mux)),
		ReadHeaderTimeout: 10 * time.Second,
		IdleTimeout:       120 * time.Second,
	}
	fmt.Printf("family-points Go API listening on %s, db=%s, version=%s\n", addr, dbPath, appVersion)
	if err := server.ListenAndServe(); err != nil {
		fmt.Printf("server stopped: %v\n", err)
	}
}
