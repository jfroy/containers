package main

import (
	"crypto/ed25519"
	"crypto/rand"
	"crypto/x509"
	"encoding/pem"
	"math/big"
	"net"
	"os"
	"path/filepath"
	"testing"
	"time"

	helpers "github.com/jfroy/containers/tests"
	"github.com/stretchr/testify/require"
)

// One temporary identity serves both ends of the loopback mTLS test.
func peerCredentials(t *testing.T) string {
	t.Helper()
	pub, key, err := ed25519.GenerateKey(rand.Reader)
	require.NoError(t, err)
	tmpl := &x509.Certificate{
		SerialNumber: big.NewInt(1),
		NotBefore:    time.Now().Add(-time.Minute),
		NotAfter:     time.Now().Add(time.Hour),
		IPAddresses:  []net.IP{net.ParseIP("127.0.0.1")},
		DNSNames:     []string{"tracearr-peer-geo"},
		ExtKeyUsage:  []x509.ExtKeyUsage{x509.ExtKeyUsageServerAuth, x509.ExtKeyUsageClientAuth},
	}
	der, err := x509.CreateCertificate(rand.Reader, tmpl, tmpl, pub, key)
	require.NoError(t, err)
	priv, err := x509.MarshalPKCS8PrivateKey(key)
	require.NoError(t, err)
	dir := filepath.Join(t.TempDir(), "silo-peer-geo")
	require.NoError(t, os.Mkdir(dir, 0700))
	for _, name := range []string{"tls.crt", "ca.crt"} {
		require.NoError(t, os.WriteFile(filepath.Join(dir, name), pem.EncodeToMemory(&pem.Block{Type: "CERTIFICATE", Bytes: der}), 0600))
	}
	require.NoError(t, os.WriteFile(filepath.Join(dir, "tls.key"), pem.EncodeToMemory(&pem.Block{Type: "PRIVATE KEY", Bytes: priv}), 0600))
	return dir
}

func TestPeerGeo(t *testing.T) {
	image := helpers.GetTestImage("ghcr.io/jfroy/tracearr:rolling")
	config := &helpers.ContainerConfig{
		Env: map[string]string{"DATABASE_URL": "postgres://localhost/unused"},
		Files: []helpers.FileToCopy{
			{HostPath: peerCredentials(t), ContainerPath: "/etc/silo-peer-geo", Mode: 0755},
			{HostPath: "testdata/peer-geo.mjs", ContainerPath: "/app/peer-geo.mjs"},
		},
	}
	helpers.RequireCommandSucceeds(t, image, config, "node", "/app/peer-geo.mjs")
}
