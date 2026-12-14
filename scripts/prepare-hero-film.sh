#!/bin/sh
set -eu
if [ "$#" -ne 2 ]; then
  echo 'Usage: sh prepare-film.sh "source.mov" "output directory"' >&2
  exit 1
fi
mkdir -p "$2"
ffmpeg -nostdin -n -v error -i "$1" -t 10 -map 0:v:0 -an -sn -dn \
  -vf "scale=1920:1080:force_original_aspect_ratio=decrease:force_divisible_by=2,setsar=1,fps=24" \
  -c:v libx264 -threads 4 -preset fast -crf 20 -maxrate 5M -bufsize 5M -pix_fmt yuv420p \
  -g 6 -keyint_min 6 -sc_threshold 0 -bf 0 -movflags +faststart -map_metadata -1 "$2/hero.mp4"
ffmpeg -nostdin -n -v error -i "$2/hero.mp4" -frames:v 1 -q:v 3 "$2/poster.jpg"
echo "Created $2/hero.mp4 and $2/poster.jpg."
