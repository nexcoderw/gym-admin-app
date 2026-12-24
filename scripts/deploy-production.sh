#!/usr/bin/env bash
set -Eeuo pipefail

umask 077

verify_only=0
if [[ "${1:-}" == --verify-only ]]; then
	verify_only=1
	shift
fi

target_sha="${1:-}"
run_reference="${2:-manual}"

if [[ ! "$target_sha" =~ ^[0-9a-f]{40}$ ]]; then
	echo 'The deployment target must be a full Git commit SHA.' >&2
	exit 2
fi

if [[ ! "$run_reference" =~ ^[A-Za-z0-9._-]+$ ]]; then
	echo 'The deployment run reference contains unsupported characters.' >&2
	exit 2
fi

archive="${3:-}"
checksum="${4:-}"
[[ "$archive" =~ ^/tmp/gym-release\.[A-Za-z0-9]{10}$ && -f "$archive" && ! -L "$archive" && -O "$archive" ]]
[[ "$checksum" =~ ^[0-9a-f]{64}$ ]]
printf '%s  %s\n' "$checksum" "$archive" | shasum -a 256 -c -

verify_runtime() {
	local root="$1"
	test "$(cat "$root/RELEASE_COMMIT")" = "$target_sha"
	test -s "$root/.next/BUILD_ID"
	test -d "$root/node_modules"
	local env_files
	env_files="$(find "$root/.next" "$root/node_modules" \( -name .env -o -name '.env.*' \) -print)"
	if [[ -n "$env_files" ]]; then
		echo 'Environment file detected in release.' >&2
		exit 1
	fi
}

if ((verify_only)); then
	scratch="$(mktemp -d)"
	trap 'rm -rf -- "$scratch"' EXIT
	tar -xzf "$archive" -C "$scratch"
	verify_runtime "$scratch"
	exit 0
fi

if [[ "$(node -p 'process.versions.node')" != 24.24.0 || "$(uname -sm)" != 'Linux x86_64' ]]; then
	echo 'Release requires Node.js 24.24.0 on Linux x86_64.' >&2
	exit 1
fi

if [[ "$(id -un)" != 'mucyora' ]]; then
	echo 'Run this deployment as the mucyora production user.' >&2
	exit 2
fi

application_root='/var/www/mucyora'
live_repository="$application_root/app/admin"
releases_root="$application_root/releases"
component_releases="$releases_root/admin"
release_id="$(date -u +%Y%m%dT%H%M%SZ)-${target_sha:0:12}-$run_reference"
release_directory="$component_releases/$release_id"
staged_repository="$release_directory/source"
rollback_directory="$release_directory/rollback"
pending_next_directory="$live_repository/.next.next-$release_id"
pending_node_modules_directory="$live_repository/node_modules.next-$release_id"
old_commit=''
service_touched=0
promotion_complete=0

install -d -m 750 "$component_releases"
exec 9>"$application_root/.production-deployment.lock"
flock -w 900 9

service_command() {
	sudo -n /usr/bin/systemctl "$@" mucyora-admin
}

wait_for_admin() {
	local attempt

	for attempt in $(seq 1 30); do
		if service_command is-active --quiet &&
			curl --fail --silent --show-error --output /dev/null http://127.0.0.1:3200/login; then
			return 0
		fi
		sleep 2
	done

	return 1
}

cleanup_release_history() {
	local candidate
	local cleanup_status=0

	for candidate in "$component_releases"/*; do
		[[ -d "$candidate" && "$candidate" != "$release_directory" ]] || continue
		if ! rm -rf -- "$candidate"; then
			echo "Unable to remove previous admin release: $candidate" >&2
			cleanup_status=1
		fi
	done

	if ! git -C "$live_repository" worktree prune; then
		echo 'Unable to prune admin deployment worktrees.' >&2
		cleanup_status=1
	fi

	return "$cleanup_status"
}

restore_previous_runtime() {
	if [[ -d "$rollback_directory/.next" ]]; then
		[[ ! -e "$live_repository/.next" ]] || mv "$live_repository/.next" "$release_directory/failed-next"
		mv "$rollback_directory/.next" "$live_repository/.next"
	fi

	if [[ -d "$rollback_directory/node_modules" ]]; then
		[[ ! -e "$live_repository/node_modules" ]] ||
			mv "$live_repository/node_modules" "$release_directory/failed-node-modules"
		mv "$rollback_directory/node_modules" "$live_repository/node_modules"
	fi

	if [[ -n "$old_commit" ]]; then
		git -C "$live_repository" checkout --detach "$old_commit"
	fi
}

on_exit() {
	local status=$?

	if ((status != 0)); then
		if ((service_touched == 1)); then
			service_command stop || true
			restore_previous_runtime || true
			service_command start || true
			wait_for_admin || true
		fi
		rm -rf -- "$pending_next_directory" "$pending_node_modules_directory"
		rm -rf -- "$release_directory"
		git -C "$live_repository" worktree prune || true
	elif ((promotion_complete == 1)); then
		if ! cleanup_release_history; then
			echo 'Admin deployment succeeded, but release cleanup needs attention.' >&2
		fi
	fi

	return "$status"
}
trap on_exit EXIT

repository_status="$(git -C "$live_repository" status --porcelain)"
if [[ -n "$repository_status" ]]; then
	echo 'The production admin repository contains uncommitted files.' >&2
	printf '%s\n' "$repository_status" >&2
	exit 1
fi

git -C "$live_repository" fetch --prune origin main
git -C "$live_repository" cat-file -e "$target_sha^{commit}"
git -C "$live_repository" merge-base --is-ancestor "$target_sha" origin/main
old_commit="$(git -C "$live_repository" rev-parse HEAD)"

install -d -m 750 "$release_directory"
git -C "$live_repository" worktree add --detach "$staged_repository" "$target_sha"
tar -xzf "$archive" --no-same-owner -C "$staged_repository"
verify_runtime "$staged_repository"

cp -a "$staged_repository/.next" "$pending_next_directory"
cp -a "$staged_repository/node_modules" "$pending_node_modules_directory"

service_command stop
service_touched=1
git -C "$live_repository" checkout --detach "$target_sha"
install -d -m 750 "$rollback_directory"
mv "$live_repository/.next" "$rollback_directory/.next"
mv "$live_repository/node_modules" "$rollback_directory/node_modules"
mv "$pending_next_directory" "$live_repository/.next"
mv "$pending_node_modules_directory" "$live_repository/node_modules"
service_command start

wait_for_admin
curl --fail --silent --show-error --output /dev/null https://admin.mucyora.rw/login

promotion_complete=1
printf 'Admin application deployed at %s\n' "$target_sha"
