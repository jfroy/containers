package main

import (
	"testing"

	helpers "github.com/jfroy/containers/tests"
)

func Test(t *testing.T) {
	image := helpers.GetTestImage("ghcr.io/jfroy/samba:rolling")
	helpers.RequireFileExists(t, image, "/usr/local/bin/samba-container")
	helpers.RequireFileExists(t, image, "/usr/sbin/smbd")
	helpers.RequireCommandSucceeds(t, image, nil, "/usr/sbin/smbd", "--version")
	helpers.RequireCommandSucceeds(t, image, nil, "/usr/bin/net", "--version")
}
