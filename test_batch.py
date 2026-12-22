from unittest import TestCase
from unittest.mock import patch
from fastapi import HTTPException
import app


class QueueTests(TestCase):
    def setUp(self):
        jobs = {}
        for key,batch,state in [('a','first','Transcribing'), ('b','second','Queued'),
                                ('c','second','Ready')]:
            jobs[key] = dict(id=key, batch=batch, name='duplicate.wav', model='tiny',
                             status=state, duration=100, revision=0,
                             segments=[dict(start=0,end=1,text='original')])
        jobs['a'].update(started=0, fraction=0.5)
        for mock in (patch.object(app,'jobs',jobs), patch.object(app,'rates',{}),
                     patch.object(app,'monotonic',return_value=10)):
            mock.start()
            self.addCleanup(mock.stop)

    def test_other_batch_affects_wait_but_is_hidden(self):
        result = app.batch_status('second')
        self.assertEqual([(r['id'],r['eta']) for r in result], [('b',30),('c',None)])
        self.assertNotIn('segments',result[0])

    def test_missing_batch(self):
        with self.assertRaises(HTTPException) as exc:
            app.batch_status('missing')
        self.assertEqual(exc.exception.status_code,404)

    def test_stale_edit_and_duplicate_names(self):
        changes = app.Changes(revision=0,texts=['new'])
        self.assertEqual(app.update('c',changes),1)
        for key in ['b','c']:
            with self.assertRaises(HTTPException) as exc:
                app.update(key,changes)
            self.assertEqual(exc.exception.status_code,409)
        self.assertEqual(app.job('b')['segments'][0]['text'],'original')
        self.assertEqual(app.export('c','txt').body,b'new\n')

    def test_invalid_model(self):
        with self.assertRaises(HTTPException) as exc:
            app.create_batch([], 'unknown')
        self.assertEqual(exc.exception.status_code,400)
