#!/bin/sh
# build_lessons.sh [lesson ...]: title sting + lesson scenes + closing sting, voice and anthem mixed by mix.py -> lessons/<id>.mp4
set -e
mkdir -p lessons parts
[ -f parts/sting-in.mp4 ] && [ -f parts/sting-out.mp4 ] || python3 render.py --make-stings
for L in ${@:-basics drag corners slipstream}; do
  rm -rf parts/$L; python3 render.py $L > /dev/null
  { echo "file '$PWD/parts/sting-in.mp4'"; ls parts/$L/*.mp4 | sed "s|^|file '$PWD/|;s|$|'|"; echo "file '$PWD/parts/sting-out.mp4'"; } > list-$L.txt
  ffmpeg -y -loglevel error -f concat -safe 0 -i list-$L.txt -c copy video-$L.mp4
  python3 mix.py $L
  ffmpeg -y -loglevel error -i video-$L.mp4 -i mix-$L.wav -map 0:v -map 1:a -c:v libx264 -preset medium -tune animation -crf 31 -pix_fmt yuv420p -c:a aac -b:a 96k -shortest -movflags +faststart lessons/$L.tmp.mp4
  mv lessons/$L.tmp.mp4 lessons/$L.mp4; echo "$L $(ffprobe -v error -show_entries format=duration -of csv=p=0 lessons/$L.mp4)s $(stat -c %s lessons/$L.mp4) bytes"
done
