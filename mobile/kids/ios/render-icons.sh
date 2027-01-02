#!/bin/sh
# Regenerate both launcher assets after editing the shared illustration.
set -eu
cd "$(dirname "$0")"
rsvg-convert -w 2048 Kitten.svg | magick - -resize 1024x1024 -alpha off -strip PNG24:EkzaKids/Assets.xcassets/AppIcon.appiconset/Kids.png
sed '/<rect width="1024"/d' Kitten.svg | rsvg-convert -w 1024 | magick - -resize 296x296 -gravity center -background none -extent 432x432 -strip PNG32:../android/app/src/main/res/drawable-nodpi/kids_art.png
