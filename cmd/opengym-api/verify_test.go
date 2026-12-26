package main

import (
	"crypto/rand"
	"crypto/rsa"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json/v2"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/go-jose/go-jose/v4"
	"github.com/golang-jwt/jwt/v5"

	"github.com/aranlucas/set-and-signal/internal/config"
	"github.com/aranlucas/set-and-signal/internal/oauth"
)

// localIssuer answers for the shared sign-in service, whose address is fixed.
// The sign-in code is the subject to sign in as, and everybody has the same name. Each sign-in also saves an MCP
// token for that subject as DATA_DIR/<subject>.token. Other requests pass through.
type localIssuer struct {
	key  *rsa.PrivateKey
	cfg  config.Config
	next http.RoundTripper
}

func (i localIssuer) sign(claims jwt.MapClaims) (string, error) {
	claims["iss"] = oauth.Issuer
	claims["exp"] = time.Now().Add(time.Hour).Unix()
	token := jwt.NewWithClaims(jwt.SigningMethodRS256, claims)
	token.Header["kid"] = "verify"
	return token.SignedString(i.key)
}

func (i localIssuer) RoundTrip(r *http.Request) (*http.Response, error) {
	path, ok := strings.CutPrefix(r.URL.String(), oauth.Issuer)
	if !ok {
		return i.next.RoundTrip(r)
	}
	var body any
	switch path {
	case "/jwks":
		body = jose.JSONWebKeySet{Keys: []jose.JSONWebKey{{Key: &i.key.PublicKey, KeyID: "verify", Use: "sig"}}}
	case "/oauth2/token":
		sum := sha256.Sum256([]byte("nonce:" + r.FormValue("code_verifier")))
		subject := r.FormValue("code")
		id, err := i.sign(jwt.MapClaims{"aud": i.cfg.SharedClientID, "sub": subject, "nonce": hex.EncodeToString(sum[:])})
		if err != nil {
			return nil, err
		}
		token, err := i.sign(jwt.MapClaims{"aud": i.cfg.PublicURL + "/mcp", "sub": subject, "scope": oauth.ScopeRead})
		if err != nil {
			return nil, err
		}
		if err := os.WriteFile(filepath.Join(i.cfg.DataDir, filepath.Base(subject)+".token"), []byte(token), 0o600); err != nil {
			return nil, err
		}
		body = map[string]string{"access_token": subject, "id_token": id}
	default:
		body = map[string]string{"sub": strings.TrimPrefix(r.Header.Get("Authorization"), "Bearer "), "name": "Vera Example"}
	}
	raw, err := json.Marshal(body)
	if err != nil {
		return nil, err
	}
	w := httptest.NewRecorder()
	w.Header().Set("Content-Type", "application/json")
	_, _ = w.Write(raw)
	return w.Result(), nil
}

// TestVerifyServe runs the real server until SIGTERM for the verify skill
// (.agents/skills/verify). It is skipped unless VERIFY_SERVE is set.
func TestVerifyServe(t *testing.T) {
	if os.Getenv("VERIFY_SERVE") == "" {
		t.Skip("VERIFY_SERVE not set")
	}
	cfg := config.Load()
	key, err := rsa.GenerateKey(rand.Reader, 2048)
	if err != nil {
		t.Fatal(err)
	}
	http.DefaultTransport = localIssuer{key: key, cfg: cfg, next: http.DefaultTransport}
	listenHost = "127.0.0.1"

	if err := run(); err != nil {
		t.Fatal(err)
	}
}
