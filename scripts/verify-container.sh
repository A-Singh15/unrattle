#!/bin/sh
# Adapter for packages/agent/verify.ts. See VERIFIER.md for the image contract.
set -eu
image=${UNRATTLE_VERIFY_IMAGE:-}
case "$image" in
  ''|-*|*[!a-zA-Z0-9_./:@-]*)
    echo 'Set UNRATTLE_VERIFY_IMAGE to a trusted local verifier image ID.' >&2
    exit 2 ;;
esac
if [ "$#" -ne 0 ]; then
  echo 'Expected a single Rattle program on stdin, with no arguments.' >&2
  exit 2
fi

# Only stdin crosses into the container. Neither project files nor model
# credentials are mounted or forwarded. Use an independent internal deadline
# in case the surrounding agent terminates the Docker client.
exec docker run --rm --pull=never --interactive --init --network=none \
  --user=65532:65532 --cap-drop=ALL --security-opt=no-new-privileges=true \
  --cpus=4 --memory=16g --memory-swap=16g --pids-limit=512 \
  --ulimit=core=0:0 --log-driver=none --no-healthcheck \
  --tmpfs /tmp:rw,nosuid,nodev,size=512m,mode=1777 \
  --tmpfs /opt/rattle/rattle/unrattle_check:rw,nosuid,nodev,noexec,size=2m,uid=65532,gid=65532,mode=0700 \
  --workdir /opt/rattle/rattle --env HOME=/home/verifier \
  --entrypoint /usr/bin/timeout "$image" --kill-after=5s 100s /bin/sh -eu -c '
    umask 077
    mkdir unrattle_check/src unrattle_check/proofs
    src=unrattle_check/src/main.rt
    head -c 131073 > "$src"
    if [ ! -s "$src" ] || [ "$(wc -c < "$src")" -gt 131072 ]; then
      echo "Expected 1 to 131072 bytes of Rattle source." >&2
      exit 2
    fi
    cat > unrattle_check/BUILD.bazel << "BUILD"
load("//bazel:rules.bzl", "rattle_binary")
rattle_binary(name = "program", deps = ["//library/std"], proved = True)
BUILD
    echo "pub from Rattle.core.specs.Lemmas.Auto use auto as default_tactic" > unrattle_check/proofs/Lib.antt
    exec /usr/local/bin/bazel --batch --ignore_all_rc_files \
      --output_user_root=/home/verifier/bazel build --nofetch --lockfile_mode=error \
      --@rules_rust//rust/toolchain/channel=nightly --incompatible_strict_action_env \
      --jobs=4 --symlink_prefix=/ --spawn_strategy=local --color=no --curses=no --noshow_progress \
      //unrattle_check:program
  '
