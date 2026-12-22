"""Exercise local MCP over real stdio, using an isolated test directory."""
import asyncio
from pathlib import Path
import subprocess
import sys
import tempfile
from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client


async def test(folder):
    sample = folder / 'test recording.aiff'
    subprocess.run(['say','-o',str(sample),'Welcome to the local transcription test. Today we are recording a short audio sample.'],check=True)
    (folder/'link.wav').symlink_to(sample)
    params = StdioServerParameters(command=sys.executable,
        args=[str(Path(__file__).with_name('transcript_mcp.py').absolute())],
        cwd=str(folder),env={'TRANSCRIPT_FOLDER':str(folder)})
    async with stdio_client(params) as streams, ClientSession(*streams) as session:
        await session.initialize()
        print([t.name for t in (await session.list_tools()).tools])
        async def call(tool, **kw):
            response = await session.call_tool(tool,kw)
            assert not response.isError, response.content
            return response.structuredContent
        assert (await call('list_audio'))['files'] == [sample.name]
        for bad in ('../test.wav','link.wav'):
            assert (await session.call_tool('transcribe_audio',{'filenames':[bad]})).isError
        result = await call('transcribe_audio',filenames=[sample.name,sample.name])
        for _ in range(120):
            jobs = (await call('batch_status',batch_id=result['batch_id']))['jobs']
            if all(j['status'] in ('Failed','Ready') for j in jobs):
                break
            await asyncio.sleep(1)
        assert len(jobs)==2 and all(j['progress']==100 for j in jobs), jobs
        key = jobs[0]['id']
        page = await call('read_transcript',job_id=key,limit=1)
        assert 'welcome' in page['segments'][0]['text'].lower(), page
        for fmt in ('txt','srt','timed'):
            args = dict(job_id=key,filename='sample '+fmt,format=fmt)
            target = Path((await call('export_transcript',**args))['path'])
            assert 'welcome' in target.read_text().lower()
            assert (await session.call_tool('export_transcript',args)).isError
        assert (await session.call_tool('export_transcript',dict(job_id=key,filename='../bad'))).isError
        print('MCP checks passed')


if __name__ == '__main__':
    with tempfile.TemporaryDirectory() as temp:
        asyncio.run(test(Path(temp)))
