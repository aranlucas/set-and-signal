package oauth

import (
	"crypto/rand"
	"encoding/base64"
	"encoding/json/v2"
	"errors"
	"io"
	"net/http"
	"net/url"
	"slices"
	"strings"
	"time"
	"unicode"

	"github.com/aranlucas/set-and-signal/internal/store"
)

// reservedRedirectSchemes are handled by the browser or the operating system
// itself, so none of them can be a native app's private-use scheme.
var reservedRedirectSchemes = []string{
	"about", "blob", "data", "file", "filesystem", "ftp", "intent", "javascript",
	"mailto", "sms", "tel", "vbscript", "view-source", "ws", "wss",
}

// checkRedirectURI accepts only destinations that keep the authorization code
// with the client: an HTTPS URL, plain HTTP on the loopback interface
// (RFC 8252 §7.3), or a native app's private-use scheme (RFC 8252 §7.1).
// Registration is open, so this is the only check a redirect URI gets.
func checkRedirectURI(raw string) error {
	if raw == "" || strings.ContainsFunc(raw, unicode.IsSpace) {
		return errors.New("redirect_uri must be a non-empty URI without spaces")
	}
	u, err := url.Parse(raw)
	if err != nil || u.Scheme == "" {
		return errors.New("redirect_uri must be an absolute URI")
	}
	if strings.Contains(raw, "#") {
		return errors.New("redirect_uri must not include a fragment")
	}
	if u.User != nil {
		return errors.New("redirect_uri must not include user information")
	}
	switch u.Scheme {
	case "https":
		if u.Hostname() == "" {
			return errors.New("https redirect_uri must include a host")
		}
	case "http":
		switch strings.ToLower(u.Hostname()) {
		case "127.0.0.1", "localhost", "::1":
		default:
			return errors.New("http redirect_uri must use 127.0.0.1, localhost or [::1]")
		}
	default:
		if slices.Contains(reservedRedirectSchemes, u.Scheme) {
			return errors.New("redirect_uri must use https, loopback http or a private-use scheme")
		}
	}
	return nil
}

// POST /oauth/register — RFC 7591 Dynamic Client Registration (public clients).
func (s *Server) register(w http.ResponseWriter, r *http.Request) {
	body, err := io.ReadAll(io.LimitReader(r.Body, 1<<20))
	if err != nil {
		writeOAuthError(w, http.StatusBadRequest, "invalid_client_metadata", "bad body")
		return
	}
	var meta struct {
		RedirectURIs            []string `json:"redirect_uris"`
		ClientName              string   `json:"client_name"`
		TokenEndpointAuthMethod string   `json:"token_endpoint_auth_method"`
		GrantTypes              []string `json:"grant_types"`
		ResponseTypes           []string `json:"response_types"`
		Scope                   string   `json:"scope"`
	}
	if err := json.Unmarshal(body, &meta); err != nil {
		writeOAuthError(w, http.StatusBadRequest, "invalid_client_metadata", "invalid json")
		return
	}
	if len(meta.RedirectURIs) == 0 {
		writeOAuthError(w, http.StatusBadRequest, "invalid_redirect_uri", "redirect_uris required")
		return
	}
	for _, u := range meta.RedirectURIs {
		if err := checkRedirectURI(u); err != nil {
			writeOAuthError(w, http.StatusBadRequest, "invalid_redirect_uri", err.Error())
			return
		}
	}
	authMethod := meta.TokenEndpointAuthMethod
	if authMethod == "" {
		authMethod = "none"
	}
	grants := meta.GrantTypes
	if len(grants) == 0 {
		grants = []string{"authorization_code", "refresh_token"}
	}
	if !slices.Contains(grants, "authorization_code") {
		writeOAuthError(w, http.StatusBadRequest, "invalid_client_metadata", "authorization_code required")
		return
	}

	idRaw := make([]byte, 16)
	if _, err := rand.Read(idRaw); err != nil {
		writeOAuthError(w, http.StatusInternalServerError, "server_error", "rng failed")
		return
	}
	clientID := "ogc_" + base64.RawURLEncoding.EncodeToString(idRaw)

	var secret, secretHash string
	if authMethod != "none" {
		secRaw := make([]byte, 24)
		if _, err := rand.Read(secRaw); err != nil {
			writeOAuthError(w, http.StatusInternalServerError, "server_error", "rng failed")
			return
		}
		secret = base64.RawURLEncoding.EncodeToString(secRaw)
		secretHash = hashSecret(secret)
	}

	c := store.OAuthClient{
		ClientID:                clientID,
		ClientSecretHash:        secretHash,
		ClientName:              meta.ClientName,
		RedirectURIs:            meta.RedirectURIs,
		GrantTypes:              grants,
		TokenEndpointAuthMethod: authMethod,
		Created:                 time.Now().UTC().Format(time.RFC3339),
	}
	if err := s.ST.SaveOAuthClient(c); err != nil {
		writeOAuthError(w, http.StatusInternalServerError, "server_error", "persist failed")
		return
	}

	writeJSON(w, http.StatusCreated, struct {
		ClientID                string   `json:"client_id"`
		ClientIDIssuedAt        int64    `json:"client_id_issued_at"`
		RedirectURIs            []string `json:"redirect_uris"`
		GrantTypes              []string `json:"grant_types"`
		ResponseTypes           []string `json:"response_types"`
		TokenEndpointAuthMethod string   `json:"token_endpoint_auth_method"`
		ClientName              string   `json:"client_name"`
		ClientSecret            string   `json:"client_secret,omitempty"`
	}{
		ClientID: clientID, ClientIDIssuedAt: time.Now().Unix(), RedirectURIs: meta.RedirectURIs,
		GrantTypes: grants, ResponseTypes: []string{"code"}, TokenEndpointAuthMethod: authMethod,
		ClientName: meta.ClientName, ClientSecret: secret,
	})
}
