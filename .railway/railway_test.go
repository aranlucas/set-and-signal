package main

import (
	"encoding/json"
	"reflect"
	"testing"
)

// The Railway CLI evaluates Railway().Graph() as JSON. Pin the service build
// block so the app keeps its Railpack build and its deploy skip rules. Railway
// applies negated watch patterns only after a preceding include, so "**" must
// stay first or every commit would stop deploying.
func TestServiceBuildConfig(t *testing.T) {
	raw, err := json.Marshal(Railway().Graph())
	if err != nil {
		t.Fatal(err)
	}
	var graph struct {
		Resources []struct {
			Address string         `json:"address"`
			Build   map[string]any `json:"build"`
		} `json:"resources"`
	}
	if err := json.Unmarshal(raw, &graph); err != nil {
		t.Fatal(err)
	}

	want := map[string]any{
		"builder":          "RAILPACK",
		"buildEnvironment": "V3",
		"watchPatterns": []any{
			"**",
			"!/.github/workflows/**",
			"!/.github/dependabot.yml",
			"!/.github/dependabot.yaml",
		},
	}
	for _, r := range graph.Resources {
		if r.Address != "service.opengym2-demo" {
			continue
		}
		if !reflect.DeepEqual(r.Build, want) {
			t.Fatalf("build = %#v, want %#v", r.Build, want)
		}
		return
	}
	t.Fatal("service.opengym2-demo not found in graph")
}
