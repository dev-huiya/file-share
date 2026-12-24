#!/usr/bin/env bash
# 마지막 버전 태그 뒤에 병합된 PR의 라벨을 보고 다음 버전을 정한다.
set -euo pipefail

current=$(git tag --points-at HEAD --list 'v[0-9]*.[0-9]*.[0-9]*' --sort=-v:refname | head -n 1)
if [ -n "$current" ]; then
  version=${current#v} # 이미 번호가 붙은 커밋을 다시 돌린 경우
else
  last=$(git tag --list 'v[0-9]*.[0-9]*.[0-9]*' --sort=-v:refname | head -n 1)
  IFS=. read -r major minor patch <<< "${last#v}"
  labels=""
  # 병합이 몰려 건너뛴 실행이 있어도 라벨을 놓치지 않게 마지막 버전 뒤의 커밋을 모두 본다
  for commit in $(git rev-list --first-parent "$last..HEAD"); do
    labels+=$(gh api "repos/$GITHUB_REPOSITORY/commits/$commit/pulls" --jq '.[] | select(.merged_at) | .labels[].name')$'\n'
  done
  if grep -qx major <<< "$labels"; then
    version="$((major + 1)).0.0"
  elif grep -qx minor <<< "$labels"; then
    version="$major.$((minor + 1)).0"
  else
    version="$major.$minor.$((patch + 1))"
  fi
fi

echo "version=$version"
echo "minor=${version%.*}"
