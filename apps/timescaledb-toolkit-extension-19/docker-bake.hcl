target "docker-metadata-action" {}

variable "APP" {
  default = "timescaledb-toolkit-extension-19"
}

variable "VERSION" {
  // renovate: datasource=github-tags depName=timescale/timescaledb-toolkit
  default = "1.30.0"
}

variable "SOURCE" {
  default = "https://github.com/timescale/timescaledb-toolkit"
}

group "default" {
  targets = ["image-local"]
}

target "image" {
  inherits = ["docker-metadata-action"]
  args = {
    PG_MAJOR = "19"
    EXT_VERSION = "${VERSION}"
  }
  labels = {
    "org.opencontainers.image.source" = "${SOURCE}"
  }
}

target "image-local" {
  inherits = ["image"]
  output = ["type=docker"]
  tags = ["${APP}:${VERSION}"]
}

target "image-all" {
  inherits = ["image"]
  platforms = [
    "linux/amd64",
    "linux/arm64"
  ]
}
