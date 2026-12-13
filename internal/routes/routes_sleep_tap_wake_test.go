package routes

import (
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"
	"time"

	"github.com/labstack/echo/v5"

	"github.com/damongolding/immich-kiosk/internal/config"
)

// sleepingNow returns a config whose sleep window covers the current time.
func sleepingNow() config.Config {
	now := time.Now()
	return config.Config{
		SleepStart: now.Add(-time.Hour).Format("1504"),
		SleepEnd:   now.Add(time.Hour).Format("1504"),
	}
}

func TestIsSleepModeTapWake(t *testing.T) {
	tests := []struct {
		name         string
		sleepTapWake int
		woken        bool
		want         bool
	}{
		{"tap-to-wake off, not woken", 0, false, true},
		{"tap-to-wake off, client claims woken", 0, true, true},
		{"tap-to-wake on, not woken", 5, false, true},
		{"tap-to-wake on, woken", 5, true, false},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			c := sleepingNow()
			c.SleepTapWake = tt.sleepTapWake
			c.ClientData.SleepWoken = tt.woken
			if got := isSleepMode(c); got != tt.want {
				t.Errorf("isSleepMode() = %v, want %v", got, tt.want)
			}
		})
	}
}

// The client sends sleep_woken as a form field (htmx hx-vals); it must reach ClientData.
func TestSleepWokenBindsFromForm(t *testing.T) {
	form := url.Values{}
	form.Set("sleep_woken", "true")
	form.Set("client_time", "2026-12-13T21:30:00+08:00")

	req := httptest.NewRequest(http.MethodPost, "/asset/new", strings.NewReader(form.Encode()))
	req.Header.Set(echo.HeaderContentType, echo.MIMEApplicationForm)
	c := echo.New().NewContext(req, httptest.NewRecorder())

	cfg := config.New()
	cfg.SleepTapWake = 5
	if err := cfg.ConfigWithOverrides(url.Values{}, c); err != nil {
		t.Fatalf("ConfigWithOverrides: %v", err)
	}

	if !cfg.ClientData.SleepWoken {
		t.Error("ClientData.SleepWoken = false, want true")
	}
	if !isTapWoken(*cfg) {
		t.Error("isTapWoken() = false, want true")
	}
}
