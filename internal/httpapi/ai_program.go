package httpapi

import (
	"context"
	"crypto/rand"
	"encoding/json/v2"
	"errors"
	"net/http"
	"strconv"
	"strings"

	"github.com/modelcontextprotocol/go-sdk/mcp"

	"github.com/aranlucas/set-and-signal/internal/ai"
	"github.com/aranlucas/set-and-signal/internal/exercises"
	"github.com/aranlucas/set-and-signal/internal/training"
	"github.com/aranlucas/set-and-signal/internal/validation"
)

// Both transports return a draft. The only writes still go through the normal
// planner save or preview_program / set_program with its revision guard.
type programRequest struct {
	Prompt         string `json:"prompt" jsonschema:"Goal and constraints such as available equipment and minutes per workout" validate:"required,max=1200"`
	Days           []int  `json:"days,omitempty" jsonschema:"Ordered distinct weekdays (Sunday 0 through Saturday 6). Omit for one unscheduled workout." validate:"max=7,unique,dive,gte=0,lte=6"`
	RoutineID      string `json:"routineId,omitempty" jsonschema:"Optional saved routine to share with the provider as a starting point" validate:"max=200"`
	IncludeHistory bool   `json:"includeHistory,omitzero" jsonschema:"Opt in to sharing exercises and completed sets from up to eight recent workouts with the provider"`
}

type programDraft struct {
	Summary  string                `json:"summary"`
	Unit     string                `json:"unit"`
	Routines []training.MCPRoutine `json:"routines"`
	Week     training.WeekSchedule `json:"week"`
}

func (s *Server) postAIProgram(w http.ResponseWriter, r *http.Request) {
	u := s.requireAnyAuth(w, r)
	if u == nil {
		return
	}
	var input programRequest
	if !readJSON(w, r, &input) {
		return
	}
	draft, status, err := s.draftProgram(r.Context(), u.ID, input)
	if err != nil {
		writeErr(w, status, err.Error())
		return
	}
	writeJSON(w, http.StatusOK, draft)
}

func (s *Server) draftProgramTool(ctx context.Context, _ *mcp.CallToolRequest, input programRequest) (*mcp.CallToolResult, programDraft, error) {
	draft, _, err := s.draftProgram(ctx, mcpUID(ctx), input)
	return nil, draft, err
}

// Keep prompts bounded. Include common movements across equipment types, plus
// exercises from the selected routine (including the user's own exercises).
const programExercises = `0043 1760 1004 1685 0739 0085 1023 0032 1459 0025 0047 0577
0289 0662 0251 0426 1456 0603 0997 0405 0027 0293 0988 1350 1323 2330 0579 1429
0031 0294 0313 0968 0241 0430 0178 0334 0585 0586 0599 0605 0417 1373 0472 0274
3666 2138 2141 0685 0549 2133 1460 1326 0652 3561 0735 2612 1160 0336 0499 3665`

type programContext struct {
	Prompt    string                             `json:"prompt"`
	Days      []int                              `json:"days"`
	Unit      string                             `json:"unit"`
	Options   map[string]string                  `json:"options"`
	Reference []training.MCPExConfig             `json:"reference,omitempty"`
	History   [][]training.MCPDigestWorkoutEntry `json:"history,omitempty"`
}

func programData(input programRequest, view training.TrainingData) (programContext, error) {
	d := programContext{Prompt: input.Prompt, Days: input.Days, Unit: view.Unit, Options: map[string]string{}}
	for id := range strings.FieldsSeq(programExercises) {
		if exercise, ok := exercises.Lookup(id); ok {
			d.Options[id] = exercise.N
		}
	}
	if input.RoutineID != "" {
		for _, routine := range view.Routines {
			if routine.ID == input.RoutineID {
				for _, entry := range routine.Ex {
					if exercise, ok := exercises.Lookup(entry.ID); ok {
						d.Options[entry.ID] = exercise.N
					} else {
						for _, custom := range view.CustomEx {
							if custom.ID == entry.ID {
								d.Options[entry.ID] = custom.N
								break
							}
						}
					}
					entry.Fivefold, entry.Cue = nil, nil
					d.Reference = append(d.Reference, entry)
				}
				break
			}
		}
		if len(d.Reference) == 0 {
			return programContext{}, errors.New("choose a saved routine with exercises")
		}
	}
	if input.IncludeHistory {
		for _, w := range training.BuildDigest(view, nil, "").LastWorkouts {
			for i := range w.Entries {
				w.Entries[i].Target = nil
			}
			d.History = append(d.History, w.Entries)
		}
	}
	return d, nil
}

func (s *Server) draftProgram(ctx context.Context, uid string, input programRequest) (programDraft, int, error) {
	input.Prompt = strings.TrimSpace(input.Prompt)
	if err := validation.Struct(input); err != nil {
		return programDraft{}, http.StatusBadRequest, err
	}
	if !s.aiEnabled() {
		return programDraft{}, http.StatusServiceUnavailable, errors.New("AI planning is not configured on this instance")
	}
	view, err := s.loadTrainingData(uid)
	if err != nil {
		return programDraft{}, http.StatusInternalServerError, errors.New("could not read training profile")
	}
	data, err := programData(input, view)
	if err != nil {
		return programDraft{}, http.StatusBadRequest, err
	}
	raw, err := json.Marshal(data)
	if err != nil || len(raw) > 120000 {
		return programDraft{}, http.StatusRequestEntityTooLarge, errors.New("training summary too large; try without history")
	}
	plan, err := s.AI.DraftProgram(ctx, raw)
	if err != nil {
		return programDraft{}, http.StatusBadGateway, errors.New("could not generate a plan; please try again")
	}
	draft, err := validateProgram(plan, data)
	if err != nil {
		return programDraft{}, http.StatusBadGateway, err
	}
	return draft, http.StatusOK, nil
}

func validateProgram(plan ai.Program, data programContext) (programDraft, error) {
	invalid := errors.New("AI returned an invalid workout; try again")
	if validation.Struct(plan) != nil || len(plan.Workouts) != max(1, len(data.Days)) {
		return programDraft{}, invalid
	}
	draft := programDraft{Summary: plan.Summary, Unit: data.Unit, Week: training.WeekSchedule{}}
	for i, workout := range plan.Workouts {
		id := "draft-" + rand.Text()
		input := training.MCPRoutineInput{ID: &id, Name: workout.Name}
		seen := map[string]bool{}
		for _, item := range workout.Ex {
			if data.Options[item.ID] == "" || seen[item.ID] || item.Mode != "cardio" && item.Speed != nil {
				return programDraft{}, invalid
			}
			seen[item.ID] = true
			cfg := training.MCPExConfig{ID: item.ID, Sets: new(float64(item.Sets)), Mode: &item.Mode, Weight: item.Weight}
			if exercise, ok := exercises.Lookup(item.ID); ok && exercise.EQ == "body weight" && item.Mode != "cardio" {
				cfg.Bodyweight = new(true)
			}
			switch item.Mode {
			case "reps":
				if item.Target > 100 {
					return programDraft{}, invalid
				}
				cfg.Reps = new(float64(item.Target))
			case "time":
				cfg.Sec = new(float64(item.Target))
			case "cardio":
				if item.Target > 180 || item.Weight != nil {
					return programDraft{}, invalid
				}
				cfg.Min, cfg.Speed = new(float64(item.Target)), item.Speed
			}
			input.Ex = append(input.Ex, cfg)
		}
		routine, err := normalizeRoutine(input)
		if err != nil {
			return programDraft{}, invalid
		}
		draft.Routines = append(draft.Routines, routine)
		if len(data.Days) > 0 {
			draft.Week[strconv.Itoa(data.Days[i])] = []training.MCPDaySession{{RoutineID: id}}
		}
	}
	return draft, nil
}
