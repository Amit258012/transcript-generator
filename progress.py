"""Observe the pinned MLX Whisper frame counter without patching shared globals."""
from types import FunctionType, SimpleNamespace
from contextlib import nullcontext


def transcribe_with_progress(transcribe, samples, path, report):
    # mlx-whisper 0.4.3 exposes a tqdm counter, but no callback parameter.
    def counter(total, **kwargs):
        frames = 0

        def update(delta):
            nonlocal frames
            frames += delta
            if total:
                report(min(1, frames / total))

        return nullcontext(SimpleNamespace(update=update))

    scope = dict(transcribe.__globals__, tqdm=SimpleNamespace(tqdm=counter))
    run = FunctionType(transcribe.__code__, scope, transcribe.__name__,
                       transcribe.__defaults__, transcribe.__closure__)
    run.__kwdefaults__ = transcribe.__kwdefaults__
    return run(samples, path_or_hf_repo=path, verbose=None)


def summaries(queue, rates, now):
    """Include preceding work, even when it belongs to a different batch."""
    wait = 0
    for item in queue:
        state = item["status"]
        ready = state == "Ready"
        fraction = item.get("fraction", 0)
        elapsed = max(0, now - item.get("started", now))
        eta = None
        if state in ("Queued", "Transcribing"):
            rate = rates.get(item["model"])
            if fraction and elapsed:
                seconds = elapsed / fraction
                rates[item["model"]] = seconds / item["duration"]
            elif rate:
                seconds = rate * item["duration"]
            else:
                seconds = None
            if seconds is None or wait is None:
                wait = None
            else:
                wait += max(1, seconds - elapsed)
                eta = round(wait)
        elif state not in ("Ready", "Failed"):
            wait = None
        yield dict(id=item["id"], name=item["name"], status=state,
                   progress=100 if ready else min(99, int(100*fraction)),
                   eta=eta, error=item.get("error"))
