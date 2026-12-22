import unittest
from progress import summaries


def item(status="Queued", duration=120, model="tiny", **extra):
    return dict(id="x", name="test", status=status, duration=duration,
                model=model, **extra)


class Timing(unittest.TestCase):
    def test_first_observation(self):
        running = item("Transcribing", started=0, fraction=0.25)
        active, waiting = summaries([running, item(duration=60)], {}, 10)
        self.assertEqual((active["progress"], active["eta"]), (25, 30))
        self.assertEqual((waiting["progress"], waiting["eta"]), (0, 50))

    def test_unknown_and_loading(self):
        for state in ["Preparing audio", "Loading model", "Transcribing"]:
            rows = summaries([item(state), item()], {}, 0)
            self.assertEqual([r["eta"] for r in rows], [None, None])

    def test_rates_are_model_specific(self):
        rows = summaries([item(), item(model="turbo")], {"tiny": 0.1}, 0)
        self.assertEqual([r["eta"] for r in rows], [12, None])

    def test_terminal_jobs_do_not_delay_following_jobs(self):
        rows = summaries([item("Ready"), item("Failed"), item()], {"tiny": 0.1}, 0)
        self.assertEqual([(r["eta"], r["progress"]) for r in rows],
                         [(None, 100), (None, 0), (12, 0)])

    def test_late_completion(self):
        active = item("Transcribing", started=0, fraction=1)
        row = next(summaries([active], {}, 100))
        self.assertEqual((row["progress"], row["eta"]), (99, 1))
