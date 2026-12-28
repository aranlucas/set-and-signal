// Package training shares the generated exercise catalogue across deployables.
package training

import _ "embed"

// Catalog is generated from app/catalog/exercises.ts. Treat its bytes as read-only.
//go:embed catalog.json
var Catalog []byte
