#!/usr/bin/env bash
# Master raw local-AI generated WAV assets into optimized, loudness-normalized
# GitHub Pages static MP3 assets under public/assets/audio/.
# Raw master WAVs stay outside git; this script can re-master them deterministically.
set -euo pipefail

RAW_BASE="${1:-/Users/ttan/.gemini/antigravity/brain/3461a9bd-786a-494c-8766-3f195197d092/scratch/audio-raw}"
OUT_BASE="${2:-/Users/ttan/dev/mac-llm-simulator/public/assets/audio}"

mkdir -p "$OUT_BASE/bgm" "$OUT_BASE/sfx" "$OUT_BASE/fan" "$OUT_BASE/narration/ja"

echo "=== 1. Mastering SFX (Loudnorm -16 LUFS, TP -1.5 dBFS, 96k Stereo MP3) ==="
for id in ui_tap sim_start model_loaded tool_tick pressure_warn oom_alert task_complete cine_reveal cine_whoosh cine_verdict; do
  SRC="$RAW_BASE/sfx/${id}.wav"
  DST="$OUT_BASE/sfx/${id}.mp3"
  if [[ ! -f "$SRC" ]]; then
    echo "WARN: Missing $SRC" >&2
    continue
  fi
  # Trim leading silence gently if present, apply clean 10ms fade-in and 120ms tail fade-out, normalize safely
  DUR="$(ffprobe -v error -show_entries format=duration -of default=nw=1:nk=1 "$SRC")"
  FADE_OUT_ST="$(python3 -c "print(max(0.1, float('$DUR') - 0.14))")"
  ffmpeg -y -v error -i "$SRC" \
    -af "highpass=f=32,afade=t=in:st=0:d=0.012,afade=t=out:st=${FADE_OUT_ST}:d=0.14,loudnorm=I=-16:TP=-1.5:LRA=9" \
    -ar 48000 -ac 2 -b:a 96k "$DST"
done

echo "=== 2. Mastering Seamless Fan Acoustic Loops (Crossfaded 5.0s Loop, -22 LUFS, 96k Stereo MP3) ==="
# Create seamless 5.0s loop by taking [1.0..6.0] and crossfading tail [6.0..6.8] into head [0.2..1.0]
for tier in low high; do
  SRC="$RAW_BASE/sfx/fan_${tier}_raw.wav"
  DST="$OUT_BASE/fan/fan_${tier}_loop.mp3"
  if [[ ! -f "$SRC" ]]; then
    echo "WARN: Missing $SRC" >&2
    continue
  fi
  # Band-shape to remove harsh 12k+ hiss & sub-40Hz rumble so fan sounds like realistic aluminum duct airflow
  if [[ "$tier" == "low" ]]; then
    EQ="highpass=f=65,lowpass=f=2400"
  else
    EQ="highpass=f=90,lowpass=f=5200"
  fi
  ffmpeg -y -v error -i "$SRC" \
    -filter_complex "[0:a]atrim=start=0.8:end=6.6,asetpts=PTS-STARTPTS,${EQ},asplit=2[a1][a2];[a1]atrim=start=0.8:end=5.8,asetpts=PTS-STARTPTS[main];[a2]atrim=start=0:end=0.8,asetpts=PTS-STARTPTS[head];[main][head]acrossfade=d=0.8:c1=tri:c2=tri,loudnorm=I=-22:TP=-2.0:LRA=4" \
    -ar 48000 -ac 2 -b:a 96k "$DST"
done

echo "=== 3. Mastering Japanese Narration (Irodori-TTS v5, -14 LUFS broadcast voice, 64k Mono MP3) ==="
for id in intro start loaded pressure thermal finish disclaimer; do
  SRC="$RAW_BASE/narration/ja/${id}.wav"
  DST="$OUT_BASE/narration/ja/${id}.mp3"
  if [[ ! -f "$SRC" ]]; then
    echo "WARN: Missing $SRC" >&2
    continue
  fi
  ffmpeg -y -v error -i "$SRC" \
    -af "silenceremove=start_periods=1:start_duration=0.05:start_threshold=-45dB:detection=peak,areverse,silenceremove=start_periods=1:start_duration=0.05:start_threshold=-45dB:detection=peak,areverse,highpass=f=85,compand=attacks=0.01:decays=0.12:points=-80/-80|-24/-24|-12/-16|0/-10,loudnorm=I=-14:TP=-1.5:LRA=7" \
    -ar 48000 -ac 1 -b:a 64k "$DST"
done

echo "=== 4. Mastering Original BGM Tracks (ACE Music V1 Flash, -16 LUFS, Clean Fade-in/out, 112k Stereo MP3) ==="
for id in cinematic_technology hardware_race scientific_ambient minimal_electronic; do
  SRC="$RAW_BASE/bgm/${id}_raw.wav"
  DST="$OUT_BASE/bgm/${id}.mp3"
  if [[ ! -f "$SRC" ]]; then
    echo "WARN: Missing $SRC" >&2
    continue
  fi
  DUR="$(ffprobe -v error -show_entries format=duration -of default=nw=1:nk=1 "$SRC")"
  FADE_OUT_ST="$(python3 -c "print(max(1.0, float('$DUR') - 2.4))")"
  ffmpeg -y -v error -i "$SRC" \
    -af "highpass=f=28,afade=t=in:st=0:d=0.6,afade=t=out:st=${FADE_OUT_ST}:d=2.4,loudnorm=I=-16:TP=-1.5:LRA=9" \
    -ar 48000 -ac 2 -b:a 112k "$DST"
done

echo "=== 5. Asset Audit Summary ==="
find "$OUT_BASE" -name '*.mp3' | sort | while read -r f; do
  DUR="$(ffprobe -v error -show_entries format=duration -of default=nw=1:nk=1 "$f")"
  VOL="$(ffmpeg -i "$f" -af volumedetect -f null - 2>&1 | grep -E 'mean_volume|max_volume' | tr '\n' ' ' | sed 's/\[[^]]*\]//g')"
  SIZE="$(ls -lh "$f" | awk '{print $5}')"
  printf "%-44s %6s  %5.2fs  %s\n" "${f#$OUT_BASE/}" "$SIZE" "$DUR" "$VOL"
done
echo "Total audio assets size: $(du -sh "$OUT_BASE" | awk '{print $1}')"
