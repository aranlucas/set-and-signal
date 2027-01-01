package training

import (
	"encoding/json/jsontext"
	"encoding/json/v2"
	"reflect"
	"testing"
)

// The app applies its own progression before it uploads a workout, and the
// server finalizes the same record afterwards. These cases store what the app
// uploaded; finalizing must leave the app's plan and every setting in place.
func TestFinalizeWorkoutKeepsThePlanTheAppSaved(t *testing.T) {
	for _, tc := range []struct{ name, routines, workouts string }{
		{
			"5/3/1 settings",
			`[{"id":"r","name":"Strength","emoji":"barbell","note":"Belt on top sets","prog":"linear","ex":[{"id":"0043","sets":3,"reps":5,"weight":100,"prog":"off","program":"531","trainingMax":120,"inc":5,"failure":"last","cue":"Brace","backups":["0739"]}]}]`,
			`[{"id":"w","d":"2026-12-28","start":1,"end":2,"routineId":"r","name":"Strength","prs":[],"vol":1,"entries":[{"id":"0043","topW":null,"muscleSnapshot":{"n":"Squat","bp":"upper legs","muscleWeights":{"gluteal":1,"quadriceps":0.4,"hamstring":0.4,"calves":0.4,"lower-back":0.4}},"target":{"id":"0043","sets":3,"reps":5,"weight":100,"prog":"off","program":"531","trainingMax":120},"sets":[{"w":78,"r":5,"left":3,"done":true},{"w":90,"r":5,"done":true},{"w":102,"r":8,"amrap":true,"done":true}]}]}]`,
		},
		{
			"program without a saved weight",
			`[{"id":"r","name":"Triple","emoji":"","ex":[{"id":"0025","sets":3,"reps":5,"program":"triple","maxSets":5,"repsMin":5,"repsMax":8}]}]`,
			`[{"id":"w","d":"2026-12-28","start":1,"end":2,"routineId":"r","name":"Triple","prs":[],"vol":1,"entries":[{"id":"0025","target":{"id":"0025","sets":3,"reps":5,"program":"triple"},"sets":[{"w":60,"r":5,"done":true},{"w":60,"r":5,"done":true},{"w":60,"r":5,"done":true}]}]}]`,
		},
		{
			"back-off sets after a completed top set",
			`[{"id":"r","name":"Bench","emoji":"","ex":[{"id":"0025","sets":3,"reps":5,"weight":102.5,"backoff":80,"backoffReps":4}]}]`,
			`[{"id":"w","d":"2026-12-28","start":1,"end":2,"routineId":"r","name":"Bench","prs":[],"vol":1,"entries":[{"id":"0025","target":{"id":"0025","sets":3,"reps":5,"weight":100,"backoff":80,"backoffReps":4},"sets":[{"w":100,"r":5,"done":true},{"w":80,"r":4,"done":true},{"w":80,"r":4,"done":true}]}]}]`,
		},
		{
			"double progression after a load jump",
			`[{"id":"r","name":"Bench","emoji":"","prog":"double","ex":[{"id":"0025","sets":3,"reps":8,"repsMax":10,"weight":62.5}]}]`,
			`[{"id":"w","d":"2026-12-28","start":1,"end":2,"routineId":"r","name":"Bench","prs":[],"vol":1,"entries":[{"id":"0025","target":{"id":"0025","sets":3,"reps":10,"weight":60},"sets":[{"w":60,"r":10,"done":true},{"w":60,"r":10,"done":true},{"w":60,"r":10,"done":true}]}]}]`,
		},
		{
			"bodyweight set already added",
			`[{"id":"r","name":"Push-ups","emoji":"","ex":[{"id":"0662","sets":4,"reps":10,"repsMin":10,"repsMax":15,"weight":0}]}]`,
			`[{"id":"w","d":"2026-12-28","start":1,"end":2,"routineId":"r","name":"Push-ups","prs":[],"vol":0,"entries":[{"id":"0662","target":{"id":"0662","sets":3,"reps":15,"repsMin":10,"repsMax":15},"sets":[{"w":0,"r":15,"done":true},{"w":0,"r":15,"done":true},{"w":0,"r":15,"done":true}]}]}]`,
		},
		{
			"bodyweight session after weighted ones",
			`[{"id":"r","name":"Dips","emoji":"","ex":[{"id":"0251","bodyweight":true,"sets":1,"reps":9,"weight":0}]}]`,
			`[{"id":"old","d":"2026-12-21","start":1,"end":2,"routineId":"r","name":"Dips","prs":[],"vol":80,"entries":[{"id":"0251","target":{"id":"0251","bodyweight":true,"sets":1,"reps":8,"weight":10},"sets":[{"w":10,"r":8,"done":true}]}]},{"id":"w","d":"2026-12-28","start":1,"end":2,"routineId":"r","name":"Dips","prs":[],"vol":0,"entries":[{"id":"0251","target":{"id":"0251","bodyweight":true,"sets":1,"reps":8,"weight":0},"sets":[{"w":0,"r":8,"done":true}]}]}]`,
		},
		{
			"1.25 kg increments",
			`[{"id":"r","name":"Press","emoji":"","ex":[{"id":"1456","sets":1,"reps":5,"weight":61.25,"inc":1.25}]}]`,
			`[{"id":"w","d":"2026-12-28","start":1,"end":2,"routineId":"r","name":"Press","prs":[],"vol":300,"entries":[{"id":"1456","target":{"id":"1456","sets":1,"reps":5,"weight":60},"sets":[{"w":60,"r":5,"done":true}]}]}]`,
		},
		{
			"equipment-adapted session",
			`[{"id":"r","name":"Hotel","emoji":"","prog":"linear","ex":[{"id":"0289","sets":1,"reps":10,"weight":0}]}]`,
			`[{"id":"w","d":"2026-12-28","start":1,"end":2,"routineId":"r","name":"Hotel","prs":[],"vol":200,"sessionPlan":{"sourceId":"s","sourceName":"Gym","equipment":["dumbbell"],"budgetMin":30,"restSec":60,"rows":[]},"entries":[{"id":"0289","target":{"id":"0289","sets":1,"reps":10},"sets":[{"w":20,"r":10,"done":true}]}]}]`,
		},
	} {
		t.Run(tc.name, func(t *testing.T) {
			st, repo := openTrainingRepositoryTest(t)
			if err := st.WriteState("u1", jsontext.Value(`{"unit":"kg","routines":`+tc.routines+`,"workouts":`+tc.workouts+`}`)); err != nil {
				t.Fatal(err)
			}
			if err := repo.FinalizeWorkout("u1", "w"); err != nil {
				t.Fatal(err)
			}
			raw, err := st.ReadState("u1")
			if err != nil {
				t.Fatal(err)
			}
			doc, err := decodeDocument(raw)
			if err != nil {
				t.Fatal(err)
			}
			assertSameJSON(t, "routines", doc["routines"], tc.routines)
			assertSameJSON(t, "workouts", doc["workouts"], tc.workouts)
		})
	}
}

// A changed record is re-encoded from the typed graph, so that graph has to
// carry every setting the app stores.
func TestEditedRoutineKeepsProgramSettings(t *testing.T) {
	st, repo := openTrainingRepositoryTest(t)
	if err := st.WriteState("u1", jsontext.Value(`{"unit":"kg","routines":[{"id":"r","name":"Mixed","emoji":"","note":"Warm up first","ex":[{"id":"0043","sets":3,"reps":5,"program":"531","trainingMax":120,"failure":"last","cue":"Brace","backups":["0739"]},{"id":"0025","sets":1,"reps":5,"weight":60,"backoff":80,"backoffReps":8,"maxSets":4}]}],"workouts":[{"id":"w","d":"2026-12-28","start":1,"end":2,"routineId":"r","name":"Mixed","prs":[],"vol":300,"entries":[{"id":"0025","sets":[{"w":60,"r":5,"done":true}]}]}]}`)); err != nil {
		t.Fatal(err)
	}
	if err := repo.FinalizeWorkout("u1", "w"); err != nil {
		t.Fatal(err)
	}
	raw, err := st.ReadState("u1")
	if err != nil {
		t.Fatal(err)
	}
	doc, err := decodeDocument(raw)
	if err != nil {
		t.Fatal(err)
	}
	assertSameJSON(t, "routines", doc["routines"], `[{"id":"r","name":"Mixed","emoji":"","note":"Warm up first","ex":[{"id":"0043","sets":3,"reps":5,"program":"531","trainingMax":120,"failure":"last","cue":"Brace","backups":["0739"]},{"id":"0025","sets":1,"reps":5,"weight":62.5,"backoff":80,"backoffReps":8,"maxSets":4}]}]`)
}

// Logging over MCP has no app-side progression, so the server itself must keep
// the top of a rep range once the aim drops to the bottom of it.
func TestDoubleProgressionKeepsItsRangeAcrossSessions(t *testing.T) {
	_, repo := openTrainingRepositoryTest(t)
	if err := repo.Mutate("u1", nil, func(data *TrainingData) error {
		data.Unit = "kg"
		data.Routines = []MCPRoutine{{ID: "r", Name: "Bench", Ex: []MCPExConfig{{ID: "0025", Sets: new(3.0), Reps: new(10.0), Weight: new(60.0), Prog: new("double")}}}}
		return nil
	}); err != nil {
		t.Fatal(err)
	}
	for i, want := range []struct{ reps, nextWeight, nextReps float64 }{
		{10, 62.5, 8}, {8, 62.5, 9}, {9, 62.5, 10}, {10, 65, 8},
	} {
		data, err := repo.Load("u1")
		if err != nil {
			t.Fatal(err)
		}
		cfg := data.Routines[0].Ex[0]
		set := MCPLoggedSet{Done: true, W: cfg.Weight, R: new(want.reps)}
		if _, err := repo.PutWorkout("u1", MCPWorkout{
			ID: string(rune('a' + i)), D: "2026-12-2" + string(rune('0'+i)), RoutineID: new("r"),
			Entries: []MCPWorkoutEntry{{ID: "0025", Target: &cfg, Sets: []MCPLoggedSet{set, set, set}}},
		}); err != nil {
			t.Fatal(err)
		}
		data, err = repo.Load("u1")
		if err != nil {
			t.Fatal(err)
		}
		if got := data.Routines[0].Ex[0]; *got.Weight != want.nextWeight || *got.Reps != want.nextReps {
			t.Fatalf("session %d: next %v kg × %v, want %v × %v", i+1, *got.Weight, *got.Reps, want.nextWeight, want.nextReps)
		}
	}
}

func assertSameJSON(t *testing.T, name string, got jsontext.Value, want string) {
	t.Helper()
	var gotValue, wantValue any
	if err := json.Unmarshal(got, &gotValue); err != nil {
		t.Fatal(err)
	}
	if err := json.Unmarshal([]byte(want), &wantValue); err != nil {
		t.Fatal(err)
	}
	if !reflect.DeepEqual(gotValue, wantValue) {
		t.Errorf("%s changed:\n got %s\nwant %s", name, got, want)
	}
}
