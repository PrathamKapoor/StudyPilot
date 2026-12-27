import json

PATH = '**/api/web-auth?action=inference'

def send(route, reply=None, error=None, outline=None, module=None, sources=()):
    envelope = route.request.post_data_json
    assert envelope['publicOnly'] is True
    assert not route.request.headers.get('authorization')
    frames = [('start', {'operation': envelope['type']})]
    if reply:
        frames.append(('chat_delta', {'text': reply}))
    if outline:
        frames.append(('outline', {'draft': outline}))
    for source in sources:
        frames.append(('source', source))
    if module:
        frames.append(('module', {'draft': module}))
    if error:
        frames.append(('failure', {'code': 'incomplete', 'message': error}))
    else:
        frames.append(('complete', {'provider': 'fixture'}))
    route.fulfill(status=200, content_type='text/event-stream', body=''.join(
        'event: ' + kind + '\n' + 'data: ' + json.dumps({
            'version': 1, 'requestId': envelope['requestId'], 'sequence': index, 'type': kind, 'data': data
        }) + '\n\n' for index, (kind, data) in enumerate(frames, 1)))
