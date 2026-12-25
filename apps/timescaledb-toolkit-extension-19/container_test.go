package main

import (
	"testing"

	helpers "github.com/jfroy/containers/tests"
)

func Test(t *testing.T) {
	image := helpers.GetTestImage("ghcr.io/jfroy/timescaledb-toolkit-extension-19:rolling")
	helpers.RequireFileExists(t, image, "/share/extension/timescaledb_toolkit.control")
}
