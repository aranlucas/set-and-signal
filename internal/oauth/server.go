// Package oauth verifies shared Better Auth tokens for the web and MCP clients.
package oauth

import (
	"context"
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
	"errors"
	"net/http"
	"slices"
	"strings"
	"time"

	"github.com/coreos/go-oidc/v3/oidc"
	"github.com/go-chi/chi/v5"
	mcpauth "github.com/modelcontextprotocol/go-sdk/auth"
	"golang.org/x/oauth2"

	"github.com/aranlucas/set-and-signal/internal/auth"
	"github.com/aranlucas/set-and-signal/internal/config"
	"github.com/aranlucas/set-and-signal/internal/store"
)

const Issuer = "https://auth.aranlucas.workers.dev/api/auth"
const ScopeRead = "workset"
const callback = "/api/auth/callback"

type Server struct {
	Cfg              config.Config
	ST               *store.Store
	Sess             *auth.Sessions
	access, identity *oidc.IDTokenVerifier
	provider         *oidc.Provider
	client           oauth2.Config
}

func New(cfg config.Config, st *store.Store, sess *auth.Sessions) *Server {
	return NewWithJWKS(cfg, st, sess, Issuer+"/jwks")
}

func NewWithJWKS(cfg config.Config, st *store.Store, sess *auth.Sessions, jwks string) *Server {
	ctx := oidc.ClientContext(context.Background(), &http.Client{Timeout: 10 * time.Second})
	keys := oidc.NewRemoteKeySet(ctx, jwks)
	verifier := func(aud string) *oidc.IDTokenVerifier {
		return oidc.NewVerifier(Issuer, keys, &oidc.Config{ClientID: aud, SupportedSigningAlgs: []string{"RS256"}})
	}
	s := &Server{Cfg: cfg, ST: st, Sess: sess}
	s.access = verifier(s.ResourceURI())
	s.identity = verifier(cfg.SharedClientID)
	s.provider = (&oidc.ProviderConfig{IssuerURL: Issuer, UserInfoURL: Issuer + "/oauth2/userinfo"}).NewProvider(ctx)
	s.client = oauth2.Config{
		ClientID: cfg.SharedClientID, ClientSecret: cfg.SharedClientSecret,
		RedirectURL: cfg.PublicURL + callback,
		Scopes:      []string{"openid", "profile", "email"},
		Endpoint:    oauth2.Endpoint{AuthStyle: oauth2.AuthStyleInHeader, AuthURL: Issuer + "/oauth2/authorize", TokenURL: Issuer + "/oauth2/token"},
	}
	return s
}

func (s *Server) ResourceURI() string { return s.Cfg.PublicURL + "/mcp" }

func (s *Server) ResourceMetadataURL() string {
	return s.Cfg.PublicURL + "/.well-known/oauth-protected-resource"
}

func (s *Server) ProviderIDs() []string { return []string{"shared"} }

func (s *Server) Mount(r chi.Router) {
	r.Get("/.well-known/oauth-protected-resource", s.protectedResourceMetadata)
	r.Get("/.well-known/oauth-protected-resource/mcp", s.protectedResourceMetadata)
	r.Get("/api/auth/login", s.login)
	r.Get(callback, s.finish)
}

func (s *Server) user(sub string) (*store.User, error) {
	if strings.TrimSpace(sub) == "" {
		return nil, mcpauth.ErrInvalidToken
	}
	var uid string
	err := s.ST.DB.QueryRow("SELECT user_id FROM oidc_identities WHERE provider='shared' AND subject=?", sub).Scan(&uid)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, mcpauth.ErrInvalidToken
	}
	if err != nil {
		return nil, errors.New("identity lookup unavailable")
	}
	if uid == "" {
		return nil, mcpauth.ErrInvalidToken
	}
	u, err := s.ST.UserByID(uid)
	if err != nil {
		return nil, errors.New("user lookup unavailable")
	}
	if u == nil || u.Disabled {
		return nil, mcpauth.ErrInvalidToken
	}
	return u, nil
}

func (s *Server) VerifyBearer(ctx context.Context, raw string) (*mcpauth.TokenInfo, error) {
	info, err := s.MCPToken(ctx, raw)
	if err != nil {
		return nil, err
	}
	if !slices.Contains(info.Scopes, ScopeRead) {
		return nil, mcpauth.ErrInvalidToken
	}
	return info, nil
}

// MCPToken leaves scope enforcement to the MCP SDK so it can issue an
// insufficient_scope challenge. REST callers use VerifyBearer instead.
func (s *Server) MCPToken(ctx context.Context, raw string) (*mcpauth.TokenInfo, error) {
	token, err := s.access.Verify(ctx, raw)
	if err != nil {
		return nil, mcpauth.ErrInvalidToken
	}
	var claims struct {
		Scope string `json:"scope"`
	}
	if token.Claims(&claims) != nil {
		return nil, mcpauth.ErrInvalidToken
	}
	u, err := s.user(token.Subject)
	if err != nil {
		return nil, err
	}
	return &mcpauth.TokenInfo{UserID: u.ID, Scopes: strings.Fields(claims.Scope), Expiration: token.Expiry}, nil
}

// Bind state and nonce to the browser's random PKCE verifier without exposing it.
func binding(label, verifier string) string {
	sum := sha256.Sum256([]byte(label + ":" + verifier))
	return hex.EncodeToString(sum[:])
}

func (s *Server) flowCookie(value string, age int) *http.Cookie {
	return &http.Cookie{Name: "shared_login", Value: value, Path: callback, HttpOnly: true, Secure: strings.HasPrefix(s.Cfg.PublicURL, "https://"), SameSite: http.SameSiteLaxMode, MaxAge: age}
}

// Keep the OAuth resource and Convex issuer stable. Only the browser callback
// follows the exact production hostname that received the login cookie.
func (s *Server) browserClient(r *http.Request) oauth2.Config {
	client := s.client
	if s.Cfg.PublicURL == "https://opengym2.up.railway.app" && r.Host == "gym.lucasarango.space" {
		client.RedirectURL = "https://gym.lucasarango.space" + callback
	}
	return client
}

func (s *Server) login(w http.ResponseWriter, r *http.Request) {
	verifier := oauth2.GenerateVerifier()
	http.SetCookie(w, s.flowCookie(verifier, 600))
	w.Header().Set("Cache-Control", "no-store")
	client := s.browserClient(r)
	http.Redirect(w, r, client.AuthCodeURL(binding("state", verifier), oidc.Nonce(binding("nonce", verifier)), oauth2.S256ChallengeOption(verifier)), http.StatusFound)
}

func (s *Server) finish(w http.ResponseWriter, r *http.Request) {
	cookie, err := r.Cookie("shared_login")
	http.SetCookie(w, s.flowCookie("", -1))
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("Referrer-Policy", "no-referrer")
	q := r.URL.Query()
	if err != nil || cookie.Value == "" || q.Get("state") != binding("state", cookie.Value) || q.Get("code") == "" {
		http.Error(w, "Invalid sign-in request", 400)
		return
	}
	ctx, cancel := context.WithTimeout(r.Context(), 10*time.Second)
	defer cancel()
	id, err := s.browserIdentity(ctx, s.browserClient(r), q.Get("code"), cookie.Value)
	if err != nil {
		http.Error(w, "Invalid identity", 401)
		return
	}
	// Shared Auth decides who has an account, so a verified first sign-in needs no local approval.
	if err := s.ST.EnsureSharedUser(id.subject, id.name); err != nil {
		http.Error(w, "Sign-in is unavailable. Try again.", 500)
		return
	}
	u, err := s.user(id.subject)
	if err != nil {
		http.Error(w, "This account is disabled.", 403)
		return
	}
	s.setSessionCookie(w, u)
	http.Redirect(w, r, "/", http.StatusSeeOther)
}

func (s *Server) setSessionCookie(w http.ResponseWriter, u *store.User) {
	http.SetCookie(w, s.Sess.Cookie(u.ID, u.SV, s.Cfg.PublicURL))
}

type browserIdentity struct{ subject, name string }

// Only the verified subject selects a profile. The name is used once, to create it.
func (s *Server) browserIdentity(ctx context.Context, client oauth2.Config, code, verifier string) (browserIdentity, error) {
	tokens, err := client.Exchange(ctx, code, oauth2.VerifierOption(verifier))
	if err != nil {
		return browserIdentity{}, err
	}
	raw, _ := tokens.Extra("id_token").(string)
	id, err := s.identity.Verify(ctx, raw)
	if err != nil || strings.TrimSpace(id.Subject) == "" || id.Nonce != binding("nonce", verifier) {
		return browserIdentity{}, errors.New("invalid identity")
	}
	info, err := s.provider.UserInfo(ctx, oauth2.StaticTokenSource(tokens))
	if err != nil || info.Subject != id.Subject {
		return browserIdentity{}, errors.New("invalid UserInfo subject")
	}
	var claims struct {
		Name string `json:"name"`
	}
	if err := info.Claims(&claims); err != nil {
		return browserIdentity{}, errors.New("invalid UserInfo claims")
	}
	return browserIdentity{subject: id.Subject, name: claims.Name}, nil
}
