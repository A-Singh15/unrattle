# Isolated native verifier example

`verify-container.sh` is an optional adapter for generation and the MCP verification tool. It reads one Rattle program from stdin. Include `fn main() {}` when checking helper functions alone. It builds a fixed, proof-enabled `rattle_binary` using the standard library and the default AnTT tactic. A zero exit status means the build passed. There is no command to run the binary or execute its tests. A passing build can therefore still contain a failing assertion or an incorrect specification.

Use a dedicated disposable x86-64 Linux VM with AVX2 for this experiment. [Upstream](https://github.com/anthropics/rattle#security-considerations) warns that Rattle is a research preview unsuitable for verifying hostile submissions. A container shares its host kernel. Keep public submissions disabled, place no secrets in the image, protect the Docker daemon and cap concurrent jobs and disk usage on the VM. The adapter is disabled until you supply an image and explicitly configure the verifier.

## Prepare a trusted image

1. Start from your own Linux image with GNU coreutils, Bash, gcc, a UTF-8 locale, a user and group with numeric ID 65532, and the real Bazel 9.3.1 executable at `/usr/local/bin/bazel`. The runtime has no network to let Bazelisk fetch tools.
2. In that image, place [the entire Rattle checkout](https://github.com/anthropics/rattle/tree/3237c1496bb7566637d2bacf51c67d8c984d4e56) at `/opt/rattle` including its sibling AnTT and x86-model trees. Follow the [bootstrap instructions](https://github.com/anthropics/rattle/blob/main/rattle/README.md#building-from-source) to produce `/opt/rattle/rattle/build/rattle`. This build needs network access, rustup and approximately 32 GiB of RAM. Keep private data, Docker volumes, custom repository overrides and shared build caches out of the image.
3. Tag your trusted base `local/rattle-bootstrap:ready`. Use the following Dockerfile as the final stage. Warm the cache inside the image at the exact runtime path and user. Network access is confined to image preparation. Review the build logs and resolve any missing dependencies before using it with generated code.

```dockerfile
FROM local/rattle-bootstrap:ready
USER root
WORKDIR /opt/rattle/rattle
ENV HOME=/home/verifier
RUN test -x build/rattle && test -x /usr/local/bin/bazel && \
    mkdir -p "$HOME" unrattle_check/src unrattle_check/proofs && \
    printf '%s\n' 'load("//bazel:rules.bzl", "rattle_binary")' \
      'rattle_binary(name = "program", deps = ["//library/std"], proved = True)' > unrattle_check/BUILD.bazel && \
    echo 'pub from Rattle.core.specs.Lemmas.Auto use auto as default_tactic' > unrattle_check/proofs/Lib.antt && \
    echo 'fn main() {}' > unrattle_check/src/main.rt && \
    chown -R 65532:65532 "$HOME" /opt/rattle/rattle
USER 65532:65532
RUN /usr/local/bin/bazel --batch --ignore_all_rc_files --output_user_root=/home/verifier/bazel build \
      --@rules_rust//rust/toolchain/channel=nightly --incompatible_strict_action_env \
      --jobs=4 --symlink_prefix=/ --spawn_strategy=local //unrattle_check:program
USER root
RUN chown -R root:root /opt/rattle && chmod -R go-w /opt/rattle
USER 65532:65532
```

## Test and enable

Save the Dockerfile in an empty build directory. Build there, then return to the Unrattle repository root.

```sh
docker build -t local/unrattle-verifier:ready .
```

```sh
export UNRATTLE_VERIFY_IMAGE="$(docker image inspect -f '{{.Id}}' local/unrattle-verifier:ready)"
export UNRATTLE_VERIFY="$PWD/scripts/verify-container.sh"
printf '%s\n' '#[unconfined]' 'fn main() { println!("Hello, Rattle!"); }' | "$UNRATTLE_VERIFY"
printf '%s\n' '#[total]' 'fn bad() -> u8 ensures { result ≡ 1 } { 0 }' 'fn main() {}' | "$UNRATTLE_VERIFY"
```

Require the first command to exit zero. Check that the second exits nonzero **with a proof failure for the false postcondition**. An infrastructure error does not validate this setup. If the runtime reports a missing external repository, repair the prewarming stage and repeat the checks. Do not enable network access during verification.

The adapter runs a fresh non-root container per call, drops capabilities and passes no host paths. It limits CPU, memory, processes, source size and wall time. The source package is a temporary filesystem. Bazel writes to the container’s disposable writable layer, which Docker removes on exit. No mutable cache survives across requests. The [Docker pull policy](https://docs.docker.com/reference/cli/docker/container/run/#pull) requires a local image. [Bazel](https://bazel.build/reference/command-line-reference) runs without user rc files, fetching or lockfile updates. A 100-second container deadline leaves room inside the default 120-second agent timeout. Use a prewarmed image and size your VM for the 16 GiB container limit.

This example needs a real image and a Linux Docker daemon. Check both the positive and negative controls on your host before enabling it. A supported model endpoint is configured separately in the [agent guide](../packages/agent/README.md).
