# Adhan audio

`public/audio/adhan.mp3` is the recording "Islamic call to worship" by **Mahfoudou**,
published on Wikimedia Commons under **CC BY-SA 4.0**.

- File page: https://commons.wikimedia.org/wiki/File:Islamic_call_to_worship.oga
- Licence: https://creativecommons.org/licenses/by-sa/4.0/
- Source file: https://upload.wikimedia.org/wikipedia/commons/d/d2/Islamic_call_to_worship.oga
  (Vorbis, 210 s, 1.3 MB)

The original was re-encoded for the web, unchanged in content:

```
ffmpeg -i Islamic_call_to_worship.oga -ac 1 -ar 32000 -codec:a libmp3lame -b:a 56k adhan.mp3
```

Result: mono MP3, 56 kbps, 3:30, 1.4 MB. Attribution is shown in the app on the
notifications/settings page ("Запись: Mahfoudou, CC BY-SA 4.0, Wikimedia Commons"),
which satisfies the attribution requirement. The recording stays under CC BY-SA 4.0.
