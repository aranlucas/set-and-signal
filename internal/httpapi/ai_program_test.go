package httpapi

import (
	"encoding/json/v2"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/aranlucas/set-and-signal/internal/ai"
	"github.com/aranlucas/set-and-signal/internal/training"
)

func TestAIProgramTransports(t *testing.T) {
	e := newTestEnv(t)
	const path = "/api/ai/program"
	const request = `{"prompt":"Two strength days","days":[5,0]}`
	for _, tc := range []struct {
		cred, body string
		want       int
	}{
		{"", request, 401}, {"cookie", request, 503},
		{"bearer", `{"prompt":" "}`, 400},
		{"cookie", `{"prompt":"push","days":[2,2]}`, 400},
		{"cookie", `{"prompt":"push","days":[7]}`, 400},
		{"bearer", `{"prompt":"push","days":[-1]}`, 400},
		{"bearer", `{"prompt":"push","replace":true}`, 400},
	} {
		if resp, out := e.do("POST", path, tc.body, tc.cred); resp.StatusCode != tc.want {
			t.Fatalf("%s: status %d, %v", tc.body, resp.StatusCode, out)
		}
	}
	const strength = `{"name":"Strength","ex":[{"id":"0043","sets":5,"mode":"reps","target":5,"weight":45,"speed":null}]}`
	const cardio = `{"name":"Run","ex":[{"id":"0685","sets":1,"mode":"cardio","target":20,"weight":null,"speed":8}]}`
	stub := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		body, _ := io.ReadAll(r.Body)
		if !strings.Contains(string(body), `"name":"training_program"`) || !strings.Contains(string(body), `"strict":true`) || !strings.Contains(string(body), "barbell") {
			t.Error("missing structured schema or exercise options")
		}
		rows := strength
		if strings.Contains(string(body), "Two strength days") {
			rows += "," + cardio
		}
		reply := `{"summary":"Preview","workouts":[` + rows + `]}`
		w.Header().Set("Content-Type", "application/json")
		_, _ = fmt.Fprintf(w, `{"id":"resp_test","object":"response","status":"completed","output":[{"type":"message","role":"assistant","content":[{"type":"output_text","text":%q}]}]}`, reply)
	}))
	defer stub.Close()
	e.srv.AI = &ai.Client{APIKey: "test", Model: "test", BaseURL: stub.URL, HTTP: stub.Client()}
	resp, draft := e.do("POST", path, request, "cookie")
	if resp.StatusCode != 200 {
		t.Fatalf("program = %d %v", resp.StatusCode, draft)
	}
	routines := draft["routines"].([]any)
	week := draft["week"].(map[string]any)
	for i, day := range []string{"5", "0"} {
		routine := routines[i].(map[string]any)
		row := routine["ex"].([]any)[0].(map[string]any)
		slot := week[day].([]any)[0].(map[string]any)
		if slot["routineId"] != routine["id"] || i == 0 && row["reps"] != float64(5) || i == 1 && row["min"] != float64(20) {
			t.Fatalf("day %s mapped incorrectly: %v", day, draft)
		}
	}
	_, result := e.rpc(t, "POST", "/mcp", map[string]any{
		"jsonrpc": "2.0", "id": 1, "method": "tools/call", "params": map[string]any{"name": "draft_program", "arguments": map[string]any{"prompt": "One workout"}},
	}, map[string]string{"Authorization": "Bearer " + e.bearer})
	call, _ := result["result"].(map[string]any)
	got, _ := call["structuredContent"].(map[string]any)
	if got["summary"] != "Preview" || len(got["routines"].([]any)) != 1 || len(got["week"].(map[string]any)) != 0 {
		t.Fatalf("MCP = %v", result)
	}
	view, err := e.srv.loadTrainingData("u1")
	if err != nil || len(view.Routines) != 0 || len(view.Week) != 0 {
		t.Fatalf("draft changed stored data: %v %v", view, err)
	}
}

func TestAIProgramValidation(t *testing.T) {
	ctx, err := programData(programRequest{Prompt: "test"}, training.TrainingData{Unit: "lb"})
	if err != nil || len(ctx.Options) != len(strings.Fields(programExercises)) {
		t.Fatal("unknown exercise in planning catalog", err)
	}
	valid := ai.Exercise{ID: "0662", Mode: "reps", Sets: 3, Target: 10}
	check := func(e ai.Exercise, second bool) error {
		rows := []ai.Exercise{e}
		if second {
			rows = append(rows, e)
		}
		_, err := validateProgram(ai.Program{Workouts: []ai.Session{{Name: "Full body", Ex: rows}}}, ctx)
		return err
	}
	if check(valid, false) != nil || check(valid, true) == nil {
		t.Fatal("expected one valid entry, no duplicates")
	}
	for _, change := range []func(*ai.Exercise){
		func(e *ai.Exercise) { e.ID = "unknown" },
		func(e *ai.Exercise) { e.Mode = "duration" },
		func(e *ai.Exercise) { e.Sets = 13 },
		func(e *ai.Exercise) { e.Target = 101 },
		func(e *ai.Exercise) { e.Mode = "cardio"; e.Weight = new(100.0) },
		func(e *ai.Exercise) { e.Speed = new(3.0) },
		func(e *ai.Exercise) { e.Weight = new(-1.0) },
	} {
		e := valid
		change(&e)
		if check(e, false) == nil {
			t.Errorf("unexpected valid target %v", e)
		}
	}
	ctx.Days = []int{1, 2}
	if check(valid, false) == nil {
		t.Error("accepted too few workouts")
	}
}

func TestAIProgramDataOptIn(t *testing.T) {
	view := training.TrainingData{
		Unit:     "kg",
		Routines: []training.MCPRoutine{{ID: "a", Ex: []training.MCPExConfig{{ID: "custom"}}}},
		CustomEx: []training.MCPCustomExercise{{ID: "custom", N: "Custom press"}, {ID: "other", N: "Unrelated"}},
		Workouts: []training.MCPWorkout{{Name: "Private", BW: new(70.0), Entries: []training.MCPWorkoutEntry{{ID: "0025", Sets: []training.MCPLoggedSet{{W: new(50.0), R: new(5.0), Done: true}}}}}},
	}
	for _, share := range []bool{false, true} {
		input := programRequest{Prompt: "test", IncludeHistory: share}
		if share {
			input.RoutineID = "a"
		}
		data, err := programData(input, view)
		out, _ := json.Marshal(data)
		if err != nil || (len(data.History) > 0) != share || (data.Options["custom"] != "") != share || strings.Contains(string(out), "Private") || strings.Contains(string(out), "Unrelated") || strings.Contains(string(out), `"bw"`) {
			t.Fatalf("unexpected shared fields: %v %s", err, out)
		}
	}
}
