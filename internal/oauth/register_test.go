package oauth

import (
	"encoding/json/v2"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

// Registration is open to anyone, so the redirect URI decides where a user's
// authorization code can go. Only TLS, this device's loopback interface and
// native-app private-use schemes (RFC 8252 §7) keep it with the client.
func TestRegisterAcceptsOnlyRedirectURIsThatKeepTheCodePrivate(t *testing.T) {
	f := newConsentFixture(t)
	register := func(uris ...string) *httptest.ResponseRecorder {
		body, err := json.Marshal(map[string]any{"client_name": "Helper", "redirect_uris": uris})
		if err != nil {
			t.Fatal(err)
		}
		r := httptest.NewRequest("POST", consentOrigin+"/oauth/register", strings.NewReader(string(body)))
		r.Header.Set("Content-Type", "application/json")
		return f.do(r, "")
	}

	for _, uri := range []string{
		"https://client.example/callback",
		"https://client.example:8443/callback?tenant=1",
		"http://127.0.0.1:33418/callback",
		"http://localhost:6274/oauth/callback",
		"http://[::1]:8080/callback",
		"cursor://anysphere.cursor-mcp/oauth/callback",
		"com.example.app:/oauth2redirect",
	} {
		if w := register(uri); w.Code != http.StatusCreated {
			t.Errorf("rejected %q: %d %s", uri, w.Code, w.Body)
		}
	}

	for _, uri := range []string{
		"",
		"http://client.example/callback",
		"http://127.0.0.1.client.example/callback",
		"http://localhost.client.example/callback",
		"https:///callback",
		"https://client.example/callback#fragment",
		"https://user@client.example/callback",
		"https://client.example/call back",
		"//client.example/callback",
		"/callback",
		"javascript:alert(1)",
		"data:text/html,hello",
		"file:///etc/passwd",
		"ws://127.0.0.1/callback",
	} {
		w := register(uri)
		if w.Code != http.StatusBadRequest || !strings.Contains(w.Body.String(), `"invalid_redirect_uri"`) {
			t.Errorf("accepted %q: %d %s", uri, w.Code, w.Body)
		}
	}

	if w := register("https://client.example/callback", "http://client.example/callback"); w.Code != http.StatusBadRequest {
		t.Errorf("one unsafe redirect URI among safe ones was accepted: %d %s", w.Code, w.Body)
	}
}
