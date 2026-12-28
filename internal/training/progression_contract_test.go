package training

import (
	"testing"
	"time"
)

func repsEntry(id string, target *MCPExConfig, reps ...float64) MCPWorkoutEntry {
	sets := make([]MCPLoggedSet, len(reps))
	for i, r := range reps {
		sets[i] = MCPLoggedSet{Done: true, W: new(0.0), R: new(r)}
	}
	return MCPWorkoutEntry{ID: id, Target: target, Sets: sets}
}

// A session saved without a rep or time target must not turn the plan's value into 0.
func TestBodyweightAndTimedHoldsFallBackToThePlan(t *testing.T) {
	plan := MCPExConfig{ID: "0662", Sets: new(3.0), Reps: new(10.0)}
	state := TrainingData{Unit: "lb", Workouts: []MCPWorkout{{D: "2026-08-24", Entries: []MCPWorkoutEntry{
		repsEntry("0662", &MCPExConfig{ID: "0662", Sets: new(3.0)}, 10, 10, 10),
	}}}}
	got := NextProgression(state, plan, MCPRoutine{})
	if got.Reps == nil || *got.Reps != 10 {
		t.Fatalf("bodyweight prescription = %#v, want the planned 10 reps kept", got)
	}
	state.Workouts[0].Entries[0].Sets[2].R = new(8.0)
	got = NextProgression(state, plan, MCPRoutine{})
	if got.Kind != "hold" || got.Reps == nil || *got.Reps != 10 {
		t.Fatalf("short bodyweight session = %#v, want hold at planned 10", got)
	}

	timed := MCPExConfig{ID: "plank", Mode: new("time"), Prog: new("time"), Sets: new(2.0), Sec: new(30.0)}
	short := MCPWorkoutEntry{ID: "plank", Target: &MCPExConfig{ID: "plank", Mode: new("time"), Sets: new(2.0)},
		Sets: []MCPLoggedSet{{Done: true, Sec: new(20.0)}, {Done: true, Sec: new(20.0)}}}
	got = NextProgression(TrainingData{Workouts: []MCPWorkout{{Entries: []MCPWorkoutEntry{short}}}}, timed, MCPRoutine{})
	if got.Kind != "hold" || got.Sec == nil || *got.Sec != 30 {
		t.Fatalf("short timed session = %#v, want hold at planned 30", got)
	}
}

// Old timed sessions are not reps sessions after the exercise changes mode.
func TestProgressionIgnoresSessionsFromAnotherMode(t *testing.T) {
	state := TrainingData{Unit: "lb", Workouts: []MCPWorkout{{Entries: []MCPWorkoutEntry{{
		ID: "1760", Target: &MCPExConfig{ID: "1760", Mode: new("time"), Sets: new(1.0), Sec: new(30.0)},
		Sets: []MCPLoggedSet{{Done: true, W: new(20.0), Sec: new(30.0)}},
	}}}}}
	got := NextProgression(state, MCPExConfig{ID: "1760", Mode: new("reps"), Sets: new(1.0), Reps: new(8.0), Weight: new(20.0)}, MCPRoutine{})
	if got.Kind != "first" {
		t.Fatalf("kind = %q (weight %v), want first", got.Kind, got.Weight)
	}
}

// The exercise's own policy beats the routine's, in both the read and the save step.
func TestExerciseProgOffOverridesFivefoldRoutine(t *testing.T) {
	routine := MCPRoutine{ID: "r", Name: "R", Prog: new("fivefold"), Ex: []MCPExConfig{
		{ID: "1760", Sets: new(3.0), Reps: new(8.0), Weight: new(100.0), Prog: new("off")},
	}}
	data := TrainingData{Unit: "lb", Routines: []MCPRoutine{routine}}
	if got := NextProgression(data, routine.Ex[0], routine); got.Policy != "off" {
		t.Fatalf("policy = %q, want off", got.Policy)
	}
	_, _, err := LogExerciseSets(&data, MCPLogExerciseSetsInput{
		ExerciseID: "1760", D: new("2026-08-24"), RoutineID: new("r"),
		Sets: []MCPLogExerciseSet{{W: new(100.0), R: 8}, {W: new(100.0), R: 8}, {W: new(100.0), R: 8}},
	}, time.Date(2026, 8, 24, 18, 0, 0, 0, time.UTC))
	if err != nil {
		t.Fatal(err)
	}
	saved := data.Routines[0].Ex[0]
	if saved.Weight == nil || *saved.Weight != 100 || saved.Fivefold != nil {
		t.Fatalf("exercise with prog off was changed by Fivefold: %#v", saved)
	}
	// Without an override the routine's Fivefold policy still applies.
	plain := MCPExConfig{ID: "1760", Sets: new(3.0), Reps: new(8.0), Weight: new(100.0)}
	if got := NextProgression(data, plain, routine); got.Policy != "fivefold" {
		t.Fatalf("policy = %q, want fivefold", got.Policy)
	}
}

// At the rep ceiling with no room for another set, the plan holds instead of exceeding repsMax.
func TestBodyweightAtSetAndRepCeilingHolds(t *testing.T) {
	cfg := MCPExConfig{ID: "0662", Sets: new(6.0), Reps: new(15.0), RepsMax: new(15.0)}
	state := TrainingData{Workouts: []MCPWorkout{{Entries: []MCPWorkoutEntry{
		repsEntry("0662", &cfg, 15, 15, 15, 15, 15, 15),
	}}}}
	got := NextProgression(state, cfg, MCPRoutine{})
	if got.Kind != "hold" || got.Reps == nil || *got.Reps != 15 || got.Sets != nil {
		t.Fatalf("got %#v, want hold at 15 reps without extra sets", got)
	}
	// Below six sets a set is added and the reps reset.
	cfg.Sets = new(5.0)
	state.Workouts[0].Entries[0] = repsEntry("0662", &cfg, 15, 15, 15, 15, 15)
	got = NextProgression(state, cfg, MCPRoutine{})
	if got.Kind != "up" || got.Sets == nil || *got.Sets != 6 {
		t.Fatalf("got %#v, want up with 6 sets", got)
	}
}

// Weeks start on Monday, so a Sunday asOf still includes Monday to Saturday.
func TestMuscleBalanceWeekStartsOnMonday(t *testing.T) {
	state := TrainingData{Workouts: []MCPWorkout{
		{D: "2026-08-26", Entries: []MCPWorkoutEntry{{ID: "0025", Sets: []MCPLoggedSet{{Done: true}}}}},
		{D: "2026-08-23", Entries: []MCPWorkoutEntry{{ID: "0025", Sets: []MCPLoggedSet{{Done: true}, {Done: true}}}}},
	}}
	sunday := MuscleBalance(state, "2026-08-30", 7)
	if sunday.All.Load["chest"] != 1 {
		t.Fatalf("Sunday window chest = %v, want 1 (previous Sunday excluded)", sunday.All.Load["chest"])
	}
	monday := MuscleBalance(state, "2026-08-24", 7)
	if monday.All.Load["chest"] != 0 {
		t.Fatalf("Monday window chest = %v, want 0 (previous Sunday is last week)", monday.All.Load["chest"])
	}
}

// An explicit Bodyweight=false means the exercise is loaded even if the catalog says body weight.
func TestExplicitBodyweightOffMakesCatalogBodyweightLiftLoaded(t *testing.T) {
	if isLoadedRepsExercise(MCPExConfig{ID: "0662"}) {
		t.Fatal("unset bodyweight on a body weight exercise should stay bodyweight")
	}
	if !isLoadedRepsExercise(MCPExConfig{ID: "0662", Bodyweight: new(false)}) {
		t.Fatal("explicit bodyweight=false should be loaded")
	}
	if isLoadedRepsExercise(MCPExConfig{ID: "1760", Bodyweight: new(true)}) {
		t.Fatal("explicit bodyweight=true should not be loaded")
	}
}

// Sets of a deleted custom exercise keep counting through the saved snapshot.
func TestMuscleBalanceUsesSnapshotOfDeletedCustomExercise(t *testing.T) {
	state := TrainingData{Workouts: []MCPWorkout{{D: "2026-08-26", Entries: []MCPWorkoutEntry{{
		ID: "deleted", Sets: []MCPLoggedSet{{Done: true}},
		MuscleSnapshot: &MCPMuscleSnapshot{N: "Cable Press", MuscleWeights: map[string]float64{"chest": 1, "triceps": .5}},
	}}}}}
	got := MuscleBalance(state, "2026-08-28", 0)
	if got.All.Load["chest"] != 1 || got.All.Load["triceps"] != .5 {
		t.Fatalf("loads = %v", got.All.Load)
	}
}
