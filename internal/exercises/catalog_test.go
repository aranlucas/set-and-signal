package exercises

import "testing"

func TestLookupAndNameOf(t *testing.T) {
	e, ok := Lookup("0001")
	if !ok || e.N == "" {
		t.Fatalf("lookup 0001 = %v %v", e, ok)
	}
	if NameOf("0001", nil) != e.N {
		t.Fatalf("NameOf catalog")
	}
	custom := []Exercise{{ID: "cx1", N: "My Lift"}}
	if NameOf("cx1", custom) != "My Lift" {
		t.Fatal("custom name")
	}
}
