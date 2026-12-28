#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
# Chromium may repeat its last frame while the video writer closes.
end=$(awk '/ --> / { last=$3 } END { print last }' demo/Margin.en.vtt)
ffmpeg -nostdin -loglevel error -y -threads 2 -i .local/film/screen.webm -i demo/Margin.en.vtt \
  -map 0:v:0 -map 1:s:0 -t "$end" -an -c:v libx264 -threads 2 -preset veryfast -crf 17 -pix_fmt yuv420p \
  -c:s mov_text -metadata:s:s:0 language=eng -disposition:s:0 0 -movflags +faststart demo/Margin-demo.mp4
ffprobe -v error -show_entries stream=codec_name,width,height,duration:format=duration,size -of json demo/Margin-demo.mp4
