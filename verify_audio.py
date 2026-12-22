"""Run on Apple Silicon with the macOS Samantha and Lekha voices."""
from pathlib import Path
from tempfile import TemporaryDirectory
from subprocess import run
from time import monotonic, sleep
import wave
from fastapi import UploadFile
from app import upload, job, export


def check(path, model, words):
    start = monotonic()
    with path.open('rb') as stream:
        key = upload(UploadFile(stream, filename=path.name), model)
    while job(key)['status'] not in ('Ready','Failed'):
        assert monotonic()-start < 1800
        sleep(1)
    segments = job(key)['segments']
    assert segments, job(key)['status']
    print(path.name, model, len(segments), round(monotonic()-start), segments[0], segments[-1], flush=True)
    for fmt in ('txt','srt'):
        text = export(key,fmt).body.decode().lower()
        assert all(word in text for word in words), text[:300]
    assert all(s['start'] <= s['end'] for s in segments)
    assert all(a['start'] <= b['start'] for a,b in zip(segments,segments[1:]))
    return segments


with TemporaryDirectory() as folder:
    def say(name, text, voice='Samantha'):
        path = Path(folder)/(name+'.wav')
        run(['say','-v',voice,'--data-format=LEI16@22050','-o',str(path),text],check=True)
        return path

    english = say('english','Welcome to the local transcription test. Today we are recording a short audio sample.')
    hindi = say('hindi','नमस्ते, आज हम एक नई कहानी सुनेंगे। सुबह बच्चे बगीचे में खेल रहे थे। आसमान साफ था और मौसम बहुत अच्छा था।')
    lines = ['The train left the station early in the morning.',
             'After lunch we walked along the river and watched the boats.',
             'A young artist painted a lovely picture of the mountains.',
             'The library opens every weekday at nine in the morning.',
             'Our team reviewed the plans for the next meeting.']
    long = say('long','Welcome to the journey. '+' '.join(
        f'Chapter {i}. '+lines[i%len(lines)] for i in range(1,181)
    )+' This is the final destination. Thank you for listening.')
    with wave.open(str(long)) as reader:
        duration = reader.getnframes()/reader.getframerate()
    print('Duration',duration,flush=True)
    assert duration >= 600
    check(english,'turbo',['welcome','audio'])
    check(hindi,'turbo',['कहानी','मौसम'])
    rows = check(long,'turbo',['journey','destination'])
    assert rows[-1]['end'] >= duration-10
    assert max(b['start']-a['end'] for a,b in zip(rows,rows[1:])) < 30
    print('PASS')
